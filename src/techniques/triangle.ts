import { applyScenePose, type ScenePoseData } from './pose';
import trianglePose from './poses/triangle.json';
import type { TechniqueDefinition } from './types';

const basePose = trianglePose as ScenePoseData;

export const triangleTechnique: TechniqueDefinition = {
  id: 'triangle',
  name: 'Triangle Choke',
  category: 'closed-guard',
  subtitle: 'Leg Triangle Submission',
  description:
    "The Triangle Choke is a blood choke in which the attacker traps the opponent's head and one arm inside a figure-four leg configuration, driving their own shin across the neck so the opponent's trapped shoulder becomes the fulcrum that compresses both carotid arteries.",
  bjjGraphUrl: 'https://bjjgraph.org/Submissions/Triangle-Choke',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
};