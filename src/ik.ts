import * as THREE from 'three';
import type { LimbRig } from './dummy';

const _currTipWorld = new THREE.Vector3();
const _currLowerWorld = new THREE.Vector3();
const _deltaQ = new THREE.Quaternion();
const _basisMat = new THREE.Matrix4();

/**
 * Rotates `pivot` around its attachment point so that `childTip` aims toward `targetWorldPos`.
 * Keeps `pivot` and `childTip` contiguously attached at their fixed joint offsets.
 */
export function aimJointAtWorldTarget(
  pivot: THREE.Object3D,
  childTip: THREE.Object3D,
  targetWorldPos: THREE.Vector3,
): void {
  const parent = pivot.parent;
  pivot.updateWorldMatrix(true, true);

  childTip.getWorldPosition(_currTipWorld);

  const pivotLocal = pivot.position.clone();
  const currTipLocal = parent
    ? parent.worldToLocal(_currTipWorld.clone())
    : _currTipWorld.clone();
  const targetLocal = parent
    ? parent.worldToLocal(targetWorldPos.clone())
    : targetWorldPos.clone();

  const currDir = currTipLocal.sub(pivotLocal);
  const targetDir = targetLocal.sub(pivotLocal);

  if (currDir.lengthSq() < 1e-8 || targetDir.lengthSq() < 1e-8) {
    return;
  }

  currDir.normalize();
  targetDir.normalize();

  _deltaQ.setFromUnitVectors(currDir, targetDir);
  pivot.quaternion.premultiply(_deltaQ).normalize();
  pivot.updateMatrixWorld(true);
}

/**
 * Solves 2-bone inverse kinematics for a limb (`upper` -> `lower` -> `end`)
 * so `end` reaches toward `targetWorldPos` while keeping segment lengths fixed.
 */
export function solveTwoBoneIK(
  limb: LimbRig,
  targetWorldPos: THREE.Vector3,
  isLeg: boolean,
): void {
  const parent = limb.upper.parent;
  if (!parent) return;

  parent.updateWorldMatrix(true, true);

  const origin = limb.upper.position;
  const target = parent.worldToLocal(targetWorldPos.clone());
  const toTarget = target.sub(origin);
  const rawDist = toTarget.length();

  const l1 = limb.upperLength;
  const l2 = limb.lowerLength;
  const minDist = Math.abs(l1 - l2) + 0.002;
  const maxDist = l1 + l2 - 0.001;
  const dist = THREE.MathUtils.clamp(rawDist, minDist, maxDist);

  const u =
    rawDist > 1e-6
      ? toTarget.clone().divideScalar(rawDist)
      : new THREE.Vector3(0, -1, 0);

  const cosAlpha = THREE.MathUtils.clamp(
    (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist),
    -1,
    1,
  );
  const alpha = Math.acos(cosAlpha);

  const cosBeta = THREE.MathUtils.clamp(
    (l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2),
    -1,
    1,
  );
  const beta = Math.acos(cosBeta);
  const bendAngle = Math.PI - beta;

  // Preserve current bend plane only when the joint is already bent; otherwise use anatomical bend direction.
  const pole = new THREE.Vector3();
  if (Math.abs(limb.lower.rotation.x) > 0.05) {
    limb.lower.getWorldPosition(_currLowerWorld);
    const currLowerLocal = parent.worldToLocal(_currLowerWorld.clone());
    const currOffset = currLowerLocal.sub(origin);
    pole.copy(currOffset).sub(u.clone().multiplyScalar(currOffset.dot(u)));
  }

  if (pole.lengthSq() < 1e-4) {
    const fallback = new THREE.Vector3(0, 0, isLeg ? 1 : -1);
    pole.copy(fallback).sub(u.clone().multiplyScalar(fallback.dot(u)));
    if (pole.lengthSq() < 1e-4) {
      const sideFallback = new THREE.Vector3(1, 0, 0);
      pole.copy(sideFallback).sub(u.clone().multiplyScalar(sideFallback.dot(u)));
    }
  }
  pole.normalize();

  const upperDir = u
    .clone()
    .multiplyScalar(Math.cos(alpha))
    .addScaledVector(pole, Math.sin(alpha));

  const yAxis = upperDir.clone().negate();
  const zInPlane = u
    .clone()
    .multiplyScalar(-Math.sin(alpha))
    .addScaledVector(pole, Math.cos(alpha));
  const zAxis = isLeg ? zInPlane : zInPlane.negate();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  zAxis.crossVectors(xAxis, yAxis).normalize();

  _basisMat.makeBasis(xAxis, yAxis, zAxis);
  limb.upper.quaternion.setFromRotationMatrix(_basisMat);
  limb.lower.rotation.set(isLeg ? bendAngle : -bendAngle, 0, 0);
  limb.upper.updateMatrixWorld(true);
}
