import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface DummyOptions {
  color: number;
  jointColor?: number;
}

export interface LimbRig {
  upper: THREE.Group;
  lower: THREE.Group;
  end: THREE.Group;
  upperLength: number;
  lowerLength: number;
}

export type DummyJointName =
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'leftArm.upper'
  | 'leftArm.lower'
  | 'leftArm.end'
  | 'leftHand'
  | 'rightArm.upper'
  | 'rightArm.lower'
  | 'rightArm.end'
  | 'rightHand'
  | 'leftLeg.upper'
  | 'leftLeg.lower'
  | 'leftLeg.end'
  | 'rightLeg.upper'
  | 'rightLeg.lower'
  | 'rightLeg.end';

/** Proxy rotation angle (radians) representing a fully closed fist. */
export const HAND_MAX_ROTATION = Math.PI / 2;

export interface DummyRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: LimbRig;
  rightArm: LimbRig;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
  /** Copies the current proxy-joint rotations onto the FBX skeleton. */
  sync(): void;
  getJointBone(joint: DummyJointName): THREE.Bone | null;
  getJointTip(joint: DummyJointName): THREE.Object3D | null;
  pickJointFromSkin(mesh: THREE.SkinnedMesh, faceIndex: number): DummyJointName | null;
}

type BodyJointName = Exclude<DummyJointName, 'leftHand' | 'rightHand'>;

const BODY_JOINT_NAMES: ReadonlyArray<BodyJointName> = [
  'pelvis',
  'torso',
  'head',
  'leftArm.upper',
  'leftArm.lower',
  'leftArm.end',
  'rightArm.upper',
  'rightArm.lower',
  'rightArm.end',
  'leftLeg.upper',
  'leftLeg.lower',
  'leftLeg.end',
  'rightLeg.upper',
  'rightLeg.lower',
  'rightLeg.end',
];

export const DUMMY_JOINT_NAMES: ReadonlyArray<DummyJointName> = [
  ...BODY_JOINT_NAMES,
  'leftHand',
  'rightHand',
];

// Mixamo Y Bot skeleton bones that back each poseable body joint.
const JOINT_BONE_NAMES: Record<BodyJointName, string> = {
  pelvis: 'mixamorigHips',
  torso: 'mixamorigSpine',
  head: 'mixamorigHead',
  'leftArm.upper': 'mixamorigLeftArm',
  'leftArm.lower': 'mixamorigLeftForeArm',
  'leftArm.end': 'mixamorigLeftHand',
  'rightArm.upper': 'mixamorigRightArm',
  'rightArm.lower': 'mixamorigRightForeArm',
  'rightArm.end': 'mixamorigRightHand',
  'leftLeg.upper': 'mixamorigLeftUpLeg',
  'leftLeg.lower': 'mixamorigLeftLeg',
  'leftLeg.end': 'mixamorigLeftFoot',
  'rightLeg.upper': 'mixamorigRightUpLeg',
  'rightLeg.lower': 'mixamorigRightLeg',
  'rightLeg.end': 'mixamorigRightFoot',
};

// Far end of each joint, used to pick a joint from a raycast hit.
const JOINT_TIP_BONE_NAMES: Record<BodyJointName, string> = {
  pelvis: 'mixamorigSpine',
  torso: 'mixamorigSpine2',
  head: 'mixamorigHeadTop_End',
  'leftArm.upper': 'mixamorigLeftForeArm',
  'leftArm.lower': 'mixamorigLeftHand',
  'leftArm.end': 'mixamorigLeftHandMiddle1',
  'rightArm.upper': 'mixamorigRightForeArm',
  'rightArm.lower': 'mixamorigRightHand',
  'rightArm.end': 'mixamorigRightHandMiddle1',
  'leftLeg.upper': 'mixamorigLeftLeg',
  'leftLeg.lower': 'mixamorigLeftFoot',
  'leftLeg.end': 'mixamorigLeftToeBase',
  'rightLeg.upper': 'mixamorigRightLeg',
  'rightLeg.lower': 'mixamorigRightFoot',
  'rightLeg.end': 'mixamorigRightToeBase',
};

const MODEL_URL = new URL('./assets/y_bot.fbx', import.meta.url).href;

let templatePromise: Promise<THREE.Group> | null = null;

function loadTemplate(): Promise<THREE.Group> {
  templatePromise ??= new FBXLoader().loadAsync(MODEL_URL);
  return templatePromise;
}

interface JointMapping {
  proxy: THREE.Object3D;
  bone: THREE.Bone;
  restParentQuaternionInverse: THREE.Quaternion;
  restBoneQuaternion: THREE.Quaternion;
  neutralParentInverse: THREE.Quaternion;
  neutral: THREE.Quaternion;
}

interface FingerBonePose {
  bone: THREE.Bone;
  restQuaternion: THREE.Quaternion;
  curlEuler: THREE.Euler;
}

const FINGER_CURL_ANGLES: ReadonlyArray<readonly [string, number]> = [
  ['Index1', 1.4],
  ['Index2', 1.6],
  ['Index3', 1.2],
  ['Middle1', 1.4],
  ['Middle2', 1.6],
  ['Middle3', 1.2],
  ['Ring1', 1.4],
  ['Ring2', 1.6],
  ['Ring3', 1.2],
  ['Pinky1', 1.4],
  ['Pinky2', 1.6],
  ['Pinky3', 1.2],
];

const THUMB_CURL_ANGLES: ReadonlyArray<readonly [string, number, number]> = [
  ['Thumb1', -0.1, -0.7],
  ['Thumb2', 0, -0.5],
  ['Thumb3', 0, -0.4],
];

interface BoneLookup {
  driven: Map<BodyJointName, THREE.Bone>;
  tips: Map<BodyJointName, THREE.Object3D>;
  leftFingers: FingerBonePose[];
  rightFingers: FingerBonePose[];
  skinBoneNameToJoint: Map<string, DummyJointName>;
}

const FINGER_BONE_PATTERN = /^mixamorig(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)/;

function collectFingerBones(
  outerBoneByName: Map<string, THREE.Object3D>,
  side: 'Left' | 'Right',
): FingerBonePose[] {
  const zSign = side === 'Left' ? 1 : -1;
  const bones: FingerBonePose[] = [];

  for (const [suffix, xAngle] of FINGER_CURL_ANGLES) {
    const bone = outerBoneByName.get(`mixamorig${side}Hand${suffix}`) as THREE.Bone | undefined;
    if (!bone) continue;
    bones.push({
      bone,
      restQuaternion: bone.quaternion.clone(),
      curlEuler: new THREE.Euler(xAngle, 0, 0),
    });
  }

  for (const [suffix, xAngle, zAngle] of THUMB_CURL_ANGLES) {
    const bone = outerBoneByName.get(`mixamorig${side}Hand${suffix}`) as THREE.Bone | undefined;
    if (!bone) continue;
    bones.push({
      bone,
      restQuaternion: bone.quaternion.clone(),
      curlEuler: new THREE.Euler(xAngle, 0, zSign * zAngle),
    });
  }

  return bones;
}

function collectBones(model: THREE.Object3D): BoneLookup | null {
  let skinned: THREE.SkinnedMesh | null = null;
  model.traverse((child) => {
    if (!skinned && (child as THREE.SkinnedMesh).isSkinnedMesh) {
      skinned = child as THREE.SkinnedMesh;
    }
  });
  if (!skinned) return null;

  const skinnedMesh = skinned as THREE.SkinnedMesh;
  const skinnedBoneByName = new Map<string, THREE.Bone>();
  for (const bone of skinnedMesh.skeleton.bones) {
    skinnedBoneByName.set(bone.name, bone);
  }

  const outerBoneByName = new Map<string, THREE.Object3D>();
  model.traverse((child) => {
    if (!(child as THREE.Bone).isBone) return;
    // FBXLoader nests a bound "leaf" bone under a transform bone of the same name.
    if (child.parent && child.parent.name === child.name) return;
    outerBoneByName.set(child.name, child);
  });

  const driven = new Map<BodyJointName, THREE.Bone>();
  const tips = new Map<BodyJointName, THREE.Object3D>();
  for (const joint of BODY_JOINT_NAMES) {
    const name = JOINT_BONE_NAMES[joint];
    // Rotating the skin-bound leaf bone does not move the rest of the chain,
    // so drive the outer transform bone and let the leaf follow it.
    const skinnedBone = skinnedBoneByName.get(name);
    const bone =
      skinnedBone?.parent && (skinnedBone.parent as THREE.Bone).isBone
        ? (skinnedBone.parent as THREE.Bone)
        : (outerBoneByName.get(name) as THREE.Bone | undefined);
    if (!bone) return null;
    driven.set(joint, bone);

    const tip = outerBoneByName.get(JOINT_TIP_BONE_NAMES[joint]);
    if (tip) tips.set(joint, tip);
  }

  const leftFingers = collectFingerBones(outerBoneByName, 'Left');
  const rightFingers = collectFingerBones(outerBoneByName, 'Right');

  // Map every skin-bound bone to the closest poseable joint by walking its
  // transform-bone ancestry. Finger bones map directly to leftHand/rightHand
  // so clicking fingers opens/closes the hand while clicking the palm/wrist
  // selects the wrist joint.
  const drivenNameToJoint = new Map<string, DummyJointName>();
  for (const [joint, bone] of driven) drivenNameToJoint.set(bone.name, joint);

  const skinBoneNameToJoint = new Map<string, DummyJointName>();
  model.traverse((child) => {
    const skinnedMesh = child as THREE.SkinnedMesh;
    if (!skinnedMesh.isSkinnedMesh) return;
    for (const bone of skinnedMesh.skeleton.bones) {
      const fingerMatch = FINGER_BONE_PATTERN.exec(bone.name);
      if (fingerMatch) {
        skinBoneNameToJoint.set(
          bone.name,
          fingerMatch[1] === 'Left' ? 'leftHand' : 'rightHand',
        );
        continue;
      }

      let current: THREE.Object3D | null = bone;
      while (current) {
        const joint = drivenNameToJoint.get(current.name);
        if (joint) {
          skinBoneNameToJoint.set(bone.name, joint);
          break;
        }
        current = current.parent;
      }
    }
  });

  return { driven, tips, leftFingers, rightFingers, skinBoneNameToJoint };
}

/** Rest-pose world quaternions are needed to convert proxy rotations onto the skeleton. */
function readRestPose(model: THREE.Object3D, lookups: BoneLookup): Map<BodyJointName, {
  parentInverse: THREE.Quaternion;
  bone: THREE.Quaternion;
}> {
  model.updateMatrixWorld(true);
  const result = new Map<BodyJointName, { parentInverse: THREE.Quaternion; bone: THREE.Quaternion }>();
  for (const joint of BODY_JOINT_NAMES) {
    const bone = lookups.driven.get(joint);
    if (!bone || !bone.parent) continue;
    result.set(joint, {
      parentInverse: bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert(),
      bone: bone.getWorldQuaternion(new THREE.Quaternion()),
    });
  }
  return result;
}

const NONE = new THREE.Quaternion();
const ARM_NEUTRAL_LEFT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  -Math.PI / 2,
);
const ARM_NEUTRAL_RIGHT = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  Math.PI / 2,
);

function neutralFor(joint: DummyJointName): THREE.Quaternion {
  if (joint.startsWith('leftArm')) return ARM_NEUTRAL_LEFT;
  if (joint.startsWith('rightArm')) return ARM_NEUTRAL_RIGHT;
  return NONE;
}

function neutralForParent(joint: DummyJointName): THREE.Quaternion {
  if (joint === 'leftArm.lower' || joint === 'leftArm.end') {
    return ARM_NEUTRAL_LEFT;
  }
  if (joint === 'rightArm.lower' || joint === 'rightArm.end') {
    return ARM_NEUTRAL_RIGHT;
  }
  return NONE;
}

function makeProxyRig(): {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: LimbRig;
  rightArm: LimbRig;
  leftHand: THREE.Group;
  rightHand: THREE.Group;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
} {
  const root = new THREE.Group();

  // Proxy joints keep the exact hierarchy/neutral pose the saved pose data was authored against.
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  const torso = new THREE.Group();
  torso.position.set(0, 0.11, 0);
  pelvis.add(torso);

  const head = new THREE.Group();
  head.position.set(0, 0.48, 0);
  torso.add(head);

  function buildArm(side: 1 | -1): LimbRig {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225, 0.35, 0);
    shoulder.rotation.set(-0.06, 0, side * 0.07);
    torso.add(shoulder);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    elbow.rotation.set(-0.18, 0, 0);
    shoulder.add(elbow);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.27, 0);
    elbow.add(wrist);

    return {
      upper: shoulder,
      lower: elbow,
      end: wrist,
      upperLength: 0.3,
      lowerLength: 0.27,
    };
  }

  function buildLeg(side: 1 | -1): LimbRig {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.05, 0);
    pelvis.add(hip);

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.41, 0);
    knee.add(ankle);

    return {
      upper: hip,
      lower: knee,
      end: ankle,
      upperLength: 0.43,
      lowerLength: 0.41,
    };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  const leftHand = new THREE.Group();
  leftHand.position.set(0, -0.12, 0);
  leftArm.end.add(leftHand);

  const rightHand = new THREE.Group();
  rightHand.position.set(0, -0.12, 0);
  rightArm.end.add(rightHand);

  return {
    root,
    pelvis,
    torso,
    head,
    leftArm,
    rightArm,
    leftHand,
    rightHand,
    leftLeg: buildLeg(1),
    rightLeg: buildLeg(-1),
  };
}

function proxyForJoint(
  rig: ReturnType<typeof makeProxyRig>,
  joint: BodyJointName,
): THREE.Object3D {
  switch (joint) {
    case 'pelvis':
      return rig.pelvis;
    case 'torso':
      return rig.torso;
    case 'head':
      return rig.head;
    case 'leftArm.upper':
      return rig.leftArm.upper;
    case 'leftArm.lower':
      return rig.leftArm.lower;
    case 'leftArm.end':
      return rig.leftArm.end;
    case 'rightArm.upper':
      return rig.rightArm.upper;
    case 'rightArm.lower':
      return rig.rightArm.lower;
    case 'rightArm.end':
      return rig.rightArm.end;
    case 'leftLeg.upper':
      return rig.leftLeg.upper;
    case 'leftLeg.lower':
      return rig.leftLeg.lower;
    case 'leftLeg.end':
      return rig.leftLeg.end;
    case 'rightLeg.upper':
      return rig.rightLeg.upper;
    case 'rightLeg.lower':
      return rig.rightLeg.lower;
    case 'rightLeg.end':
      return rig.rightLeg.end;
  }
}

function dressModel(
  model: THREE.Object3D,
  color: number,
  jointColor: number,
): void {
  model.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (!mesh.isMesh) return;

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // Skinned bounds are computed in bind pose and can cull the model while posed.
    mesh.frustumCulled = false;

    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const tinted = materials.map((material) => new THREE.MeshStandardMaterial({
      name: material.name,
      color: material.name.toLowerCase().includes('joint') ? jointColor : color,
      roughness: material.name.toLowerCase().includes('joint') ? 0.35 : 0.45,
      metalness: 0.1,
    }));
    mesh.material = Array.isArray(mesh.material) ? tinted : tinted[0];
  });
}

/**
 * Builds a poseable BJJ dummy from the Mixamo Y Bot FBX.
 * In the neutral pose, feet rest at y = 0 and the figure faces +Z.
 * The returned proxy joints keep the original pose/editor data contract.
 */
export async function createCrashTestDummy({
  color,
  jointColor = 0x26292e,
}: DummyOptions): Promise<DummyRig> {
  const template = await loadTemplate();
  const model = cloneSkeleton(template);
  model.scale.setScalar(0.01);

  dressModel(model, color, jointColor);

  const proxies = makeProxyRig();
  const { root } = proxies;
  root.add(model);

  const lookups = collectBones(model);
  if (!lookups) {
    throw new Error('Failed to locate the Y Bot skeleton');
  }

  const rest = readRestPose(model, lookups);
  const restHips = lookups.driven.get('pelvis')!.getWorldPosition(new THREE.Vector3());

  const mappings: JointMapping[] = [];
  for (const joint of BODY_JOINT_NAMES) {
    const bone = lookups.driven.get(joint);
    const restPose = rest.get(joint);
    if (!bone || !restPose) continue;
    mappings.push({
      proxy: proxyForJoint(proxies, joint),
      bone,
      restParentQuaternionInverse: restPose.parentInverse,
      restBoneQuaternion: restPose.bone,
      neutralParentInverse: neutralForParent(joint).clone().invert(),
      neutral: neutralFor(joint).clone(),
    });
  }

  const _quaternion = new THREE.Quaternion();
  const _fingerEuler = new THREE.Euler();
  const _fingerQuat = new THREE.Quaternion();

  const applyHandCurl = (fingers: FingerBonePose[], handProxy: THREE.Group): void => {
    const grip = THREE.MathUtils.clamp(handProxy.rotation.x / HAND_MAX_ROTATION, 0, 1);
    for (const finger of fingers) {
      _fingerEuler.set(
        finger.curlEuler.x * grip,
        finger.curlEuler.y * grip,
        finger.curlEuler.z * grip,
      );
      _fingerQuat.setFromEuler(_fingerEuler);
      finger.bone.quaternion.copy(finger.restQuaternion).multiply(_fingerQuat).normalize();
    }
  };

  const sync = (): void => {
    // Move the hips to the pose's pelvis position, then rotate the skeleton.
    model.position.set(
      proxies.pelvis.position.x - restHips.x,
      proxies.pelvis.position.y - restHips.y,
      proxies.pelvis.position.z - restHips.z,
    );

    for (const mapping of mappings) {
      _quaternion
        .copy(mapping.restParentQuaternionInverse)
        .multiply(mapping.neutralParentInverse)
        .multiply(mapping.proxy.quaternion)
        .multiply(mapping.neutral)
        .multiply(mapping.restBoneQuaternion);
      mapping.bone.quaternion.copy(_quaternion).normalize();
    }

    applyHandCurl(lookups.leftFingers, proxies.leftHand);
    applyHandCurl(lookups.rightFingers, proxies.rightHand);
  };

  const rig: DummyRig = {
    ...proxies,
    sync,
    getJointBone(joint) {
      if (joint === 'leftHand' || joint === 'rightHand') return null;
      return lookups.driven.get(joint) ?? null;
    },
    getJointTip(joint) {
      if (joint === 'leftHand' || joint === 'rightHand') return null;
      return lookups.tips.get(joint) ?? null;
    },
    pickJointFromSkin(mesh, faceIndex) {
      const geometry = mesh.geometry;
      const skinIndex = geometry.getAttribute('skinIndex') as
        | THREE.BufferAttribute
        | undefined;
      const skinWeight = geometry.getAttribute('skinWeight') as
        | THREE.BufferAttribute
        | undefined;
      if (!skinIndex || !skinWeight) return null;

      const indices = geometry.getIndex();
      const weights = new Map<number, number>();
      for (let vertexOffset = 0; vertexOffset < 3; vertexOffset += 1) {
        const faceVertex = faceIndex * 3 + vertexOffset;
        const vertex = indices ? indices.getX(faceVertex) : faceVertex;
        for (let influence = 0; influence < 4; influence += 1) {
          const weight = skinWeight.getComponent(vertex, influence);
          if (weight <= 0) continue;
          const boneIndex = skinIndex.getComponent(vertex, influence);
          weights.set(boneIndex, (weights.get(boneIndex) ?? 0) + weight);
        }
      }

      let bestBoneIndex = -1;
      let bestWeight = 0;
      for (const [boneIndex, weight] of weights) {
        if (weight > bestWeight) {
          bestWeight = weight;
          bestBoneIndex = boneIndex;
        }
      }

      const bone = mesh.skeleton.bones[bestBoneIndex];
      if (!bone) return null;
      return lookups.skinBoneNameToJoint.get(bone.name) ?? null;
    },
  };

  root.userData.bjjRig = rig;
  sync();

  return rig;
}

/** Returns the joint whose bone segment is closest to a world-space point. */
export function pickJointAtPoint(
  rig: DummyRig,
  point: THREE.Vector3,
): DummyJointName | null {
  rig.root.updateWorldMatrix(true, true);

  const start = new THREE.Vector3();
  const end = new THREE.Vector3();
  const segment = new THREE.Vector3();
  const toPoint = new THREE.Vector3();
  const closest = new THREE.Vector3();

  let best: DummyJointName | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;

  for (const joint of DUMMY_JOINT_NAMES) {
    const bone = rig.getJointBone(joint);
    const tip = rig.getJointTip(joint);
    if (!bone || !tip) continue;

    bone.getWorldPosition(start);
    tip.getWorldPosition(end);
    segment.subVectors(end, start);
    toPoint.subVectors(point, start);

    const lengthSq = segment.lengthSq();
    const t = lengthSq > 1e-8
      ? THREE.MathUtils.clamp(toPoint.dot(segment) / lengthSq, 0, 1)
      : 0;
    closest.copy(start).addScaledVector(segment, t);

    const distance = closest.distanceToSquared(point);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = joint;
    }
  }

  return best;
}

/**
 * Resolves a raycast hit against a dummy to a poseable joint, preferring the
 * exact skin weights over a nearest-bone fallback.
 */
export function pickJointFromHit(
  rig: DummyRig,
  hit: THREE.Intersection,
): DummyJointName | null {
  const mesh = hit.object as THREE.SkinnedMesh;
  if (mesh.isSkinnedMesh && typeof hit.faceIndex === 'number') {
    const joint = rig.pickJointFromSkin(mesh, hit.faceIndex);
    if (joint) return joint;
  }
  return pickJointAtPoint(rig, hit.point);
}

/**
 * Resets all joint transforms on a DummyRig back to the neutral standing pose.
 */
export function resetDummyPose(rig: DummyRig): void {
  rig.root.position.set(0, 0, 0);
  rig.root.rotation.set(0, 0, 0);

  rig.pelvis.position.set(0, 0.96, 0);
  rig.pelvis.rotation.set(0, 0, 0);

  rig.torso.rotation.set(0, 0, 0);
  rig.head.rotation.set(0, 0, 0);

  rig.leftArm.upper.rotation.set(-0.06, 0, 0.07);
  rig.leftArm.lower.rotation.set(-0.18, 0, 0);
  rig.leftArm.end.rotation.set(0, 0, 0);

  rig.rightArm.upper.rotation.set(-0.06, 0, -0.07);
  rig.rightArm.lower.rotation.set(-0.18, 0, 0);
  rig.rightArm.end.rotation.set(0, 0, 0);

  rig.leftHand.rotation.set(0, 0, 0);
  rig.rightHand.rotation.set(0, 0, 0);

  rig.leftLeg.upper.rotation.set(0, 0, 0);
  rig.leftLeg.lower.rotation.set(0, 0, 0);
  rig.leftLeg.end.rotation.set(0, 0, 0);

  rig.rightLeg.upper.rotation.set(0, 0, 0);
  rig.rightLeg.lower.rotation.set(0, 0, 0);
  rig.rightLeg.end.rotation.set(0, 0, 0);

  rig.sync();
}
