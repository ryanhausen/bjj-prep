import * as THREE from 'three';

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

export interface DummyRig {
  root: THREE.Group;
  pelvis: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftArm: LimbRig;
  rightArm: LimbRig;
  leftLeg: LimbRig;
  rightLeg: LimbRig;
}

function enableShadows(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function createJoint(radius: number, material: THREE.Material): THREE.Mesh {
  return new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 16), material);
}

function createLimbSegment(
  topRadius: number,
  bottomRadius: number,
  length: number,
  material: THREE.Material,
): THREE.Mesh {
  return new THREE.Mesh(
    new THREE.CylinderGeometry(topRadius, bottomRadius, length, 16),
    material,
  );
}

/**
 * Builds an articulated crash-test-dummy-style humanoid (~1.76m tall).
 * In the neutral pose, feet rest at y = 0 and the figure faces +Z.
 */
export function createCrashTestDummy({
  color,
  jointColor = 0x26292e,
}: DummyOptions): DummyRig {
  const root = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.1,
  });

  const jointMat = new THREE.MeshStandardMaterial({
    color: jointColor,
    roughness: 0.35,
    metalness: 0.25,
  });

  const markingMat = new THREE.MeshStandardMaterial({
    color: 0xf3f4f6,
    roughness: 0.5,
    metalness: 0.05,
  });

  // Pelvis pivot sits at y = 0.96 in neutral standing pose
  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  const pelvisMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.135, 0.16, 18),
    bodyMat,
  );
  pelvisMesh.scale.set(1.1, 1, 0.75);
  pelvis.add(pelvisMesh);

  // Torso pivot at waist (y = 1.07 in world -> +0.11 from pelvis)
  const torso = new THREE.Group();
  torso.position.set(0, 0.11, 0);
  pelvis.add(torso);

  const waistMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.135, 0.07, 18),
    jointMat,
  );
  waistMesh.scale.set(1.05, 1, 0.72);
  torso.add(waistMesh);

  const torsoMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.135, 0.36, 20),
    bodyMat,
  );
  torsoMesh.scale.set(1.12, 1, 0.72);
  torsoMesh.position.set(0, 0.21, 0);
  torso.add(torsoMesh);

  // Crash-test chest marker plate on the front (+Z)
  const chestMarker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20),
    markingMat,
  );
  chestMarker.rotation.x = Math.PI / 2;
  chestMarker.position.set(0, 0.25, 0.12);
  torso.add(chestMarker);

  const chestDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.016, 16),
    jointMat,
  );
  chestDot.rotation.x = Math.PI / 2;
  chestDot.position.set(0, 0.25, 0.121);
  torso.add(chestDot);

  // Neck
  const neck = createLimbSegment(0.048, 0.056, 0.1, jointMat);
  neck.position.set(0, 0.43, 0);
  torso.add(neck);

  // Head pivot at base of skull (y = 1.55 in world -> +0.48 from waist)
  const head = new THREE.Group();
  head.position.set(0, 0.48, 0);
  torso.add(head);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.112, 22, 22), bodyMat);
  headMesh.scale.set(0.88, 1.12, 0.95);
  headMesh.position.set(0, 0.1, 0.005);
  head.add(headMesh);

  // Faceplate / visor cue on +Z so facing direction is unmistakable
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.03), jointMat);
  visor.position.set(0, 0.115, 0.098);
  head.add(visor);

  // Side head target discs
  for (const side of [-1, 1]) {
    const earDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16),
      markingMat,
    );
    earDisc.rotation.z = Math.PI / 2;
    earDisc.position.set(side * 0.098, 0.1, 0.005);
    head.add(earDisc);
  }

  // Arms (+1 = anatomical left, -1 = anatomical right)
  function buildArm(side: 1 | -1): LimbRig {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.225, 0.35, 0);
    shoulder.rotation.z = side * 0.07;
    shoulder.rotation.x = -0.06;
    torso.add(shoulder);

    const shoulderJoint = createJoint(0.055, jointMat);
    shoulder.add(shoulderJoint);

    const upperArm = createLimbSegment(0.048, 0.04, 0.28, bodyMat);
    upperArm.position.set(0, -0.15, 0);
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.3, 0);
    elbow.rotation.x = -0.18;
    shoulder.add(elbow);

    const elbowJoint = createJoint(0.042, jointMat);
    elbow.add(elbowJoint);

    const forearm = createLimbSegment(0.04, 0.032, 0.25, bodyMat);
    forearm.position.set(0, -0.135, 0);
    elbow.add(forearm);

    const wrist = new THREE.Group();
    wrist.position.set(0, -0.27, 0);
    elbow.add(wrist);

    const wristJoint = createJoint(0.032, jointMat);
    wrist.add(wristJoint);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.075), bodyMat);
    hand.position.set(0, -0.07, 0.01);
    wrist.add(hand);

    return {
      upper: shoulder,
      lower: elbow,
      end: wrist,
      upperLength: 0.3,
      lowerLength: 0.27,
    };
  }

  // Legs (+1 = anatomical left, -1 = anatomical right)
  function buildLeg(side: 1 | -1): LimbRig {
    const hip = new THREE.Group();
    hip.position.set(side * 0.105, -0.05, 0);
    pelvis.add(hip);

    const hipJoint = createJoint(0.062, jointMat);
    hip.add(hipJoint);

    const thigh = createLimbSegment(0.072, 0.056, 0.41, bodyMat);
    thigh.position.set(0, -0.215, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.43, 0);
    hip.add(knee);

    const kneeJoint = createJoint(0.054, jointMat);
    knee.add(kneeJoint);

    const shin = createLimbSegment(0.055, 0.044, 0.39, bodyMat);
    shin.position.set(0, -0.205, 0);
    knee.add(shin);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.41, 0);
    knee.add(ankle);

    const ankleJoint = createJoint(0.042, jointMat);
    ankle.add(ankleJoint);

    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.22), jointMat);
    foot.position.set(0, -0.04, 0.04);
    ankle.add(foot);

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
  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  enableShadows(root);

  return {
    root,
    pelvis,
    torso,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
  };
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

  rig.leftLeg.upper.rotation.set(0, 0, 0);
  rig.leftLeg.lower.rotation.set(0, 0, 0);
  rig.leftLeg.end.rotation.set(0, 0, 0);

  rig.rightLeg.upper.rotation.set(0, 0, 0);
  rig.rightLeg.lower.rotation.set(0, 0, 0);
  rig.rightLeg.end.rotation.set(0, 0, 0);
}
