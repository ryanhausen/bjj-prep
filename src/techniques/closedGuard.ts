import { applyScenePose, type ScenePoseData } from './pose';
import closedGuardPose from './poses/closed-guard.json';
import type { TechniqueDefinition } from './types';

const basePose = closedGuardPose as ScenePoseData;

export const closedGuardTechnique: TechniqueDefinition = {
  id: 'closed-guard',
  name: 'Closed Guard',
  subtitle: 'Bottom Control Position',
  description:
    'Red controls Blue from the bottom by wrapping both legs around Blue’s waist with ankles crossed.',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
  update({ red, blue }, elapsedSeconds, _deltaSeconds, activePose) {
    const pose = activePose ?? basePose;
    const pulse = Math.sin(elapsedSeconds * 1.6);

    red.pelvis.rotation.x = pose.red.pelvisRotation[0] + pulse * 0.03;
    red.leftLeg.upper.rotation.x = pose.red.leftLeg.upper[0] - pulse * 0.05;
    red.rightLeg.upper.rotation.x = pose.red.rightLeg.upper[0] - pulse * 0.05;
    red.leftArm.upper.rotation.x = pose.red.leftArm.upper[0] - pulse * 0.05;
    red.rightArm.upper.rotation.x = pose.red.rightArm.upper[0] - pulse * 0.05;

    blue.torso.rotation.x = pose.blue.torsoRotation[0] + pulse * 0.06;
    blue.leftArm.upper.rotation.x = pose.blue.leftArm.upper[0] + pulse * 0.04;
    blue.rightArm.upper.rotation.x = pose.blue.rightArm.upper[0] + pulse * 0.04;
  },
};
