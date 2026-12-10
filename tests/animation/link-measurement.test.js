import assert from 'node:assert/strict';
import test from 'node:test';
import { Euler, Object3D, PerspectiveCamera, Ray, Vector3 } from 'three';
import { CoordinateAxesManager } from '../../src/renderer/CoordinateAxesManager.js';
import { measureLinkPose } from '../../src/utils/rigid-transform.js';

function assertVector(actual, expected) {
    actual.forEach((value, index) => {
        assert.ok(Math.abs(value - expected[index]) < 1e-9, `${actual} differs from ${expected}`);
    });
}

test('link measurement uses the reference frame and fixed-axis RPY', () => {
    const world = new Object3D();
    const reference = new Object3D();
    const target = new Object3D();
    world.add(reference, target);
    reference.position.set(1, 0.5, -1);
    reference.rotation.z = Math.PI / 2;
    const xyz = [-0.05, 0.02, 0.3];
    const rpy = [0.2, -0.35, 0.7];
    const targetPoint = new Vector3(...xyz).applyQuaternion(reference.quaternion);
    target.position.copy(reference.position).add(targetPoint);
    target.quaternion.setFromEuler(new Euler(...rpy, 'ZYX')).premultiply(reference.quaternion);

    for (const angle of [0, -Math.PI / 2]) {
        world.rotation.x = angle;
        world.position.set(-2, 1, 3);
        const pose = measureLinkPose(reference, target);
        assertVector(pose.xyz, xyz);
        assertVector(pose.rpy, rpy);
    }
});

test('link measurement updates after motion and inverts the transform when reversed', () => {
    const reference = new Object3D();
    const pivot = new Object3D();
    const target = new Object3D();
    reference.add(pivot);
    pivot.add(target);
    target.position.x = 0.2;
    assertVector(measureLinkPose(reference, target).xyz, [0.2, 0, 0]);

    pivot.rotation.z = Math.PI / 2;
    const pose = measureLinkPose(reference, target);
    assertVector(pose.xyz, [0, 0.2, 0]);
    assertVector(pose.rpy, [0, 0, Math.PI / 2]);
    const reversed = measureLinkPose(target, reference);
    assertVector(reversed.xyz, [-0.2, 0, 0]);
    assertVector(reversed.rpy, [0, 0, -Math.PI / 2]);
});

test('link measurement rejects scaled or mirrored link frames', () => {
    const reference = new Object3D();
    const target = new Object3D();
    reference.add(target);
    target.scale.x = -1;
    assert.equal(measureLinkPose(reference, target), null);
    target.scale.x = 1;
    reference.scale.setScalar(2);
    assert.equal(measureLinkPose(reference, target), null);
});

test('visible X and Y axes pick their link frames and respect isolation', () => {
    const camera = new PerspectiveCamera();
    const isolationManager = { link: null };
    const manager = new CoordinateAxesManager({ camera, isolationManager, redraw() {} });
    const reference = new Object3D();
    const target = new Object3D();
    target.position.x = 1;
    const referenceAxes = manager.createLinkAxes({ threeObject: reference }, 'reference');
    manager.createLinkAxes({ threeObject: target }, 'target');
    const pick = (x, y) => manager.pickLinkAxis(new Ray(new Vector3(x, y, 2), new Vector3(0, 0, -1)), 900);

    assert.equal(pick(0.06, 0), undefined);
    manager.setLinkAxesPicking(true);
    reference.updateMatrixWorld(true);
    target.updateMatrixWorld(true);
    assert.equal(pick(0.06, 0), 'reference');
    assert.equal(pick(0.06, 0.006), 'reference');
    assert.equal(pick(1, 0.06), 'target');
    isolationManager.link = { name: 'reference' };
    assert.equal(pick(1, 0.06), undefined);
    isolationManager.link = null;
    target.visible = false;
    assert.equal(pick(1, 0.06), undefined);

    manager.setLinkAxesPicking(false);
    assert.equal(referenceAxes.visible, false);
    manager.showAllAxes();
    manager.setLinkAxesPicking(true);
    manager.setLinkAxesPicking(false);
    assert.equal(referenceAxes.visible, true);
    assert.equal(referenceAxes.children[0].material.depthTest, true);
});
