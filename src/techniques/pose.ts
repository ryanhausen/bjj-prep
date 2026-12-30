import { HAND_MAX_ROTATION, type DummyRig } from '../dummy';
import type { TechniqueContext } from './types';

export type Vec3Tuple = [number, number, number];

export interface LimbPoseData {
  upper: Vec3Tuple;
  lower: Vec3Tuple;
  end: Vec3Tuple;
}

export interface DummyPoseData {
  rootPosition: Vec3Tuple;
  rootRotation: Vec3Tuple;
  pelvisPosition: Vec3Tuple;
  pelvisRotation: Vec3Tuple;
  torsoRotation: Vec3Tuple;
  headRotation: Vec3Tuple;
  leftArm: LimbPoseData;
  rightArm: LimbPoseData;
  leftLeg: LimbPoseData;
  rightLeg: LimbPoseData;
  /** Normalized hand curl (0 = open, 1 = closed fist). */
  leftHandGrip?: number;
  rightHandGrip?: number;
}

export interface AnimationKeyframeData {
  name?: string;
  /** Transition duration in seconds into this keyframe from the previous keyframe. */
  duration: number;
  /** Optional hold duration in seconds at this keyframe. */
  hold?: number;
  red: DummyPoseData;
  blue: DummyPoseData;
  /** Optional technique-specific leg-grip IK hint. */
  gripWeight?: number;
  legGripT?: number;
}

export interface SceneAnimationData {
  keyframes: AnimationKeyframeData[];
  /** Defaults to true when omitted. */
  loop?: boolean;
}

export interface ScenePoseData {
  red: DummyPoseData;
  blue: DummyPoseData;
  cameraPosition?: Vec3Tuple;
  controlsTarget?: Vec3Tuple;
  animation?: SceneAnimationData;
}

const STORAGE_PREFIX = 'bjj-prep:pose:';

function round4(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function toTuple(v: { x: number; y: number; z: number }): Vec3Tuple {
  return [round4(v.x), round4(v.y), round4(v.z)];
}

export function extractDummyPose(rig: DummyRig): DummyPoseData {
  const data: DummyPoseData = {
    rootPosition: toTuple(rig.root.position),
    rootRotation: toTuple(rig.root.rotation),
    pelvisPosition: toTuple(rig.pelvis.position),
    pelvisRotation: toTuple(rig.pelvis.rotation),
    torsoRotation: toTuple(rig.torso.rotation),
    headRotation: toTuple(rig.head.rotation),
    leftArm: {
      upper: toTuple(rig.leftArm.upper.rotation),
      lower: toTuple(rig.leftArm.lower.rotation),
      end: toTuple(rig.leftArm.end.rotation),
    },
    rightArm: {
      upper: toTuple(rig.rightArm.upper.rotation),
      lower: toTuple(rig.rightArm.lower.rotation),
      end: toTuple(rig.rightArm.end.rotation),
    },
    leftLeg: {
      upper: toTuple(rig.leftLeg.upper.rotation),
      lower: toTuple(rig.leftLeg.lower.rotation),
      end: toTuple(rig.leftLeg.end.rotation),
    },
    rightLeg: {
      upper: toTuple(rig.rightLeg.upper.rotation),
      lower: toTuple(rig.rightLeg.lower.rotation),
      end: toTuple(rig.rightLeg.end.rotation),
    },
  };

  const leftHandGrip = round4(
    Math.max(0, Math.min(1, rig.leftHand.rotation.x / HAND_MAX_ROTATION)),
  );
  const rightHandGrip = round4(
    Math.max(0, Math.min(1, rig.rightHand.rotation.x / HAND_MAX_ROTATION)),
  );
  if (leftHandGrip > 0) data.leftHandGrip = leftHandGrip;
  if (rightHandGrip > 0) data.rightHandGrip = rightHandGrip;

  return data;
}

export function applyDummyPose(rig: DummyRig, pose: DummyPoseData): void {
  rig.root.position.set(...pose.rootPosition);
  rig.root.rotation.set(...pose.rootRotation);
  rig.pelvis.position.set(...pose.pelvisPosition);
  rig.pelvis.rotation.set(...pose.pelvisRotation);
  rig.torso.rotation.set(...pose.torsoRotation);
  rig.head.rotation.set(...pose.headRotation);

  rig.leftArm.upper.rotation.set(...pose.leftArm.upper);
  rig.leftArm.lower.rotation.set(...pose.leftArm.lower);
  rig.leftArm.end.rotation.set(...pose.leftArm.end);

  rig.rightArm.upper.rotation.set(...pose.rightArm.upper);
  rig.rightArm.lower.rotation.set(...pose.rightArm.lower);
  rig.rightArm.end.rotation.set(...pose.rightArm.end);

  rig.leftLeg.upper.rotation.set(...pose.leftLeg.upper);
  rig.leftLeg.lower.rotation.set(...pose.leftLeg.lower);
  rig.leftLeg.end.rotation.set(...pose.leftLeg.end);

  rig.rightLeg.upper.rotation.set(...pose.rightLeg.upper);
  rig.rightLeg.lower.rotation.set(...pose.rightLeg.lower);
  rig.rightLeg.end.rotation.set(...pose.rightLeg.end);

  rig.leftHand.rotation.set((pose.leftHandGrip ?? 0) * HAND_MAX_ROTATION, 0, 0);
  rig.rightHand.rotation.set((pose.rightHandGrip ?? 0) * HAND_MAX_ROTATION, 0, 0);

  rig.sync();
}

export function extractScenePose(
  ctx: TechniqueContext,
  includeCamera = true,
): ScenePoseData {
  const data: ScenePoseData = {
    red: extractDummyPose(ctx.red),
    blue: extractDummyPose(ctx.blue),
  };

  if (includeCamera) {
    data.cameraPosition = toTuple(ctx.camera.position);
    data.controlsTarget = toTuple(ctx.controls.target);
  }

  return data;
}

export function clonePoseData<T>(data: T): T {
  return JSON.parse(JSON.stringify(data)) as T;
}

export function getPoseKeyframes(pose: ScenePoseData): AnimationKeyframeData[] {
  if (pose.animation && pose.animation.keyframes.length > 0) {
    return pose.animation.keyframes;
  }
  return [
    {
      name: 'Pose 1',
      duration: 0.6,
      hold: 0,
      red: pose.red,
      blue: pose.blue,
    },
  ];
}

export function applyKeyframePose(
  ctx: TechniqueContext,
  pose: ScenePoseData,
  keyframeIndex: number,
  applyCamera = false,
): void {
  const keyframes = getPoseKeyframes(pose);
  const clampedIndex = Math.max(0, Math.min(keyframeIndex, keyframes.length - 1));
  const kf = keyframes[clampedIndex];
  applyDummyPose(ctx.red, kf.red);
  applyDummyPose(ctx.blue, kf.blue);

  if (applyCamera && pose.cameraPosition && pose.controlsTarget) {
    ctx.camera.position.set(...pose.cameraPosition);
    ctx.controls.target.set(...pose.controlsTarget);
    ctx.controls.update();
  }
}

export function applyScenePose(
  ctx: TechniqueContext,
  pose: ScenePoseData,
  applyCamera = true,
): void {
  applyDummyPose(ctx.red, pose.red);
  applyDummyPose(ctx.blue, pose.blue);

  if (applyCamera && pose.cameraPosition && pose.controlsTarget) {
    ctx.camera.position.set(...pose.cameraPosition);
    ctx.controls.target.set(...pose.controlsTarget);
    ctx.controls.update();
  }
}

export function loadLocalPose(techniqueId: string): ScenePoseData | null {
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${techniqueId}`);
    if (!raw) return null;
    return JSON.parse(raw) as ScenePoseData;
  } catch {
    return null;
  }
}

export function saveLocalPose(techniqueId: string, pose: ScenePoseData): void {
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${techniqueId}`,
      JSON.stringify(pose),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function clearLocalPose(techniqueId: string): void {
  try {
    window.localStorage.removeItem(`${STORAGE_PREFIX}${techniqueId}`);
  } catch {
    // Ignore storage errors
  }
}
