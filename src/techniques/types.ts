import type * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { DummyRig } from '../dummy';
import type { ScenePoseData } from './pose';

export type TechniqueCategory =
  | 'back-position'
  | 'half-guard'
  | 'closed-guard'
  | 'collar-sleeve-guard'
  | 'side-control'
  | 'mount'
  | 'takedowns';

export interface TechniqueContext {
  red: DummyRig;
  blue: DummyRig;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
}

export interface TechniqueDefinition {
  id: string;
  name: string;
  category: TechniqueCategory;
  subtitle: string;
  description: string;
  bjjGraphUrl?: string;
  defaultPose: ScenePoseData;
  setup(ctx: TechniqueContext): void;
  update?(
    ctx: TechniqueContext,
    elapsedSeconds: number,
    deltaSeconds: number,
    activePose?: ScenePoseData,
  ): void;
}
