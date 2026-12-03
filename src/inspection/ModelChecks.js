import { inspectRobotPhysics, principalMoments, principalMomentTolerance } from './PhysicalProperties.js';
import { currentPath, resolveResource } from './AssetPaths.js';
import { hasStl } from './SolidGeometry.js';
import { checkBodyGeometry, checkCollisions, materialDensities } from './BodyChecks.js';
import { checkSources } from './SourceChecks.js';

const validVector = v => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export function inspectModel(model, { path = '', files = new Map(), document: xml = null, provenance = null } = {}) {
    const issues = [];
    if (!xml && model.sourceXML && typeof DOMParser !== 'undefined') xml = new DOMParser().parseFromString(model.sourceXML, 'text/xml');
    const solids = new Set([...model.links.values()].filter(hasStl).map(link => link.name));
    for (const mesh of xml?.querySelectorAll('robot > link > visual > geometry > mesh, robot > link > collision > geometry > mesh') || []) {
        if (/\.stl(?:[?#].*)?$/i.test(mesh.getAttribute('filename') || '')) solids.add(mesh.closest('link').getAttribute('name'));
    }
    const add = (severity, code, subject, detail = '', owner = subject) => {
        const issue = { severity, code, subject, detail };
        if (model.links.has(owner)) issue.link = owner;
        issues.push(issue);
    };
    const addJoint = (severity, code, name, detail) => {
        const joint = model.joints.get(name);
        add(severity, code, name, detail, solids.has(joint?.child) ? joint.child : joint?.parent ?? null);
    };
    const physics = inspectRobotPhysics(model, [...model.links.values()].filter(link => solids.has(link.name)));
    const measurements = [];
    for (const link of physics.links) {
        const body = model.links.get(link.name);
        for (const code of link.issues) add('error', code, link.name);
        if (body.inertial?.sourceValidity?.explicitCOM === false) add('error', 'implicitCOM', link.name);
        measurements.push(checkBodyGeometry(body, link, add));
        if (link.mass === 0) add('error', 'zeroSolidMass', link.name);
        if (link.inertia) {
            const moments = principalMoments(link.inertia);
            const tolerance = principalMomentTolerance(moments);
            if (moments[0] < -tolerance) add('error', 'negativeInertia', link.name, JSON.stringify(moments));
            if (moments[2] > moments[0] + moments[1] + tolerance) add('error', 'inertiaTriangle', link.name, JSON.stringify(moments));
            if (Math.abs(moments[0]) <= tolerance) add('error', 'degenerateInertia', link.name);
            if (link.mass === 0 && moments.some(v => Math.abs(v) > tolerance)) add('error', 'masslessInertia', link.name);
        }
    }
    const children = new Map([...model.links.keys()].map(name => [name, []]));
    const parents = new Map();
    for (const joint of model.joints.values()) {
        if (!model.links.has(joint.parent) || !model.links.has(joint.child)) addJoint('error', 'unknownLink', joint.name, `${joint.parent} → ${joint.child}`);
        else {
            children.get(joint.parent).push(joint.child);
            if (parents.has(joint.child)) add('error', 'multipleParents', joint.child, `${parents.get(joint.child)}, ${joint.name}`);
            parents.set(joint.child, joint.name);
        }
        if (!validVector(joint.origin?.xyz) || !validVector(joint.origin?.rpy)) addJoint('error', 'invalidOrigin', joint.name);
        if (['revolute', 'continuous', 'prismatic'].includes(joint.type)) {
            const axis = joint.axis?.xyz;
            if (!validVector(axis) || axis.every(v => v === 0)) addJoint('error', 'invalidAxis', joint.name);
            else if (Math.abs(Math.hypot(...axis) - 1) > 1e-6) addJoint('warning', 'unnormalizedAxis', joint.name, JSON.stringify(axis));
        }
        if (['revolute', 'prismatic'].includes(joint.type)) {
            const limit = joint.limits;
            if (!limit || !Number.isFinite(limit.lower) || !Number.isFinite(limit.upper)) addJoint('error', 'missingLimits', joint.name);
            else if (limit.lower > limit.upper) addJoint('error', 'invertedLimits', joint.name, `${limit.lower} > ${limit.upper}`);
        }
        for (const key of ['effort', 'velocity']) {
            if (joint.limits?.[key] != null && (!Number.isFinite(joint.limits[key]) || joint.limits[key] < 0)) addJoint('error', 'invalidLimit', joint.name, key);
        }
        const mimic = joint.userData?.mimic || joint.mimic;
        if (mimic?.joint && !model.joints.has(mimic.joint)) addJoint('error', 'unknownMimic', joint.name, mimic.joint);
    }
    const roots = [...model.links.keys()].filter(name => !parents.has(name));
    if (roots.length !== 1) add('error', 'rootCount', model.name, `${roots.length}: ${roots.join(', ')}`, null);
    const state = new Map();
    const visit = name => {
        if (state.get(name) === 1) { add('error', 'cycle', name); return; }
        if (state.get(name) === 2) return;
        state.set(name, 1);
        for (const child of children.get(name) || []) visit(child);
        state.set(name, 2);
    };
    for (const name of model.links.keys()) visit(name);

    const declarations = new Map([...xml?.querySelectorAll('robot > link') || []].map(el => [el.getAttribute('name'), el]));
    const sourceChecks = checkSources(provenance, model, add);
    const resources = [];
    const failedPaths = new Set(Array.from(model.failedMeshFiles || [], file => currentPath(file, files)));
    if (xml) {
        if (xml.querySelector('parsererror')) add('error', 'invalidXML', path, '', null);
        for (const type of ['link', 'joint']) {
            const names = new Set();
            for (const element of [...xml.documentElement.children].filter(el => el.tagName === type)) {
                const name = element.getAttribute('name');
                if (!name || names.has(name)) add('error', 'duplicateName', name || type, type, type === 'link' ? name : null);
                names.add(name);
            }
        }
        for (const origin of xml.querySelectorAll('origin')) for (const attribute of ['xyz', 'rpy']) {
            const owner = origin.closest('link')?.getAttribute('name');
            if (origin.parentElement.tagName === 'inertial' && !solids.has(owner)) continue;
            if (origin.hasAttribute(attribute) && !validVector(origin.getAttribute(attribute).trim().split(/\s+/).map(Number))) {
                if (owner) add('error', 'invalidOrigin', owner, attribute);
                else addJoint('error', 'invalidOrigin', origin.parentElement?.getAttribute('name') || path, attribute);
            }
        }
        for (const axis of xml.querySelectorAll('joint > axis')) {
            const values = (axis.getAttribute('xyz') || '').trim().split(/\s+/).map(Number);
            if (!validVector(values) || values.every(v => v === 0)) addJoint('error', 'invalidAxis', axis.parentElement.getAttribute('name'));
            else if (Math.abs(Math.hypot(...values) - 1) > 1e-6) addJoint('warning', 'unnormalizedAxis', axis.parentElement.getAttribute('name'), JSON.stringify(values));
        }
        for (const joint of xml.querySelectorAll('robot > joint')) {
            if (!['revolute', 'prismatic'].includes(joint.getAttribute('type'))) continue;
            const limit = joint.querySelector('limit');
            const valid = ['lower', 'upper'].every(key => limit?.hasAttribute(key)
                && limit.getAttribute(key).trim() !== '' && Number.isFinite(Number(limit.getAttribute(key))));
            if (!valid) addJoint('error', 'missingLimits', joint.getAttribute('name'));
        }
        for (const mimic of xml.querySelectorAll('joint > mimic')) {
            if (!model.joints.has(mimic.getAttribute('joint'))) addJoint('error', 'unknownMimic', mimic.parentElement.getAttribute('name'), mimic.getAttribute('joint'));
        }
        for (const mesh of xml.querySelectorAll('mesh, texture')) {
            const reference = mesh.getAttribute('filename');
            const owner = mesh.closest('link')?.getAttribute('name') ?? null;
            const resourceIssue = (severity, code, detail = '') => add(severity, code, reference || path, detail, owner);
            if (!reference) { resourceIssue('error', 'missingResource', '(empty filename)'); continue; }
            const resolved = resolveResource(reference, path, files);
            if (resolved.status === 'found' && failedPaths.has(resolved.paths[0])) resolved.status = 'unreadable';
            resources.push({ reference, ...resolved });
            if (resolved.status === 'missing') resourceIssue('error', 'missingResource');
            if (resolved.status === 'unreadable') resourceIssue('error', 'unreadableMesh');
            if (resolved.status === 'ambiguous') resourceIssue('warning', 'ambiguousResource', resolved.paths.join(', '));
            if (resolved.status === 'external') resourceIssue('info', 'externalResource');
            if (resolved.resolution === 'viewerFallback') resourceIssue('info', 'fallbackResource', resolved.paths[0]);
            if (mesh.hasAttribute('scale')) {
                const scale = mesh.getAttribute('scale').trim().split(/\s+/).map(Number);
                if (!validVector(scale) || scale.some(v => v === 0)) resourceIssue('error', 'invalidScale');
                else if (scale.some(v => v < 0)) resourceIssue('warning', 'mirroredScale', JSON.stringify(scale));
                else if (mesh.matches('collision > geometry > mesh') && Math.max(...scale) / Math.min(...scale) > 1.001) {
                    resourceIssue('warning', 'nonuniformScale', JSON.stringify(scale));
                }
            }
        }
    } else add('info', 'noSourceXML', path, '', null);
    const unavailable = new Set(resources.filter(r => ['missing','unreadable'].includes(r.status)).map(r => r.reference));
    const collision = checkCollisions(model, declarations, unavailable, (severity, code, name, detail = '') => {
        issues.push({ severity, code, subject: name, link: name, detail });
    });
    const unique = issues.filter((issue, i) => issues.findIndex(other => other.code === issue.code && other.subject === issue.subject && other.detail === issue.detail && other.link === issue.link) === i);
    return { schemaVersion: 1, model: model.name, path, generatedAt: new Date().toISOString(),
        scope: 'URDF structure, resources and collision geometry. Mass, COM, inertia and material density screening on STL links. Bounds are link-local metres. Density uses g/cm³.',
        summary: { links: model.links.size, stlLinks: solids.size, joints: model.joints.size, errors: unique.filter(i => i.severity === 'error').length,
            warnings: unique.filter(i => i.severity === 'warning').length, info: unique.filter(i => i.severity === 'info').length },
        physics, measurements, materialDensities, collision, provenance, sourceChecks, resources, issues: unique };
}
