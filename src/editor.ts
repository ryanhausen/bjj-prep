import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import type { DummyRig } from './dummy';
import { aimJointAtWorldTarget, solveTwoBoneIK } from './ik';
import {
  applyScenePose,
  clearLocalPose,
  extractScenePose,
  saveLocalPose,
  type ScenePoseData,
} from './techniques/pose';
import type { TechniqueContext, TechniqueDefinition } from './techniques/types';

export type JointKey =
  | 'root'
  | 'pelvis'
  | 'torso'
  | 'head'
  | 'leftArm.upper'
  | 'leftArm.lower'
  | 'leftArm.end'
  | 'rightArm.upper'
  | 'rightArm.lower'
  | 'rightArm.end'
  | 'leftLeg.upper'
  | 'leftLeg.lower'
  | 'leftLeg.end'
  | 'rightLeg.upper'
  | 'rightLeg.lower'
  | 'rightLeg.end';

const JOINT_LABELS: Record<JointKey, string> = {
  root: 'Whole Body (Root)',
  pelvis: 'Pelvis / Hips',
  torso: 'Torso / Waist',
  head: 'Head',
  'leftArm.upper': 'Left Shoulder',
  'leftArm.lower': 'Left Elbow',
  'leftArm.end': 'Left Wrist',
  'rightArm.upper': 'Right Shoulder',
  'rightArm.lower': 'Right Elbow',
  'rightArm.end': 'Right Wrist',
  'leftLeg.upper': 'Left Hip / Thigh',
  'leftLeg.lower': 'Left Knee / Shin',
  'leftLeg.end': 'Left Ankle / Foot',
  'rightLeg.upper': 'Right Hip / Thigh',
  'rightLeg.lower': 'Right Knee / Shin',
  'rightLeg.end': 'Right Ankle / Foot',
};

function isAnchoredPivot(key: JointKey): boolean {
  return (
    key === 'torso' ||
    key === 'leftArm.upper' ||
    key === 'rightArm.upper' ||
    key === 'leftLeg.upper' ||
    key === 'rightLeg.upper'
  );
}

function isIkMoveJoint(key: JointKey): boolean {
  return key !== 'root' && key !== 'pelvis' && !isAnchoredPivot(key);
}

function getJointObject(rig: DummyRig, key: JointKey): THREE.Object3D {
  switch (key) {
    case 'root':
      return rig.root;
    case 'pelvis':
      return rig.pelvis;
    case 'torso':
      return rig.torso;
    case 'head':
      return rig.head;
    case 'leftArm.upper':
      return rig.leftArm.upper;
    case 'leftArm.lower':
      return rig.leftArm.lower;
    case 'leftArm.end':
      return rig.leftArm.end;
    case 'rightArm.upper':
      return rig.rightArm.upper;
    case 'rightArm.lower':
      return rig.rightArm.lower;
    case 'rightArm.end':
      return rig.rightArm.end;
    case 'leftLeg.upper':
      return rig.leftLeg.upper;
    case 'leftLeg.lower':
      return rig.leftLeg.lower;
    case 'leftLeg.end':
      return rig.leftLeg.end;
    case 'rightLeg.upper':
      return rig.rightLeg.upper;
    case 'rightLeg.lower':
      return rig.rightLeg.lower;
    case 'rightLeg.end':
      return rig.rightLeg.end;
  }
}

function buildJointLookup(
  rig: DummyRig,
): Map<THREE.Object3D, JointKey> {
  const map = new Map<THREE.Object3D, JointKey>();
  (Object.keys(JOINT_LABELS) as JointKey[]).forEach((key) => {
    map.set(getJointObject(rig, key), key);
  });
  return map;
}

export interface SceneEditorOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  context: TechniqueContext;
  getActiveTechnique: () => TechniqueDefinition;
  onPoseChanged: (pose: ScenePoseData) => void;
  onResetPose: () => void;
}

export class SceneEditor {
  private readonly panel: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly dummySelect: HTMLSelectElement;
  private readonly jointSelect: HTMLSelectElement;
  private readonly modeTranslateBtn: HTMLButtonElement;
  private readonly modeRotateBtn: HTMLButtonElement;
  private readonly playPauseBtn: HTMLButtonElement;
  private readonly includeCameraCheckbox: HTMLInputElement;
  private readonly saveRepoBtn: HTMLButtonElement;
  private readonly submitChangeBtn: HTMLButtonElement;
  private readonly submitMenuEl: HTMLElement;
  private readonly submitGithubBtn: HTMLButtonElement;
  private readonly submitEmailBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly statusEl: HTMLElement;

  private static readonly GITHUB_REPO_ISSUES_URL =
    'https://github.com/ryanhausen/bjj-prep/issues/new';
  private static readonly SUBMIT_EMAIL = 'ryan.hausen@gmail.com';

  private readonly transformControls: TransformControls;
  private readonly gizmoHelper: THREE.Object3D;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly redLookup: Map<THREE.Object3D, JointKey>;
  private readonly blueLookup: Map<THREE.Object3D, JointKey>;

  private static readonly MAX_UNDO_STEPS = 50;

  private isOpen = false;
  private isPaused = false;
  private mode: 'translate' | 'rotate' = 'translate';
  private selectedDummy: 'red' | 'blue' = 'red';
  private selectedJoint: JointKey = 'root';
  private readonly ikTarget = new THREE.Object3D();
  private pointerDownPos = { x: 0, y: 0 };
  private dragStartPose: ScenePoseData | null = null;
  private readonly undoHistory = new Map<string, ScenePoseData[]>();

  constructor(private readonly options: SceneEditorOptions) {
    this.panel = this.requireEl('editor-panel');
    this.closeBtn = this.requireEl('editor-close') as HTMLButtonElement;
    this.dummySelect = this.requireEl('editor-dummy') as HTMLSelectElement;
    this.jointSelect = this.requireEl('editor-joint') as HTMLSelectElement;
    this.modeTranslateBtn = this.requireEl('editor-mode-translate') as HTMLButtonElement;
    this.modeRotateBtn = this.requireEl('editor-mode-rotate') as HTMLButtonElement;
    this.playPauseBtn = this.requireEl('editor-play-pause') as HTMLButtonElement;
    this.includeCameraCheckbox = this.requireEl('editor-include-camera') as HTMLInputElement;
    this.saveRepoBtn = this.requireEl('editor-save-repo') as HTMLButtonElement;
    this.submitChangeBtn = this.requireEl('editor-submit-change') as HTMLButtonElement;
    this.submitMenuEl = this.requireEl('editor-submit-menu');
    this.submitGithubBtn = this.requireEl('editor-submit-github') as HTMLButtonElement;
    this.submitEmailBtn = this.requireEl('editor-submit-email') as HTMLButtonElement;
    this.resetBtn = this.requireEl('editor-reset') as HTMLButtonElement;
    this.statusEl = this.requireEl('editor-status');

    this.redLookup = buildJointLookup(options.context.red);
    this.blueLookup = buildJointLookup(options.context.blue);

    // Populate joint dropdown
    for (const [key, label] of Object.entries(JOINT_LABELS)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = label;
      this.jointSelect.appendChild(opt);
    }

    // Set up TransformControls
    this.transformControls = new TransformControls(
      options.context.camera,
      options.renderer.domElement,
    );
    this.transformControls.setSize(0.75);
    this.gizmoHelper = this.transformControls.getHelper();
    this.gizmoHelper.visible = false;
    options.scene.add(this.gizmoHelper);
    options.scene.add(this.ikTarget);

    this.transformControls.addEventListener('dragging-changed', (event) => {
      options.context.controls.enabled = !event.value;
      if (event.value) {
        this.dragStartPose = this.captureCurrentPose();
      } else {
        this.syncIkTargetToSelectedJoint();
        const currentPose = this.persistCurrentPose();
        if (
          this.dragStartPose &&
          !this.posesEqual(this.dragStartPose, currentPose)
        ) {
          this.pushUndoState(
            this.options.getActiveTechnique().id,
            this.dragStartPose,
          );
        }
        this.dragStartPose = null;
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      if (this.mode === 'translate' && isIkMoveJoint(this.selectedJoint)) {
        this.applyIkForSelectedJoint();
      }
      this.persistCurrentPose();
    });

    this.bindEvents();
  }

  private requireEl(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (!el) {
      throw new Error(`Missing editor element #${id}`);
    }
    return el;
  }

  private bindEvents(): void {
    this.closeBtn.addEventListener('click', () => this.setOpen(false));

    this.dummySelect.addEventListener('change', () => {
      this.selectedDummy = this.dummySelect.value as 'red' | 'blue';
      this.attachGizmo();
    });

    this.jointSelect.addEventListener('change', () => {
      this.selectedJoint = this.jointSelect.value as JointKey;
      this.autoPickModeForJoint();
      this.attachGizmo();
    });

    this.modeTranslateBtn.addEventListener('click', () => this.setMode('translate'));
    this.modeRotateBtn.addEventListener('click', () => this.setMode('rotate'));

    this.playPauseBtn.addEventListener('click', () => {
      this.isPaused = !this.isPaused;
      this.syncPlayPauseButton();
    });

    this.saveRepoBtn.addEventListener('click', () => {
      void this.saveToRepo();
    });

    this.submitChangeBtn.addEventListener('click', () => {
      const isHidden = this.submitMenuEl.classList.contains('hidden');
      this.setSubmitMenuOpen(isHidden);
    });

    this.submitGithubBtn.addEventListener('click', () => {
      this.setSubmitMenuOpen(false);
      this.submitViaGitHub();
    });

    this.submitEmailBtn.addEventListener('click', () => {
      this.setSubmitMenuOpen(false);
      this.submitViaEmail();
    });

    document.addEventListener('pointerdown', (e) => {
      if (this.submitMenuEl.classList.contains('hidden')) return;
      const target = e.target as Node | null;
      if (
        target &&
        (this.submitChangeBtn.contains(target) || this.submitMenuEl.contains(target))
      ) {
        return;
      }
      this.setSubmitMenuOpen(false);
    });

    this.resetBtn.addEventListener('click', () => {
      const technique = this.options.getActiveTechnique();
      const previousPose = this.captureCurrentPose();
      clearLocalPose(technique.id);
      this.options.onResetPose();
      this.attachGizmo();
      const resetPose = this.captureCurrentPose();
      if (!this.posesEqual(previousPose, resetPose)) {
        this.pushUndoState(technique.id, previousPose);
      }
      this.setStatus('Reset to committed default pose.');
    });

    const dom = this.options.renderer.domElement;
    dom.addEventListener('pointerdown', (e) => {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
    });

    dom.addEventListener('pointerup', (e) => {
      if (!this.isOpen || e.button !== 0) return;
      if (this.transformControls.dragging) return;

      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (dx * dx + dy * dy > 25) return; // ignore orbit drags

      this.pickHumanoidJoint(e);
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const isFormControl =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA');

      const isUndo =
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z';

      if (isUndo && this.isOpen) {
        const isTextField =
          target?.tagName === 'TEXTAREA' ||
          (target?.tagName === 'INPUT' &&
            (target as HTMLInputElement).type !== 'checkbox' &&
            (target as HTMLInputElement).type !== 'button');
        if (!isTextField) {
          e.preventDefault();
          this.undoLastChange();
          return;
        }
      }

      if (isFormControl) {
        return;
      }

      if (e.key === 'E' || (e.key === 'e' && e.shiftKey)) {
        e.preventDefault();
        this.toggle();
        return;
      }

      if (!this.isOpen) return;

      if (e.key === 'Escape' && !this.submitMenuEl.classList.contains('hidden')) {
        this.setSubmitMenuOpen(false);
        return;
      }

      if (e.key === 'w' || e.key === 'W') {
        this.setMode('translate');
      } else if (e.key === 'r' || e.key === 'R') {
        this.setMode('rotate');
      } else if (e.key === ' ') {
        e.preventDefault();
        this.isPaused = !this.isPaused;
        this.syncPlayPauseButton();
      }
    });
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public getIsAnimationPaused(): boolean {
    return this.isOpen && this.isPaused;
  }

  public toggle(): void {
    this.setOpen(!this.isOpen);
  }

  public setOpen(open: boolean): void {
    this.isOpen = open;
    this.panel.classList.toggle('hidden', !open);
    this.gizmoHelper.visible = open;

    if (open) {
      this.isPaused = true;
      this.syncPlayPauseButton();
      this.attachGizmo();
      this.setStatus('Click a humanoid part to pose it.');
    } else {
      this.setSubmitMenuOpen(false);
      this.transformControls.detach();
      this.options.context.controls.enabled = true;
      this.isPaused = false;
      this.syncPlayPauseButton();
    }
  }

  public onTechniqueChanged(): void {
    if (this.isOpen) {
      this.attachGizmo();
      this.setStatus(`Editing ${this.options.getActiveTechnique().name}`);
    }
  }

  private setMode(mode: 'translate' | 'rotate'): void {
    if (mode === 'translate' && isAnchoredPivot(this.selectedJoint)) {
      this.mode = 'rotate';
      this.transformControls.setMode('rotate');
      this.modeTranslateBtn.classList.remove('active');
      this.modeRotateBtn.classList.add('active');
      this.setStatus('Anchored joint — use Rotate (R) to keep body contiguous.');
      this.attachGizmo();
      return;
    }

    const modeChanged = this.mode !== mode;
    this.mode = mode;
    this.transformControls.setMode(mode);
    this.modeTranslateBtn.classList.toggle('active', mode === 'translate');
    this.modeRotateBtn.classList.toggle('active', mode === 'rotate');
    if (modeChanged) {
      this.attachGizmo();
    }
  }

  private autoPickModeForJoint(): void {
    if (
      this.selectedJoint === 'root' ||
      this.selectedJoint === 'pelvis' ||
      this.selectedJoint.endsWith('.end')
    ) {
      this.setMode('translate');
    } else {
      this.setMode('rotate');
    }
  }

  private syncPlayPauseButton(): void {
    this.playPauseBtn.textContent = this.isPaused ? '▶ Resume Anim' : '⏸ Pause Anim';
  }

  private getSelectedRig(): DummyRig {
    return this.selectedDummy === 'red'
      ? this.options.context.red
      : this.options.context.blue;
  }

  private syncIkTargetToSelectedJoint(): void {
    if (this.mode !== 'translate' || !isIkMoveJoint(this.selectedJoint)) return;
    const rig = this.getSelectedRig();
    rig.root.updateMatrixWorld(true);
    const target = getJointObject(rig, this.selectedJoint);
    target.getWorldPosition(this.ikTarget.position);
  }

  private applyIkForSelectedJoint(): void {
    const rig = this.getSelectedRig();
    const targetPos = this.ikTarget.position;

    switch (this.selectedJoint) {
      case 'head':
        aimJointAtWorldTarget(rig.torso, rig.head, targetPos);
        break;
      case 'leftArm.lower':
        aimJointAtWorldTarget(rig.leftArm.upper, rig.leftArm.lower, targetPos);
        break;
      case 'rightArm.lower':
        aimJointAtWorldTarget(rig.rightArm.upper, rig.rightArm.lower, targetPos);
        break;
      case 'leftLeg.lower':
        aimJointAtWorldTarget(rig.leftLeg.upper, rig.leftLeg.lower, targetPos);
        break;
      case 'rightLeg.lower':
        aimJointAtWorldTarget(rig.rightLeg.upper, rig.rightLeg.lower, targetPos);
        break;
      case 'leftArm.end':
        solveTwoBoneIK(rig.leftArm, targetPos, false);
        break;
      case 'rightArm.end':
        solveTwoBoneIK(rig.rightArm, targetPos, false);
        break;
      case 'leftLeg.end':
        solveTwoBoneIK(rig.leftLeg, targetPos, true);
        break;
      case 'rightLeg.end':
        solveTwoBoneIK(rig.rightLeg, targetPos, true);
        break;
    }
  }

  private attachGizmo(): void {
    if (!this.isOpen) return;
    this.modeTranslateBtn.disabled = isAnchoredPivot(this.selectedJoint);

    const rig = this.getSelectedRig();
    if (this.mode === 'translate' && isIkMoveJoint(this.selectedJoint)) {
      this.syncIkTargetToSelectedJoint();
      this.transformControls.attach(this.ikTarget);
      this.transformControls.setMode('translate');
    } else {
      const target = getJointObject(rig, this.selectedJoint);
      this.transformControls.attach(target);
      this.transformControls.setMode(this.mode);
    }
  }

  private pickHumanoidJoint(event: PointerEvent): void {
    const rect = this.options.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.options.context.camera);
    const hits = this.raycaster.intersectObjects(
      [this.options.context.red.root, this.options.context.blue.root],
      true,
    );

    if (hits.length === 0) return;

    const hitObject = hits[0].object;
    let current: THREE.Object3D | null = hitObject;

    while (current) {
      const redKey = this.redLookup.get(current);
      if (redKey) {
        this.selectTarget('red', redKey);
        return;
      }
      const blueKey = this.blueLookup.get(current);
      if (blueKey) {
        this.selectTarget('blue', blueKey);
        return;
      }
      current = current.parent;
    }
  }

  private selectTarget(dummy: 'red' | 'blue', joint: JointKey): void {
    this.selectedDummy = dummy;
    this.selectedJoint = joint;
    this.dummySelect.value = dummy;
    this.jointSelect.value = joint;
    this.autoPickModeForJoint();
    this.attachGizmo();
    this.setStatus(
      `Selected ${dummy === 'red' ? 'Red' : 'Blue'} · ${JOINT_LABELS[joint]}`,
    );
  }

  private captureCurrentPose(): ScenePoseData {
    return extractScenePose(
      this.options.context,
      this.includeCameraCheckbox.checked,
    );
  }

  private posesEqual(a: ScenePoseData, b: ScenePoseData): boolean {
    return (
      JSON.stringify(a.red) === JSON.stringify(b.red) &&
      JSON.stringify(a.blue) === JSON.stringify(b.blue)
    );
  }

  private pushUndoState(techniqueId: string, pose: ScenePoseData): void {
    let stack = this.undoHistory.get(techniqueId);
    if (!stack) {
      stack = [];
      this.undoHistory.set(techniqueId, stack);
    }
    stack.push(pose);
    if (stack.length > SceneEditor.MAX_UNDO_STEPS) {
      stack.shift();
    }
  }

  public undoLastChange(): void {
    if (!this.isOpen || this.transformControls.dragging) return;

    const technique = this.options.getActiveTechnique();
    const stack = this.undoHistory.get(technique.id);
    if (!stack || stack.length === 0) {
      this.setStatus('Nothing to undo.');
      return;
    }

    const previousPose = stack.pop()!;
    applyScenePose(this.options.context, previousPose, false);
    saveLocalPose(technique.id, previousPose);
    this.options.onPoseChanged(previousPose);
    this.attachGizmo();
    this.setStatus('Undid last change.');
  }

  private persistCurrentPose(): ScenePoseData {
    const technique = this.options.getActiveTechnique();
    const pose = this.captureCurrentPose();
    saveLocalPose(technique.id, pose);
    this.options.onPoseChanged(pose);
    return pose;
  }

  private async saveToRepo(): Promise<void> {
    const technique = this.options.getActiveTechnique();
    const pose = this.persistCurrentPose();

    try {
      const response = await fetch('/__editor/save-pose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: technique.id, pose }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const result = (await response.json()) as { path?: string };
      applyScenePose(this.options.context, pose, false);
      this.setStatus(`Saved to ${result.path ?? 'repo'} (ready to commit).`);
    } catch {
      this.setStatus(
        'Saved locally. Run `npm run dev` to write directly to repo, or use Submit change.',
      );
    }
  }

  private setSubmitMenuOpen(open: boolean): void {
    this.submitMenuEl.classList.toggle('hidden', !open);
    this.submitChangeBtn.setAttribute('aria-expanded', String(open));
  }

  private buildPoseSubmission(): {
    sceneName: string;
    sceneId: string;
    json: string;
  } {
    const technique = this.options.getActiveTechnique();
    const pose = this.persistCurrentPose();
    return {
      sceneName: technique.name,
      sceneId: technique.id,
      json: JSON.stringify(pose, null, 2),
    };
  }

  private submitViaGitHub(): void {
    const { sceneName, sceneId, json } = this.buildPoseSubmission();
    const title = `Pose update: ${sceneName} (${sceneId})`;
    const body = `Scene: ${sceneName} (${sceneId})\n\n\`\`\`json\n${json}\n\`\`\``;
    const params = new URLSearchParams({ title, body });
    const url = `${SceneEditor.GITHUB_REPO_ISSUES_URL}?${params.toString()}`;
    window.open(url, '_blank', 'noopener,noreferrer');
    this.setStatus('Opened GitHub issue draft.');
  }

  private submitViaEmail(): void {
    const { sceneName, sceneId, json } = this.buildPoseSubmission();
    const subject = `Pose update: ${sceneName} (${sceneId})`;
    const body = `Scene: ${sceneName} (${sceneId})\n\n${json}`;
    const mailtoUrl = `mailto:${SceneEditor.SUBMIT_EMAIL}?subject=${encodeURIComponent(
      subject,
    )}&body=${encodeURIComponent(body)}`;
    window.location.href = mailtoUrl;
    this.setStatus('Opened email draft.');
  }

  private setStatus(message: string): void {
    this.statusEl.textContent = message;
  }
}
