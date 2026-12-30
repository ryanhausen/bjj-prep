import { applyScenePose, type ScenePoseData } from './pose';
import closedGuardPose from './poses/closed-guard.json';
import type { TechniqueDefinition } from './types';

const basePose = closedGuardPose as ScenePoseData;

export const closedGuardTechnique: TechniqueDefinition = {
  id: 'closed-guard',
  name: 'Closed Guard',
  category: 'closed-guard',
  subtitle: 'Bottom Control Position',
  description:
    'Opponent’s torso trapped between your legs with their hips unable to move laterally or create significant distance. Your hips stay connected to theirs, eliminating space that would allow them to establish posture or begin systematic passing sequences.',
  bjjGraphUrl: 'https://bjjgraph.org/Positions/Closed-Guard/Bottom',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
