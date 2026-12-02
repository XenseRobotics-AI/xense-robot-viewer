import { MeshPhongMaterial } from 'three';
import { linkGeometry } from '../inspection/SolidGeometry.js';

export const healthColors = { error: '#ff6868', warning: '#c28a60', info: '#ffffff' };
export const healthSeverities = Object.keys(healthColors);

export class HealthHighlights {
    constructor() {
        this.severityByLink = new Map();
        this.materials = Object.fromEntries(Object.entries(healthColors).map(([severity, color]) => [
            severity, new MeshPhongMaterial({ color, emissive: color, emissiveIntensity: 0.18, shininess: 12, toneMapped: false })
        ]));
    }

    setIssues(issues) {
        this.severityByLink.clear();
        for (const severity of healthSeverities) {
            for (const issue of issues) {
                if (issue.severity === severity && issue.link && !this.severityByLink.has(issue.link)) {
                    this.severityByLink.set(issue.link, severity);
                }
            }
        }
    }

    // Limit overrides to the draw call. Hover, collision display, model picking
    // and shared source materials keep their own state between frames.
    render(model, hiddenLinks, draw) {
        const materials = new Map(), visibility = new Map();
        const show = obj => {
            if (!obj.visible) { visibility.set(obj, false); obj.visible = true; }
        };
        const tint = (group, reveal, material) => {
            if (group.userData.isDisplayHelper) return;
            if (reveal) show(group);
            if (group.isMesh) {
                materials.set(group, group.material);
                group.material = material;
            }
            for (const child of group.children) tint(child, reveal, material);
        };
        try {
            for (const [name, severity] of this.severityByLink) {
                const link = model?.links.get(name);
                if (!link || hiddenLinks?.has(name)) continue;
                const { visual, collision } = linkGeometry(link);
                const material = this.materials[severity];
                // The STL may only be declared as a collider under a different
                // visual shell. Color the visible representation of that body too.
                for (const group of visual) tint(group, false, material);
                const collisionOnly = !visual.some(group => group.children.length);
                for (const group of collision) tint(group, collisionOnly, material);
            }
            draw();
        } finally {
            for (const [mesh, original] of materials) mesh.material = original;
            for (const [object, visible] of visibility) object.visible = visible;
        }
    }
}
