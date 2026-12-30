import { applyScenePose, type ScenePoseData } from './pose';
import halfGuardPose from './poses/half-guard.json';
import type { TechniqueDefinition } from './types';

const basePose = halfGuardPose as ScenePoseData;

export const halfGuardTechnique: TechniqueDefinition = {
  id: 'half-guard',
  name: 'Half Guard',
  category: 'half-guard',
  subtitle: 'Trapped Leg Entanglement',
  description:
    'Bottom player’s legs trap one of top player’s legs at or below the knee, creating the fundamental half guard entanglement with the trapped leg serving as primary control point',
  bjjGraphUrl: 'https://bjjgraph.org/Positions/Half-Guard/Bottom',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
