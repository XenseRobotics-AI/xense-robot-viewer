/**
 * FileHandler - File handling module
 * Handles file drag-drop, loading, type detection, etc.
 */
import * as THREE from 'three';
import { UnifiedRobotModel } from '../models/UnifiedRobotModel.js';
import { inspectMesh } from '../inspection/MeshStatistics.js';
import { ModelLoaderFactory } from '../loaders/ModelLoaderFactory.js';
import { readFileContent, getFileFromEntry, getFileTypeFromExtension, getFileDisplayType, workspaceRelativePath } from '../utils/FileUtils.js';

export class FileHandler {
    constructor() {
        this.fileMap = new Map();
        this.availableModels = [];
        this.currentModelFile = null;
        this.onModelLoaded = null; // Callback function
        this.modelLoad = null;
        this.loadRequestId = 0;
        this.sourceVersion = 0;
        this.workspaceId = null;
        this.preferredModelPath = '';
    }

    beginSource({ workspaceId = null, preferredPath = '' } = {}) {
        this.onXacroNotice?.();
        this.onStepNotice?.();
        this.modelLoad?.abort();
        this.sourceVersion++;
        this.loadRequestId++;
        this.workspaceId = workspaceId;
        this.preferredModelPath = preferredPath;
        this.fileMap.clear();
        this.availableModels = [];
        return this.sourceVersion;
    }

    async loadFiles(files, options = {}) {
        const version = this.beginSource(options);
        for (const file of files) this.fileMap.set(file.webkitRelativePath || file.name, file);
        const loadableFiles = await this.findAllLoadableFiles(files);
        if (version !== this.sourceVersion) return 'cancelled';
        this.availableModels = loadableFiles;
        this.onFilesLoaded?.(loadableFiles);
        if (!loadableFiles.length) return 'empty';
        const missing = this.preferredModelPath && !loadableFiles.some(info => workspaceRelativePath(info.file) === this.preferredModelPath);
        const requestId = this.loadRequestId + 1;
        const success = await this.loadFileOrMesh(this.selectInitialModel(loadableFiles));
        if (version !== this.sourceVersion || requestId !== this.loadRequestId) return 'cancelled';
        return !success ? 'failed' : missing ? 'missing' : 'loaded';
    }

    createLoadContext(file) {
        this.onXacroNotice?.();
        this.onStepNotice?.();
        this.modelLoad?.abort();
        this.modelLoad = null;
        return {
            requestId: ++this.loadRequestId, sourceVersion: this.sourceVersion, selectedAt: Date.now(),
            workspaceId: [...this.fileMap.values()].includes(file) ? this.workspaceId : null,
            path: workspaceRelativePath(file),
        };
    }

    async completeLoad(model, file, isMesh, context) {
        const current = () => context.requestId === this.loadRequestId && context.sourceVersion === this.sourceVersion;
        if (!current()) {
            model?.usd?.dispose();
            model?.cad?.dispose();
            return false;
        }
        this.currentModelFile = file;
        await this.onModelLoaded?.(model, file, isMesh, null);
        if (!current()) return false;
        if (context.workspaceId && context.path) await this.onFileViewed?.(context);
        return true;
    }

    /**
     * Setup file drag-drop
     */
    setupFileDrop() {
        const body = document.body;

        const preventDefaults = (e) => {
            e.preventDefault();
            e.stopPropagation();
        };

        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            body.addEventListener(eventName, preventDefaults, false);
        });

        let dragCounter = 0;
        body.addEventListener('dragenter', (e) => {
            dragCounter++;
            const dropZone = document.getElementById('drop-zone');
            if (dropZone) dropZone.classList.add('drag-over');
        }, false);

        body.addEventListener('dragleave', (e) => {
            dragCounter--;
            if (dragCounter === 0) {
                const dropZone = document.getElementById('drop-zone');
                if (dropZone) dropZone.classList.remove('drag-over');
            }
        }, false);

        body.addEventListener('drop', (e) => {
            dragCounter = 0;
            const dropZone = document.getElementById('drop-zone');
            if (dropZone) dropZone.classList.remove('drag-over');
            if (this.onDrop) this.onDrop(e);
            else this.handleDrop(e);
        }, false);
    }


    /**
     * Handle file drop
     */
    async handleDrop(e) {
        const items = e.dataTransfer.items;
        if (!items || items.length === 0) return;

        this.beginSource();

        const entries = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            if (item.webkitGetAsEntry) {
                const entry = item.webkitGetAsEntry();
                if (entry) {
                    entries.push(entry);
                }
            }
        }

        if (entries.length > 0) {
            await this.processEntries(entries);
        } else {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                for (const file of files) {
                    const path = file.webkitRelativePath || file.name;
                    this.fileMap.set(path, file);
                    // Only add file.name as a separate key if there's no webkitRelativePath
                    // This prevents duplicate entries in the file tree
                    if (!file.webkitRelativePath) {
                        this.fileMap.set(file.name, file);
                    }
                }

                const loadableFiles = await this.findAllLoadableFiles(Array.from(files));

                if (loadableFiles.length > 0) {
                    this.availableModels = loadableFiles;
                    this.onFilesLoaded?.(loadableFiles);
                    await this.loadFileOrMesh(this.selectInitialModel(loadableFiles));
                }
            }
        }
    }

    /**
     * Process file system entries
     */
    async processEntries(entries) {
        const files = [];

        for (const entry of entries) {
            if (entry.isFile) {
                const file = await getFileFromEntry(entry);
                const path = entry.fullPath || entry.name;
                this.fileMap.set(path, file);
                files.push(file);
            } else if (entry.isDirectory) {
                const dirFiles = await this.readDirectory(entry);
                files.push(...dirFiles);
            }
        }

        if (files.length === 0) return;

        const loadableFiles = await this.findAllLoadableFiles(files);

        if (loadableFiles.length === 0) {
            this.onFilesLoaded?.([]);
            return;
        }

        this.availableModels = loadableFiles;
        this.onFilesLoaded?.(loadableFiles);

        if (loadableFiles.length > 0) {
            await this.loadFileOrMesh(this.selectInitialModel(loadableFiles));
        }
    }

    /**
     * Recursively read directory
     */
    async readDirectory(dirEntry) {
        const files = [];

        return new Promise((resolve, reject) => {
            const reader = dirEntry.createReader();

            const readEntries = () => {
                reader.readEntries(async (entries) => {
                    if (entries.length === 0) {
                        resolve(files);
                        return;
                    }

                    for (const entry of entries) {
                        if (entry.isFile) {
                            const file = await getFileFromEntry(entry);
                            const path = entry.fullPath || entry.name;
                            this.fileMap.set(path, file);
                            files.push(file);
                        } else if (entry.isDirectory) {
                            const subFiles = await this.readDirectory(entry);
                            files.push(...subFiles);
                        }
                    }

                    readEntries();
                }, reject);
            };

            readEntries();
        });
    }

    /**
     * Find all loadable files
     */
    async findAllLoadableFiles(files) {
        const loadableFiles = [];

        const checkPromises = files.map(async (file) => {
            const ext = file.name.toLowerCase().split('.').pop();
            const category = getFileDisplayType(ext);

            if (category === 'model') {
                if (ext === 'xml') {
                    try {
                        const content = await readFileContent(file);
                        const fileType = ModelLoaderFactory.detectFileType(file.name, content);

                        if (!fileType) {
                            return null;
                        }

                        return {
                            file: file,
                            name: file.name,
                            type: fileType,
                            path: file.webkitRelativePath || file.name,
                            category: 'model'
                        };
                    } catch (error) {
                        console.error(`Failed to read XML file: ${file.name}`, error);
                        return null;
                    }
                } else {
                    const fileType = getFileTypeFromExtension(ext);
                    return {
                        file: file,
                        name: file.name,
                        type: fileType,
                        path: file.webkitRelativePath || file.name,
                        category: 'model'
                    };
                }
            } else if (category === 'mesh') {
                return {
                    file: file,
                    name: file.name,
                    type: 'mesh',
                    path: file.webkitRelativePath || file.name,
                    category: 'mesh'
                };
            }

            return null;
        });

        const results = await Promise.all(checkPromises);

        results.forEach(result => {
            if (result) {
                loadableFiles.push(result);
            }
        });

        loadableFiles.sort((a, b) => {
            if (a.category !== b.category) {
                return a.category === 'model' ? -1 : 1;
            }
            return a.name.localeCompare(b.name);
        });

        return loadableFiles;
    }

    /**
     * Load file or mesh
     */
    async loadFileOrMesh(fileInfo) {
        if (fileInfo.category === 'model') {
            return this.loadFile(fileInfo.file);
        } else if (fileInfo.category === 'mesh') {
            return this.loadMeshAsModel(fileInfo.file, fileInfo.name);
        }
    }

    /**
     * Restore the exact last-viewed path first. Otherwise prefer the default Xense workcell.
     * Prefer canonical MJCF scenes/models over specialised helper variants.
     */
    selectInitialModel(loadableFiles) {
        if (!loadableFiles || loadableFiles.length === 0) return null;

        if (this.preferredModelPath) {
            const remembered = loadableFiles.find(info => info.file && workspaceRelativePath(info.file) === this.preferredModelPath);
            if (remembered) return remembered;
        }

        let models = loadableFiles.filter(fileInfo => fileInfo.category === 'model' && fileInfo.type !== 'step');
        if (models.length === 0) return loadableFiles[0];

        const basename = fileInfo => (fileInfo.name || '').split(/[\\/]/).pop().toLowerCase();
        const isSceneXml = name => /\.xml$/i.test(name) && /(^|[_-])scene([_.-]|$)/i.test(name);
        // Prefer a robot XML to its scene wrapper. Mixed-format folders with only
        // a scene XML still use the Xense workcell/scene preference below.
        if (models.some(info => basename(info).endsWith('.xml') && !isSceneXml(basename(info)))) {
            models = models.filter(info => !isSceneXml(basename(info)));
        }
        const exactPreference = [
            'forward-01-flexiv-rizon4s-taccap.urdf',
            'scene.xml',
            'robot_allcollisions.xml',
            'robot.xml',
            'robot_walk.xml'
        ];

        for (const preferredName of exactPreference) {
            const preferred = models.find(fileInfo => basename(fileInfo) === preferredName);
            if (preferred) return preferred;
        }

        const canonicalRobot = models.find(fileInfo => {
            const name = basename(fileInfo);
            return /(^|[_-])robot([_.-]|$)/i.test(name) &&
                !/(ball|backlash|roller|walk)/i.test(name);
        });

        return canonicalRobot || models[0];
    }

    /**
     * Load model file
     */
    async loadFile(file) {
        const context = this.createLoadContext(file);
        // In-flight loaders must keep their original assets when a different folder opens.
        const sourceFiles = new Map(this.fileMap);
        if (!sourceFiles.size) sourceFiles.set(file.name, file);
        const knownType = ModelLoaderFactory.detectFileType(file.name);

        try {
            // Get the full path from fileMap
            let fullPath = file.name;
            for (const [path, f] of sourceFiles.entries()) {
                if (f === file) {
                    fullPath = path;
                    break;
                }
            }

            // USD and STEP loaders read the original file bytes.
            if (knownType === 'usd' || knownType === 'step') {
                this.modelLoad = new AbortController();
                if (knownType === 'step') this.onStepNotice?.('stepLoading', file.name);
                if (this.fileMap.size === 0) {
                    this.fileMap.set(file.name, file);
                }

                const model = await ModelLoaderFactory.loadModel(
                    knownType,
                    null,
                    fullPath,
                    sourceFiles,
                    file,
                    { signal: this.modelLoad.signal }
                );

                const loaded = await this.completeLoad(model, file, false, context);
                if (!loaded) return false;
                if (knownType === 'step') this.onStepNotice?.();
                document.getElementById('drop-zone')?.classList.remove('show');
                document.getElementById('drop-zone')?.classList.remove('drag-over');
                return loaded;
            }

            // For other files, read text content
            const content = await readFileContent(file);
            if (context.requestId !== this.loadRequestId) return false;

            // Detect if USDC binary format (based on content)
            if (this.isUSDCBinaryContent(content)) {
                console.error('Cannot load USDC binary format, please convert to USDZ or USDA');
                return;
            }

            const fileType = ModelLoaderFactory.detectFileType(file.name, content);

            if (!fileType) {
                console.error(`${window.i18n.t('unsupportedFormat')}: ${file.name}`);
                return;
            }

            if (this.fileMap.size === 0) {
                this.fileMap.set(file.name, file);
            }

            const model = await ModelLoaderFactory.loadModel(
                fileType,
                content,
                fullPath,  // Use full path instead of just file.name
                sourceFiles,
                file
            );

            // Notify model loaded (pass null as snapshot, let main.js create it)
            if (!model && fileType === 'xacro') {
                return this.showXacroSource(file, context);
            }
            const loaded = await this.completeLoad(model, file, false, context);

            document.getElementById('drop-zone')?.classList.remove('show');
            document.getElementById('drop-zone')?.classList.remove('drag-over');

            return loaded;

        } catch (error) {
            if (context.requestId !== this.loadRequestId) return false;
            if (knownType === 'step') this.onStepNotice?.('stepLoadError', file.name);
            if (/\.xacro$/i.test(file.name)) {
                return this.showXacroSource(file, context, error);
            }
            console.error('Failed to load file:', error);
            const status = document.getElementById('status-info');
            if (status) status.textContent = error.message;

            // If error message contains USDC related content
            if (error.message && (error.message.includes('USDC') || error.message.includes('binary format'))) {
                console.error('Cannot load USDC binary format, please convert to USDZ or USDA');
            } else {
                console.error(`${window.i18n.t('loadFailed')}: ${error.message}`);
            }

            // Remove snapshot if exists
            const snapshot = document.getElementById('canvas-snapshot');
            if (snapshot?.parentNode) {
                snapshot.parentNode.removeChild(snapshot);
            }
        }
    }

    async showXacroSource(file, context, error) {
        // Use the same selection lifecycle to clear the previous scene, joints
        // and inspector while keeping the actual source available for editing.
        const model = new UnifiedRobotModel();
        model.name = file.name;
        model.threeObject = new THREE.Group();
        const loaded = await this.completeLoad(model, file, false, error ? { ...context, workspaceId: null } : context);
        if (loaded && context.requestId === this.loadRequestId) {
            this.onXacroNotice?.(error ? 'xacroLoadError' : 'xacroSourceOnly',
                error ? file.name + ' · ' + error.message : file.name);
        }
        return loaded && !error;
    }

    /**
     * Detect if file content is USDC binary format
     */
    isUSDCBinaryContent(content) {
        if (!content || typeof content !== 'string') {
            return false;
        }

        // Detect USDC binary format characteristics
        // 1. Starts with "PXR-USDC" (USDC file magic bytes)
        if (content.startsWith('PXR-USDC')) {
            return true;
        }

        // 2. Check first 100 bytes, if contains many null bytes, likely binary
        const firstBytes = content.substring(0, 100);
        const nullCount = (firstBytes.match(/\x00/g) || []).length;
        if (nullCount > 10) {
            return true;
        }

        // 3. Check if valid ASCII USD file
        // Valid USDA files usually start with #usda or contain def keywords
        if (content.includes('#usda') ||
            (content.includes('def ') && content.includes('{'))) {
            return false;
        }

        // 4. File starts with non-printable characters (excluding newline, carriage return, tab, space)
        const firstChar = content.charCodeAt(0);
        if (firstChar < 32 && firstChar !== 10 && firstChar !== 13 && firstChar !== 9 && firstChar !== 32) {
            return true;
        }

        return false;
    }

    /**
     * Create loading snapshot
     */
    createLoadingSnapshot() {
        const canvas = document.getElementById('canvas');
        if (!canvas) return null;

        try {
            const dataURL = canvas.toDataURL('image/png');
            const snapshot = document.createElement('div');
            snapshot.id = 'canvas-snapshot';
            snapshot.style.cssText = `
                position: absolute;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-image: url(${dataURL});
                background-size: cover;
                background-position: center;
                background-color: var(--bg-primary);
                background-repeat: no-repeat;
                z-index: 2;
                pointer-events: none;
            `;

            const canvasContainer = document.getElementById('canvas-container');
            if (canvasContainer) {
                canvasContainer.appendChild(snapshot);
            }

            return snapshot;
        } catch (error) {
            console.error('Failed to create snapshot:', error);
            return null;
        }
    }

    /**
     * Remove loading snapshot
     */
    removeLoadingSnapshot(snapshot) {
        if (!snapshot || !snapshot.parentNode) return;

        snapshot.style.transition = 'opacity 0.3s ease';
        snapshot.style.opacity = '0';

        setTimeout(() => {
            if (snapshot.parentNode) {
                snapshot.parentNode.removeChild(snapshot);
            }
        }, 300);
    }

    /**
     * Load single mesh file as model
     */
    async loadMeshAsModel(file, fileName) {
        const context = this.createLoadContext(file);
        try {
            const meshObject = await ModelLoaderFactory.loadMeshFileDirect(file, fileName);

            if (!meshObject) {
                throw new Error(window.i18n.t('cannotLoadMesh'));
            }

            // Ensure mesh materials support lighting and shadows
            meshObject.traverse((child) => {
                if (child.isMesh) {
                    if (child.material?.type === 'MeshBasicMaterial') {
                        const oldMaterial = child.material;
                        child.material = new THREE.MeshPhongMaterial({
                            color: oldMaterial.color,
                            map: oldMaterial.map,
                            transparent: oldMaterial.transparent,
                            opacity: oldMaterial.opacity,
                            side: oldMaterial.side,
                            shininess: 30
                        });
                        if (child.material.map) {
                            child.material.map.colorSpace = THREE.SRGBColorSpace;
                        }
                    }
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });

            const simpleMeshModel = {
                meshStatistics: inspectMesh(meshObject),
                name: fileName,
                rootLink: 'mesh_root',
                links: new Map([
                    ['mesh_root', {
                        name: 'mesh_root',
                        userData: {},
                        threeObject: meshObject,
                        visuals: [{
                            threeObject: meshObject,
                            geometry: { mesh: fileName }
                        }],
                        inertial: null
                    }]
                ]),
                joints: new Map(),
                threeObject: meshObject
            };

            return await this.completeLoad(simpleMeshModel, file, true, context);

        } catch (error) {
            console.error('Failed to load mesh file:', error);

            const snapshot = document.getElementById('canvas-snapshot');
            if (snapshot?.parentNode) {
                snapshot.parentNode.removeChild(snapshot);
            }
        }
    }

    /**
     * Get file map
     */
    getFileMap() {
        return this.fileMap;
    }

    /**
     * Get available models list
     */
    getAvailableModels() {
        return this.availableModels;
    }

    /**
     * Get current model file
     */
    getCurrentModelFile() {
        return this.currentModelFile;
    }
}
