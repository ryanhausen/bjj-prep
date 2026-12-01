import { applyScenePose, type ScenePoseData } from './pose';
import standingPose from './poses/standing.json';
import type { TechniqueDefinition } from './types';

export const standingTechnique: TechniqueDefinition = {
  id: 'standing',
  name: 'Standing',
  subtitle: 'Neutral Starting Position',
  description: 'Red and Blue facing each other 5 feet apart in a neutral stance.',
  defaultPose: standingPose as ScenePoseData,
  setup(ctx) {
    applyScenePose(ctx, standingPose as ScenePoseData);
  },
};
