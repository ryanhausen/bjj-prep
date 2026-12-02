import { armbarTechnique } from './armbar';
import { closedGuardTechnique } from './closedGuard';
import { halfGuardTechnique } from './halfGuard';
import { rearNakedChokeTechnique } from './rearNakedChoke';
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
  { category: 'guards', title: 'Guards' },
  { category: 'submissions', title: 'Submissions' },
];

export const TECHNIQUES: TechniqueDefinition[] = [
  closedGuardTechnique,
  halfGuardTechnique,
  armbarTechnique,
  triangleTechnique,
  rearNakedChokeTechnique,
];

export function getTechniqueById(id: string): TechniqueDefinition | undefined {
  return TECHNIQUES.find((technique) => technique.id === id);
}
