import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { DummyRig } from '../dummy';

export interface TechniqueContext {
  red: DummyRig;
  blue: DummyRig;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
}

export interface TechniqueDefinition {
  id: string;
  name: string;
  subtitle: string;
  description: string;
  setup(ctx: TechniqueContext): void;
  update?(ctx: TechniqueContext, elapsedSeconds: number, deltaSeconds: number): void;
}
