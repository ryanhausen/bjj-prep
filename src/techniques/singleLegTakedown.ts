import * as THREE from 'three';
import type { DummyRig, LimbRig } from '../dummy';
import { solveTwoBoneIK } from '../ik';
import {
  applyScenePose,
  type DummyPoseData,
  type LimbPoseData,
  type ScenePoseData,
  type Vec3Tuple,
} from './pose';
import singleLegPose from './poses/single-leg-takedown.json';
import type { TechniqueContext, TechniqueDefinition } from './types';

const basePose = singleLegPose as ScenePoseData;

interface AnimationKeyframe {
  red: DummyPoseData;
  blue: DummyPoseData;
  gripWeight: number;
  legGripT: number;
}

interface TimelineSegment {
  duration: number;
  from: number;
  to: number;
}

const KF_SHOT: AnimationKeyframe = {
  gripWeight: 1,
  legGripT: 0.28,
  red: {
    rootPosition: [-0.02, 0.0, -0.05],
    rootRotation: [0.0, 1.5708, 0.0],
    pelvisPosition: [0.0, 0.58, 0.0],
    pelvisRotation: [0.14, -0.06, 0.0],
    torsoRotation: [0.44, -0.08, 0.0],
    headRotation: [-0.42, 0.14, 0.0],
    leftArm: { upper: [-1.1358, 0.0515, -0.5047], lower: [-0.1187, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.9134, 0.5319, -0.0525], lower: [-0.7373, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.0705, 0.0967, 0.0454], lower: [1.425, 0.0, 0.0], end: [0.35, 0.0, 0.0] },
    rightLeg: { upper: [-1.4616, -0.1465, -0.0833], lower: [1.842, 0.0, 0.0], end: [0, 0, 0] },
  },
  blue: {
    rootPosition: [0.62, 0.0, 0.0],
    rootRotation: [0.0, -1.5708, 0.0],
    pelvisPosition: [0.0, 0.8, 0.0],
    pelvisRotation: [0.08, 0.0, 0.0],
    torsoRotation: [0.36, 0.0, 0.0],
    headRotation: [-0.25, 0.0, 0.0],
    leftArm: { upper: [-0.75, 0.1, 0.35], lower: [-1.05, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.65, -0.1, -0.3], lower: [-1.15, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.9362, 0.0504, 0.0867], lower: [1.0966, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-0.3956, -0.0715, -0.0876], lower: [1.1587, 0.0, 0.0], end: [0, 0, 0] },
  },
};

const KF_LIFT: AnimationKeyframe = {
  gripWeight: 1,
  legGripT: 0.68,
  red: {
    rootPosition: [0.06, 0.0, -0.03],
    rootRotation: [0.0, 1.6308, 0.0],
    pelvisPosition: [0.0, 0.77, 0.0],
    pelvisRotation: [0.06, -0.06, 0.0],
    torsoRotation: [0.3, -0.06, 0.0],
    headRotation: [-0.25, 0.12, 0.0],
    leftArm: { upper: [-0.5119, -0.2387, -0.6138], lower: [-0.1187, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [0.0123, 0.3951, -0.1996], lower: [-0.8261, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.4594, 0.0698, 0.0839], lower: [1.3009, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-0.8942, -0.0791, -0.0643], lower: [1.3266, 0.0, 0.0], end: [0, 0, 0] },
  },
  blue: {
    rootPosition: [0.74, 0.0, -0.02],
    rootRotation: [0.0, -1.6708, 0.0],
    pelvisPosition: [0.0, 0.86, 0.0],
    pelvisRotation: [-0.1, 0.0, 0.0],
    torsoRotation: [0.26, 0.14, 0.0],
    headRotation: [0.04, 0.0, 0.0],
    leftArm: { upper: [-0.85, 0.2, 0.45], lower: [-0.9, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.3, -0.25, -0.8], lower: [-0.7, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-1.42, -0.12, 0.24], lower: [0.85, 0.0, 0.0], end: [0.25, 0.0, 0.0] },
    rightLeg: { upper: [-0.3654, -0.081, -0.0673], lower: [0.9834, 0.0, 0.0], end: [0, 0, 0] },
  },
};

const KF_RUN_PIPE: AnimationKeyframe = {
  gripWeight: 1,
  legGripT: 0.72,
  red: {
    rootPosition: [0.12, 0.0, 0.08],
    rootRotation: [0.0, 1.9208, 0.0],
    pelvisPosition: [0.0, 0.58, 0.0],
    pelvisRotation: [0.12, 0.0, 0.0],
    torsoRotation: [0.48, 0.08, 0.0],
    headRotation: [-0.34, 0.05, 0.0],
    leftArm: { upper: [-0.4186, -0.3071, -0.503], lower: [-0.1187, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.2277, 0.4507, 0.0797], lower: [-0.1187, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.849, -0.0707, 0.1926], lower: [1.9337, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-1.1923, 0.1168, -0.152], lower: [1.9469, 0.0, 0.0], end: [0, 0, 0] },
  },
  blue: {
    rootPosition: [0.82, 0.0, -0.01],
    rootRotation: [0.0, -1.7308, 0.0],
    pelvisPosition: [0.0, 0.48, 0.0],
    pelvisRotation: [-0.78, 0.0, 0.0],
    torsoRotation: [0.35, 0.1, 0.0],
    headRotation: [0.25, 0.0, 0.0],
    leftArm: { upper: [-0.25, 0.0, 0.8], lower: [-0.6, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [0.25, 0.0, -0.88], lower: [-0.5, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.96, -0.15, 0.28], lower: [0.75, 0.0, 0.0], end: [0.25, 0.0, 0.0] },
    rightLeg: { upper: [-0.6729, 0.0615, -0.233], lower: [2.0947, 0.0, 0.0], end: [0, 0, 0] },
  },
};

const KF_FINISH: AnimationKeyframe = {
  gripWeight: 1,
  legGripT: 0.88,
  red: {
    rootPosition: [0.16, 0.0, 0.08],
    rootRotation: [0.0, 1.6708, 0.0],
    pelvisPosition: [0.0, 0.65, 0.0],
    pelvisRotation: [0.14, 0.0, 0.0],
    torsoRotation: [0.55, 0.0, 0.0],
    headRotation: [-0.34, 0.0, 0.0],
    leftArm: { upper: [-0.6592, -0.152, -0.5999], lower: [-0.1187, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.1065, 0.4034, -0.1995], lower: [-0.9719, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.7629, -0.02, 0.1641], lower: [1.7228, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-1.1277, 0.0057, -0.1129], lower: [1.7548, 0.0, 0.0], end: [0, 0, 0] },
  },
  blue: {
    rootPosition: [0.98, 0.0, 0.02],
    rootRotation: [0.0, -1.5708, 0.0],
    pelvisPosition: [0.0, 0.14, 0.0],
    pelvisRotation: [-1.45, 0.0, 0.0],
    torsoRotation: [0.26, 0.0, 0.0],
    headRotation: [0.28, 0.0, 0.0],
    leftArm: { upper: [-0.5, 0.1, 0.55], lower: [-0.85, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.05, -0.1, -0.82], lower: [-0.55, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-1.05, 0.0, 0.16], lower: [0.75, 0.0, 0.0], end: [0.25, 0.0, 0.0] },
    rightLeg: { upper: [-0.8694, 0.1345, -0.2383], lower: [1.7747, 0.0, 0.0], end: [0.2, 0.0, 0.0] },
  },
};

const KF_RESET_SIT: AnimationKeyframe = {
  gripWeight: 0,
  legGripT: 0.5,
  red: {
    rootPosition: [-0.22, 0.0, 0.03],
    rootRotation: [0.0, 1.5708, 0.0],
    pelvisPosition: [0.0, 0.85, 0.0],
    pelvisRotation: [0.06, 0.0, 0.0],
    torsoRotation: [0.24, 0.0, 0.0],
    headRotation: [-0.18, 0.0, 0.0],
    leftArm: { upper: [-0.35, 0.1, 0.2], lower: [-0.85, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.35, -0.1, -0.2], lower: [-0.85, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.3145, 0.0672, 0.1156], lower: [0.9409, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-0.74, -0.1069, -0.0306], lower: [0.944, 0.0, 0.0], end: [0, 0, 0] },
  },
  blue: {
    rootPosition: [0.78, 0.0, 0.0],
    rootRotation: [0.0, -1.5708, 0.0],
    pelvisPosition: [0.0, 0.42, 0.0],
    pelvisRotation: [-0.55, 0.0, 0.0],
    torsoRotation: [0.55, 0.0, 0.0],
    headRotation: [-0.1, 0.0, 0.0],
    leftArm: { upper: [-0.55, 0.1, 0.25], lower: [-0.9, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.55, -0.1, -0.25], lower: [-0.9, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-1.3454, -0.0871, 0.1215], lower: [2.1446, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-1.2199, 0.0951, -0.1398], lower: [2.2386, 0.0, 0.0], end: [0, 0, 0] },
  },
};

const KF_RESET_STAND: AnimationKeyframe = {
  gripWeight: 0,
  legGripT: 0.25,
  red: {
    rootPosition: [-0.44, 0.0, 0.0],
    rootRotation: [0.0, 1.5708, 0.0],
    pelvisPosition: [0.0, 0.85, 0.0],
    pelvisRotation: [0.06, 0.0, 0.0],
    torsoRotation: [0.24, 0.0, 0.0],
    headRotation: [-0.18, 0.0, 0.0],
    leftArm: { upper: [-0.45, 0.12, 0.2], lower: [-1.15, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.45, -0.12, -0.2], lower: [-1.15, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.2394, 0.084, 0.0761], lower: [0.899, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-0.7429, -0.0788, -0.0616], lower: [0.944, 0.0, 0.0], end: [0, 0, 0] },
  },
  blue: {
    rootPosition: [0.64, 0.0, 0.0],
    rootRotation: [0.0, -1.5708, 0.0],
    pelvisPosition: [0.0, 0.85, 0.0],
    pelvisRotation: [0.04, 0.0, 0.0],
    torsoRotation: [0.22, 0.0, 0.0],
    headRotation: [-0.15, 0.0, 0.0],
    leftArm: { upper: [-0.5, 0.12, 0.22], lower: [-1.1, 0.0, 0.0], end: [0, 0, 0] },
    rightArm: { upper: [-0.5, -0.12, -0.22], lower: [-1.1, 0.0, 0.0], end: [0, 0, 0] },
    leftLeg: { upper: [-0.7486, 0.0807, 0.0596], lower: [0.8934, 0.0, 0.0], end: [0, 0, 0] },
    rightLeg: { upper: [-0.2564, -0.0828, -0.0773], lower: [0.9248, 0.0, 0.0], end: [0, 0, 0] },
  },
};

const TIMELINE: ReadonlyArray<TimelineSegment> = [
  { duration: 0.55, from: 0, to: 0 }, // Hold wrestling stance
  { duration: 0.80, from: 0, to: 1 }, // Level change & penetration shot
  { duration: 0.90, from: 1, to: 2 }, // Stand up & elevate single leg
  { duration: 1.00, from: 2, to: 3 }, // Run the pipe / sweep
  { duration: 0.80, from: 3, to: 4 }, // Finish to the mat
  { duration: 1.40, from: 4, to: 4 }, // Hold takedown finish
  { duration: 0.75, from: 4, to: 5 }, // Reset A: Blue sits up
  { duration: 0.65, from: 5, to: 6 }, // Reset B: Stand up
  { duration: 0.50, from: 6, to: 0 }, // Reset C: Return to stance
];

const CYCLE_DURATION = TIMELINE.reduce((sum, seg) => sum + seg.duration, 0);
const MIN_ANKLE_HEIGHT = 0.07;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _eA = new THREE.Euler();
const _eB = new THREE.Euler();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _ankleWorld = new THREE.Vector3();
const _hipWorld = new THREE.Vector3();
const _kneeWorld = new THREE.Vector3();
const _gripCenter = new THREE.Vector3();
const _handTarget = new THREE.Vector3();
const _savedUpperQ = new THREE.Quaternion();
const _savedLowerQ = new THREE.Quaternion();

let animationTime = 0;

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerpVec3(target: THREE.Vector3, a: Vec3Tuple, b: Vec3Tuple, t: number): void {
  _vA.set(a[0], a[1], a[2]);
  _vB.set(b[0], b[1], b[2]);
  target.lerpVectors(_vA, _vB, t);
}

function slerpEuler(target: THREE.Object3D, a: Vec3Tuple, b: Vec3Tuple, t: number): void {
  _eA.set(a[0], a[1], a[2]);
  _eB.set(b[0], b[1], b[2]);
  _qA.setFromEuler(_eA);
  _qB.setFromEuler(_eB);
  target.quaternion.slerpQuaternions(_qA, _qB, t);
}

function interpolateLimb(limb: LimbRig, a: LimbPoseData, b: LimbPoseData, t: number): void {
  slerpEuler(limb.upper, a.upper, b.upper, t);
  slerpEuler(limb.lower, a.lower, b.lower, t);
  slerpEuler(limb.end, a.end, b.end, t);
}

function interpolateDummy(rig: DummyRig, a: DummyPoseData, b: DummyPoseData, t: number): void {
  lerpVec3(rig.root.position, a.rootPosition, b.rootPosition, t);
  slerpEuler(rig.root, a.rootRotation, b.rootRotation, t);
  lerpVec3(rig.pelvis.position, a.pelvisPosition, b.pelvisPosition, t);
  slerpEuler(rig.pelvis, a.pelvisRotation, b.pelvisRotation, t);
  slerpEuler(rig.torso, a.torsoRotation, b.torsoRotation, t);
  slerpEuler(rig.head, a.headRotation, b.headRotation, t);

  interpolateLimb(rig.leftArm, a.leftArm, b.leftArm, t);
  interpolateLimb(rig.rightArm, a.rightArm, b.rightArm, t);
  interpolateLimb(rig.leftLeg, a.leftLeg, b.leftLeg, t);
  interpolateLimb(rig.rightLeg, a.rightLeg, b.rightLeg, t);
}

function enforceMatClearance(rig: DummyRig): void {
  rig.root.updateMatrixWorld(true);
  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    leg.end.getWorldPosition(_ankleWorld);
    if (_ankleWorld.y < MIN_ANKLE_HEIGHT) {
      _ankleWorld.y = MIN_ANKLE_HEIGHT;
      solveTwoBoneIK(leg, _ankleWorld, true);
    }
  }
}

function solveArmGripWithWeight(
  arm: LimbRig,
  targetWorld: THREE.Vector3,
  gripWeight: number,
): void {
  _savedUpperQ.copy(arm.upper.quaternion);
  _savedLowerQ.copy(arm.lower.quaternion);

  solveTwoBoneIK(arm, targetWorld, false);

  if (gripWeight < 1) {
    arm.upper.quaternion.slerpQuaternions(_savedUpperQ, arm.upper.quaternion, gripWeight);
    arm.lower.quaternion.slerpQuaternions(_savedLowerQ, arm.lower.quaternion, gripWeight);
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

  _handTarget.set(_gripCenter.x + thighWrapBias, _gripCenter.y, _gripCenter.z - 0.05);
  solveArmGripWithWeight(ctx.red.leftArm, _handTarget, gripWeight);

  _handTarget.set(_gripCenter.x + thighWrapBias, _gripCenter.y, _gripCenter.z + 0.05);
  solveArmGripWithWeight(ctx.red.rightArm, _handTarget, gripWeight);
}

function sampleSegment(timeInCycle: number): {
  segment: TimelineSegment;
  easedT: number;
} {
  let cursor = 0;
  for (const segment of TIMELINE) {
    if (timeInCycle <= cursor + segment.duration) {
      const rawT = segment.duration > 0 ? (timeInCycle - cursor) / segment.duration : 1;
      return { segment, easedT: smoothstep(THREE.MathUtils.clamp(rawT, 0, 1)) };
    }
    cursor += segment.duration;
  }
  const last = TIMELINE[TIMELINE.length - 1];
  return { segment: last, easedT: 1 };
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
    animationTime = 0;
    applyScenePose(ctx, basePose);
  },
  update(ctx, elapsedSeconds, deltaSeconds, activePose) {
    if (elapsedSeconds < 0.05) {
      animationTime = 0;
    } else {
      animationTime += THREE.MathUtils.clamp(deltaSeconds, 0, 0.05);
    }

    const startPose = activePose ?? basePose;
    const keyframes: ReadonlyArray<AnimationKeyframe> = [
      {
        red: startPose.red,
        blue: startPose.blue,
        gripWeight: 0,
        legGripT: 0.25,
      },
      KF_SHOT,
      KF_LIFT,
      KF_RUN_PIPE,
      KF_FINISH,
      KF_RESET_SIT,
      KF_RESET_STAND,
    ];

    const timeInCycle = animationTime % CYCLE_DURATION;
    const { segment, easedT } = sampleSegment(timeInCycle);
    const fromKf = keyframes[segment.from];
    const toKf = keyframes[segment.to];

    interpolateDummy(ctx.red, fromKf.red, toKf.red, easedT);
    interpolateDummy(ctx.blue, fromKf.blue, toKf.blue, easedT);

    enforceMatClearance(ctx.red);
    enforceMatClearance(ctx.blue);

    const gripWeight = THREE.MathUtils.lerp(fromKf.gripWeight, toKf.gripWeight, easedT);
    const legGripT = THREE.MathUtils.lerp(fromKf.legGripT, toKf.legGripT, easedT);
    applyLegGripIK(ctx, gripWeight, legGripT);
  },
};
