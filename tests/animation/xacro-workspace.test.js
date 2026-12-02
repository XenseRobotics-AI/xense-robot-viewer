import test from 'node:test';
import assert from 'node:assert/strict';
import { XacroWorkspace } from '../../src/adapters/XacroWorkspace.js';
import { XacroAdapter } from '../../src/adapters/XacroAdapter.js';
import { FileHandler } from '../../src/controllers/FileHandler.js';
import { ModelLoaderFactory } from '../../src/loaders/ModelLoaderFactory.js';

test('opening a component never reads a sibling assembly as a substitute', async t => {
    const component = { name: '_camera.urdf.xacro' };
    const assembly = { name: 'camera_pair.urdf.xacro', text: () => assert.fail('unselected assembly read') };
    const path = 'pkg/' + component.name;
    const files = new Map([[path, component], ['pkg/' + assembly.name, assembly]]);
    const expanded = '<robot name="camera"><link name="housing"/></robot>';
    const expand = t.mock.method(XacroAdapter, 'expand', async () => expanded);
    t.mock.method(ModelLoaderFactory, 'loadURDF', async (xml, selectedPath, assets, file) => {
        assert.equal(xml, expanded);
        assert.equal(selectedPath, path);
        assert.equal(file, component);
        return { name: 'camera' };
    });
    assert.equal((await ModelLoaderFactory.loadXacro('component', path, files, component)).name, 'camera');
    expand.mock.mockImplementation(async () => null);
    assert.equal(await ModelLoaderFactory.loadXacro('definitions only', path, files, component), null);
});

test('a source-only selection clears geometry and keeps the clicked file in recent history', async () => {
    const handler = new FileHandler();
    const file = { name: '_materials.urdf.xacro', webkitRelativePath: 'pkg/urdf/_materials.urdf.xacro' };
    handler.fileMap.set(file.webkitRelativePath, file);
    handler.workspaceId = 'folder';
    const viewed = [];
    handler.onFileViewed = context => viewed.push(context.path);
    handler.onModelLoaded = (model, selected) => {
        assert.equal(selected, file);
        assert.equal(model.threeObject.children.length, 0);
        assert.equal(model.links.size, 0);
    };
    assert.equal(await handler.showXacroSource(file, handler.createLoadContext(file)), true);
    assert.equal(handler.currentModelFile, file);
    assert.deepEqual(viewed, ['urdf/_materials.urdf.xacro']);
});

test('Xacro resolves package and relative includes with duplicate filenames', async () => {
    const first = { name: 'frames.xacro' };
    const second = { name: 'frames.xacro' };
    const workspace = await XacroWorkspace.from(new Map([
        ['checkout/left/urdf/frames.xacro', first],
        ['checkout/right/urdf/frames.xacro', second],
        ['frames.xacro', first]
    ]));
    assert.equal(workspace.packageRoot('right'), '/checkout/right');
    assert.equal(workspace.resolve('package://right/urdf/frames.xacro'), second);
    assert.equal(workspace.resolve('/checkout/left/urdf/sub/../frames.xacro'), first);
    assert.equal(workspace.resolve('/checkout/missing/frames.xacro'), undefined);
    assert.throws(() => workspace.packageRoot('missing'), /missing/);
});

test('Xacro detects ambiguous packages and accepts includes from a flat upload', async () => {
    const file = { name: 'frames.xacro' };
    const workspace = await XacroWorkspace.from(new Map([
        ['one/description/frames.xacro', file],
        ['two/description/frames.xacro', { name: 'frames.xacro' }]
    ]));
    assert.throws(() => workspace.packageRoot('description'), /2 matching directories/);
    const flat = await XacroWorkspace.from(new Map([[file.name, file]]));
    assert.equal(flat.resolve('parts/frames.xacro'), file);
});
