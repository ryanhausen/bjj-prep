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
    'Red pinches both knees across Blue’s chest and neck, hugs Blue’s right wrist to the chest, and extends the hips into the elbow.',
  bjjGraphUrl: 'https://bjjgraph.org/Submissions/Armbar/from-Mount',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};
