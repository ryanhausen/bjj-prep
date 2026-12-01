import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createCrashTestDummy } from './dummy';
import { createGrayMat } from './mat';
import './style.css';

// 5 feet = 5 * 0.3048 meters = 1.524 meters
const FIVE_FEET_IN_METERS = 5 * 0.3048;
const HALF_DISTANCE = FIVE_FEET_IN_METERS / 2;

const container = document.getElementById('app');
if (!container) {
  throw new Error('Missing #app container element');
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1e2126);

const camera = new THREE.PerspectiveCamera(
  45,
  window.innerWidth / window.innerHeight,
  0.1,
  100,
);
camera.position.set(0, 2.2, 4.4);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.target.set(0, 0.9, 0);
controls.minDistance = 1.5;
controls.maxDistance = 14;
controls.maxPolarAngle = Math.PI / 2 - 0.02;

// Lighting
const hemiLight = new THREE.HemisphereLight(0xf8fafc, 0x333842, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.45);
keyLight.position.set(3.5, 6, 4);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 20;
keyLight.shadow.camera.left = -4;
keyLight.shadow.camera.right = 4;
keyLight.shadow.camera.top = 4;
keyLight.shadow.camera.bottom = -4;
keyLight.shadow.bias = -0.0005;
scene.add(keyLight);

const fillLight = new THREE.DirectionalLight(0xdbeafe, 0.45);
fillLight.position.set(-4, 3, -3);
scene.add(fillLight);

// Gray mat
const mat = createGrayMat(6);
scene.add(mat);

// Red and blue crash test dummies, ~5 feet apart, facing each other
const redDummy = createCrashTestDummy({ color: 0xd63638 });
redDummy.position.set(-HALF_DISTANCE, 0, 0);
redDummy.lookAt(HALF_DISTANCE, 0, 0);
scene.add(redDummy);

const blueDummy = createCrashTestDummy({ color: 0x2563eb });
blueDummy.position.set(HALF_DISTANCE, 0, 0);
blueDummy.lookAt(-HALF_DISTANCE, 0, 0);
scene.add(blueDummy);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function animate(): void {
  requestAnimationFrame(animate);
  controls.update();
  renderer.render(scene, camera);
}

animate();
