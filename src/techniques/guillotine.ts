import { applyScenePose, type ScenePoseData } from './pose';
import guillotinePose from './poses/guillotine.json';
import type { TechniqueDefinition } from './types';

const basePose = guillotinePose as ScenePoseData;

export const guillotineTechnique: TechniqueDefinition = {
  id: 'guillotine',
  name: 'Guillotine',
  category: 'closed-guard',
  subtitle: 'Blood Choke from Butterfly Guard',
  description:
    'The guillotine choke from butterfly guard is a front-headlock blood choke launched from seated bottom, snapping the opponent’s head down and threading the choking arm under their chin so the forearm compresses both carotid arteries against the locked hands, while active butterfly hooks elevate their hips and stretch the torso to tighten the choke.',
  bjjGraphUrl: 'https://bjjgraph.org/Submissions/Guillotine-Choke/from-Butterfly-Guard',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
