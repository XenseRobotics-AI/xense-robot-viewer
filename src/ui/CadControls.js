import * as THREE from 'three';

export function pickCadPart(raycaster, model, isolation) {
    if (!model.threeObject.visible) return null;
    for (const hit of raycaster.intersectObjects(model.cad.meshes, false)) {
        if (!hit.object.visible || !isolation.isSelectable(hit.object)) continue;
        if (!model.cad.section.containsPoint(hit.point)) continue;
        const link = isolation.findLink(hit.object);
        if (link) return link;
    }
    return null;
}

const mmPerMeter = 1000;

export class CadControls {
    constructor(sceneManager, i18n) {
        this.sceneManager = sceneManager;
        this.i18n = i18n;
        this.isolation = sceneManager.isolationManager;
        this.highlight = sceneManager.highlightManager;
        this.panel = document.getElementById('cad-controls');
        this.parts = document.getElementById('cad-part');
        this.assemblySize = document.getElementById('cad-assembly-size');
        this.partSize = document.getElementById('cad-part-size');
        this.isolateButton = document.getElementById('cad-isolate');
        this.axis = document.getElementById('cad-section-axis');
        this.slider = document.getElementById('cad-section-position');
        this.position = document.getElementById('cad-section-value');

        this.parts.addEventListener('change', () => this.selectPart(this.parts.value));
        this.isolateButton.addEventListener('click', () => {
            if (this.isolation.link) this.isolation.exit();
            else this.selectPart(this.parts.value, true);
        });
        this.axis.addEventListener('change', () => this.changeAxis());
        this.slider.addEventListener('input', () => this.updateSection());
        sceneManager.on('linkSelected', () => this.refreshSelection());
        sceneManager.on('isolationChanged', () => this.refreshSelection());
    }

    setModel(model) {
        this.model = model?.cad ? model : null;
        this.panel.hidden = !this.model;
        document.documentElement.toggleAttribute('data-cad', !!this.model);
        this.parts.length = 1;
        this.axis.value = '';
        if (!this.model) return;

        const topBar = document.getElementById('top-control-bar');
        this.panel.style.setProperty('--cad-top', `${topBar.getBoundingClientRect().bottom + 14}px`);
        for (const link of model.links.values()) {
            this.parts.add(new Option(link.cad.path, link.name));
        }
        this.changeAxis();
        this.refreshLanguage();
    }

    refreshLanguage() {
        if (!this.model) return;
        this.numbers = new Intl.NumberFormat(this.i18n.getCurrentLanguage(), { maximumFractionDigits: 3 });
        this.assemblySize.textContent = this.formatSize(this.model.cad.bounds);
        this.refreshSelection();
        this.refreshSectionPosition();
    }

    formatSize(bounds) {
        const size = bounds.getSize(new THREE.Vector3()).multiplyScalar(mmPerMeter);
        return `${size.toArray().map(value => this.numbers.format(value)).join(' × ')} mm`;
    }

    handleViewportClick(raycaster, isolate) {
        const link = pickCadPart(raycaster, this.model, this.isolation);
        if (link) {
            if (!this.isolation.link || isolate) this.selectPart(link.name, isolate);
        } else if (!this.isolation.link || isolate) {
            this.selectPart('');
        }
    }

    selectPart(name, isolate = false) {
        const data = this.model.links.get(name);
        if (data) {
            const link = { name, linkData: data, threeObject: data.threeObject };
            if (isolate || this.isolation.link) this.isolation.enter(link);
            else this.highlight.highlightLink(link, this.model);
        } else if (this.isolation.link) {
            this.isolation.exit();
        } else {
            this.highlight.clearHighlight();
        }
        this.refreshSelection();
    }

    refreshSelection() {
        if (!this.model || !this.numbers) return;
        const isolated = this.isolation.link;
        const link = isolated || this.highlight.currentHighlightedLink;
        const part = this.model.links.get(link?.name);
        this.parts.value = part?.name || '';
        this.parts.title = part?.cad.path || '';
        this.partSize.parentElement.hidden = !part;
        this.partSize.textContent = part ? this.formatSize(part.cad.bounds) : '';
        this.isolateButton.disabled = !part;
        this.isolateButton.textContent = this.i18n.t(isolated ? 'cadRestore' : 'cadIsolate');
    }

    changeAxis() {
        const axis = this.axis.value;
        this.slider.parentElement.hidden = !axis;
        if (axis) {
            const { min, max } = this.model.cad.bounds;
            this.slider.min = min[axis] * mmPerMeter;
            this.slider.max = max[axis] * mmPerMeter;
            this.slider.value = (min[axis] + max[axis]) * mmPerMeter / 2;
            this.slider.disabled = min[axis] === max[axis];
        }
        this.updateSection();
    }

    updateSection() {
        this.model.cad.section.set(this.axis.value, this.slider.valueAsNumber / mmPerMeter);
        this.refreshSectionPosition();
        this.sceneManager.redraw();
    }

    refreshSectionPosition() {
        if (!this.axis.value || !this.numbers) return;
        const text = `${this.numbers.format(this.slider.valueAsNumber)} mm`;
        this.position.textContent = text;
        this.slider.setAttribute('aria-valuetext', text);
    }
}
