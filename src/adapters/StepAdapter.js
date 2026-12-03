import * as THREE from 'three';
import { Link, UnifiedRobotModel } from '../models/UnifiedRobotModel.js';

function parseInWorker(buffer, signal) {
    return new Promise((resolve, reject) => {
        const worker = new Worker(new URL('./step.worker.js', import.meta.url), { type: 'module' });
        const finish = (callback, value) => {
            signal?.removeEventListener('abort', abort);
            worker.terminate();
            callback(value);
        };
        const abort = () => finish(reject, signal.reason);
        signal?.addEventListener('abort', abort, { once: true });
        worker.onmessage = ({ data }) => {
            if (data.error) finish(reject, new Error(data.error));
            else finish(resolve, data.result);
        };
        worker.onerror = event => {
            event.preventDefault();
            finish(reject, new Error(event.message || 'STEP parser failed to start'));
        };
        worker.onmessageerror = () => finish(reject, new Error('Could not receive STEP geometry'));
        try {
            worker.postMessage(buffer, [buffer]);
        } catch (error) {
            finish(reject, error);
        }
    });
}

function createMeshResources(data, clippingPlanes) {
    const positions = data.attributes.position.array;
    const indices = data.index.array;
    if (!positions.length || !indices.length) return null;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(Array.isArray(indices) ? indices : new THREE.BufferAttribute(indices, 1));
    const normals = data.attributes.normal?.array;
    if (normals) {
        const values = normals instanceof Float32Array ? normals : new Float32Array(normals);
        geometry.setAttribute('normal', new THREE.BufferAttribute(values, 3));
    } else {
        geometry.computeVertexNormals();
    }
    // Keep the source-space bounds at OCCT's precision, before the GPU's Float32 conversion.
    const bounds = new THREE.Box3().setFromArray(positions);

    const color = data.color ? new THREE.Color(...data.color) : new THREE.Color(0x9baab7);
    const faces = data.brep_faces?.filter(face => face.color);
    if (faces?.length) {
        const colors = new THREE.Float32BufferAttribute(positions.length, 3);
        for (let vertex = 0; vertex < colors.count; vertex++) {
            colors.setXYZ(vertex, color.r, color.g, color.b);
        }
        // OCCT emits separate vertices for each B-rep face, so face colors need no extra draw calls.
        for (const { first, last, color: [r, g, b] } of faces) {
            for (let index = first * 3; index < (last + 1) * 3; index++) {
                colors.setXYZ(indices[index], r, g, b);
            }
        }
        geometry.setAttribute('color', colors);
        color.setHex(0xffffff);
    }

    const material = new THREE.MeshPhongMaterial({
        color, vertexColors: !!faces?.length, side: THREE.DoubleSide, clippingPlanes, clipShadows: true,
    });
    return { geometry, material, bounds };
}

class StepSection {
    constructor(root) {
        this.root = root;
        this.clippingPlanes = [];
        this.worldPlane = new THREE.Plane();
        this.localPlane = new THREE.Plane();
    }

    set(axis, position = 0) {
        if (!axis) {
            this.clippingPlanes.length = 0;
            return;
        }
        this.localPlane.normal.set(0, 0, 0);
        this.localPlane.normal[axis] = -1; // Hide coordinates greater than the section position.
        this.localPlane.constant = position;
        this.clippingPlanes[0] = this.worldPlane;
        this.updateWorldPlane();
    }

    updateWorldPlane() {
        if (!this.clippingPlanes.length) return;
        this.root.updateWorldMatrix(true, false);
        this.worldPlane.copy(this.localPlane).applyMatrix4(this.root.matrixWorld);
    }

    containsPoint(point) {
        return !this.clippingPlanes.length || this.worldPlane.distanceToPoint(point) >= -1e-8;
    }
}

export class StepAdapter {
    static async load(file, { signal } = {}) {
        const buffer = await file.arrayBuffer();
        signal?.throwIfAborted();
        const result = await parseInWorker(buffer, signal);
        signal?.throwIfAborted();
        return this.fromResult(result, file.name);
    }

    static fromResult(result, fileName) {
        if (!result?.success || !result.root || !result.meshes?.length) {
            throw new Error('STEP file contains no importable geometry');
        }

        const model = new UnifiedRobotModel();
        model.name = fileName;
        model.threeObject = new THREE.Group();
        model.threeObject.name = fileName;

        const section = new StepSection(model.threeObject);
        const resources = new Map();
        const meshes = [];
        const bounds = new THREE.Box3();
        const sourceName = node => node.name?.trim() || result.meshes[node.meshes[0]]?.name?.trim();

        const addNode = (node, parent, id, path) => {
            const group = new THREE.Group();
            group.name = id;
            parent.add(group);
            const partBounds = new THREE.Box3();
            for (const index of node.meshes) {
                const data = result.meshes[index];
                if (!resources.has(index)) {
                    resources.set(index, createMeshResources(data, section.clippingPlanes));
                }
                const resource = resources.get(index);
                if (!resource) continue;
                const mesh = new THREE.Mesh(resource.geometry, resource.material);
                mesh.name = data.name || path[path.length - 1];
                group.add(mesh);
                meshes.push(mesh);
                partBounds.union(resource.bounds);
            }

            if (!partBounds.isEmpty()) {
                const link = new Link(id);
                link.threeObject = group;
                link.cad = { path: path.join(' › '), bounds: partBounds };
                group.userData.isCadPart = true;
                model.addLink(link);
                bounds.union(partBounds);
            }

            const names = node.children.map((child, index) => sourceName(child) || `#${index + 1}`);
            const counts = new Map();
            const occurrences = new Map();
            for (const name of names) counts.set(name, (counts.get(name) || 0) + 1);
            node.children.forEach((child, index) => {
                const name = names[index];
                const occurrence = (occurrences.get(name) || 0) + 1;
                occurrences.set(name, occurrence);
                const label = counts.get(name) > 1 ? `${name} (${occurrence})` : name;
                addNode(child, group, `${id}/${index}`, [...path, label]);
            });
        };

        const rootName = sourceName(result.root);
        const rootPath = rootName ? [rootName] : result.root.meshes.length ? [fileName] : [];
        addNode(result.root, model.threeObject, 'step:0', rootPath);
        if (!meshes.length) throw new Error('STEP file contains no importable geometry');

        const highlightMaterial = new THREE.MeshPhongMaterial({
            color: 0x60b4ff, emissive: 0x103060, shininess: 35,
            side: THREE.DoubleSide, clippingPlanes: section.clippingPlanes, clipShadows: true,
        });
        model.cad = {
            meshes, bounds, section, highlightMaterial,
            dispose() {
                for (const resource of resources.values()) {
                    resource?.geometry.dispose();
                    resource?.material.dispose();
                }
                highlightMaterial.dispose();
            },
        };
        return model;
    }
}
