import { readSimReadyReport } from '../inspection/SimReadyReport.js';
import { sha256 } from '../inspection/Provenance.js';
import { i18n } from '../utils/i18n.js';

const labels = {
    'zh-CN': {
        urdf: '当前打开的是 URDF / Xacro。请用此装配导出的 USD 做官方检查。', target: '本机 USD 的完整路径',
        pathHint: '粘贴 USD 的绝对路径，以便读取同目录下的引用和来源清单。', profile: '检查规范',
        selected: '当前 USD', manual: '手动指定原文件路径',
        selectionNotFound: '无法定位当前 USD。请在上方填写原文件的绝对路径，再运行检查。',
        ambiguousSelection: '在多个目录找到相同的 USD。请在上方填写要检查的原文件的绝对路径。',
        selectionMismatch: '该路径的文件与当前 USD 不匹配。请核对路径，若文件刚被修改，请重新打开模型。',
        invalidSelection: '无法读取当前选择，请重新打开 USD 文件。',
        run: '运行官方检查', recent: '打开最近报告', import: '导入官方 JSON', download: '下载官方 JSON',
        running: 'NVIDIA 正在检查 USD…', cancel: '取消', localOnly: '本机版可直接运行检查。这里可以导入官方 JSON 结果。',
        noValidator: '尚未安装本机校验器。安装步骤见中文使用说明中的 NVIDIA SimReady 一节。',
        invalidPath: '请填写本机存在的 USD 文件的绝对路径。', invalidReport: '请选择 NVIDIA simready-validate 导出的 JSON 报告。',
        runError: '官方检查未完成', busy: '本机已有检查正在运行，请稍后重试。', noReport: '未找到已保存的官方报告。',
        asset: '报告资产', pass: '通过', fail: '未通过', noCoverage: '无检查覆盖', blocking: '阻断项', optional: '非阻断项',
        saved: '最近保存的报告', imported: '已导入的报告', finished: '本次静态检查', checking: '正在连接本机校验器…'
    },
    'en-US': {
        urdf: 'This is a URDF / Xacro. Validate the USD exported from this assembly.', target: 'Absolute path to the local USD',
        pathHint: 'Paste the full path so the validator can resolve package references and provenance.', profile: 'Profile',
        selected: 'Current USD', manual: 'Specify the original file path',
        selectionNotFound: 'Could not locate this USD. Enter its absolute path above and run the checks again.',
        ambiguousSelection: 'Identical USD files exist in multiple directories. Enter the absolute path of the one to validate.',
        selectionMismatch: 'The file at that path does not match the selected USD. Check the path or reopen the model if it has changed.',
        invalidSelection: 'Could not read the selection. Reopen the USD file.',
        run: 'Run official checks', recent: 'Open latest report', import: 'Import official JSON', download: 'Download official JSON',
        running: 'NVIDIA is validating the USD…', cancel: 'Cancel', localOnly: 'Run checks in the local viewer, or import an official JSON report here.',
        noValidator: 'Local validator unavailable. See the NVIDIA SimReady section of the usage guide for installation.',
        invalidPath: 'Enter the absolute path to an existing local USD file.', invalidReport: 'Choose a JSON report exported by NVIDIA simready-validate.',
        runError: 'Validation did not finish', busy: 'Another local validation is running. Try again shortly.', noReport: 'No saved official report found.',
        asset: 'Reported asset', pass: 'Passed', fail: 'Failed', noCoverage: 'No coverage', blocking: 'Blocking', optional: 'Nonblocking',
        saved: 'Last saved report', imported: 'Imported report', finished: 'Current static validation', checking: 'Connecting to the local validator…'
    }
};
const el = (tag, text) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
};
function button(text, onClick) {
    const item = el('button', text);
    item.type = 'button';
    item.className = 'tool-button';
    item.onclick = onClick;
    return item;
}

async function api(request, signal) {
    const response = await fetch(new URL('api/simready', document.baseURI), {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Viewer-SimReady': '1' },
        body: JSON.stringify(request), signal
    });
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('localOnly');
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error), { detail: data.detail });
    return data;
}

export class SimReadyPanel {
    constructor(redraw) {
        this.redraw = redraw;
        this.reset();
    }
    reset(selectedFile = null, relativePath = '') {
        this.controller?.abort();
        this.controller = null;
        this.path = '';
        this.selectedFile = selectedFile;
        this.relativePath = relativePath;
        this.manualOpen = false;
        this.profile = 'Robot-Body';
        this.report = null;
        this.error = null;
    }
    async connect() {
        if (this.probing) return;
        this.probing = true;
        try {
            this.status = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
                ? await api({ action: 'status' }) : null;
        } catch { this.status = null; }
        finally { this.probing = false; this.redraw(); }
    }
    async read(source, file) {
        const controller = new AbortController();
        this.controller?.abort();
        this.controller = controller;
        this.report = null;
        this.error = null;
        this.redraw();
        try {
            let raw;
            if (file) raw = JSON.parse(await file.text());
            else if (source === 'saved') raw = await api({ action: 'recent' }, controller.signal);
            else {
                const request = { action: 'run', profile: this.profile, path: this.path.trim() };
                if (this.selectedFile) {
                    const { selectedFile, relativePath } = this;
                    let digest;
                    try { digest = await sha256(selectedFile); } catch { throw new Error('invalidSelection'); }
                    request.selected = { relativePath, size: selectedFile.size, sha256: digest };
                } else if (!request.path) throw new Error('invalidPath');
                controller.signal.throwIfAborted();
                raw = await api(request, controller.signal);
            }
            if (controller.signal.aborted) return;
            const assets = readSimReadyReport(raw);
            this.report = { source, raw, assets };
            if (source === 'finished' && this.status) this.status.recent = true;
        } catch (error) {
            if (!controller.signal.aborted) {
                if (source === 'finished') this.manualOpen = true;
                this.error = {
                    key: file ? 'invalidReport' : (labels['en-US'][error.message] ? error.message : 'runError'),
                    detail: file ? '' : error.detail
                };
            }
        } finally {
            if (this.controller === controller) { this.controller = null; this.redraw(); }
        }
    }
    render(body, file) {
        const t = labels[i18n.getCurrentLanguage()] || labels['en-US'];
        if (/\.(urdf|xacro)$/i.test(file?.name || '')) body.append(el('p', t.urdf));
        if (this.status?.available) {
            const pathField = el('label', t.target);
            pathField.className = 'inspector-selector';
            const input = el('input');
            input.type = 'text';
            input.placeholder = '/…/robot.usd';
            input.value = this.path;
            input.disabled = !!this.controller;
            input.oninput = () => { this.path = input.value; };
            pathField.append(input);
            if (this.selectedFile) {
                const target = el('p', t.selected + ' · ' + this.relativePath);
                const manual = el('details');
                manual.open = this.manualOpen;
                manual.ontoggle = () => { if (manual.isConnected) this.manualOpen = manual.open; };
                manual.append(el('summary', t.manual), pathField);
                body.append(target, manual);
            } else body.append(pathField, el('p', t.pathHint));
            const profile = el('select');
            for (const name of ['Robot-Body', 'Robot-Gripper']) profile.add(new Option(name + ' @ 4.0.0', name));
            profile.value = this.profile;
            profile.disabled = !!this.controller;
            profile.onchange = () => { this.profile = profile.value; };
            const profileField = el('label', t.profile);
            profileField.className = 'inspector-selector';
            profileField.append(profile);
            const run = button(t.run, () => this.read('finished'));
            run.disabled = !!this.controller;
            body.append(profileField, run);
        } else {
            body.append(el('p', this.probing ? t.checking : this.status ? t.noValidator : t.localOnly));
        }
        const actions = el('div');
        actions.className = 'simready-actions';
        const picker = el('input');
        picker.type = 'file';
        picker.accept = '.json,application/json';
        picker.hidden = true;
        picker.onchange = () => { if (picker.files[0]) this.read('imported', picker.files[0]); };
        if (this.status?.recent) actions.append(button(t.recent, () => this.read('saved')));
        actions.append(button(t.import, () => picker.click()), picker);
        if (this.controller) {
            const progress = el('span', t.running);
            progress.setAttribute('role', 'status');
            actions.replaceChildren(progress, button(t.cancel, () => {
                this.controller?.abort(); this.controller = null; this.redraw();
            }));
        }
        body.append(actions);
        if (this.error) {
            const message = el('p', t[this.error.key] + (this.error.detail ? ' · ' + this.error.detail : ''));
            message.setAttribute('role', 'alert');
            message.className = 'inspector-error';
            body.append(message);
        }
        if (!this.report) return;
        const { raw, assets, source } = this.report;
        body.append(el('h4', t[source]));
        for (const asset of assets) {
            body.append(el('p', t.asset + ' · ' + asset.asset));
            const blocking = asset.findings.filter(item => item.blocking).length;
            body.append(el('strong', [asset.profile + '@' + asset.version, t[asset.verdict]].join(' · ')),
                el('p', t.blocking + ' ' + blocking + ' · ' + t.optional + ' ' + (asset.findings.length - blocking)));
            for (const finding of asset.findings) {
                const details = el('details');
                details.append(el('summary', (finding.blocking ? t.blocking : t.optional) + ' · ' + finding.id));
                details.ontoggle = () => {
                    if (!details.open || details.childElementCount > 1) return;
                    details.append(el('p', [...finding.features].join(' · ')));
                    for (const text of finding.messages) details.append(el('p', text));
                };
                body.append(details);
            }
        }
        body.append(button(t.download, () => {
            const url = URL.createObjectURL(new Blob([JSON.stringify(raw, null, 2)], { type: 'application/json' }));
            const a = el('a'); a.href = url; a.download = 'simready-results.json'; a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        }));
    }
}
