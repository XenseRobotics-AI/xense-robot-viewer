import createOcct from 'occt-import-js';
import wasmUrl from 'occt-import-js/dist/occt-import-js.wasm?url';

self.onmessage = async ({ data }) => {
    try {
        const occt = await createOcct({ locateFile: () => wasmUrl });
        const result = occt.ReadStepFile(new Uint8Array(data), { linearUnit: 'meter' });
        const buffers = [];
        for (const mesh of result.meshes || []) {
            const { position, normal } = mesh.attributes;
            position.array = new Float64Array(position.array);
            const IndexArray = position.array.length / 3 <= 65535 ? Uint16Array : Uint32Array;
            mesh.index.array = new IndexArray(mesh.index.array);
            buffers.push(position.array.buffer, mesh.index.array.buffer);
            if (normal) {
                normal.array = new Float32Array(normal.array);
                buffers.push(normal.array.buffer);
            }
        }
        self.postMessage({ result }, buffers);
    } catch (error) {
        self.postMessage({ error: error.message || String(error) });
    }
};
