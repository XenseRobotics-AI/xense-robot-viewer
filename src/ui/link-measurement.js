import { MathUtils } from 'three';
import { i18n } from '../utils/i18n.js';
import { measureLinkPose } from '../utils/rigid-transform.js';

function format(value) {
    const text = value.toFixed(3);
    return text === '-0.000' ? '0.000' : text;
}

export class LinkMeasurement {
    constructor(sceneManager, panelManager, measurementController) {
        this.sceneManager = sceneManager;
        this.measurementController = measurementController;
        this.links = new Map();
        this.simulating = false;
        this.measured = false;
        this.button = document.getElementById('link-measurement-btn');
        this.panel = document.getElementById('link-measurement-panel');
        this.form = document.getElementById('link-measurement-form');
        this.reference = document.getElementById('measurement-reference');
        this.target = document.getElementById('measurement-target');
        this.run = document.getElementById('run-link-measurement');
        this.reset = document.getElementById('reset-link-measurement');
        this.result = document.getElementById('link-measurement-result');
        this.error = document.getElementById('link-measurement-error');
        this.values = [...this.result.querySelectorAll('[data-pose-component]')];

        this.button.addEventListener('click', () => {
            if (this.active) {
                this.close();
                return;
            }
            this.measurementController.clearMeasurement();
            this.panel.hidden = false;
            this.button.classList.add('active');
            this.button.setAttribute('aria-expanded', 'true');
            this.sceneManager.canvas.classList.add('picking-measurement-links');
            this.sceneManager.axesManager.setLinkAxesPicking(true);
            this.panel.focus({ preventScroll: true });
        });
        document.getElementById('close-link-measurement').addEventListener('click', () => {
            this.close();
            this.button.focus();
        });
        this.form.addEventListener('change', () => this.refreshSelection());
        this.form.addEventListener('reset', event => {
            event.preventDefault();
            this.reference.value = '';
            this.target.value = '';
            this.refreshSelection();
        });
        this.form.addEventListener('submit', event => {
            event.preventDefault();
            if (!this.active || this.run.disabled) return;
            this.measured = true;
            this.update();
        });
        this.panel.addEventListener('keydown', event => {
            if (event.key !== 'Escape') return;
            this.close();
            this.button.focus();
        });
        panelManager.registerPanel(this.panel.id);
        this.refreshAvailability();
    }

    get active() {
        return !this.panel.hidden;
    }

    setModel(model) {
        this.close();
        this.simulating = false;
        this.links = new Map();
        for (const [name, link] of model?.links || []) {
            if (link.threeObject) this.links.set(name, link.threeObject);
        }
        for (const select of [this.reference, this.target]) {
            select.length = 1;
            for (const name of this.links.keys()) select.add(new Option(name, name));
        }
        this.refreshAvailability();
    }

    setSimulationRunning(running) {
        this.simulating = running;
        if (running) this.close();
        this.refreshAvailability();
    }

    refreshAvailability() {
        this.button.disabled = this.simulating || this.links.size < 2;
        this.button.title = i18n.t(this.simulating ? 'linkMeasurementSimulation'
            : this.button.disabled ? 'linkMeasurementUnavailable' : 'linkMeasurementTitle');
    }

    close() {
        if (!this.active) return;
        this.panel.hidden = true;
        this.button.classList.remove('active');
        this.button.setAttribute('aria-expanded', 'false');
        this.sceneManager.canvas.classList.remove('picking-measurement-links');
        this.sceneManager.axesManager.setLinkAxesPicking(false);
        this.form.reset();
    }

    pick(name) {
        if (!this.active || !this.links.has(name)) return;
        if (name === this.reference.value || name === this.target.value) return;
        const select = this.reference.value ? this.target : this.reference;
        select.value = name;
        this.refreshSelection();
    }

    refreshSelection() {
        const reference = this.reference.value;
        const target = this.target.value;
        for (const option of this.reference.options) option.disabled = !!target && option.value === target;
        for (const option of this.target.options) option.disabled = !!reference && option.value === reference;
        this.run.disabled = !reference || !target || reference === target;
        this.reset.disabled = !reference && !target;
        this.measured = false;
        this.result.hidden = true;
        this.error.hidden = true;
        this.sceneManager.measurementManager.setLinkMarkers(this.links.get(reference), this.links.get(target));
        this.refreshGraphSelection();
    }

    refreshGraphSelection() {
        for (const node of document.querySelectorAll('#model-graph-svg [data-link-name]')) {
            const { linkName } = node.dataset;
            if (linkName === this.reference.value) node.dataset.measurementFrame = 'A';
            else if (linkName === this.target.value) node.dataset.measurementFrame = 'B';
            else delete node.dataset.measurementFrame;
        }
    }

    update() {
        if (!this.measured) return;
        const pose = measureLinkPose(this.links.get(this.reference.value), this.links.get(this.target.value));
        this.result.hidden = !pose;
        this.error.hidden = !!pose;
        if (!pose) return;
        const values = [...pose.xyz.map(value => value * 1000), ...pose.rpy.map(MathUtils.radToDeg)];
        this.values.forEach((node, index) => {
            const text = format(values[index]);
            if (node.textContent !== text) node.textContent = text;
        });
    }
}
