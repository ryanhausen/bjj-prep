import * as THREE from 'three';
import type { LimbRig } from '../dummy';
import { solveTwoBoneIK } from '../ik';
import { evaluateSceneAnimation } from './animation';
import { applyScenePose, type ScenePoseData } from './pose';
import singleLegPose from './poses/single-leg-takedown.json';
import type { TechniqueContext, TechniqueDefinition } from './types';

const basePose = singleLegPose as ScenePoseData;

const _ankleWorld = new THREE.Vector3();
const _hipWorld = new THREE.Vector3();
const _kneeWorld = new THREE.Vector3();
const _gripCenter = new THREE.Vector3();
const _handTarget = new THREE.Vector3();
const _savedUpperQ = new THREE.Quaternion();
const _savedLowerQ = new THREE.Quaternion();

function solveArmGripWithWeight(
  arm: LimbRig,
  targetWorld: THREE.Vector3,
  gripWeight: number,
): void {
  _savedUpperQ.copy(arm.upper.quaternion);
  _savedLowerQ.copy(arm.lower.quaternion);

  solveTwoBoneIK(arm, targetWorld, false);

  if (gripWeight < 1) {
    arm.upper.quaternion.slerpQuaternions(
      _savedUpperQ,
      arm.upper.quaternion,
      gripWeight,
    );
    arm.lower.quaternion.slerpQuaternions(
      _savedLowerQ,
      arm.lower.quaternion,
      gripWeight,
    );
  }
}

function applyLegGripIK(
  ctx: TechniqueContext,
  gripWeight: number,
  legGripT: number,
): void {
  if (gripWeight <= 0.001) return;

  ctx.blue.root.updateMatrixWorld(true);
  ctx.red.root.updateMatrixWorld(true);

  ctx.blue.leftLeg.upper.getWorldPosition(_hipWorld);
  ctx.blue.leftLeg.lower.getWorldPosition(_kneeWorld);
  ctx.blue.leftLeg.end.getWorldPosition(_ankleWorld);

  if (legGripT < 0.5) {
    _gripCenter.lerpVectors(_hipWorld, _kneeWorld, legGripT / 0.5);
  } else {
    _gripCenter.lerpVectors(_kneeWorld, _ankleWorld, (legGripT - 0.5) / 0.5);
  }

  // Slight forward offset on the thigh during the penetration shot so arms wrap behind the leg.
  const thighWrapBias = legGripT < 0.5 ? 0.04 * (1 - legGripT / 0.5) : 0;

  _handTarget.set(
    _gripCenter.x + thighWrapBias,
    _gripCenter.y,
    _gripCenter.z - 0.05,
  );
  solveArmGripWithWeight(ctx.red.leftArm, _handTarget, gripWeight);

  _handTarget.set(
    _gripCenter.x + thighWrapBias,
    _gripCenter.y,
    _gripCenter.z + 0.05,
  );
  solveArmGripWithWeight(ctx.red.rightArm, _handTarget, gripWeight);
}

export const singleLegTakedownTechnique: TechniqueDefinition = {
  id: 'single-leg-takedown',
  name: 'Single Leg Takedown',
  category: 'takedowns',
  subtitle: 'Wrestling Takedown Transition',
  description:
    'A fundamental standing takedown where the attacker changes levels and penetrates to isolate one of the opponent’s legs, keeping the head tight on the inside while elevating the trapped leg and circling (“running the pipe”) to bring the opponent down to the mat.',
  bjjGraphUrl: 'https://bjjgraph.org/Transitions/Single-Leg-Takedown/Attacker',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
  update(ctx, elapsedSeconds, _deltaSeconds, activePose) {
    const pose = activePose ?? basePose;
    const sample = evaluateSceneAnimation(ctx, pose, elapsedSeconds, {
      enforceMatClearance: true,
    });
    if (!sample) return;

    const fromWeight = sample.fromKf.gripWeight ?? 0;
    const toWeight = sample.toKf.gripWeight ?? 0;
    if (fromWeight > 0.001 || toWeight > 0.001) {
      const gripWeight = THREE.MathUtils.lerp(
        fromWeight,
        toWeight,
        sample.easedT,
      );
      const legGripT = THREE.MathUtils.lerp(
        sample.fromKf.legGripT ?? 0.5,
        sample.toKf.legGripT ?? 0.5,
        sample.easedT,
      );
      applyLegGripIK(ctx, gripWeight, legGripT);
    }
  },
};
