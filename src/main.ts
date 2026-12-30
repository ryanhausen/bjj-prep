import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { createCrashTestDummy } from './dummy';
import { SceneEditor } from './editor';
import { createGrayMat } from './mat';
import {
  TECHNIQUE_SECTIONS,
  TECHNIQUES,
  type TechniqueContext,
  type TechniqueDefinition,
} from './techniques';
import {
  buildSceneTimeline,
  evaluateSceneAnimation,
} from './techniques/animation';
import {
  applyScenePose,
  clonePoseData,
  loadLocalPose,
  type ScenePoseData,
} from './techniques/pose';
import './style.css';

const container = document.getElementById('app');
const startScreen = document.getElementById('start-screen');
const techniqueList = document.getElementById('technique-list');
const sceneBar = document.getElementById('scene-bar');
const backButton = document.getElementById('back-button');
const scenePlayPauseButton = document.getElementById(
  'scene-play-pause',
) as HTMLButtonElement | null;
const sceneTitle = document.getElementById('scene-title');
const sceneBjjGraphLink = document.getElementById(
  'scene-bjjgraph-link',
) as HTMLAnchorElement | null;
const sceneSubtitle = document.getElementById('scene-subtitle');
const hud = document.getElementById('hud');

if (
  !container ||
  !startScreen ||
  !techniqueList ||
  !sceneBar ||
  !backButton ||
  !scenePlayPauseButton ||
  !sceneTitle ||
  !sceneBjjGraphLink ||
  !sceneSubtitle ||
  !hud
) {
  throw new Error('Missing required UI elements');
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

function createRenderer(): THREE.WebGLRenderer | null {
  for (const antialias of [true, false]) {
    try {
      const instance = new THREE.WebGLRenderer({ antialias });
      instance.setSize(window.innerWidth, window.innerHeight);
      instance.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      instance.shadowMap.enabled = true;
      instance.shadowMap.type = THREE.PCFSoftShadowMap;
      return instance;
    } catch {
      // Try next fallback configuration
    }
  }
  return null;
}

const renderer = createRenderer();
if (renderer) {
  container.appendChild(renderer.domElement);
} else {
  const fallback = document.createElement('div');
  fallback.className = 'webgl-fallback';
  fallback.innerHTML =
    '<strong>3D View Unavailable</strong><p>WebGL is disabled or unavailable in this browser. Enable hardware acceleration / WebGL to view the 3D scene.</p>';
  container.appendChild(fallback);
}

const controls = new OrbitControls(
  camera,
  renderer ? renderer.domElement : container,
);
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

async function start(): Promise<void> {
  // Red performs the technique onto Blue
  const [redDummy, blueDummy] = await Promise.all([
    createCrashTestDummy({ color: 0xd63638 }),
    createCrashTestDummy({ color: 0x2563eb }),
  ]);
  scene.add(redDummy.root);
  scene.add(blueDummy.root);

  const techniqueContext: TechniqueContext = {
    red: redDummy,
    blue: blueDummy,
    camera,
    controls,
  };

  let activeTechnique: TechniqueDefinition = TECHNIQUES[0];
  let activePose: ScenePoseData = clonePoseData(activeTechnique.defaultPose);
  let animationTime = 0;
  let lastFrameTime = performance.now();

  function applyAnimationFrame(timeSeconds: number, deltaSeconds: number): void {
    if (activeTechnique.update) {
      activeTechnique.update(
        techniqueContext,
        timeSeconds,
        deltaSeconds,
        activePose,
      );
    } else if (
      activePose.animation &&
      activePose.animation.keyframes.length > 1
    ) {
      evaluateSceneAnimation(techniqueContext, activePose, timeSeconds);
    }
  }

  const editor = renderer
    ? new SceneEditor({
        scene,
        renderer,
        context: techniqueContext,
        getActiveTechnique: () => activeTechnique,
        getActivePose: () => activePose,
        getAnimationTime: () => animationTime,
        onPoseChanged: (pose) => {
          activePose = pose;
          syncScenePlayPauseButton();
        },
        onAnimationPausedChanged: (paused) => {
          syncScenePlayPauseButton(paused);
        },
        onResetPose: () => {
          activePose = clonePoseData(activeTechnique.defaultPose);
          animationTime = 0;
          activeTechnique.setup(techniqueContext);
        },
        onSeekAnimationTime: (timeSeconds) => {
          animationTime = timeSeconds;
        },
        onPreviewAtTime: (timeSeconds) => {
          animationTime = timeSeconds;
          applyAnimationFrame(animationTime, 0);
          redDummy.sync();
          blueDummy.sync();
        },
      })
    : null;

  function hasSceneAnimation(): boolean {
    if (activeTechnique.update) {
      return true;
    }
    const keyframes = activePose.animation?.keyframes;
    if (!keyframes || keyframes.length <= 1) {
      return false;
    }
    return buildSceneTimeline(activePose).totalDuration > 0;
  }

  function syncScenePlayPauseButton(
    paused = editor?.getIsAnimationPaused() ?? false,
  ): void {
    const showButton = renderer !== null && hasSceneAnimation();
    scenePlayPauseButton!.classList.toggle('hidden', !showButton);
    scenePlayPauseButton!.textContent = paused ? '▶ Play' : '⏸ Pause';
    scenePlayPauseButton!.title = paused
      ? 'Play animation (Space)'
      : 'Pause animation (Space)';
    scenePlayPauseButton!.setAttribute(
      'aria-label',
      paused ? 'Play animation' : 'Pause animation',
    );
    scenePlayPauseButton!.setAttribute('aria-pressed', String(paused));
  }

  function selectTechnique(technique: TechniqueDefinition, showScene: boolean): void {
    activeTechnique = technique;
    animationTime = 0;

    const savedPose = loadLocalPose(technique.id);
    if (savedPose) {
      if (!savedPose.animation && technique.defaultPose.animation) {
        savedPose.animation = clonePoseData(technique.defaultPose.animation);
        if (savedPose.animation.keyframes.length > 0) {
          savedPose.animation.keyframes[0].red = clonePoseData(savedPose.red);
          savedPose.animation.keyframes[0].blue = clonePoseData(savedPose.blue);
        }
      }
      activePose = savedPose;
      applyScenePose(techniqueContext, savedPose);
    } else {
      activePose = clonePoseData(technique.defaultPose);
      activeTechnique.setup(techniqueContext);
    }

    sceneTitle!.textContent = technique.name;
    if (technique.bjjGraphUrl) {
      sceneBjjGraphLink!.href = technique.bjjGraphUrl;
      sceneBjjGraphLink!.classList.remove('hidden');
    } else {
      sceneBjjGraphLink!.removeAttribute('href');
      sceneBjjGraphLink!.classList.add('hidden');
    }
    sceneSubtitle!.textContent = technique.subtitle;

    if (showScene) {
      startScreen!.classList.add('hidden');
      sceneBar!.classList.remove('hidden');
      if (renderer) {
        hud!.classList.remove('hidden');
      }
    }

    editor?.onTechniqueChanged();
    syncScenePlayPauseButton();
  }

  function showStartScreen(): void {
    startScreen!.classList.remove('hidden');
    sceneBar!.classList.add('hidden');
    hud!.classList.add('hidden');
  }

  function createTechniqueCard(technique: TechniqueDefinition): HTMLButtonElement {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'technique-card';

    const title = document.createElement('h3');
    title.textContent = technique.name;

    const subtitle = document.createElement('div');
    subtitle.className = 'card-subtitle';
    subtitle.textContent = technique.subtitle;

    const description = document.createElement('p');
    description.className = 'card-description';
    description.textContent = technique.description;

    card.append(title, subtitle, description);
    card.addEventListener('click', () => selectTechnique(technique, true));
    return card;
  }

  // Render start page sections and cards from modular technique registry
  for (const section of TECHNIQUE_SECTIONS) {
    const sectionTechniques = TECHNIQUES.filter(
      (technique) => technique.category === section.category,
    );

    const sectionEl = document.createElement('section');
    sectionEl.className = 'technique-section';

    const heading = document.createElement('h2');
    heading.className = 'technique-section-title';
    heading.textContent = section.title;

    sectionEl.appendChild(heading);

    if (sectionTechniques.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'technique-section-empty';
      empty.textContent = 'No techniques yet.';
      sectionEl.appendChild(empty);
    } else {
      const grid = document.createElement('div');
      grid.className = 'technique-grid';

      for (const technique of sectionTechniques) {
        grid.appendChild(createTechniqueCard(technique));
      }

      sectionEl.appendChild(grid);
    }

    techniqueList!.appendChild(sectionEl);
  }

  backButton!.addEventListener('click', showStartScreen);

  scenePlayPauseButton!.addEventListener('click', () => {
    editor?.togglePlayPause();
    syncScenePlayPauseButton();
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    if (event.code !== 'Space' && event.key !== ' ') {
      return;
    }
    // The editor handles Space itself while open.
    if (editor?.getIsOpen()) {
      return;
    }
    if (sceneBar!.classList.contains('hidden')) {
      return;
    }
    // Let focused controls keep their native Space behavior (e.g. button
    // activation) and don't hijack typing in form fields.
    const target = event.target as HTMLElement | null;
    const tagName = target?.tagName;
    if (
      tagName === 'BUTTON' ||
      tagName === 'INPUT' ||
      tagName === 'SELECT' ||
      tagName === 'TEXTAREA' ||
      tagName === 'A' ||
      target?.isContentEditable
    ) {
      return;
    }
    if (!hasSceneAnimation()) {
      return;
    }
    event.preventDefault();
    editor?.togglePlayPause();
    syncScenePlayPauseButton();
  });

  // Initialize default background scene
  selectTechnique(TECHNIQUES[0], false);

  // Optional ?editor=1 query param opens the hidden editor automatically
  if (editor && new URLSearchParams(window.location.search).get('editor') === '1') {
    editor.setOpen(true);
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer?.setSize(window.innerWidth, window.innerHeight);
  });

  function animate(now: number): void {
    if (!renderer) {
      return;
    }

    requestAnimationFrame(animate);

    const deltaSeconds = (now - lastFrameTime) / 1000;
    lastFrameTime = now;

    if (!editor?.getIsAnimationPaused()) {
      const clampedDelta = THREE.MathUtils.clamp(deltaSeconds, 0, 0.05);
      animationTime += clampedDelta;
      applyAnimationFrame(animationTime, clampedDelta);
      editor?.onAnimationTick(animationTime);
    }

    redDummy.sync();
    blueDummy.sync();

    controls.update();
    renderer.render(scene, camera);
  }

  if (renderer) {
    requestAnimationFrame(animate);
  }
}

void start();
