import * as THREE from 'three';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import {
  HAND_MAX_ROTATION,
  pickJointFromHit,
  type DummyJointName,
  type DummyRig,
} from './dummy';
import { aimJointAtWorldTarget, solveTwoBoneIK } from './ik';
import { buildSceneTimeline, sampleTimeline } from './techniques/animation';
import {
  applyKeyframePose,
  clearLocalPose,
  clonePoseData,
  extractScenePose,
  getPoseKeyframes,
  saveLocalPose,
  type AnimationKeyframeData,
  type ScenePoseData,
} from './techniques/pose';
import type { TechniqueContext, TechniqueDefinition } from './techniques/types';

export type JointKey = 'root' | DummyJointName;

const JOINT_LABELS: Record<JointKey, string> = {
  root: 'Whole Body (Root)',
  pelvis: 'Pelvis / Hips',
  torso: 'Torso / Waist',
  head: 'Head',
  'leftArm.upper': 'Left Shoulder',
  'leftArm.lower': 'Left Elbow',
  'leftArm.end': 'Left Wrist',
  leftHand: 'Left Hand (Open / Close)',
  'rightArm.upper': 'Right Shoulder',
  'rightArm.lower': 'Right Elbow',
  'rightArm.end': 'Right Wrist',
  rightHand: 'Right Hand (Open / Close)',
  'leftLeg.upper': 'Left Hip / Thigh',
  'leftLeg.lower': 'Left Knee / Shin',
  'leftLeg.end': 'Left Ankle / Foot',
  'rightLeg.upper': 'Right Hip / Thigh',
  'rightLeg.lower': 'Right Knee / Shin',
  'rightLeg.end': 'Right Ankle / Foot',
};

function isHandGripJoint(key: JointKey): boolean {
  return key === 'leftHand' || key === 'rightHand';
}

function isAnchoredPivot(key: JointKey): boolean {
  return (
    key === 'torso' ||
    key === 'leftArm.upper' ||
    key === 'rightArm.upper' ||
    key === 'leftLeg.upper' ||
    key === 'rightLeg.upper' ||
    isHandGripJoint(key)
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
    case 'leftHand':
      return rig.leftHand;
    case 'rightArm.upper':
      return rig.rightArm.upper;
    case 'rightArm.lower':
      return rig.rightArm.lower;
    case 'rightArm.end':
      return rig.rightArm.end;
    case 'rightHand':
      return rig.rightHand;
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

interface UndoSnapshot {
  pose: ScenePoseData;
  selectedKeyframeIndex: number;
}

export interface SceneEditorOptions {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  context: TechniqueContext;
  getActiveTechnique: () => TechniqueDefinition;
  getActivePose: () => ScenePoseData;
  getAnimationTime: () => number;
  onPoseChanged: (pose: ScenePoseData) => void;
  onResetPose: () => void;
  onSeekAnimationTime: (timeSeconds: number) => void;
  onPreviewAtTime: (timeSeconds: number) => void;
  onAnimationPausedChanged?: (paused: boolean) => void;
}

export class SceneEditor {
  private readonly panel: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly animSummaryEl: HTMLElement;
  private readonly keyframesEl: HTMLElement;
  private readonly kfAddBtn: HTMLButtonElement;
  private readonly kfMovePrevBtn: HTMLButtonElement;
  private readonly kfMoveNextBtn: HTMLButtonElement;
  private readonly kfDeleteBtn: HTMLButtonElement;
  private readonly kfDetailsEl: HTMLElement;
  private readonly kfNameInput: HTMLInputElement;
  private readonly kfDurationInput: HTMLInputElement;
  private readonly kfHoldInput: HTMLInputElement;
  private readonly playPauseBtn: HTMLButtonElement;
  private readonly animLoopWrapEl: HTMLElement;
  private readonly animLoopCheckbox: HTMLInputElement;
  private readonly scrubberRowEl: HTMLElement;
  private readonly scrubberInput: HTMLInputElement;
  private readonly timeLabelEl: HTMLElement;
  private readonly dummySelect: HTMLSelectElement;
  private readonly jointSelect: HTMLSelectElement;
  private readonly modeTranslateBtn: HTMLButtonElement;
  private readonly modeRotateBtn: HTMLButtonElement;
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
  private static readonly MAX_UNDO_STEPS = 50;

  private readonly transformControls: TransformControls;
  private readonly gizmoHelper: THREE.Object3D;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private isOpen = false;
  private isPaused = false;
  private isPreviewingMidFrame = false;
  private selectedKeyframeIndex = 0;
  private keyframeButtons: HTMLButtonElement[] = [];
  private mode: 'translate' | 'rotate' = 'translate';
  private selectedDummy: 'red' | 'blue' = 'red';
  private selectedJoint: JointKey = 'root';
  private readonly ikTarget = new THREE.Object3D();
  private pointerDownPos = { x: 0, y: 0 };
  private dragStartSnapshot: UndoSnapshot | null = null;
  private fieldFocusSnapshot: UndoSnapshot | null = null;
  private readonly undoHistory = new Map<string, UndoSnapshot[]>();

  constructor(private readonly options: SceneEditorOptions) {
    this.panel = this.requireEl('editor-panel');
    this.closeBtn = this.requireEl('editor-close') as HTMLButtonElement;
    this.animSummaryEl = this.requireEl('editor-anim-summary');
    this.keyframesEl = this.requireEl('editor-keyframes');
    this.kfAddBtn = this.requireEl('editor-kf-add') as HTMLButtonElement;
    this.kfMovePrevBtn = this.requireEl('editor-kf-move-prev') as HTMLButtonElement;
    this.kfMoveNextBtn = this.requireEl('editor-kf-move-next') as HTMLButtonElement;
    this.kfDeleteBtn = this.requireEl('editor-kf-delete') as HTMLButtonElement;
    this.kfDetailsEl = this.requireEl('editor-kf-details');
    this.kfNameInput = this.requireEl('editor-kf-name') as HTMLInputElement;
    this.kfDurationInput = this.requireEl('editor-kf-duration') as HTMLInputElement;
    this.kfHoldInput = this.requireEl('editor-kf-hold') as HTMLInputElement;
    this.playPauseBtn = this.requireEl('editor-play-pause') as HTMLButtonElement;
    this.animLoopWrapEl = this.requireEl('editor-anim-loop-wrap');
    this.animLoopCheckbox = this.requireEl('editor-anim-loop') as HTMLInputElement;
    this.scrubberRowEl = this.requireEl('editor-scrubber-row');
    this.scrubberInput = this.requireEl('editor-scrubber') as HTMLInputElement;
    this.timeLabelEl = this.requireEl('editor-time-label');
    this.dummySelect = this.requireEl('editor-dummy') as HTMLSelectElement;
    this.jointSelect = this.requireEl('editor-joint') as HTMLSelectElement;
    this.modeTranslateBtn = this.requireEl('editor-mode-translate') as HTMLButtonElement;
    this.modeRotateBtn = this.requireEl('editor-mode-rotate') as HTMLButtonElement;
    this.includeCameraCheckbox = this.requireEl('editor-include-camera') as HTMLInputElement;
    this.saveRepoBtn = this.requireEl('editor-save-repo') as HTMLButtonElement;
    this.submitChangeBtn = this.requireEl('editor-submit-change') as HTMLButtonElement;
    this.submitMenuEl = this.requireEl('editor-submit-menu');
    this.submitGithubBtn = this.requireEl('editor-submit-github') as HTMLButtonElement;
    this.submitEmailBtn = this.requireEl('editor-submit-email') as HTMLButtonElement;
    this.resetBtn = this.requireEl('editor-reset') as HTMLButtonElement;
    this.statusEl = this.requireEl('editor-status');

    for (const [key, label] of Object.entries(JOINT_LABELS)) {
      const opt = document.createElement('option');
      opt.value = key;
      opt.textContent = label;
      this.jointSelect.appendChild(opt);
    }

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
        this.dragStartSnapshot = this.captureSnapshot();
      } else {
        this.syncIkTargetToSelectedJoint();
        const currentPose = this.persistCurrentPose();
        if (
          this.dragStartSnapshot &&
          !this.posesEqual(this.dragStartSnapshot.pose, currentPose)
        ) {
          this.pushUndoState(
            this.options.getActiveTechnique().id,
            this.dragStartSnapshot,
          );
        }
        this.dragStartSnapshot = null;
      }
    });

    this.transformControls.addEventListener('objectChange', () => {
      if (isHandGripJoint(this.selectedJoint)) {
        const target = getJointObject(this.getSelectedRig(), this.selectedJoint);
        target.rotation.set(
          THREE.MathUtils.clamp(target.rotation.x, 0, HAND_MAX_ROTATION),
          0,
          0,
        );
      } else if (this.mode === 'translate' && isIkMoveJoint(this.selectedJoint)) {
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

    this.kfAddBtn.addEventListener('click', () => this.addKeyframe());
    this.kfMovePrevBtn.addEventListener('click', () => this.moveKeyframe(-1));
    this.kfMoveNextBtn.addEventListener('click', () => this.moveKeyframe(1));
    this.kfDeleteBtn.addEventListener('click', () => this.deleteSelectedKeyframe());

    for (const input of [this.kfNameInput, this.kfDurationInput, this.kfHoldInput]) {
      input.addEventListener('focus', () => {
        this.fieldFocusSnapshot = this.captureSnapshot();
      });
      input.addEventListener('input', () => {
        this.applyKeyframeFieldInputs(false);
      });
      input.addEventListener('change', () => {
        this.applyKeyframeFieldInputs(true);
      });
    }

    this.animLoopCheckbox.addEventListener('change', () => {
      this.toggleLoopSetting();
    });

    this.scrubberInput.addEventListener('input', () => {
      this.scrubToTime(Number(this.scrubberInput.value));
    });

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
      this.togglePlayPause();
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
      const previousSnapshot = this.captureSnapshot();
      clearLocalPose(technique.id);
      this.options.onResetPose();
      this.selectedKeyframeIndex = 0;
      this.isPaused = true;
      this.isPreviewingMidFrame = false;
      this.syncPlayPauseButton();
      this.refreshAnimationUI();
      this.attachGizmo();
      const resetPose = this.options.getActivePose();
      if (!this.posesEqual(previousSnapshot.pose, resetPose)) {
        this.pushUndoState(technique.id, previousSnapshot);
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

      if (!this.isPaused || this.isPreviewingMidFrame) {
        this.setStatus('Click a keyframe in the editor to pose joints.');
        return;
      }

      this.pickHumanoidJoint(e);
    });

    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const isTextField =
        target?.tagName === 'TEXTAREA' ||
        (target?.tagName === 'INPUT' &&
          (target as HTMLInputElement).type !== 'checkbox' &&
          (target as HTMLInputElement).type !== 'range' &&
          (target as HTMLInputElement).type !== 'button');
      const isSelect = target?.tagName === 'SELECT';

      const isUndo =
        (e.ctrlKey || e.metaKey) &&
        !e.shiftKey &&
        !e.altKey &&
        e.key.toLowerCase() === 'z';

      if (isUndo && this.isOpen && !isTextField) {
        e.preventDefault();
        this.undoLastChange();
        return;
      }

      if (isTextField || isSelect) {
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
        this.togglePlayPause();
      }
    });
  }

  public getIsOpen(): boolean {
    return this.isOpen;
  }

  public getIsAnimationPaused(): boolean {
    return this.isPaused;
  }

  public toggle(): void {
    this.setOpen(!this.isOpen);
  }

  public setOpen(open: boolean): void {
    this.isOpen = open;
    this.panel.classList.toggle('hidden', !open);

    if (open) {
      const pose = this.options.getActivePose();
      const timeline = buildSceneTimeline(pose);
      let startIdx = 0;
      if (timeline.keyframes.length > 1) {
        const sample = sampleTimeline(timeline, this.options.getAnimationTime());
        startIdx = sample ? sample.activeKeyframeIndex : 0;
      }
      this.selectKeyframe(startIdx);
      this.setStatus(
        timeline.keyframes.length > 1
          ? `Editing keyframe ${startIdx + 1} — click a humanoid part to pose it.`
          : 'Click a humanoid part to pose it.',
      );
    } else {
      this.setSubmitMenuOpen(false);
      this.transformControls.detach();
      this.gizmoHelper.visible = false;
      this.options.context.controls.enabled = true;
      this.isPaused = false;
      this.isPreviewingMidFrame = false;
      this.syncPlayPauseButton();
    }
  }

  public onTechniqueChanged(): void {
    this.selectedKeyframeIndex = 0;
    this.isPaused = false;
    this.isPreviewingMidFrame = false;
    this.syncPlayPauseButton();
    if (this.isOpen) {
      this.selectKeyframe(0);
      this.setStatus(`Editing ${this.options.getActiveTechnique().name}`);
    }
  }

  public onAnimationTick(elapsedSeconds: number): void {
    if (!this.isOpen || this.isPaused) return;
    const pose = this.options.getActivePose();
    const timeline = buildSceneTimeline(pose);
    if (timeline.totalDuration <= 0) return;

    const sample = sampleTimeline(timeline, elapsedSeconds);
    const timeInCycle = sample ? sample.timeInCycle : 0;
    this.scrubberInput.value = timeInCycle.toFixed(2);
    this.timeLabelEl.textContent = `${timeInCycle.toFixed(2)}s`;

    const playingIdx = sample ? sample.activeKeyframeIndex : 0;
    this.keyframeButtons.forEach((btn, idx) => {
      btn.classList.toggle('playing', idx === playingIdx);
    });
  }

  private getKeyframeLabel(kf: AnimationKeyframeData, index: number): string {
    const trimmed = kf.name?.trim();
    return trimmed ? `${index + 1}. ${trimmed}` : `${index + 1}. Frame ${index + 1}`;
  }

  private ensureMutableAnimationPose(): {
    pose: ScenePoseData;
    keyframes: AnimationKeyframeData[];
  } {
    const pose = clonePoseData(this.options.getActivePose());
    const keyframes = clonePoseData(getPoseKeyframes(pose));
    if (!pose.animation) {
      pose.animation = { keyframes, loop: true };
    } else {
      pose.animation.keyframes = keyframes;
    }
    return { pose, keyframes };
  }

  private commitAnimationPose(
    pose: ScenePoseData,
    nextKeyframeIndex: number,
  ): void {
    const technique = this.options.getActiveTechnique();
    const keyframes = pose.animation?.keyframes;
    if (keyframes && keyframes.length > 0) {
      pose.red = clonePoseData(keyframes[0].red);
      pose.blue = clonePoseData(keyframes[0].blue);
      if (keyframes.length === 1 && !technique.defaultPose.animation) {
        delete pose.animation;
      }
    }

    const totalFrames = getPoseKeyframes(pose).length;
    this.selectedKeyframeIndex = Math.max(
      0,
      Math.min(nextKeyframeIndex, totalFrames - 1),
    );
    saveLocalPose(technique.id, pose);
    this.options.onPoseChanged(pose);
  }

  private selectKeyframe(index: number): void {
    const pose = this.options.getActivePose();
    const timeline = buildSceneTimeline(pose);
    const clamped = Math.max(0, Math.min(index, timeline.keyframes.length - 1));

    this.isPaused = true;
    this.isPreviewingMidFrame = false;
    this.selectedKeyframeIndex = clamped;

    applyKeyframePose(this.options.context, pose, clamped, false);
    this.options.onSeekAnimationTime(timeline.keyframeTimes[clamped] ?? 0);

    this.syncPlayPauseButton();
    this.refreshAnimationUI();
    this.attachGizmo();

    const kf = timeline.keyframes[clamped];
    const label = kf?.name?.trim() || `Frame ${clamped + 1}`;
    this.setStatus(`Editing keyframe ${clamped + 1}: ${label}`);
  }

  private addKeyframe(): void {
    const previousSnapshot = this.captureSnapshot();
    const { pose, keyframes } = this.ensureMutableAnimationPose();
    const extracted = extractScenePose(this.options.context, false);
    const insertIndex =
      Math.max(0, Math.min(this.selectedKeyframeIndex, keyframes.length - 1)) + 1;

    const newKf: AnimationKeyframeData = {
      name: `Frame ${keyframes.length + 1}`,
      duration: 0.8,
      hold: 0,
      red: extracted.red,
      blue: extracted.blue,
    };

    keyframes.splice(insertIndex, 0, newKf);
    this.commitAnimationPose(pose, insertIndex);
    this.pushUndoState(this.options.getActiveTechnique().id, previousSnapshot);
    this.selectKeyframe(insertIndex);
    this.setStatus(`Added keyframe ${insertIndex + 1} — pose the dummies for this frame.`);
  }

  private moveKeyframe(delta: -1 | 1): void {
    const pose = this.options.getActivePose();
    const currentKeyframes = getPoseKeyframes(pose);
    if (currentKeyframes.length <= 1) return;

    const from = this.selectedKeyframeIndex;
    const to = from + delta;
    if (to < 0 || to >= currentKeyframes.length) return;

    const previousSnapshot = this.captureSnapshot();
    const next = this.ensureMutableAnimationPose();
    const [moved] = next.keyframes.splice(from, 1);
    next.keyframes.splice(to, 0, moved);

    this.commitAnimationPose(next.pose, to);
    this.pushUndoState(this.options.getActiveTechnique().id, previousSnapshot);
    this.selectKeyframe(to);
    this.setStatus(`Moved keyframe to position ${to + 1}.`);
  }

  private deleteSelectedKeyframe(): void {
    const currentPose = this.options.getActivePose();
    const currentKeyframes = getPoseKeyframes(currentPose);
    if (currentKeyframes.length <= 1) return;

    const previousSnapshot = this.captureSnapshot();
    const { pose, keyframes } = this.ensureMutableAnimationPose();
    const removedIdx = Math.max(
      0,
      Math.min(this.selectedKeyframeIndex, keyframes.length - 1),
    );
    keyframes.splice(removedIdx, 1);

    const nextIdx = Math.min(removedIdx, keyframes.length - 1);
    this.commitAnimationPose(pose, nextIdx);
    this.pushUndoState(this.options.getActiveTechnique().id, previousSnapshot);
    this.selectKeyframe(nextIdx);
    this.setStatus(`Deleted keyframe ${removedIdx + 1}.`);
  }

  private applyKeyframeFieldInputs(pushUndo: boolean): void {
    const currentPose = this.options.getActivePose();
    const currentKeyframes = getPoseKeyframes(currentPose);
    if (currentKeyframes.length <= 1) return;

    const { pose, keyframes } = this.ensureMutableAnimationPose();
    const idx = Math.max(0, Math.min(this.selectedKeyframeIndex, keyframes.length - 1));
    const kf = keyframes[idx];

    const nameVal = this.kfNameInput.value;
    kf.name = nameVal;

    const rawDuration = Number(this.kfDurationInput.value);
    if (Number.isFinite(rawDuration) && rawDuration >= 0) {
      kf.duration = Math.round(rawDuration * 1000) / 1000;
    }

    const rawHold = Number(this.kfHoldInput.value);
    if (Number.isFinite(rawHold) && rawHold >= 0) {
      kf.hold = Math.round(rawHold * 1000) / 1000;
    }

    this.commitAnimationPose(pose, idx);

    if (pushUndo) {
      if (
        this.fieldFocusSnapshot &&
        !this.posesEqual(this.fieldFocusSnapshot.pose, pose)
      ) {
        this.pushUndoState(
          this.options.getActiveTechnique().id,
          this.fieldFocusSnapshot,
        );
      }
      this.fieldFocusSnapshot = this.captureSnapshot();
    }

    this.refreshAnimationUI(true);
  }

  private toggleLoopSetting(): void {
    const previousSnapshot = this.captureSnapshot();
    const { pose } = this.ensureMutableAnimationPose();
    pose.animation!.loop = this.animLoopCheckbox.checked;
    this.commitAnimationPose(pose, this.selectedKeyframeIndex);
    if (!this.posesEqual(previousSnapshot.pose, pose)) {
      this.pushUndoState(this.options.getActiveTechnique().id, previousSnapshot);
    }
    this.refreshAnimationUI();
  }

  private scrubToTime(timeSeconds: number): void {
    const pose = this.options.getActivePose();
    const timeline = buildSceneTimeline(pose);
    if (timeline.totalDuration <= 0) return;

    const clamped = Math.max(0, Math.min(timeSeconds, timeline.totalDuration));
    this.isPaused = true;
    this.isPreviewingMidFrame = true;
    this.transformControls.detach();
    this.gizmoHelper.visible = false;
    this.syncPlayPauseButton();

    this.options.onPreviewAtTime(clamped);

    const sample = sampleTimeline(timeline, clamped);
    const activeIdx = sample ? sample.activeKeyframeIndex : 0;
    this.timeLabelEl.textContent = `${clamped.toFixed(2)}s`;
    this.keyframeButtons.forEach((btn, idx) => {
      btn.classList.remove('active');
      btn.classList.toggle('playing', idx === activeIdx);
    });
    this.kfDetailsEl.classList.add('hidden');
    this.setStatus(
      `Previewing ${clamped.toFixed(2)}s — click a keyframe to edit, or + Add to capture.`,
    );
  }

  public togglePlayPause(): void {
    const pose = this.options.getActivePose();
    const timeline = buildSceneTimeline(pose);

    if (this.isPaused) {
      if (
        !this.options.getActiveTechnique().update &&
        (timeline.keyframes.length <= 1 || timeline.totalDuration <= 0)
      ) {
        this.setStatus('Add at least 2 keyframes (with duration > 0) to play.');
        return;
      }

      this.isPaused = false;
      this.isPreviewingMidFrame = false;
      this.transformControls.detach();
      this.gizmoHelper.visible = false;

      if (
        !timeline.loop &&
        this.options.getAnimationTime() >= timeline.totalDuration - 0.001
      ) {
        this.options.onSeekAnimationTime(0);
      }

      this.syncPlayPauseButton();
      this.refreshAnimationUI();
      this.setStatus('Playing animation...');
    } else {
      this.isPaused = true;
      this.isPreviewingMidFrame = true;
      this.transformControls.detach();
      this.gizmoHelper.visible = false;
      this.syncPlayPauseButton();
      this.refreshAnimationUI();
      const t = Number(this.scrubberInput.value) || 0;
      this.setStatus(
        `Paused at ${t.toFixed(2)}s — click a keyframe to edit, or + Add to capture.`,
      );
    }
  }

  private refreshAnimationUI(skipFieldOverwrite = false): void {
    const pose = this.options.getActivePose();
    const timeline = buildSceneTimeline(pose);
    const keyframes = timeline.keyframes;
    const isAnimated = keyframes.length > 1;

    this.selectedKeyframeIndex = Math.max(
      0,
      Math.min(this.selectedKeyframeIndex, keyframes.length - 1),
    );

    this.animSummaryEl.textContent = isAnimated
      ? `${keyframes.length} frames · ${timeline.totalDuration.toFixed(2)}s`
      : 'Static';

    this.keyframesEl.replaceChildren();
    this.keyframeButtons = keyframes.map((kf, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'editor-kf-pill';
      if (!this.isPreviewingMidFrame && this.isPaused && idx === this.selectedKeyframeIndex) {
        btn.classList.add('active');
      }
      btn.textContent = this.getKeyframeLabel(kf, idx);
      btn.addEventListener('click', () => this.selectKeyframe(idx));
      this.keyframesEl.appendChild(btn);
      return btn;
    });

    this.kfMovePrevBtn.disabled = !isAnimated || this.selectedKeyframeIndex === 0;
    this.kfMoveNextBtn.disabled =
      !isAnimated || this.selectedKeyframeIndex >= keyframes.length - 1;
    this.kfDeleteBtn.disabled = !isAnimated;

    this.animLoopWrapEl.classList.toggle('hidden', !isAnimated);
    this.animLoopCheckbox.checked = timeline.loop;

    this.scrubberRowEl.classList.toggle(
      'hidden',
      !isAnimated || timeline.totalDuration <= 0,
    );
    if (isAnimated && timeline.totalDuration > 0) {
      this.scrubberInput.max = timeline.totalDuration.toFixed(2);
      const currentT = Math.max(
        0,
        Math.min(
          timeline.loop
            ? this.options.getAnimationTime() % timeline.totalDuration
            : this.options.getAnimationTime(),
          timeline.totalDuration,
        ),
      );
      this.scrubberInput.value = currentT.toFixed(2);
      this.timeLabelEl.textContent = `${currentT.toFixed(2)}s`;
    }

    const showDetails = isAnimated && this.isPaused && !this.isPreviewingMidFrame;
    this.kfDetailsEl.classList.toggle('hidden', !showDetails);
    if (showDetails && !skipFieldOverwrite) {
      const selectedKf = keyframes[this.selectedKeyframeIndex];
      this.kfNameInput.value =
        selectedKf.name ?? `Frame ${this.selectedKeyframeIndex + 1}`;
      this.kfDurationInput.value = String(selectedKf.duration ?? 0.6);
      this.kfHoldInput.value = String(selectedKf.hold ?? 0);
    }

    this.playPauseBtn.disabled = !isAnimated;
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
    this.playPauseBtn.textContent = this.isPaused ? '▶ Play Anim' : '⏸ Pause Anim';
    this.options.onAnimationPausedChanged?.(this.isPaused);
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
    if (!this.isOpen || !this.isPaused || this.isPreviewingMidFrame) {
      this.transformControls.detach();
      this.gizmoHelper.visible = false;
      return;
    }

    this.gizmoHelper.visible = true;
    this.modeTranslateBtn.disabled = isAnchoredPivot(this.selectedJoint);

    const rig = this.getSelectedRig();
    const isHand = isHandGripJoint(this.selectedJoint);
    this.transformControls.setSpace(isHand ? 'local' : 'world');
    this.transformControls.showX = true;
    this.transformControls.showY = !isHand;
    this.transformControls.showZ = !isHand;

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

    const hit = hits[0];
    let rig: DummyRig | null = null;
    let current: THREE.Object3D | null = hit.object;

    while (current) {
      const found = current.userData.bjjRig as DummyRig | undefined;
      if (found) {
        rig = found;
        break;
      }
      current = current.parent;
    }

    if (!rig) return;

    const joint = pickJointFromHit(rig, hit);
    if (!joint) return;

    this.selectTarget(
      rig === this.options.context.red ? 'red' : 'blue',
      joint,
    );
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

  private captureSnapshot(): UndoSnapshot {
    return {
      pose: clonePoseData(this.options.getActivePose()),
      selectedKeyframeIndex: this.selectedKeyframeIndex,
    };
  }

  private posesEqual(a: ScenePoseData, b: ScenePoseData): boolean {
    return (
      JSON.stringify(a.red) === JSON.stringify(b.red) &&
      JSON.stringify(a.blue) === JSON.stringify(b.blue) &&
      JSON.stringify(a.animation ?? null) === JSON.stringify(b.animation ?? null)
    );
  }

  private pushUndoState(techniqueId: string, snapshot: UndoSnapshot): void {
    let stack = this.undoHistory.get(techniqueId);
    if (!stack) {
      stack = [];
      this.undoHistory.set(techniqueId, stack);
    }
    stack.push(snapshot);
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

    const previous = stack.pop()!;
    const keyframes = getPoseKeyframes(previous.pose);
    this.selectedKeyframeIndex = Math.max(
      0,
      Math.min(previous.selectedKeyframeIndex, keyframes.length - 1),
    );
    this.isPaused = true;
    this.isPreviewingMidFrame = false;

    saveLocalPose(technique.id, previous.pose);
    this.options.onPoseChanged(previous.pose);
    applyKeyframePose(
      this.options.context,
      previous.pose,
      this.selectedKeyframeIndex,
      false,
    );
    const timeline = buildSceneTimeline(previous.pose);
    this.options.onSeekAnimationTime(
      timeline.keyframeTimes[this.selectedKeyframeIndex] ?? 0,
    );

    this.syncPlayPauseButton();
    this.refreshAnimationUI();
    this.attachGizmo();
    this.setStatus('Undid last change.');
  }

  private persistCurrentPose(): ScenePoseData {
    const technique = this.options.getActiveTechnique();
    const pose = clonePoseData(this.options.getActivePose());
    const extracted = extractScenePose(
      this.options.context,
      this.includeCameraCheckbox.checked,
    );

    if (this.includeCameraCheckbox.checked) {
      pose.cameraPosition = extracted.cameraPosition;
      pose.controlsTarget = extracted.controlsTarget;
    } else {
      delete pose.cameraPosition;
      delete pose.controlsTarget;
    }

    if (pose.animation && pose.animation.keyframes.length > 0) {
      const idx = Math.max(
        0,
        Math.min(this.selectedKeyframeIndex, pose.animation.keyframes.length - 1),
      );
      const kf = pose.animation.keyframes[idx];
      kf.red = extracted.red;
      kf.blue = extracted.blue;

      if (
        this.selectedDummy === 'red' &&
        (this.selectedJoint.startsWith('leftArm') ||
          this.selectedJoint.startsWith('rightArm'))
      ) {
        delete kf.gripWeight;
        delete kf.legGripT;
      }

      if (idx === 0) {
        pose.red = clonePoseData(extracted.red);
        pose.blue = clonePoseData(extracted.blue);
      }
    } else {
      pose.red = extracted.red;
      pose.blue = extracted.blue;
    }

    saveLocalPose(technique.id, pose);
    this.options.onPoseChanged(pose);
    return pose;
  }

  private savePoseForExport(): ScenePoseData {
    if (!this.isPaused || this.isPreviewingMidFrame) {
      const technique = this.options.getActiveTechnique();
      const pose = clonePoseData(this.options.getActivePose());
      if (this.includeCameraCheckbox.checked) {
        const camPose = extractScenePose(this.options.context, true);
        pose.cameraPosition = camPose.cameraPosition;
        pose.controlsTarget = camPose.controlsTarget;
      } else {
        delete pose.cameraPosition;
        delete pose.controlsTarget;
      }
      saveLocalPose(technique.id, pose);
      this.options.onPoseChanged(pose);
      return pose;
    }
    return this.persistCurrentPose();
  }

  private async saveToRepo(): Promise<void> {
    const technique = this.options.getActiveTechnique();
    const pose = this.savePoseForExport();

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
    const pose = this.savePoseForExport();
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
