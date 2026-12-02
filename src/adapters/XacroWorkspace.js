import { directory, normalizePath, uniqueFiles } from '../inspection/AssetPaths.js';

function xml(text) {
    return new DOMParser().parseFromString(text, 'application/xml');
}

// Xacro evaluates $(find ...) synchronously. Read package names before expanding
// the document so a ROS package can live in a differently named directory.
export class XacroWorkspace {
    static async from(files) {
        const workspace = new XacroWorkspace();
        workspace.files = new Map(uniqueFiles(files).map(({ path, file }) => [path, file]));
        workspace.packages = new Map();
        for (const [path, file] of workspace.files) {
            if (file.name !== 'package.xml') continue;
            const name = xml(await file.text()).querySelector('package > name')?.textContent.trim();
            if (name) {
                const roots = workspace.packages.get(name) || [];
                roots.push(directory(path));
                workspace.packages.set(name, roots);
            }
        }
        return workspace;
    }

    packageRoot(name) {
        let roots = this.packages.get(name);
        if (!roots) {
            roots = new Set();
            for (const path of this.files.keys()) {
                const parts = path.split('/');
                const index = parts.slice(0, -1).indexOf(name);
                if (index >= 0) roots.add(parts.slice(0, index + 1).join('/'));
            }
            roots = [...roots];
        }
        if (roots.length !== 1) throw new Error(`ROS package "${name}": ${roots.length} matching directories`);
        return '/' + roots[0];
    }

    resolve(path) {
        if (path.startsWith('package://')) {
            path = path.replace(/^package:\/\/([^/]+)/, (_, name) => this.packageRoot(name));
        }
        const key = normalizePath(path);
        const exact = this.files.get(key);
        if (exact) return exact;
        // Uploading individual files loses their directory paths.
        if ([...this.files.keys()].every(name => !name.includes('/'))) {
            return this.files.get(key.split('/').pop());
        }
    }
}
