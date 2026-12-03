import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, createReadStream } from 'node:fs';
import { access, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

const execute = promisify(execFile);
const profiles = new Set(['Robot-Body', 'Robot-Gripper']);
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const localAddresses = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

async function findValidator(root) {
    const name = process.platform === 'win32' ? 'simready-validate.exe' : 'simready-validate';
    const bin = process.platform === 'win32' ? 'Scripts' : 'bin';
    const candidates = [
        path.join(root, '.cache/simready-venv', bin, name), path.join(root, '.venv-simready', bin, name),
        ...(process.env.PATH || '').split(path.delimiter).filter(Boolean).map(dir => path.join(dir, name))
    ];
    for (const file of candidates) {
        if (await access(file, constants.X_OK).then(() => true, () => false)) return file;
    }
}

async function latestReport(directory) {
    const entries = await readdir(directory, { withFileTypes: true }).catch(error => {
        if (error.code === 'ENOENT') return [];
        throw error;
    });
    const files = entries.filter(entry => entry.isFile() && entry.name.endsWith('.json'));
    const dated = await Promise.all(files.map(async file => {
        const filename = path.join(directory, file.name);
        return { filename, time: (await stat(filename)).mtimeMs };
    }));
    return dated.sort((a, b) => b.time - a.time)[0]?.filename;
}

async function readRequest(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > 16384) throw new Error('Invalid request');
        chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

// Keep the original package location so USD references and provenance resolve alongside it.
export async function resolveUsdTarget({ path: manualPath, selected }, roots, signal) {
    if (manualPath && (typeof manualPath !== 'string' || !path.isAbsolute(manualPath) || !/\.usd[acz]?$/i.test(manualPath))) {
        throw new Error('invalidPath');
    }
    if (!selected) {
        if (manualPath && (await stat(manualPath).catch(() => null))?.isFile()) return manualPath;
        throw new Error('invalidPath');
    }
    const { relativePath, size, sha256 } = selected;
    if (typeof relativePath !== 'string' || !/\.usd[acz]?$/i.test(relativePath) || /[\\:\0]/.test(relativePath)
        || relativePath.split('/').some(part => !part || part === '.' || part === '..')
        || !Number.isSafeInteger(size) || size < 0 || typeof sha256 !== 'string' || !/^[a-f\d]{64}$/.test(sha256)) {
        throw new Error('invalidSelection');
    }
    const [folder, ...rest] = relativePath.split('/');
    const candidates = new Set();
    if (manualPath) candidates.add(manualPath);
    else for (const root of roots) {
        candidates.add(path.resolve(root, relativePath));
        if (rest.length && path.basename(root) === folder) candidates.add(path.resolve(root, ...rest));
    }
    let match;
    for (const candidate of candidates) {
        signal?.throwIfAborted();
        const info = await stat(candidate).catch(() => null);
        if (!info?.isFile() || info.size !== size) continue;
        const hash = createHash('sha256');
        for await (const chunk of createReadStream(candidate, { signal })) hash.update(chunk);
        if (hash.digest('hex') !== sha256) continue;
        if (match) throw new Error('ambiguousSelection');
        match = candidate;
    }
    if (!match) throw new Error(manualPath ? 'selectionMismatch' : 'selectionNotFound');
    return match;
}

export function simReadyPlugin() {
    let busy = false;
    function configure(server) {
        const root = server.config.root;
        const assetRoots = [root, path.dirname(root), homedir(), path.join(homedir(), 'Downloads'),
            ...(process.env.SIMREADY_ASSET_ROOTS || '').split(path.delimiter).filter(dir => path.isAbsolute(dir))];
        const directory = path.join(root, '.cache/simready-review');
        server.middlewares.use('/api/simready', async (req, res) => {
            const reply = (status, data) => {
                if (res.destroyed) return;
                res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
                res.end(JSON.stringify(data));
            };
            // The CLI reads the chosen USD and its original asset package on this machine.
            const origin = URL.canParse(req.headers.origin) ? new URL(req.headers.origin) : null;
            if (!origin || origin.host !== req.headers.host || !localHosts.has(origin.hostname)
                || !localAddresses.has(req.socket.remoteAddress) || req.method !== 'POST'
                || req.headers['x-viewer-simready'] !== '1') return reply(403, { error: 'localOnly' });

            let request;
            try { request = await readRequest(req); } catch { return reply(400, { error: 'invalidRequest' }); }
            if (!request || typeof request !== 'object') return reply(400, { error: 'invalidRequest' });
            let work;
            let controller;
            const abort = () => controller?.abort();
            try {
                if (request.action === 'status') {
                    return reply(200, { available: !!await findValidator(root), recent: !!await latestReport(directory) });
                }
                if (request.action === 'recent') {
                    const file = await latestReport(directory);
                    if (!file) return reply(404, { error: 'noReport' });
                    return reply(200, JSON.parse(await readFile(file, 'utf8')));
                }
                if (request.action !== 'run' || !profiles.has(request.profile)) return reply(400, { error: 'invalidRequest' });
                const cli = await findValidator(root);
                if (!cli) return reply(503, { error: 'noValidator' });
                if (busy) return reply(409, { error: 'busy' });
                controller = new AbortController();
                busy = true;
                res.on('close', abort);
                if (res.destroyed) return;
                let asset;
                try {
                    asset = await resolveUsdTarget(request, assetRoots, controller.signal);
                } catch (error) {
                    if (['invalidPath', 'invalidSelection', 'ambiguousSelection', 'selectionMismatch', 'selectionNotFound'].includes(error.message)) {
                        return reply(400, { error: error.message });
                    }
                    throw error;
                }
                controller.signal.throwIfAborted();
                work = await mkdtemp(path.join(tmpdir(), 'robot-viewer-simready-'));
                const output = path.join(work, 'results.json');
                try {
                    await execute(cli, ['--profile', request.profile, '--version', '4.0.0', '--output', output, asset],
                        { signal: controller.signal, timeout: 600000, killSignal: 'SIGKILL', maxBuffer: 8 * 1024 * 1024 });
                } catch (error) {
                    if (error.code !== 1) throw error;
                    // The official CLI returns 1 for an asset with blocking findings.
                    if (!(await stat(output).catch(() => null))) throw error;
                }
                const raw = await readFile(output, 'utf8');
                const report = JSON.parse(raw);
                await mkdir(directory, { recursive: true });
                const staged = path.join(directory, path.basename(work) + '.tmp');
                try {
                    await writeFile(staged, raw, { mode: 0o600 });
                    await rename(staged, path.join(directory, 'latest.json'));
                } finally { await rm(staged, { force: true }); }
                return reply(200, report);
            } catch (error) {
                return reply(500, { error: 'runError', detail: String(error.stderr || error.message).slice(-1200) });
            } finally {
                if (controller) {
                    res.off('close', abort);
                    busy = false;
                }
                if (work) await rm(work, { recursive: true, force: true });
            }
        });
    }
    return { name: 'local-simready-validation', configureServer: configure, configurePreviewServer: configure };
}
