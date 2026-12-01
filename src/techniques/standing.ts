import { resetDummyPose } from '../dummy';
import type { TechniqueDefinition } from './types';

// 5 feet = 5 * 0.3048 meters = 1.524 meters
const FIVE_FEET_IN_METERS = 5 * 0.3048;
const HALF_DISTANCE = FIVE_FEET_IN_METERS / 2;

export const standingTechnique: TechniqueDefinition = {
  id: 'standing',
  name: 'Standing',
  subtitle: 'Neutral Starting Position',
  description: 'Red and Blue facing each other 5 feet apart in a neutral stance.',
  setup({ red, blue, camera, controls }) {
    resetDummyPose(red);
    resetDummyPose(blue);

    red.root.position.set(-HALF_DISTANCE, 0, 0);
    red.root.lookAt(HALF_DISTANCE, 0, 0);

    blue.root.position.set(HALF_DISTANCE, 0, 0);
    blue.root.lookAt(-HALF_DISTANCE, 0, 0);

    camera.position.set(0, 2.2, 4.4);
    controls.target.set(0, 0.9, 0);
    controls.update();
  },
};
