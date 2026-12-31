import { armbarTechnique } from './armbar';
import { chairSitTechnique } from './chairSit';
import { closedGuardTechnique } from './closedGuard';
import { guillotineTechnique } from './guillotine';
import { halfGuardTechnique } from './halfGuard';
import { rearNakedChokeTechnique } from './rearNakedChoke';
import { singleLegTakedownTechnique } from './singleLegTakedown';
import { triangleTechnique } from './triangle';
import type { TechniqueCategory, TechniqueDefinition } from './types';

export type {
  TechniqueCategory,
  TechniqueContext,
  TechniqueDefinition,
} from './types';

export const TECHNIQUE_SECTIONS: ReadonlyArray<{
  category: TechniqueCategory;
  title: string;
}> = [
  { category: 'back-position', title: 'Back Position' },
  { category: 'half-guard', title: 'Half Guard' },
  { category: 'closed-guard', title: 'Closed Guard' },
  { category: 'collar-sleeve-guard', title: 'Collar Sleeve Guard' },
  { category: 'side-control', title: 'Side Control' },
  { category: 'mount', title: 'Mount' },
  { category: 'takedowns', title: 'Takedowns' },
];

export const TECHNIQUES: TechniqueDefinition[] = [
  closedGuardTechnique,
  halfGuardTechnique,
  armbarTechnique,
  triangleTechnique,
  chairSitTechnique,
  rearNakedChokeTechnique,
  guillotineTechnique,
  singleLegTakedownTechnique,
];

export function getTechniqueById(id: string): TechniqueDefinition | undefined {
  return TECHNIQUES.find((technique) => technique.id === id);
}
