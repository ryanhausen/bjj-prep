import * as THREE from 'three';

export interface DummyOptions {
  color: number;
  jointColor?: number;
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
 * Builds a simple crash-test-dummy-style humanoid (~1.76m tall).
 * Feet rest at y = 0 and the figure faces +Z.
 */
export function createCrashTestDummy({
  color,
  jointColor = 0x26292e,
}: DummyOptions): THREE.Group {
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

  // Legs (hip width ~0.22m)
  const legXOffsets = [-0.105, 0.105];
  for (const x of legXOffsets) {
    // Foot
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.22), jointMat);
    foot.position.set(x, 0.03, 0.04);
    root.add(foot);

    // Ankle joint
    const ankle = createJoint(0.042, jointMat);
    ankle.position.set(x, 0.07, 0);
    root.add(ankle);

    // Lower leg (shin)
    const shin = createLimbSegment(0.055, 0.044, 0.39, bodyMat);
    shin.position.set(x, 0.275, 0);
    root.add(shin);

    // Knee joint
    const knee = createJoint(0.054, jointMat);
    knee.position.set(x, 0.48, 0);
    root.add(knee);

    // Upper leg (thigh)
    const thigh = createLimbSegment(0.072, 0.056, 0.41, bodyMat);
    thigh.position.set(x, 0.695, 0);
    root.add(thigh);

    // Hip joint
    const hip = createJoint(0.062, jointMat);
    hip.position.set(x, 0.91, 0);
    root.add(hip);
  }

  // Pelvis
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.135, 0.16, 18),
    bodyMat,
  );
  pelvis.scale.set(1.1, 1, 0.75);
  pelvis.position.set(0, 0.96, 0);
  root.add(pelvis);

  // Waist joint band
  const waist = new THREE.Mesh(
    new THREE.CylinderGeometry(0.13, 0.135, 0.07, 18),
    jointMat,
  );
  waist.scale.set(1.05, 1, 0.72);
  waist.position.set(0, 1.07, 0);
  root.add(waist);

  // Torso (ribcage / chest)
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.175, 0.135, 0.36, 20),
    bodyMat,
  );
  torso.scale.set(1.12, 1, 0.72);
  torso.position.set(0, 1.28, 0);
  root.add(torso);

  // Crash-test chest marker plate on the front (+Z)
  const chestMarker = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 0.012, 20),
    markingMat,
  );
  chestMarker.rotation.x = Math.PI / 2;
  chestMarker.position.set(0, 1.32, 0.12);
  root.add(chestMarker);

  const chestDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.02, 0.016, 16),
    jointMat,
  );
  chestDot.rotation.x = Math.PI / 2;
  chestDot.position.set(0, 1.32, 0.121);
  root.add(chestDot);

  // Neck
  const neck = createLimbSegment(0.048, 0.056, 0.1, jointMat);
  neck.position.set(0, 1.5, 0);
  root.add(neck);

  // Head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.112, 22, 22), bodyMat);
  head.scale.set(0.88, 1.12, 0.95);
  head.position.set(0, 1.65, 0.005);
  root.add(head);

  // Faceplate / visor cue on +Z so facing direction is unmistakable
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.036, 0.03), jointMat);
  visor.position.set(0, 1.665, 0.098);
  root.add(visor);

  // Side head target discs (classic crash-test dummy detail)
  for (const side of [-1, 1]) {
    const earDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16),
      markingMat,
    );
    earDisc.rotation.z = Math.PI / 2;
    earDisc.position.set(side * 0.098, 1.65, 0.005);
    root.add(earDisc);
  }

  // Arms
  for (const side of [-1, 1]) {
    const shoulderX = side * 0.225;

    const shoulder = createJoint(0.055, jointMat);
    shoulder.position.set(shoulderX, 1.42, 0);
    root.add(shoulder);

    const armGroup = new THREE.Group();
    armGroup.position.set(shoulderX, 1.42, 0);
    armGroup.rotation.z = side * 0.07; // slight natural flare
    armGroup.rotation.x = -0.06; // slight forward hang

    const upperArm = createLimbSegment(0.048, 0.04, 0.28, bodyMat);
    upperArm.position.set(0, -0.15, 0);
    armGroup.add(upperArm);

    const elbow = createJoint(0.042, jointMat);
    elbow.position.set(0, -0.3, 0);
    armGroup.add(elbow);

    const forearmGroup = new THREE.Group();
    forearmGroup.position.set(0, -0.3, 0);
    forearmGroup.rotation.x = -0.18; // slight natural elbow bend

    const forearm = createLimbSegment(0.04, 0.032, 0.25, bodyMat);
    forearm.position.set(0, -0.135, 0);
    forearmGroup.add(forearm);

    const wrist = createJoint(0.032, jointMat);
    wrist.position.set(0, -0.27, 0);
    forearmGroup.add(wrist);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.11, 0.075), bodyMat);
    hand.position.set(0, -0.34, 0.01);
    forearmGroup.add(hand);

    armGroup.add(forearmGroup);
    root.add(armGroup);
  }

  enableShadows(root);
  return root;
}
