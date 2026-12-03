import {
    Box3, Box3Helper, BufferGeometry, Euler, Group, IcosahedronGeometry,
    LineBasicMaterial, LineSegments, Vector3, WireframeGeometry
} from 'three';
import { inertiaBoundsViolations } from '../inspection/BodyChecks.js';
import { principalAxes, principalMomentTolerance } from '../inspection/PhysicalProperties.js';
import { linkEnvelope, linkGeometry } from '../inspection/SolidGeometry.js';
import { healthColors } from './HealthHighlights.js';

const localAxes = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0), z: new Vector3(0, 0, 1) };
const boundsIssues = new Set(['comOutsideBounds', 'inertiaOutsideBounds', 'unusualDensity']);
const momentIssues = new Set(['negativeInertia', 'inertiaTriangle', 'degenerateInertia', 'masslessInertia']);

function declaredCenter(link, physics) {
    const validity = link.inertial?.sourceValidity;
    if (!physics?.origin || validity?.explicitCOM === false) return null;
    const declaration = link.threeObject.urdfNode;
    if (declaration && !declaration.querySelector(':scope > inertial > origin')?.getAttribute('xyz')?.trim()) return null;
    return new Vector3(...physics.origin);
}

function anomalousAxes(code, physics) {
    const axes = principalAxes(physics.inertia);
    const tolerance = principalMomentTolerance(axes.map(({ moment }) => moment));
    const rotation = new Euler(...physics.rpy, 'ZYX');
    return axes.flatMap(({ moment, direction }, i) => {
        // A repeated eigenvalue permits an entire eigenspace; its individual axes are undetermined.
        if (axes.some((other, j) => i !== j && Math.abs(moment - other.moment) <= tolerance)) return [];
        const flagged = {
            negativeInertia: moment < -tolerance,
            inertiaTriangle: i === 2,
            degenerateInertia: i === 0,
            masslessInertia: Math.abs(moment) > tolerance
        };
        return flagged[code] ? [direction.applyEuler(rotation)] : [];
    });
}

function collisionBounds(link, issue) {
    const { visual, collision } = linkGeometry(link);
    if (issue.code === 'missingCollision') return [linkEnvelope(link, visual)];
    const meshes = collision.map(group => ({ group, declaration: group.urdfNode?.querySelector('geometry > mesh') }));
    if (issue.code === 'collisionBudget') {
        return meshes.filter(({ declaration }) => declaration).map(({ group }) => linkEnvelope(link, [group]));
    }
    const matches = meshes.filter(({ declaration }) => declaration?.getAttribute('filename') === issue.subject);
    return matches.length === 1 ? [linkEnvelope(link, [matches[0].group])] : [];
}

export function createHealthEvidence(link, issue, report) {
    const measurement = report.measurements.find(item => item.link === link.name);
    const physics = report.physics.links.find(item => item.name === link.name);
    const bounds = measurement?.boundsM && new Box3(...measurement.boundsM.map(point => new Vector3(...point)));
    const center = declaredCenter(link, physics);
    const size = bounds?.getSize(new Vector3()).length() || 0.1;
    const color = healthColors[issue.severity];
    const group = new Group();
    group.name = 'health-evidence';
    group.userData.isDisplayHelper = true;

    const add = (name, object) => {
        object.name = name;
        object.raycast = () => {};
        object.renderOrder = 30;
        object.material.transparent = true;
        object.material.depthTest = false;
        object.material.depthWrite = false;
        object.material.toneMapped = false;
        group.add(object);
    };

    if (bounds && boundsIssues.has(issue.code)) add('health-envelope', new Box3Helper(bounds, color));
    if (['missingCollision', 'collisionBudget', 'nonuniformScale'].includes(issue.code)) {
        link.threeObject.updateWorldMatrix(true, true);
        for (const box of collisionBounds(link, issue).filter(Boolean)) add('health-envelope', new Box3Helper(box, color));
    }

    if (center && (['comOutsideBounds', 'inertiaOutsideBounds'].includes(issue.code) || momentIssues.has(issue.code))) {
        const shape = new IcosahedronGeometry(size * 0.025);
        const marker = new LineSegments(new WireframeGeometry(shape), new LineBasicMaterial({ color }));
        shape.dispose();
        marker.position.copy(center);
        add('health-declared-com', marker);
        const axes = issue.code === 'inertiaOutsideBounds' && bounds && physics.mass > 0 && physics.inertia
            ? inertiaBoundsViolations(bounds, physics).map(({ axis }) => localAxes[axis])
            : momentIssues.has(issue.code) && physics.inertia ? anomalousAxes(issue.code, physics) : [];
        if (axes.length) {
            const ends = axes.flatMap(axis => [center.clone().addScaledVector(axis, -size * 0.22),
                center.clone().addScaledVector(axis, size * 0.22)]);
            add('health-inertia-axes', new LineSegments(new BufferGeometry().setFromPoints(ends), new LineBasicMaterial({ color })));
        }
    }

    return group.children.length ? group : null;
}
