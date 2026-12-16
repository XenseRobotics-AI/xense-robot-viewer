import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PartIsolationManager } from '../../src/renderer/PartIsolationManager.js';
import { HighlightManager } from '../../src/renderer/HighlightManager.js';
import { SceneManager } from '../../src/renderer/SceneManager.js';
import { CoordinateAxesManager } from '../../src/renderer/CoordinateAxesManager.js';
import { InertialVisualization } from '../../src/renderer/InertialVisualization.js';
import { HealthHighlights } from '../../src/renderer/HealthHighlights.js';
import { VisualizationManager } from '../../src/renderer/VisualizationManager.js';
import { inspectModel } from '../../src/inspection/ModelChecks.js';

test('auto-fit keeps a small camera housing in the frustum and restores depth precision for large models', () => {
    const camera = new THREE.PerspectiveCamera(75, 1.6, 0.1, 1000);
    const center = new THREE.Vector3();
    const manager = {
        camera, controls: { target: center.clone(), update() { camera.lookAt(this.target); } },
        currentModel: { joints: new Map([['mount', {}]]) }, redraw() {}
    };
    const size = new THREE.Vector3(0.023, 0.042, 0.042);
    const bounds = new THREE.Box3().setFromCenterAndSize(center, size);
    SceneManager.prototype.fitCameraToModel.call(manager, bounds, center, size);
    camera.updateMatrixWorld();
    for (const x of [bounds.min.x, bounds.max.x]) {
        for (const y of [bounds.min.y, bounds.max.y]) {
            for (const z of [bounds.min.z, bounds.max.z]) {
                const depth = new THREE.Vector3(x, y, z).project(camera).z;
                assert.ok(depth > -1 && depth < 1, 'housing corner outside the depth range');
            }
        }
    }
    size.set(3, 2, 1);
    SceneManager.prototype.fitCameraToModel.call(manager, bounds.setFromCenterAndSize(center, size), center, size);
    assert.equal(camera.near, 0.1);
});

function fixture() {
    const root = new THREE.Group();
    const model = { threeObject: root, links: new Map(), joints: new Map() };
    const links = ['base', 'arm', 'fixedTool'].map(name => {
        const threeObject = new THREE.Group();
        threeObject.name = name;
        threeObject.isURDFLink = true;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshBasicMaterial());
        threeObject.add(mesh);
        const link = { name, threeObject, mesh, inertial: { mass: 1 } };
        model.links.set(name, link);
        return link;
    });
    root.add(links[0].threeObject);
    for (let index = 1; index < links.length; index++) {
        const joint = new THREE.Group();
        joint.name = `joint${index}`;
        joint.isURDFJoint = true;
        joint.position.x = 0.5;
        links[index - 1].threeObject.add(joint);
        joint.add(links[index].threeObject);
        model.joints.set(joint.name, { name: joint.name, child: links[index].name, type: index === 1 ? 'revolute' : 'fixed', threeObject: joint });
    }
    root.updateMatrixWorld(true);
    const events = [];
    const manager = Object.assign(Object.create(SceneManager.prototype), {
        scene: new THREE.Scene(), currentModel: model, helperDisplayScale: 0.5,
        redraw() {}, emit(...args) { events.push(args); },
    });
    manager.scene.add(root);
    manager.highlightManager = new HighlightManager(manager);
    // Avoid DOM dependencies while exercising the actual highlight state and materials.
    manager.highlightManager.showHoverInfo = () => {};
    manager.highlightManager.hideHoverInfo = () => {};
    manager.axesManager = new CoordinateAxesManager(manager);
    manager.inertialVisualization = new InertialVisualization(manager);
    manager.isolationManager = new PartIsolationManager(manager);
    return { manager, model, links, events };
}

test('isolating a nested link hides parents and fixed children while retaining its world pose', () => {
    const { manager, links } = fixture();
    const [base, arm, tool] = links;
    const before = arm.mesh.getWorldPosition(new THREE.Vector3());
    manager.isolationManager.enter(arm);
    assert.equal(base.mesh.layers.mask, 0);
    assert.equal(tool.mesh.layers.mask, 0);
    assert.equal(arm.mesh.layers.mask, 1);
    assert.equal(base.threeObject.visible, true);
    assert.deepEqual(arm.mesh.getWorldPosition(new THREE.Vector3()), before);
    const raycaster = new THREE.Raycaster(new THREE.Vector3(0, 0, 2), new THREE.Vector3(0, 0, -1));
    raycaster.layers.enableAll();
    assert.equal(raycaster.intersectObject(base.mesh).length, 0);
    assert.equal(manager.isolationManager.isSelectable(tool.mesh), false);
});

test('hover, unhover, and clear requests cannot change the isolated selection', () => {
    const { manager, links, events } = fixture();
    manager.isolationManager.enter(links[1]);
    manager.highlightManager.highlightLink(links[0], manager.currentModel);
    manager.highlightManager.unhighlightLink(links[1], manager.currentModel);
    manager.highlightManager.clearHighlight();
    assert.equal(manager.highlightManager.currentHighlightedLink.name, 'arm');
    assert.equal(events.filter(([name]) => name === 'linkSelected').length, 1);
    manager.isolationManager.exit();
    manager.highlightManager.highlightLink(links[0], manager.currentModel);
    assert.equal(manager.highlightManager.currentHighlightedLink.name, 'base');
});

test('isolation releases the hover tint and preserves visual materials, transparency and enabled helpers', () => {
    const { manager, model, links } = fixture();
    const arm = links[1];
    const shell = new THREE.MeshPhongMaterial({ color: 0x374858, map: new THREE.Texture() });
    const label = new THREE.MeshPhongMaterial({ color: 0xaabbcc, transparent: true, opacity: 0.8 });
    const surfaces = arm.mesh.material = [shell, label];
    manager.visualizationManager = new VisualizationManager(manager);
    manager.visualizationManager.visualMeshes = [arm.mesh];
    const axes = manager.axesManager.createLinkAxes(arm, arm.name);
    manager.axesManager.showAllAxes();
    const position = new THREE.Vector3(0.04, 0, 0);
    const inertia = manager.inertialVisualization;
    inertia.createCOMMarker(model, arm, position);
    inertia.toggleCenterOfMass(true, model);
    inertia.createInertiaEllipsoid(model, arm, position, { mass: 1, ixx: 0.01, iyy: 0.01, izz: 0.01, ixy: 0, ixz: 0, iyz: 0 });
    const box = inertia.inertiaEllipsoids[0];
    const marker = inertia.comMarkers[0];
    const helpers = [...axes.children, ...marker.children, box];
    const materials = helpers.map(mesh => mesh.material);

    manager.highlightManager.highlightLink(arm, model);
    assert.equal(arm.mesh.material, manager.highlightManager.highlightMaterial);
    manager.updateVisualTransparency();
    manager.isolationManager.enter(arm);
    manager.highlightManager.highlightLink(arm, model);
    assert.equal(arm.mesh.material, surfaces);
    assert.equal(shell.opacity, 0.5);
    assert.equal(label.opacity, 0.5);
    assert.equal(axes.visible, true);
    assert.equal(marker.visible, true);
    assert.equal(box.visible, false);
    helpers.forEach((mesh, i) => {
        assert.equal(mesh.material, materials[i]);
        assert.equal(mesh.layers.mask, 1);
    });

    manager.axesManager.hideAllAxes();
    inertia.toggleCenterOfMass(false, model);
    inertia.toggleInertia(true, model);
    manager.updateVisualTransparency();
    manager.isolationManager.exit();
    assert.equal(arm.mesh.material, surfaces);
    assert.equal(shell.opacity, 1);
    assert.equal(label.opacity, 0.8);
    assert.equal(axes.visible, false);
    assert.equal(marker.visible, false);
    assert.equal(box.visible, true);
});

test('exit restores original layers and retains display toggles made during isolation', () => {
    const { manager, links } = fixture();
    links[0].mesh.layers.set(3);
    links[2].mesh.visible = false;
    manager.isolationManager.enter(links[1]);
    const added = new THREE.Mesh(new THREE.SphereGeometry(0.02), new THREE.MeshBasicMaterial());
    links[0].threeObject.add(added);
    manager.isolationManager.apply();
    assert.equal(added.layers.mask, 0);
    links[1].mesh.visible = false;
    manager.isolationManager.exit();
    assert.equal(links[0].mesh.layers.mask, 8);
    assert.equal(added.layers.mask, 1);
    assert.equal(links[1].mesh.visible, false);
    assert.equal(links[2].mesh.visible, false);
    assert.equal(manager.isolationManager.savedLayers.size, 0);
});

test('isolated joint helper belongs to its child link', () => {
    const { manager, model, links } = fixture();
    const axis = manager.axesManager.createJointAxis(model.joints.get('joint1'), 'joint1');
    manager.axesManager.showAllJointAxes();
    manager.isolationManager.enter(links[1]);
    axis.traverse(object => { if (object.isMesh) assert.equal(object.layers.mask, 1); });
    manager.isolationManager.enter(links[0]);
    axis.traverse(object => { if (object.isMesh) assert.equal(object.layers.mask, 0); });
});

test('physics inspection highlights only the selected frame even for coincident links and hover', () => {
    const { manager, model, links } = fixture();
    const [, arm, tool] = links;
    tool.threeObject.parent.position.set(0, 0, 0);
    tool.mesh.removeFromParent();
    const axes = manager.axesManager;
    const armAxes = axes.createLinkAxes(arm, arm.name);
    const toolAxes = axes.createLinkAxes(tool, tool.name);
    const materials = toolAxes.children.map(axis => axis.material);
    const originalColors = materials.map(material => material.color.getHex());

    axes.setInspectedLink(tool.name);
    assert.equal(axes.showAxesEnabled, false);
    assert.equal(armAxes.visible, false);
    assert.equal(toolAxes.visible, true);
    manager.highlightManager.highlightLink(tool, model);
    assert.equal(new Set(toolAxes.children.map(axis => axis.material.color.getHex())).size, 3);
    axes.showAllAxes();
    assert.equal(armAxes.visible, true);
    for (const [index, axis] of toolAxes.children.entries()) {
        const other = armAxes.children[index];
        assert.equal(axis.material, materials[index]);
        assert.equal(axis.material.depthTest, false);
        assert.equal(axis.material.depthWrite, false);
        assert.equal(axis.material.opacity, 1);
        assert.ok(other.material.opacity < 0.3);
        assert.ok(axis.renderOrder > other.renderOrder);
        assert.ok(axis.scale.x > other.scale.x);
        assert.equal(axis.scale.y, 1);
    }
    axes.setInspectedLink(arm.name);
    manager.highlightManager.clearHighlight();
    assert.ok(materials.every(material => material.opacity < 0.3));
    assert.equal(armAxes.children[0].material.opacity, 1);
    axes.setInspectedLink(null);
    assert.equal(toolAxes.visible, true);
    assert.deepEqual(materials.map(material => material.color.getHex()), originalColors);
    assert.ok(materials.every(material => material.opacity === 1 && !material.transparent &&
        material.depthWrite && material.depthTest && material.emissive.getHex() === 0));
});

test('measurement temporarily restores all USD frames and inspection respects the latest axes toggle', () => {
    const { manager, model, links } = fixture();
    model.usd = {};
    const axes = manager.axesManager;
    const [base, arm] = links.map(link => axes.createLinkAxes(link, link.name));
    axes.showAllAxes();
    const normalOrder = base.children[0].renderOrder;
    axes.setInspectedLink('arm');
    assert.ok(arm.children[0].renderOrder > normalOrder);
    assert.ok(base.children[0].material.opacity < 1);
    axes.setLinkAxesPicking(true);
    axes.hideAllAxes();
    assert.ok(base.visible && arm.visible);
    assert.equal(base.children[0].material.opacity, 1);
    assert.equal(base.children[0].scale.x, arm.children[0].scale.x);
    assert.ok(arm.children[0].renderOrder > base.children[0].renderOrder);
    axes.setLinkAxesPicking(false);
    assert.ok(!base.visible && arm.visible);
    axes.setInspectedLink('');
    assert.equal(arm.visible, false);
    assert.equal(arm.children[0].renderOrder, normalOrder);
    assert.equal(arm.children[0].material.depthTest, false);
    axes.setInspectedLink('arm');
    axes.clearAllLinkAxes();
    assert.equal(axes.createLinkAxes(links[1], 'arm').visible, false);
});

test('helper scaling defaults to half size, scales thickness, and preserves anchors and robot geometry', () => {
    const { manager, model, links } = fixture();
    const arm = links[1];
    const axis = manager.axesManager.createLinkAxes(arm, arm.name);
    const jointAxis = manager.axesManager.createJointAxis(model.joints.get('joint1'), 'joint1');
    const position = new THREE.Vector3(0.1, 0.05, 0.02);
    manager.inertialVisualization.createCOMMarker(model, arm, position);
    const com = manager.inertialVisualization.comMarkers[0];
    assert.equal(axis.scale.x, 0.5);
    assert.equal(jointAxis.scale.x, 0.5);
    assert.equal(com.scale.x, 0.5);
    const bounds = object => new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3());
    const halfSize = bounds(axis);
    const robotSize = bounds(arm.mesh);
    manager.setHelperDisplayScale(1);
    assert.ok(bounds(axis).distanceTo(halfSize.clone().multiplyScalar(2)) < 1e-8);
    assert.equal(jointAxis.scale.x, 1); // Detached helpers update too.
    assert.deepEqual(bounds(arm.mesh), robotSize);
    assert.deepEqual(com.position, position);
    manager.setHelperDisplayScale(0);
    assert.equal(axis.scale.x, 0.1);
    assert.equal(com.scale.x, 0.1);
    manager.setHelperDisplayScale(2);
    assert.equal(axis.scale.x, 1);
    const laterAxis = manager.axesManager.createLinkAxes(links[2], links[2].name);
    assert.equal(laterAxis.scale.x, 1);
});


test('fixed platform hover reports its actual base and retains the selected part name', () => {
    const { manager, model, links } = fixture();
    model.joints.get('joint1').type = 'fixed';
    const elements = new Map();
    const previousDocument = globalThis.document;
    globalThis.document = { getElementById(id) {
        if (!elements.has(id)) elements.set(id, { textContent: '', innerHTML: '', style: {}, classList: { add() {}, remove() {} } });
        return elements.get(id);
    } };
    try {
        HighlightManager.prototype.showHoverInfo.call(manager.highlightManager, links[1], model);
        assert.equal(elements.get('hover-link-name').textContent, 'Link: base');
        assert.match(elements.get('hover-joint-name').textContent, /None \(Base Link\)/);
        assert.match(elements.get('hover-joint-name').textContent, /Part: arm/);
        assert.equal(manager.highlightManager.getStaticBaseLink(links[2], model).name, 'base');
        manager.isolationManager.link = links[1];
        HighlightManager.prototype.showHoverInfo.call(manager.highlightManager, links[1], model);
        assert.equal(elements.get('hover-link-name').textContent, 'Link: arm');
    } finally { globalThis.document = previousDocument; }
});

test('a movable ancestor prevents a tool from being relabelled as the platform base', () => {
    const { manager, model, links } = fixture();
    assert.equal(manager.highlightManager.getStaticBaseLink(links[1], model), null);
    assert.equal(manager.highlightManager.getStaticBaseLink(links[2], model), null);
    assert.equal(manager.highlightManager.getStaticBaseLink(links[0], model).name, 'base');
});

test('collision comparison retains the solid visual and isolated link, restoring ordinary collision state after each draw', () => {
    const { manager, model, links } = fixture();
    const colliders = links.map(link => {
        const group = new THREE.Group();
        group.isURDFCollider = true;
        group.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1)));
        link.threeObject.add(group);
        return group;
    });
    manager.visualizationManager = new VisualizationManager(manager);
    manager.visualizationManager.extractVisualAndCollision(model);
    manager.healthHighlights = new HealthHighlights();
    manager.collisionComparisonMaterial = new THREE.MeshBasicMaterial({ wireframe: true });
    const collision = colliders[1].children[0];
    assert.equal(collision.material.opacity, 0.35);
    assert.equal(colliders[1].visible, false);
    manager.isolationManager.enter(links[1]);
    const ordinary = collision.material;
    const visual = links[1].mesh.material;
    manager.renderer = { render() {
        assert.equal(colliders[1].visible, true);
        assert.equal(colliders[0].children[0].layers.mask, 0);
        assert.equal(collision.layers.mask, 1);
        assert.equal(collision.material, manager.collisionComparisonMaterial);
        assert.equal(links[1].mesh.material, visual);
        assert.equal(links[1].mesh.visible, true);
    } };

    manager.setCollisionComparison(true);
    manager.render();
    assert.equal(colliders[1].visible, false);
    assert.equal(collision.material, ordinary);
    assert.throws(() => manager.renderCollisionComparison(() => { throw new Error('draw failed'); }), /draw failed/);
    assert.equal(colliders[1].visible, false);
    assert.equal(collision.material, ordinary);
    manager.visualizationManager.toggleCollision(true);
    manager.render();
    manager.setCollisionComparison(false);
    assert.equal(colliders[1].visible, true);
    assert.equal(collision.visible, true);
    assert.equal(collision.material, ordinary);
    assert.equal(collision.renderOrder, 0);
});

function reportRobot() {
    const { manager, model, links } = fixture();
    const link = links[1];
    const visual = new THREE.Group();
    visual.isURDFVisual = true;
    visual.urdfNode = { querySelector: () => ({ getAttribute: () => 'housing.stl' }) };
    link.threeObject.add(visual);
    visual.add(link.mesh);
    link.inertial = {
        mass: 1, origin: { xyz: [0.24, 0, 0], rpy: [0, 0, Math.PI / 3] },
        ixx: 1, iyy: 1, izz: 4, ixy: 2, ixz: 0, iyz: 0,
        sourceValidity: { explicitCOM: true }
    };
    manager.isolationManager.enter(link);
    return { manager, model, link };
}

test('health evidence uses report bounds and the declared COM, follows pose, and disposes temporary objects', () => {
    const { manager, model, link } = reportRobot();
    const report = inspectModel(model);
    const serialized = JSON.stringify(report);
    manager.showHealthEvidence(link, report.issues.find(issue => issue.code === 'comOutsideBounds'), report);
    const group = manager.healthEvidence;
    const envelope = group.getObjectByName('health-envelope');
    const marker = group.getObjectByName('health-declared-com');
    assert.deepEqual([envelope.box.min.toArray(), envelope.box.max.toArray()], report.measurements[0].boundsM);
    assert.deepEqual(marker.position.toArray(), link.inertial.origin.xyz);
    const before = marker.getWorldPosition(new THREE.Vector3());
    link.threeObject.parent.rotation.z = Math.PI / 2;
    const after = marker.getWorldPosition(new THREE.Vector3());
    assert.ok(before.distanceTo(after) > 0.2);
    assert.deepEqual(new THREE.Raycaster().intersectObject(group, true), []);
    assert.equal(JSON.stringify(report), serialized);

    manager.isolationManager.apply();
    assert.ok(manager.isolationManager.savedLayers.has(marker));
    let disposals = 0;
    group.children.forEach(child => child.geometry.addEventListener('dispose', () => disposals++));
    link.inertial.sourceValidity.explicitCOM = false;
    const implicitReport = inspectModel(model);
    manager.showHealthEvidence(link, implicitReport.issues.find(issue => issue.code === 'comOutsideBounds'), implicitReport);
    assert.deepEqual(manager.healthEvidence.children.map(object => object.name), ['health-envelope']);
    manager.showHealthEvidence(link, implicitReport.issues.find(issue => issue.code === 'implicitCOM'), implicitReport);
    assert.equal(manager.healthEvidence, null);
    assert.equal(group.parent, null);
    assert.equal(disposals, 2);
    assert.equal(manager.isolationManager.savedLayers.has(marker), false);
});

test('health inertia evidence draws the failing principal axis in the declared inertial frame', () => {
    const { manager, model, link } = reportRobot();
    const report = inspectModel(model);
    const issue = report.issues.find(item => item.code === 'negativeInertia');
    manager.showHealthEvidence(link, issue, report);
    const axes = manager.healthEvidence.getObjectByName('health-inertia-axes');
    const points = axes.geometry.getAttribute('position');
    assert.equal(points.count, 2);
    const first = new THREE.Vector3().fromBufferAttribute(points, 0);
    const last = new THREE.Vector3().fromBufferAttribute(points, 1);
    const center = new THREE.Vector3(...link.inertial.origin.xyz);
    assert.ok(first.clone().lerp(last, 0.5).distanceTo(center) < 1e-7);
    const expected = new THREE.Vector3(1, -1, 0).normalize().applyAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 3);
    assert.ok(Math.abs(last.sub(first).normalize().dot(expected)) > 1 - 1e-7);
});
