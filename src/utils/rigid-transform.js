import { Euler, Vector3 } from 'three';

export function isRigidTransform(matrix) {
    const e = matrix.elements;
    const x = new Vector3(e[0], e[1], e[2]);
    const y = new Vector3(e[4], e[5], e[6]);
    const z = new Vector3(e[8], e[9], e[10]);
    const tolerance = 1e-6;
    return e.every(Number.isFinite) && [x, y, z].every(axis => Math.abs(axis.length() - 1) < tolerance)
        && Math.abs(x.dot(y)) < tolerance && Math.abs(x.dot(z)) < tolerance && Math.abs(y.dot(z)) < tolerance
        && Math.abs(matrix.determinant() - 1) < tolerance;
}

export function measureLinkPose(reference, target) {
    reference.updateWorldMatrix(true, false);
    target.updateWorldMatrix(true, false);
    if (!isRigidTransform(reference.matrixWorld)) return null;

    // Express target coordinates in the reference link frame.
    const relative = reference.matrixWorld.clone().invert().multiply(target.matrixWorld);
    if (!isRigidTransform(relative)) return null;

    // Fixed-axis roll/pitch/yaw as used by URDF: Rz(yaw) Ry(pitch) Rx(roll).
    const { x, y, z } = new Euler().setFromRotationMatrix(relative, 'ZYX');
    return {
        xyz: new Vector3().setFromMatrixPosition(relative).toArray(),
        rpy: [x, y, z]
    };
}
