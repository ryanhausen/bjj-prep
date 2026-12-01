import { applyScenePose, type ScenePoseData } from './pose';
import closedGuardPose from './poses/closed-guard.json';
import type { TechniqueDefinition } from './types';

const basePose = closedGuardPose as ScenePoseData;

export const closedGuardTechnique: TechniqueDefinition = {
  id: 'closed-guard',
  name: 'Closed Guard',
  category: 'guards',
  subtitle: 'Bottom Control Position',
  description:
    'Red controls Blue from the bottom by wrapping both legs around Blue’s waist with ankles crossed.',
  bjjGraphUrl: 'https://bjjgraph.org/Positions/Closed-Guard/Bottom',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
