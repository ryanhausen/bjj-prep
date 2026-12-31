import { evaluateSceneAnimation } from './animation';
import { applyScenePose, type ScenePoseData } from './pose';
import chairSitPose from './poses/chair-sit.json';
import type { TechniqueDefinition } from './types';

const basePose = chairSitPose as ScenePoseData;

export const chairSitTechnique: TechniqueDefinition = {
  id: 'chair-sit',
  name: 'Chair Sit',
  category: 'back-position',
  subtitle: 'Turtle to Back Control',
  description:
    'A fundamental turtle-attack transition where you control the near hip, wedge your shin across the opponent’s near thigh, sit beside them in a chair position, secure a seatbelt grip, collapse their turtle onto their side, and progressively insert both hooks into dominant back control.',
  bjjGraphUrl: 'https://bjjgraph.org/Transitions/Chair-Sit-to-Back',
  defaultPose: basePose,
  setup(ctx) {
    applyScenePose(ctx, basePose);
  },
  update(ctx, elapsedSeconds, _deltaSeconds, activePose) {
    const pose = activePose ?? basePose;
    evaluateSceneAnimation(ctx, pose, elapsedSeconds, {
      enforceMatClearance: true,
    });
  },
};
