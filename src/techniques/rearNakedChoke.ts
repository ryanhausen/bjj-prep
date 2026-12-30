import { applyScenePose, type ScenePoseData } from './pose';
import rearNakedChokePose from './poses/rear-naked-choke.json';
import type { TechniqueDefinition } from './types';

const basePose = rearNakedChokePose as ScenePoseData;

export const rearNakedChokeTechnique: TechniqueDefinition = {
  id: 'rear-naked-choke',
  name: 'Rear Naked Choke',
  category: 'back-position',
  subtitle: 'Blood Choke Submission',
  description:
    'The rear naked choke from back control is a bilateral carotid blood choke applied from behind the opponent, threading the choking forearm across the throat into a figure-four lock to restrict blood flow to the brain and force a rapid tap.',
  bjjGraphUrl: 'https://bjjgraph.org/Submissions/Rear-Naked-Choke',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
