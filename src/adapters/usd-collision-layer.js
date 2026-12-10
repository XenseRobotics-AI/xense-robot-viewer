// The USD loader normally omits invisible and guide geometry. Compose a
// temporary stronger layer to read the hidden colliders without editing the asset.
export function createCollisionLayer(path, files, colliderPaths) {
    const prims = new Map();
    for (const colliderPath of colliderPaths) {
        let children = prims;
        for (const name of colliderPath.slice(1).split('/')) {
            if (!children.has(name)) children.set(name, new Map());
            children = children.get(name);
        }
    }

    function writePrims(children, indent) {
        return [...children].map(([name, descendants]) =>
            `${indent}over ${JSON.stringify(name)} {\n` +
            `${indent}    token visibility = "inherited"\n` +
            `${indent}    uniform token purpose = "default"\n` +
            writePrims(descendants, indent + '    ') +
            `${indent}}\n`
        ).join('');
    }

    const lastSlash = path.lastIndexOf('/');
    const directory = path.slice(0, lastSlash + 1);
    const basename = encodeURIComponent(path.slice(lastSlash + 1));
    let name = 'viewer-collision-layer.usda';
    for (let suffix = 1; files.has(directory + name); suffix++) {
        name = `viewer-collision-layer-${suffix}.usda`;
    }
    const text = `#usda 1.0\n(\n    subLayers = [@./${basename}@]\n)\n` + writePrims(prims, '');
    return { path: directory + name, file: new File([text], name) };
}
