import { Box3, Matrix4, Vector3 } from 'three';

const volumes = new WeakMap();
const isStl = path => /\.stl(?:[?#].*)?$/i.test(path || '');

export function linkGeometry(link) {
    const groups = link.threeObject?.children || [];
    const visual = groups.filter(g => g.isURDFVisual);
    const collision = groups.filter(g => g.isURDFCollider);
    // USD meshes are attached directly to their owning rigid body.
    if (!visual.length) visual.push(...(link.visuals || []).map(v => v.threeObject).filter(Boolean));
    return { visual, collision };
}

export function isStlGroup(group) {
    return isStl(group.urdfNode?.querySelector('geometry > mesh')?.getAttribute('filename'));
}

export function hasStl(link) {
    const { visual, collision } = linkGeometry(link);
    return [...visual, ...collision].some(isStlGroup);
}

// Sum signed tetrahedra only for a consistently wound, closed triangle surface.
// Weld equal positions for the edge test: STL supplies three vertices per face.
export function closedMeshVolume(geometry) {
    const pos = geometry.getAttribute('position'), index = geometry.index;
    if (!pos?.count) return null;
    const cached = volumes.get(geometry);
    if (cached?.pos === pos && cached.pv === pos.version && cached.index === index && cached.iv === index?.version) return cached.value;
    const value = measureSurface(pos, index);
    volumes.set(geometry, { pos, pv: pos.version, index, iv: index?.version, value });
    return value;
}

function measureSurface(position, index) {
    const count = index?.count ?? position.count;
    if (count % 3) return null;
    const vertices = new Map(), edges = new Map();
    const ids = new Uint32Array(position.count);
    const parents = new Int32Array(count / 3).fill(-1);
    const signed = new Float64Array(count / 3);
    const origin = new Vector3().fromBufferAttribute(position, 0);
    const a = new Vector3(), b = new Vector3(), c = new Vector3(), cross = new Vector3();
    const vertexIndex = i => index ? index.getX(i) : i;
    let unmatched = 0;

    function component(face) {
        while (parents[face] >= 0) {
            const parent = parents[face];
            if (parents[parent] >= 0) parents[face] = parents[parent];
            face = parent;
        }
        return face;
    }
    function vertex(i, point) {
        point.fromBufferAttribute(position, i);
        if (!ids[i]) {
            const key = point.x + ',' + point.y + ',' + point.z;
            if (!vertices.has(key)) vertices.set(key, vertices.size + 1);
            ids[i] = vertices.get(key);
        }
        point.sub(origin);
        return ids[i];
    }
    function pairEdge(i, j, face) {
        const lo = Math.min(i, j), hi = Math.max(i, j);
        const key = position.count < 67_108_864 ? lo * (position.count + 1) + hi : lo + ':' + hi;
        const sign = i < j ? 1 : -1;
        const previous = edges.get(key);
        if (previous === undefined) {
            edges.set(key, sign * (face + 1));
            unmatched++;
            return true;
        }
        if (Math.sign(previous) !== -sign) return false;
        edges.set(key, 0);
        unmatched--;
        let root = component(face), other = component(Math.abs(previous) - 1);
        if (root !== other) {
            if (parents[root] > parents[other]) [root, other] = [other, root];
            parents[root] += parents[other];
            parents[other] = root;
        }
        return true;
    }
    const shells = new Map();
    for (let i = 0; i < count; i += 3) {
        const face = i / 3;
        const x = vertex(vertexIndex(i), a), y = vertex(vertexIndex(i + 1), b), z = vertex(vertexIndex(i + 2), c);
        if (x === y || y === z || z === x) { signed[face] = NaN; continue; }
        if (!pairEdge(x, y, face) || !pairEdge(y, z, face) || !pairEdge(z, x, face)) return null;
        signed[face] = a.dot(cross.crossVectors(b, c)) / 6;
        if (!Number.isFinite(signed[face])) return null;
    }
    if (unmatched) return null;
    for (let i = 0; i < signed.length; i++) {
        if (Number.isNaN(signed[i])) continue;
        const root = component(i);
        if (!shells.has(root)) shells.set(root, { volume: 0, faces: [] });
        const shell = shells.get(root);
        shell.volume += signed[i];
        shell.faces.push(i * 3);
    }
    for (const shell of shells.values()) {
        shell.volume = Math.abs(shell.volume);
        if (!shell.volume) return null;
    }
    if (shells.size === 1) return shells.values().next().value.volume;

    // Disjoint solids add even if one is wound backwards. Nested shells bound
    // cavities. Test containment by solid angle only for nested bounding boxes.
    for (const shell of shells.values()) {
        shell.bounds = new Box3();
        for (const i of shell.faces) for (let j = 0; j < 3; j++) {
            shell.bounds.expandByPoint(a.fromBufferAttribute(position, vertexIndex(i + j)));
        }
        shell.point = new Vector3().fromBufferAttribute(position, vertexIndex(shell.faces[0]));
    }
    function contains(outer, inner) {
        if (!outer.bounds.containsBox(inner.bounds)) return false;
        let angle = 0;
        for (const i of outer.faces) {
            a.fromBufferAttribute(position, vertexIndex(i)).sub(inner.point);
            b.fromBufferAttribute(position, vertexIndex(i + 1)).sub(inner.point);
            c.fromBufferAttribute(position, vertexIndex(i + 2)).sub(inner.point);
            const x = a.length(), y = b.length(), z = c.length();
            angle += 2 * Math.atan2(a.dot(cross.crossVectors(b, c)),
                x * y * z + a.dot(b) * z + b.dot(c) * x + c.dot(a) * y);
        }
        return Math.abs(angle) > 2 * Math.PI;
    }
    let volume = 0;
    for (const shell of shells.values()) {
        let depth = 0;
        for (const outer of shells.values()) if (outer !== shell && contains(outer, shell)) depth++;
        volume += depth % 2 ? -shell.volume : shell.volume;
    }
    return volume > 0 ? volume : null;
}

function groupVolume(group) {
    // Analytic primitives avoid tessellation error and seams at the poles.
    const shape = group.urdfNode?.querySelector('geometry')?.firstElementChild;
    const n = key => Number(shape.getAttribute(key));
    let primitive;
    if (shape?.tagName === 'box') primitive = shape.getAttribute('size')?.trim().split(/\s+/).map(Number).reduce((a,b) => a*b, 1);
    if (shape?.tagName === 'sphere') primitive = 4 * Math.PI * n('radius') ** 3 / 3;
    if (shape?.tagName === 'cylinder') primitive = Math.PI * n('radius') ** 2 * n('length');
    if (primitive !== undefined) return primitive * Math.abs(group.matrixWorld.determinant());

    let sum = 0, valid = true;
    const instance = new Matrix4();
    function visit(object) {
        if (object.userData.isDisplayHelper) return;
        if (object.isMesh) {
            const local = closedMeshVolume(object.geometry);
            if (local === null) { valid = false; return; }
            let scale = Math.abs(object.matrixWorld.determinant());
            if (object.isInstancedMesh) {
                let total = 0;
                for (let i = 0; i < object.count; i++) {
                    object.getMatrixAt(i, instance);
                    total += Math.abs(instance.determinant());
                }
                scale *= total;
            }
            sum += local * scale;
        }
        for (const child of object.children) visit(child);
    }
    visit(group);
    return valid && sum > 0 ? sum : null;
}

// Visual and collision geometry usually describe the same solid. Prefer the
// visual declaration, even while it is loading, and use collision only when alone.
function linkVolumeCm3({ visual, collision }, frameScale = 1) {
    const groups = visual.length ? visual : collision;
    let sum = 0;
    for (const group of groups) {
        const volume = groupVolume(group);
        if (!(volume > 0) || !Number.isFinite(volume)) return null;
        sum += volume;
    }
    return groups.length && frameScale > 0 ? sum * 1e6 / frameScale : null;
}

// Work in the body's own axes so posing the robot or resizing the scene cannot
// change the result. An empty declared group makes the envelope incomplete.
export function linkEnvelope(link, groups) {
    if (!link.threeObject || !groups.length) return null;
    const bounds = new Box3();
    const inverse = link.threeObject.matrixWorld.clone().invert();
    const transform = new Matrix4(), instance = new Matrix4(), box = new Box3();
    function visit(obj) {
        if (obj.userData.isDisplayHelper) return false;
        let found = false;
        if (obj.isMesh && obj.geometry?.getAttribute('position')?.count) {
            const geometry = obj.geometry;
            if (!geometry.boundingBox) geometry.computeBoundingBox();
            transform.multiplyMatrices(inverse, obj.matrixWorld);
            if (obj.isInstancedMesh) {
                for (let i = 0; i < obj.count; i++) {
                    obj.getMatrixAt(i, instance);
                    bounds.union(box.copy(geometry.boundingBox).applyMatrix4(instance.premultiply(transform)));
                }
                found = obj.count > 0;
            } else {
                bounds.union(box.copy(geometry.boundingBox).applyMatrix4(transform));
                found = true;
            }
        }
        for (const child of obj.children) if (visit(child)) found = true;
        return found;
    }
    if (!groups.every(visit) || bounds.isEmpty()) return null;
    return [...bounds.min.toArray(), ...bounds.max.toArray()].every(Number.isFinite) ? bounds : null;
}

export function linkBulkProperties(link, groups = linkGeometry(link)) {
    const frameScale = Math.abs(link.threeObject?.matrixWorld.determinant() ?? 1);
    const volume = linkVolumeCm3(groups, frameScale);
    const p = link.inertial;
    const density = volume && p?.mass > 0 && Number.isFinite(p.mass) && p.sourceValidity?.mass !== false ? p.mass * 1000 / volume : null;
    return { volume, density };
}

export function bulkProperties(model, selected) {
    model.threeObject?.updateWorldMatrix(true, true);
    const links = selected ? [model.links.get(selected)] : [...model.links.values()];
    let volume = 0, mass = 0, completeMass = true;
    for (const link of links) {
        const groups = linkGeometry(link);
        if (!selected && !groups.visual.length && !groups.collision.length && (!link.inertial || link.inertial.mass === 0)) continue;
        const linkVolume = model.usd ? linkVolumeCm3(groups) : linkBulkProperties(link, groups).volume;
        if (linkVolume === null) return { volume: null, density: null };
        volume += linkVolume;
        const p = link.inertial;
        if (!(p?.mass > 0) || !Number.isFinite(p.mass) || p.sourceValidity?.mass === false) completeMass = false;
        else mass += p.mass * 1000;
    }
    return { volume: volume || null, density: volume && completeMass ? mass / volume : null };
}
