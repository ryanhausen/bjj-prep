import { armbarTechnique } from './armbar';
import { closedGuardTechnique } from './closedGuard';
import { standingTechnique } from './standing';
import type { TechniqueDefinition } from './types';

export type { TechniqueContext, TechniqueDefinition } from './types';

export const TECHNIQUES: TechniqueDefinition[] = [
  standingTechnique,
  closedGuardTechnique,
  armbarTechnique,
];

export function getTechniqueById(id: string): TechniqueDefinition | undefined {
  return TECHNIQUES.find((technique) => technique.id === id);
}
