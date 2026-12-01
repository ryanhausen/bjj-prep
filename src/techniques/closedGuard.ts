import { resetDummyPose } from '../dummy';
import type { TechniqueDefinition } from './types';

export const closedGuardTechnique: TechniqueDefinition = {
  id: 'closed-guard',
  name: 'Closed Guard',
  subtitle: 'Bottom Control Position',
  description:
    'Red controls Blue from the bottom by wrapping both legs around Blue’s waist with ankles crossed.',
  setup({ red, blue, camera, controls }) {
    resetDummyPose(red);
    resetDummyPose(blue);

    // Red (bottom, performing closed guard)
    red.root.position.set(-0.36, 0, 0);
    red.root.rotation.y = Math.PI / 2;

    red.pelvis.position.set(0, 0.14, 0);
    red.pelvis.rotation.set(-Math.PI / 2 + 0.16, 0, 0);
    red.torso.rotation.set(0.18, 0, 0);
    red.head.rotation.set(0.28, 0, 0);

    // Legs wrapped around Blue's waist with ankles crossed behind Blue's back
    red.leftLeg.upper.rotation.set(-1.12, -0.28, 0.44);
    red.leftLeg.lower.rotation.set(1.48, 0, -0.22);
    red.leftLeg.end.rotation.set(0.25, 0, 0);

    red.rightLeg.upper.rotation.set(-1.18, 0.28, -0.44);
    red.rightLeg.lower.rotation.set(1.52, 0, 0.22);
    red.rightLeg.end.rotation.set(0.25, 0, 0);

    // Arms reaching to control Blue's posture
    red.leftArm.upper.rotation.set(-1.15, 0, -0.22);
    red.leftArm.lower.rotation.set(-0.65, 0, 0);

    red.rightArm.upper.rotation.set(-1.15, 0, 0.22);
    red.rightArm.lower.rotation.set(-0.65, 0, 0);

    // Blue (top, kneeling inside Red's closed guard)
    blue.root.position.set(0.38, 0, 0);
    blue.root.rotation.y = -Math.PI / 2;

    blue.pelvis.position.set(0, 0.49, 0);
    blue.torso.rotation.set(0.24, 0, 0);
    blue.head.rotation.set(0.18, 0, 0);

    blue.leftLeg.upper.rotation.set(-0.08, 0, 0.24);
    blue.leftLeg.lower.rotation.set(1.52, 0, 0);
    blue.leftLeg.end.rotation.set(0.75, 0, 0);

    blue.rightLeg.upper.rotation.set(-0.08, 0, -0.24);
    blue.rightLeg.lower.rotation.set(1.52, 0, 0);
    blue.rightLeg.end.rotation.set(0.75, 0, 0);

    // Blue framing on Red's hips
    blue.leftArm.upper.rotation.set(-0.68, 0, -0.18);
    blue.leftArm.lower.rotation.set(-0.55, 0, 0);

    blue.rightArm.upper.rotation.set(-0.68, 0, 0.18);
    blue.rightArm.lower.rotation.set(-0.55, 0, 0);

    // Frame the ground exchange up close
    camera.position.set(0, 1.35, 3.0);
    controls.target.set(0, 0.48, 0);
    controls.update();
  },
  update({ red, blue }, elapsedSeconds) {
    // Subtle cyclical guard pull and posture response
    const pulse = Math.sin(elapsedSeconds * 1.6);

    red.pelvis.rotation.x = -Math.PI / 2 + 0.16 + pulse * 0.03;
    red.leftLeg.upper.rotation.x = -1.12 - pulse * 0.05;
    red.rightLeg.upper.rotation.x = -1.18 - pulse * 0.05;
    red.leftArm.upper.rotation.x = -1.15 - pulse * 0.05;
    red.rightArm.upper.rotation.x = -1.15 - pulse * 0.05;

    blue.torso.rotation.x = 0.24 + pulse * 0.06;
    blue.leftArm.upper.rotation.x = -0.68 + pulse * 0.04;
    blue.rightArm.upper.rotation.x = -0.68 + pulse * 0.04;
  },
};
