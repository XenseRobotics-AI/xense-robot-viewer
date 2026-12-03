import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import createOcct from 'occt-import-js';
import * as THREE from 'three';
import { StepAdapter } from '../../src/adapters/StepAdapter.js';
import { FileHandler } from '../../src/controllers/FileHandler.js';
import { ModelLoaderFactory } from '../../src/loaders/ModelLoaderFactory.js';
import { HighlightManager } from '../../src/renderer/HighlightManager.js';
import { PartIsolationManager } from '../../src/renderer/PartIsolationManager.js';
import { pickCadPart } from '../../src/ui/CadControls.js';

const require = createRequire(import.meta.url);
const fixtureDir = new URL('../test/testfiles/', pathToFileURL(require.resolve('occt-import-js')));
let engine;

async function importFixture(path) {
    engine ??= createOcct();
    const [occt, bytes] = await Promise.all([engine, readFile(new URL(path, fixtureDir))]);
    return StepAdapter.fromResult(occt.ReadStepFile(bytes, { linearUnit: 'meter' }), path.split('/').pop());
}

test('STEP discovery reads no CAD bytes and keeps a robot first in mixed workspaces', async () => {
    const handler = new FileHandler();
    const step = { name: 'a.STEP', webkitRelativePath: 'models/a.STEP' };
    const stp = { name: 'b.StP', webkitRelativePath: 'models/b.StP' };
    const urdf = { name: 'z.urdf', webkitRelativePath: 'models/z.urdf' };
    const entries = await handler.findAllLoadableFiles([step, stp, urdf]);
    assert.deepEqual(entries.map(({ type, category }) => [type, category]), [
        ['step', 'model'], ['step', 'model'], ['urdf', 'model'],
    ]);
    assert.equal(handler.selectInitialModel(entries).file, urdf);
    assert.equal(handler.selectInitialModel(entries.slice(0, 2)).file, step);
    handler.preferredModelPath = 'b.StP';
    assert.equal(handler.selectInitialModel(entries).file, stp);
    assert.equal(ModelLoaderFactory.detectFileType(step.name), 'step');
    assert.equal(ModelLoaderFactory.detectFileType(stp.name), 'step');
});

test('OCCT imports inch, metre and millimetre STEP cubes at the same physical size', async () => {
    for (const unit of ['in', 'm', 'mm']) {
        const model = await importFixture(`cube-units/cube-${unit}.step`);
        const size = model.cad.bounds.getSize(new THREE.Vector3()).multiplyScalar(1000);
        assert(size.toArray().every(value => Math.abs(value - 1000) < 1e-8));
        model.cad.dispose();
    }
});

test('same-name occurrences in a STEP assembly have separate selection and isolation', async () => {
    const model = await importFixture('cax-if/as1_pe_203.stp');
    const brackets = [...model.links.values()].filter(link => link.cad.path.includes('L_BRACKET_ASSEMBLY_ASM'));
    assert.equal(brackets.length, 2);
    const [first, second] = brackets;
    assert.notEqual(first.name, second.name);
    assert.equal(first.threeObject.parent, second.threeObject.parent);
    assert.match(first.cad.path, /L_BRACKET_ASSEMBLY_ASM \(1\)$/);
    assert.match(second.cad.path, /L_BRACKET_ASSEMBLY_ASM \(2\)$/);
    assert.notDeepEqual(first.cad.bounds.min, second.cad.bounds.min);

    const scene = { currentModel: model, emit() {}, redraw() {} };
    scene.highlightManager = new HighlightManager(scene);
    const isolation = scene.isolationManager = new PartIsolationManager(scene);
    const firstMesh = first.threeObject.children[0];
    const secondMesh = second.threeObject.children[0];
    const original = firstMesh.material;
    const selected = isolation.findLink(firstMesh);
    assert.equal(selected.linkData, first);
    scene.highlightManager.highlightLink(selected, model);
    assert.equal(firstMesh.material, model.cad.highlightMaterial);
    assert.equal(isolation.enter(selected), true);
    assert.equal(firstMesh.material, original);
    assert.equal(secondMesh.layers.mask, 0);
    assert.equal(isolation.isSelectable(secondMesh), false);
    isolation.exit();
    assert.equal(firstMesh.material, original);
    assert.equal(secondMesh.layers.mask, 1);
    assert.equal(isolation.findLink(secondMesh).linkData, second);
    model.cad.dispose();
});

test('CAD picking ignores clipped surfaces and uses the section plane in the CAD frame', () => {
    const square = z => ({
        attributes: { position: { array: [0, 0, z, 1, 0, z, 1, 1, z, 0, 1, z] } },
        index: { array: [0, 1, 2, 0, 2, 3] },
    });
    const model = StepAdapter.fromResult({
        success: true,
        root: {
            name: '', meshes: [], children: [
                { name: 'Upper', meshes: [0], children: [] },
                { name: 'Lower', meshes: [1], children: [] },
            ],
        },
        meshes: [square(0.02), square(0.01)],
    }, 'section.step');
    const world = new THREE.Group();
    world.rotation.x = -Math.PI / 2;
    world.position.y = 3;
    world.add(model.threeObject);
    world.updateMatrixWorld(true);

    const isolation = new PartIsolationManager({ currentModel: model });
    const raycaster = new THREE.Raycaster(new THREE.Vector3(0.2, 4, -0.3), new THREE.Vector3(0, -1, 0));
    const selectedPath = () => pickCadPart(raycaster, model, isolation)?.linkData.cad.path;
    assert.equal(selectedPath(), 'Upper');
    model.cad.section.set('z', 0.015);
    assert.equal(selectedPath(), 'Lower');
    assert.equal(model.cad.highlightMaterial.clippingPlanes, model.cad.section.clippingPlanes);
    model.cad.section.set('z', 0.005);
    assert.equal(selectedPath(), undefined);
    model.cad.section.set('');
    assert.equal(selectedPath(), 'Upper');
    model.cad.dispose();
});

test('superseding a STEP import terminates its worker and rejects the pending load', async t => {
    let worker;
    let posted;
    const started = new Promise(resolve => { posted = resolve; });
    const original = globalThis.Worker;
    globalThis.Worker = class {
        constructor(url, options) {
            assert.match(url.pathname, /step\.worker\.js$/);
            assert.equal(options.type, 'module');
            worker = this;
        }
        postMessage(buffer, transfer) {
            assert.deepEqual(transfer, [buffer]);
            posted();
        }
        terminate() {
            this.terminated = true;
        }
    };
    t.after(() => {
        if (original) globalThis.Worker = original;
        else delete globalThis.Worker;
    });
    const controller = new AbortController();
    const load = StepAdapter.load({
        name: 'assembly.step',
        async arrayBuffer() { return new ArrayBuffer(8); },
    }, { signal: controller.signal });
    await started;
    controller.abort();
    await assert.rejects(load, { name: 'AbortError' });
    assert.equal(worker.terminated, true);
});
