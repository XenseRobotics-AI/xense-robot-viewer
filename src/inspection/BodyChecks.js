import { Euler, Matrix3, Matrix4, Vector3 } from 'three';
import { linkBulkProperties, linkEnvelope, linkGeometry } from './SolidGeometry.js';
import { inspectMesh } from './MeshStatistics.js';

// Solid stock densities in g/cm³. This tolerance is a screening policy.
export const materialDensities = { PLA: 1.24, '6061-T6': 2.70, Q235: 7.85 };
const relativeDensityTolerance = 0.25;
const number = x => Number(x.toPrecision(5));

function paddedEnvelope(bounds) {
    // Allow 1 mm or 1% of the diagonal for faceted or simplified geometry.
    const padding = Math.max(0.001, bounds.getSize(new Vector3()).length() * 0.01);
    return bounds.clone().expandByScalar(padding);
}

export function inertiaBoundsViolations(bounds, physics) {
    const box = paddedEnvelope(bounds);
    const center = new Vector3(...physics.origin);
    // I = m (tr(C) Id - C). In link axes the variance along each axis
    // cannot exceed (max - mean)(mean - min) for mass inside this box.
    const rot = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromEuler(new Euler(...physics.rpy, 'ZYX')));
    const tensor = rot.clone().multiply(new Matrix3().set(...physics.inertia.flat())).multiply(rot.transpose());
    const diag = [0, 4, 8].map(i => tensor.elements[i]);
    const halfTrace = diag.reduce((sum, x) => sum + x, 0) / 2;
    return ['x', 'y', 'z'].flatMap((axis, i) => {
        const variance = (halfTrace - diag[i]) / physics.mass;
        const limit = (box.max[axis] - center[axis]) * (center[axis] - box.min[axis]);
        return variance > limit * (1 + 1e-8) + 1e-14 ? [{ axis, variance, limit }] : [];
    });
}

export function checkBodyGeometry(link, physics, add) {
    const groups = linkGeometry(link);
    const geometry = groups.visual.length ? 'visual' : 'collision';
    const bounds = linkEnvelope(link, groups[geometry]);
    const { volume, density } = linkBulkProperties(link, groups);
    const measurement = { link: link.name, geometry, boundsM: bounds ? [bounds.min.toArray(), bounds.max.toArray()] : null,
        volumeCm3: volume, densityGPerCm3: density };
    if (density > 0) {
        const error = ref => Math.abs(density / ref - 1);
        const [material, ref] = Object.entries(materialDensities).sort((a,b) => error(a[1]) - error(b[1]))[0];
        if (error(ref) > relativeDensityTolerance) {
            add('info', 'unusualDensity', link.name, `${number(density)} g/cm³ · ${material} ${ref} g/cm³ (${number(100 * (density / ref - 1))}%)`);
        }
    }
    if (!bounds || !physics.origin) return measurement;
    const center = new Vector3(...physics.origin);
    if (!paddedEnvelope(bounds).containsPoint(center)) {
        add('error', 'comOutsideBounds', link.name, `COM [${physics.origin.map(number)}] m · AABB [${bounds.min.toArray().map(number)}] … [${bounds.max.toArray().map(number)}] m`);
    } else if (physics.mass > 0 && physics.inertia) {
        const axes = inertiaBoundsViolations(bounds, physics)
            .map(({ axis, variance, limit }) => `${axis}: ${number(variance)} > ${number(limit)} m²`);
        if (axes.length) add('error', 'inertiaOutsideBounds', link.name, axes.join(' · '));
    }
    return measurement;
}

function usableShape(shape, unavailable) {
    if (shape.tagName === 'mesh') {
        const filename = shape.getAttribute('filename');
        return !!filename?.trim() && !unavailable.has(filename);
    }
    const positive = key => Number.isFinite(Number(shape.getAttribute(key))) && Number(shape.getAttribute(key)) > 0;
    if (shape.tagName === 'sphere') return positive('radius');
    if (shape.tagName === 'cylinder') return positive('radius') && positive('length');
    const size = shape.getAttribute('size')?.trim().split(/\s+/).map(Number);
    return shape.tagName === 'box' && size?.length === 3 && size.every(v => Number.isFinite(v) && v > 0);
}

export function checkCollisions(model, declarations, unavailable, add) {
    const budget = 15000;
    const result = { triangleBudget: budget, checkedLinks: 0, missing: 0, overBudget: 0, unmeasured: 0, triangles: 0 };
    for (const link of model.links.values()) {
        const { visual, collision } = linkGeometry(link);
        const xml = declarations.get(link.name) || link.threeObject?.urdfNode;
        const shapes = xml ? [...xml.querySelectorAll(':scope > collision > geometry > *')] : [];
        const hasVisual = xml ? !!xml.querySelector(':scope > visual > geometry > *') : visual.length > 0;
        const validShapes = shapes.filter(s => usableShape(s, unavailable));
        if (!hasVisual && !(xml ? shapes.length : collision.length)) continue;
        result.checkedLinks++;
        if (!(xml ? validShapes.length : collision.length)) {
            result.missing++;
            add('warning', 'missingCollision', link.name);
            continue;
        }
        const meshGroups = collision.filter(g => g.urdfNode?.querySelector('geometry > mesh'));
        let triangles = 0, measured = 0;
        for (const group of meshGroups) {
            const count = inspectMesh(group).triangles;
            if (count > 0) measured++;
            triangles += count;
        }
        const expected = xml ? validShapes.filter(s => s.tagName === 'mesh').length : meshGroups.length;
        if (measured < expected) result.unmeasured++;
        result.triangles += triangles;
        if (triangles > budget) {
            result.overBudget++;
            add('warning', 'collisionBudget', link.name, `${triangles.toLocaleString('en-US')} > ${budget.toLocaleString('en-US')}`);
        }
    }
    return result;
}
