import { applyScenePose, type ScenePoseData } from './pose';
import armbarPose from './poses/armbar.json';
import type { TechniqueDefinition } from './types';

const basePose = armbarPose as ScenePoseData;

export const armbarTechnique: TechniqueDefinition = {
  id: 'armbar',
  name: 'Armbar',
  category: 'submissions',
  subtitle: 'Joint Lock Submission',
  description:
    'The Armbar from Mount is an elbow-hyperextension joint lock attacked from the dominant mount, isolating one of the opponent’s arms and swinging a leg over their head to extend the trapped elbow against your hips until they tap.',
  bjjGraphUrl: 'https://bjjgraph.org/Submissions/Armbar/from-Mount',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
