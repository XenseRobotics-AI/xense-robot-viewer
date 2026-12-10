import * as THREE from 'three';
import { UnifiedRobotModel, Link, Joint, VisualGeometry, CollisionGeometry } from '../models/UnifiedRobotModel.js';
import { currentPath, uniqueFiles } from '../inspection/AssetPaths.js';
import { createCollisionLayer } from './usd-collision-layer.js';

function namesByPath(records) {
    const counts = new Map();
    for (const { path } of records) {
        const name = path.split('/').pop();
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    return new Map(records.map(({ path }) => {
        const name = path.split('/').pop();
        return [path, counts.get(name) === 1 ? name : path];
    }));
}

function group(name, matrix) {
    const object = new THREE.Group();
    object.name = name;
    object.matrixAutoUpdate = false;
    object.matrix.copy(matrix);
    matrix.decompose(object.position, object.quaternion, object.scale);
    return object;
}

// USD body and joint frames are expressed in stage units. The robot model uses meters.
function metricFrame(raw, meters) {
    const matrix = new THREE.Matrix4().fromArray(raw);
    matrix.elements[12] *= meters;
    matrix.elements[13] *= meters;
    matrix.elements[14] *= meters;
    return matrix;
}

function inertial(body, meters) {
    if (!body.mass && !body.centerOfMass && !body.diagonalInertia) return null;
    const [w, x, y, z] = body.principalAxes || [1, 0, 0, 0];
    const rotation = new THREE.Euler().setFromQuaternion(new THREE.Quaternion(x, y, z, w).normalize(), 'ZYX');
    const [ixx, iyy, izz] = body.diagonalInertia || [];
    return {
        mass: body.mass?.value ?? null, origin: {
            xyz: body.centerOfMass?.map(v => v * meters) ?? [0, 0, 0],
            rpy: [rotation.x, rotation.y, rotation.z]
        },
        ixx, iyy, izz, ixy: 0, ixz: 0, iyz: 0,
        sourceValidity: {
            origin: !!body.centerOfMass?.every(Number.isFinite),
            inertia: !!body.diagonalInertia?.every(value => Number.isFinite(value) && value >= 0)
                && body.diagonalInertia.some(value => value > 0)
        }
    };
}

const meshPaths = mesh => mesh.isInstancedMesh ? mesh.userData.paths : [mesh.name];

function attachCollisions(root, stage, links, meters, remaining, meshes, ownedGeometry = null) {
    const scale = new THREE.Matrix4().makeScale(meters, meters, meters);
    for (const source of root.children) {
        if (!source.isMesh) continue;
        meshPaths(source).forEach((path, index) => {
            const collider = remaining.get(path);
            if (!collider) return;
            const link = links.get(collider.body);
            const pose = new THREE.Matrix4();
            if (source.isInstancedMesh) source.getMatrixAt(index, pose);
            else pose.copy(source.matrix);
            pose.premultiply(scale);
            if (link) pose.premultiply(link.rest.clone().invert());

            let geometry = source.geometry;
            if (ownedGeometry) {
                if (!ownedGeometry.has(geometry)) ownedGeometry.set(geometry, geometry.clone());
                geometry = ownedGeometry.get(geometry);
            }
            const mesh = new THREE.Mesh(geometry);
            mesh.name = path;
            mesh.matrix.copy(pose);
            mesh.matrixAutoUpdate = false;
            mesh.isURDFCollider = true;
            mesh.visible = false;
            (link?.threeObject || stage).add(mesh);
            meshes.push(mesh);
            if (link) {
                const collision = new CollisionGeometry();
                collision.name = path;
                collision.threeObject = mesh;
                link.collisions.push(collision);
            }
            remaining.delete(path);
        });
    }
}

function bodyForPath(path, links) {
    for (let key = path; key; key = key.slice(0, key.lastIndexOf('/'))) {
        if (links.has(key)) return links.get(key);
        if (key.lastIndexOf('/') <= 0) break;
    }
    return null;
}

// Each body owns its visible meshes for picking, highlighting and isolation. Instances
// in the same body stay batched. Geometry/material data are shared with the HF result.
function attachVisuals(result, stage, links, meters, batches) {
    const scale = new THREE.Matrix4().makeScale(meters, meters, meters);
    const retained = new Set();
    for (const source of result.root.children) {
        if (!source.isMesh) continue;
        const geometry = source.geometry;
        if (!retained.has(geometry)) {
            // Three.Mesh.raycast reads these attributes after the first GPU upload.
            for (const key of ['position', 'normal', 'uv', 'uv1']) {
                geometry.getAttribute(key)?.onUpload(() => {});
            }
            retained.add(geometry);
        }
        const paths = meshPaths(source);
        const byBody = new Map();
        paths.forEach((path, index) => {
            const link = bodyForPath(path, links);
            if (!byBody.has(link)) byBody.set(link, []);
            byBody.get(link).push(index);
        });
        for (const [link, indices] of byBody) {
            const local = link ? link.rest.clone().invert().multiply(scale) : scale;
            const mesh = indices.length === 1 ? new THREE.Mesh(geometry, source.material)
                : new THREE.InstancedMesh(geometry, source.material, indices.length);
            mesh.name = paths[indices[0]];
            mesh.matrixAutoUpdate = false;
            if (mesh.isInstancedMesh) {
                mesh.userData.paths = indices.map(i => paths[i]);
                batches.push(mesh);
            }
            indices.forEach((index, i) => {
                const matrix = source.isInstancedMesh ? new THREE.Matrix4() : source.matrix.clone();
                if (source.isInstancedMesh) source.getMatrixAt(index, matrix);
                matrix.premultiply(local);
                if (mesh.isInstancedMesh) mesh.setMatrixAt(i, matrix);
                else mesh.matrix.copy(matrix);
            });
            (link?.threeObject || stage).add(mesh);
            if (link) {
                const visual = new VisualGeometry();
                visual.name = mesh.name;
                visual.threeObject = mesh;
                link.visuals.push(visual);
            }
        }
    }
}

export class USDAdapter {
    static async parse(content, fileMap, file, options = {}) {
        const { loadUsd } = await import('@huggingface/usd-web-viewer');
        const files = new Map(uniqueFiles(fileMap).map(entry => [entry.path, entry.file]));
        const path = currentPath(file, fileMap);
        files.set(path, file);
        const result = await loadUsd(path, { files, signal: options.signal });
        let collisionStage;
        try {
            await result.complete;
            const visiblePaths = new Set(result.root.children.filter(child => child.isMesh).flatMap(meshPaths));
            const hidden = result.info.physics.colliders.filter(collider => !collider.visual && !visiblePaths.has(collider.path));
            if (hidden.length) {
                try {
                    const layer = createCollisionLayer(path, files, hidden.map(collider => collider.path));
                    files.set(layer.path, layer.file);
                    collisionStage = await loadUsd(layer.path, { files, signal: options.signal, textures: 'none' });
                    await collisionStage.complete;
                } catch (error) {
                    collisionStage?.dispose();
                    collisionStage = null;
                    if (options.signal?.aborted) throw error;
                    console.warn('Could not load hidden USD collision geometry:', error);
                }
            }
            return this.fromStage(result, file.name, collisionStage?.root);
        } catch (error) {
            result.dispose();
            throw error;
        } finally {
            collisionStage?.dispose();
        }
    }

    static fromStage(result, filename, collisionRoot) {
        const { info } = result;
        const { bodies, joints } = info.physics;
        const meters = info.metersPerUnit || 1;
        const model = new UnifiedRobotModel();
        model.name = filename.replace(/\.usd[acz]?$/i, '');
        model.threeObject = new THREE.Group();
        const stage = new THREE.Group();
        // SceneManager presents robot models in Z-up metric coordinates.
        if (info.upAxis.toUpperCase() !== 'Z') stage.rotation.x = Math.PI / 2;
        model.threeObject.add(stage);

        const links = new Map();
        const bodyNames = namesByPath(bodies);
        for (const body of bodies) {
            const link = new Link(bodyNames.get(body.path));
            link.userData.usdBody = body;
            link.rest = metricFrame(body.world, meters);
            link.threeObject = group(link.name, link.rest);
            // Scene interaction uses the same group markers as the MJCF adapter.
            link.threeObject.isURDFLink = true;
            link.inertial = inertial(body, meters);
            stage.add(link.threeObject);
            links.set(body.path, link);
            model.addLink(link);
        }
        const jointNames = namesByPath(joints);
        const movable = new Set(result.joints.map(j => j.path));
        const edges = [];
        const followers = new Map();
        for (const source of joints) {
            const child = links.get(source.body1);
            const parent = links.get(source.body0);
            const joint = new Joint(jointNames.get(source.path), source.kind);
            joint.usdPath = source.path;
            if (source.mimic) {
                const reference = source.mimic.reference;
                if (!followers.has(reference)) followers.set(reference, []);
                followers.get(reference).push(source);
            }
            joint.readOnly = !movable.has(source.path) || !!source.mimic;
            joint.child = child?.name ?? null;
            joint.parent = parent?.name ?? null;
            joint.axis.xyz = ['X','Y','Z'].map(axis => Number(axis === source.axis));
            const factor = source.kind === 'revolute' ? Math.PI / 180 : 1;
            joint.currentValue = (source.rest || 0) * factor;
            joint.restValue = joint.currentValue;
            joint.limits = {
                lower: source.lower == null ? undefined : source.lower * factor,
                upper: source.upper == null ? undefined : source.upper * factor
            };
            model.addJoint(joint);
            // A Three.js tree can contain one incoming edge per body. Other stage
            // constraints stay available in the metadata and cannot create a cycle.
            joint.treeEdge = false;
            if (!child || !source.enabled || child.incoming) continue;
            let ancestor = parent;
            while (ancestor && ancestor !== child) ancestor = ancestor.incoming?.parent;
            if (ancestor) continue;
            const frame = metricFrame(source.frame0, meters);
            const local = parent ? parent.rest.clone().invert().multiply(frame) : frame.clone();
            joint.threeObject = group(joint.name, local);
            joint.threeObject.isURDFJoint = true;
            (parent?.threeObject || stage).add(joint.threeObject);
            const childLocal = frame.clone().invert().multiply(child.rest);
            child.threeObject.matrix.copy(childLocal);
            childLocal.decompose(child.threeObject.position, child.threeObject.quaternion, child.threeObject.scale);
            joint.threeObject.add(child.threeObject);
            child.incoming = { parent, joint, inverseChildLocal: childLocal.invert() };
            edges.push(child);
            joint.treeEdge = true;
        }
        const roots = [...links.values()].filter(link => !link.incoming?.parent);
        model.rootLink = roots[0]?.name ?? null;
        const batches = [];
        attachVisuals(result, stage, links, meters, batches);
        const ownedGeometry = new Map();
        const colliders = info.physics.colliders || [];
        const remaining = new Map(colliders.map(collider => [collider.path, collider]));
        const collisionMeshes = [];
        attachCollisions(result.root, stage, links, meters, remaining, collisionMeshes);
        if (collisionRoot) attachCollisions(collisionRoot, stage, links, meters, remaining, collisionMeshes, ownedGeometry);

        // The HF pose solver owns the motion. Express its posed body matrices in
        // our link/joint hierarchy so viewport handles and physical overlays follow.
        // HF clamps to the authored limits. Store only requested positions which
        // differ from its solver, in its public units (degrees or meters).
        const overrides = new Map();
        const sync = (positions = result.getJointPositions()) => {
            const inverse = result.root.matrixWorld.clone().invert();
            for (const [path, link] of links) {
                const world = result.getWorldMatrix(path);
                link.pose = world ? metricFrame(world.premultiply(inverse).elements, meters) : link.rest;
            }
            for (const child of edges) {
                const { parent, joint, inverseChildLocal } = child.incoming;
                const m = joint.threeObject.matrix.copy(child.pose);
                if (parent) m.premultiply(parent.pose.clone().invert());
                m.multiply(inverseChildLocal);
                if (overrides.has(joint.usdPath)) {
                    const extra = overrides.get(joint.usdPath) - positions[joint.usdPath];
                    const axis = new THREE.Vector3(...joint.axis.xyz);
                    const motion = new THREE.Matrix4();
                    if (joint.type === 'revolute') motion.makeRotationAxis(axis, THREE.MathUtils.degToRad(extra));
                    else motion.makeTranslation(axis.multiplyScalar(extra));
                    m.multiply(motion);
                }
                m.decompose(joint.threeObject.position, joint.threeObject.quaternion, joint.threeObject.scale);
                joint.threeObject.matrixWorldNeedsUpdate = true;
            }
            for (const joint of model.joints.values()) {
                if (Object.hasOwn(positions, joint.usdPath)) {
                    joint.currentValue = (overrides.get(joint.usdPath) ?? positions[joint.usdPath]) * (joint.type === 'revolute' ? Math.PI / 180 : 1);
                }
            }
            model.threeObject.updateWorldMatrix(true, true);
        };
        result.root.updateWorldMatrix(true, false);
        function recordRequested(path, value, positions, ignoreLimits, visited = new Set()) {
            if (visited.has(path)) return;
            visited.add(path);
            if (ignoreLimits && value !== positions[path]) overrides.set(path, value);
            else overrides.delete(path);
            for (const follower of followers.get(path) || []) {
                if (!Object.hasOwn(positions, follower.path)) continue;
                const { gearing, offset } = follower.mimic;
                recordRequested(follower.path, -(gearing * value + offset), positions, ignoreLimits, visited);
            }
        }
        model.usd = {
            info, roots: roots.map(link => link.name),
            missingColliders: remaining.size,
            setJoint(joint, value, ignoreLimits = false) {
                if (!joint.readOnly) {
                    const requested = joint.type === 'revolute' ? THREE.MathUtils.radToDeg(value) : value;
                    result.setJointPositions({ [joint.usdPath]: requested });
                    const positions = result.getJointPositions();
                    recordRequested(joint.usdPath, requested, positions, ignoreLimits);
                    sync(positions);
                }
                return joint.currentValue;
            },
            enforceLimits() {
                const restored = [...model.joints.values()].filter(j => overrides.has(j.usdPath));
                if (restored.length) {
                    overrides.clear();
                    sync();
                }
                return restored;
            },
            reset() {
                overrides.clear();
                result.resetJointPositions();
                sync();
            },
            dispose() {
                for (const batch of batches) batch.dispose();
                for (const mesh of collisionMeshes) {
                    mesh.material.dispose();
                    mesh.userData.originalMaterial?.dispose();
                }
                for (const geometry of ownedGeometry.values()) geometry.dispose();
                result.dispose();
            }
        };
        return model;
    }
}
