import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Vector3 } from 'three';
import { USDAdapter } from '../../src/adapters/USDAdapter.js';
import { PoseController } from '../../src/animation/runtime/PoseController.js';
import { inspectRobotPhysics } from '../../src/inspection/PhysicalProperties.js';
import { inspectProvenance, sha256 } from '../../src/inspection/Provenance.js';
import { InertialVisualization } from '../../src/renderer/InertialVisualization.js';
import { webcrypto } from 'node:crypto';

if (!globalThis.crypto) globalThis.crypto = webcrypto;

// A centimeter stage with two joints, a fixed tool and two meshes with the same
// leaf name. The solver fixture returns world matrices in HF's documented Y-up meters.
function stage(collisionRoot) {
    const root = new Group();
    root.scale.setScalar(0.01);
    root.updateMatrixWorld();
    const identity = new Matrix4();
    const slide = new Matrix4().makeTranslation(10, 0, 0);
    const paths = ['/hand', '/hand/base', '/hand/base/pad', '/gripper/pad'];
    const bodies = paths.map((path, i) => ({ path, world: (i < 2 ? identity : slide).toArray(),
        mass: { value: 1, source: 'authored' }, centerOfMass: [1,0,0], diagonalInertia: [1,2,3], colliders: [] }));
    const joint = (name, kind, parent, child, frame, min, max) => ({ path: '/joints/'+name, kind,
        body0: paths[parent], body1: paths[child], frame0: frame.toArray(), axis: kind === 'revolute' ? 'Z' : 'X',
        enabled: true, lower: min, upper: max, rest: 0 });
    const joints = [joint('turn','revolute',0,1,identity,-20,30), joint('slide','prismatic',1,2,slide,0,0.05),
        joint('weld','fixed',2,3,slide)];
    const geometry = new BoxGeometry(1,1,1);
    for (const path of paths.slice(2)) {
        const mesh = new Mesh(geometry, new MeshBasicMaterial());
        mesh.name = path + '/visual';
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(slide);
        root.add(mesh);
    }
    let angle = 0, travel = 0;
    const colliders = collisionRoot ? [
        { path: paths[2] + '/visual', body: paths[2] },
        { path: paths[2] + '/collision', body: paths[2] }
    ] : [];
    const result = { root, info: { upAxis: 'Y', metersPerUnit: 0.01, physics: { bodies, joints, colliders } },
        joints: joints.slice(0,2),
        setJointPositions(p) {
            if (p['/joints/turn'] !== undefined) angle = Math.max(-20,Math.min(30,p['/joints/turn']));
            if (p['/joints/slide'] !== undefined) travel = Math.max(0,Math.min(0.05,p['/joints/slide']));
        },
        getJointPositions: () => ({ '/joints/turn': angle, '/joints/slide': travel }),
        resetJointPositions() { angle = travel = 0; },
        getWorldMatrix(path) {
            const matrix = root.matrixWorld.clone();
            if (path !== paths[0]) matrix.multiply(new Matrix4().makeRotationZ(angle*Math.PI/180));
            if (paths.slice(2).includes(path)) matrix.multiply(new Matrix4().makeTranslation(10+travel*100,0,0));
            return matrix;
        },
        dispose() {}
    };
    return USDAdapter.fromStage(result, 'sample.usdc', collisionRoot);
}

test('USD poses honor and bypass solver limits independently for nested revolute and prismatic joints', () => {
    const model = stage();
    const controller = new PoseController();
    controller.setModel(model);
    const tool = model.links.get('/gripper/pad');
    const checkTip = (x, z) => {
        const position = tool.visuals[0].threeObject.getWorldPosition(new Vector3());
        assert.ok(position.distanceTo(new Vector3(x,0,z)) < 1e-8, position.toArray().join(','));
    };
    controller.setJointValue('turn', Math.PI/2, { ignoreLimits: true });
    controller.setJointValue('slide', 0.12, { ignoreLimits: true });
    checkTip(0,0.22);
    assert.equal(controller.getJointValue('turn'), Math.PI/2);
    assert.equal(controller.getJointValue('slide'), 0.12);
    model.usd.enforceLimits();
    checkTip(0.15*Math.cos(Math.PI/6),0.075);
    assert.equal(controller.getJointValue('slide'), 0.05);
    assert.ok(Math.abs(controller.getJointValue('turn')-Math.PI/6)<1e-10);
    model.usd.reset();
    checkTip(0.1,0);
    const physics = inspectRobotPhysics(model);
    assert.equal(physics.mass,4);
    assert.equal(physics.links.find(l=>l.name==='/gripper/pad').origin[0],0.01);
    assert.equal(model.joints.get('weld').readOnly,true);
});

test('a USD digest manifest is checked against the selected relative path', async () => {
    const file=Object.assign(new Blob(['test USD']),{name:'hand.usd'});
    const hash=await sha256(file);
    const manifest=Object.assign(new Blob([JSON.stringify({'assets/hand.usd':hash})]),{name:'SHA256SUMS.json'});
    const files=new Map([['demo/assets/hand.usd',file],['demo/SHA256SUMS.json',manifest]]);
    assert.equal((await inspectProvenance(file,files)).checksums[0].status,'matched');
    const changed=Object.assign(new Blob(['changed']),{name:file.name});
    files.set('demo/assets/hand.usd',changed);
    assert.equal((await inspectProvenance(changed,files)).checksums[0].status,'modified');
});

test('USD visible and hidden collider geometry is independent of visual display and follows the posed body', () => {
    const collisionRoot = new Group();
    const hidden = new Mesh(new BoxGeometry(2, 2, 2));
    hidden.name = '/hand/base/pad/collision';
    hidden.matrix.makeTranslation(12, 0, 0);
    hidden.matrixAutoUpdate = false;
    collisionRoot.add(hidden);

    const model = stage(collisionRoot);
    const link = model.links.get('/hand/base/pad');
    const [visualProxy, hiddenProxy] = link.collisions.map(collider => collider.threeObject);
    assert.equal(model.usd.missingColliders, 0);
    assert.equal(visualProxy.geometry, link.visuals[0].threeObject.geometry);
    assert.notEqual(hiddenProxy.geometry, hidden.geometry);
    assert.ok(!visualProxy.visible && !hiddenProxy.visible && link.visuals[0].threeObject.visible);
    assert.ok(visualProxy.isURDFCollider && hiddenProxy.isURDFCollider);
    model.usd.setJoint(model.joints.get('slide'), 0.04);
    assert.ok(hiddenProxy.getWorldPosition(new Vector3()).distanceTo(new Vector3(0.16, 0, 0)) < 1e-8);
    model.usd.dispose();
});

test('USD COM uses the authored body frame and inertia uses the authored principal axes', () => {
    const model = stage();
    const link = model.links.get('/hand/base/pad');
    link.inertial.origin.rpy[2] = Math.PI / 4;
    link.inertial.mass = null;
    assert.deepEqual(InertialVisualization.usdOverlays(link).com.toArray(), [0.01, 0, 0]);
    assert.equal(InertialVisualization.usdOverlays(link).inertia, null);
    link.inertial.mass = 2;
    Object.assign(link.inertial, { ixx: 0.0012, iyy: 0.0018, izz: 0.0024 });

    const overlays = new InertialVisualization({ scene: new Group() });
    overlays.showCOM = true;
    overlays.showInertia = true;
    overlays.extractInertialProperties(model);
    const marker = overlays.comMarkers.find(mesh => mesh.parent === link.threeObject);
    const box = overlays.inertiaEllipsoids.find(mesh => mesh.parent === link.threeObject);
    assert.deepEqual(marker.position.toArray(), [0.01, 0, 0]);
    assert.equal(box.rotation.z, Math.PI / 4);
    assert.equal(box.material.depthTest, false);
    overlays.clear();
});
