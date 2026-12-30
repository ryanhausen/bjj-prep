import * as THREE from 'three';
import { HAND_MAX_ROTATION, type DummyRig, type LimbRig } from '../dummy';
import { solveTwoBoneIK } from '../ik';
import {
  applyDummyPose,
  getPoseKeyframes,
  type AnimationKeyframeData,
  type DummyPoseData,
  type LimbPoseData,
  type ScenePoseData,
  type Vec3Tuple,
} from './pose';
import type { TechniqueContext } from './types';

export interface TimelineSegment {
  duration: number;
  from: number;
  to: number;
  startTime: number;
  endTime: number;
}

export interface SceneTimeline {
  keyframes: AnimationKeyframeData[];
  segments: TimelineSegment[];
  totalDuration: number;
  loop: boolean;
  /** Time in the cycle when each keyframe is first reached. */
  keyframeTimes: number[];
}

export interface AnimationSample {
  timeline: SceneTimeline;
  timeInCycle: number;
  segment: TimelineSegment;
  easedT: number;
  fromKf: AnimationKeyframeData;
  toKf: AnimationKeyframeData;
  activeKeyframeIndex: number;
}

const MIN_ANKLE_HEIGHT = 0.07;

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _eA = new THREE.Euler();
const _eB = new THREE.Euler();
const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _ankleWorld = new THREE.Vector3();

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t);
}

function lerpVec3(
  target: THREE.Vector3,
  a: Vec3Tuple,
  b: Vec3Tuple,
  t: number,
): void {
  _vA.set(a[0], a[1], a[2]);
  _vB.set(b[0], b[1], b[2]);
  target.lerpVectors(_vA, _vB, t);
}

function slerpEuler(
  target: THREE.Object3D,
  a: Vec3Tuple,
  b: Vec3Tuple,
  t: number,
): void {
  _eA.set(a[0], a[1], a[2]);
  _eB.set(b[0], b[1], b[2]);
  _qA.setFromEuler(_eA);
  _qB.setFromEuler(_eB);
  target.quaternion.slerpQuaternions(_qA, _qB, t);
}

function interpolateLimb(
  limb: LimbRig,
  a: LimbPoseData,
  b: LimbPoseData,
  t: number,
): void {
  slerpEuler(limb.upper, a.upper, b.upper, t);
  slerpEuler(limb.lower, a.lower, b.lower, t);
  slerpEuler(limb.end, a.end, b.end, t);
}

function interpolateDummy(
  rig: DummyRig,
  a: DummyPoseData,
  b: DummyPoseData,
  t: number,
): void {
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

  const leftGrip = THREE.MathUtils.lerp(a.leftHandGrip ?? 0, b.leftHandGrip ?? 0, t);
  const rightGrip = THREE.MathUtils.lerp(a.rightHandGrip ?? 0, b.rightHandGrip ?? 0, t);
  rig.leftHand.rotation.set(leftGrip * HAND_MAX_ROTATION, 0, 0);
  rig.rightHand.rotation.set(rightGrip * HAND_MAX_ROTATION, 0, 0);
}

export function enforceMatClearance(rig: DummyRig): void {
  rig.root.updateMatrixWorld(true);
  for (const leg of [rig.leftLeg, rig.rightLeg]) {
    leg.end.getWorldPosition(_ankleWorld);
    if (_ankleWorld.y < MIN_ANKLE_HEIGHT) {
      _ankleWorld.y = MIN_ANKLE_HEIGHT;
      solveTwoBoneIK(leg, _ankleWorld, true);
    }
  }
}

/**
 * Builds playback segments and keyframe timestamps from a pose's animation data.
 */
export function buildSceneTimeline(pose: ScenePoseData): SceneTimeline {
  const keyframes = getPoseKeyframes(pose);
  const loop = pose.animation?.loop !== false;

  if (keyframes.length <= 1) {
    return {
      keyframes,
      segments: [],
      totalDuration: 0,
      loop,
      keyframeTimes: [0],
    };
  }

  const segments: TimelineSegment[] = [];
  const keyframeTimes: number[] = new Array(keyframes.length).fill(0);
  let cursor = 0;

  keyframeTimes[0] = 0;
  const hold0 = Math.max(0, keyframes[0].hold ?? 0);
  if (hold0 > 0) {
    segments.push({
      duration: hold0,
      from: 0,
      to: 0,
      startTime: cursor,
      endTime: cursor + hold0,
    });
    cursor += hold0;
  }

  for (let i = 1; i < keyframes.length; i++) {
    const dur = Math.max(0, keyframes[i].duration ?? 0.6);
    if (dur > 0) {
      segments.push({
        duration: dur,
        from: i - 1,
        to: i,
        startTime: cursor,
        endTime: cursor + dur,
      });
      cursor += dur;
    }

    keyframeTimes[i] = cursor;

    const hold = Math.max(0, keyframes[i].hold ?? 0);
    if (hold > 0) {
      segments.push({
        duration: hold,
        from: i,
        to: i,
        startTime: cursor,
        endTime: cursor + hold,
      });
      cursor += hold;
    }
  }

  if (loop) {
    const returnDur = Math.max(0, keyframes[0].duration ?? 0.6);
    if (returnDur > 0) {
      segments.push({
        duration: returnDur,
        from: keyframes.length - 1,
        to: 0,
        startTime: cursor,
        endTime: cursor + returnDur,
      });
      cursor += returnDur;
    }
  }

  return {
    keyframes,
    segments,
    totalDuration: cursor,
    loop,
    keyframeTimes,
  };
}

export function sampleTimeline(
  timeline: SceneTimeline,
  elapsedSeconds: number,
): AnimationSample | null {
  if (timeline.segments.length === 0 || timeline.totalDuration <= 0) {
    return null;
  }

  const timeInCycle = timeline.loop
    ? ((elapsedSeconds % timeline.totalDuration) + timeline.totalDuration) %
      timeline.totalDuration
    : THREE.MathUtils.clamp(elapsedSeconds, 0, timeline.totalDuration);

  let chosen = timeline.segments[timeline.segments.length - 1];
  for (const seg of timeline.segments) {
    if (timeInCycle <= seg.endTime) {
      chosen = seg;
      break;
    }
  }

  const rawT =
    chosen.duration > 0 ? (timeInCycle - chosen.startTime) / chosen.duration : 1;
  const clampedT = THREE.MathUtils.clamp(rawT, 0, 1);
  const easedT = smoothstep(clampedT);
  const activeKeyframeIndex =
    chosen.from === chosen.to || clampedT < 0.5 ? chosen.from : chosen.to;

  return {
    timeline,
    timeInCycle,
    segment: chosen,
    easedT,
    fromKf: timeline.keyframes[chosen.from],
    toKf: timeline.keyframes[chosen.to],
    activeKeyframeIndex,
  };
}

export function evaluateSceneAnimation(
  ctx: TechniqueContext,
  pose: ScenePoseData,
  elapsedSeconds: number,
  options?: { enforceMatClearance?: boolean },
): AnimationSample | null {
  const timeline = buildSceneTimeline(pose);
  const sample = sampleTimeline(timeline, elapsedSeconds);

  if (!sample) {
    const kf = timeline.keyframes[0];
    if (kf) {
      applyDummyPose(ctx.red, kf.red);
      applyDummyPose(ctx.blue, kf.blue);
    }
    return null;
  }

  interpolateDummy(ctx.red, sample.fromKf.red, sample.toKf.red, sample.easedT);
  interpolateDummy(ctx.blue, sample.fromKf.blue, sample.toKf.blue, sample.easedT);

  if (options?.enforceMatClearance) {
    enforceMatClearance(ctx.red);
    enforceMatClearance(ctx.blue);
  }

  return sample;
}
