# Purpose

This app to help bjj practioners prepare for a belt exam by showing
them the different techniques they will need to recall from memory.

# Project Summary

- **Stack**: TypeScript, Vite, and Three.js (`npm run dev`, `npm run build`).
- **Architecture**: Single-page 3D viewer (`index.html` + `src/main.ts`) with a technique selector start screen, a Three.js scene (gray mat + red/blue Mixamo Y Bot dummies), and an interactive scene/pose editor (`src/editor.ts`).
- **Techniques**: Defined as `TechniqueDefinition` objects in `src/techniques/` and registered in `src/techniques/index.ts`, backed by JSON pose data in `src/techniques/poses/`.

# Project Layout

- `index.html`, `src/style.css` — App shell, start screen, scene bar, and HUD markup/styles.
- `src/main.ts` — Three.js scene setup, lighting, camera/orbit controls, technique switching, and render loop.
- `src/dummy.ts` — `DummyRig` builder: invisible pose proxies that drive a Mixamo Y Bot FBX skeleton, plus joint picking helpers.
- `src/assets/y_bot.fbx` — Mixamo Y Bot model/skeleton shared by both dummies.
- `src/mat.ts` — Gray BJJ mat mesh builder.
- `src/editor.ts` — Interactive `SceneEditor` for posing dummies and saving/loading local poses.
- `src/techniques/`
  - `index.ts` — Exports the `TECHNIQUE_SECTIONS` registry and `TECHNIQUES` registry.
  - `types.ts` — `TechniqueCategory`, `TechniqueContext`, and `TechniqueDefinition` interfaces.
  - `pose.ts` — Pose data types (`ScenePoseData`), application, and local storage helpers.
  - `closedGuard.ts`, `armbar.ts`, `triangle.ts`, `rearNakedChoke.ts` — Technique implementations (one per scene).
  - `poses/` — Default JSON pose files (named after each technique `id`).
- `vite.config.ts` — Dev middleware (`/__editor/save-pose`) that writes editor poses to `src/techniques/poses/<id>.json`.

# Layout

The red humanoid is always the one that is performing the techique
onto the blue humanoid.

# How Scenes Are Constructed

- One "scene" = one `TechniqueDefinition` (a technique). The rest of the 3D
  environment is shared and built once in `src/main.ts`: scene/background,
  camera, renderer, `OrbitControls`, lights, the gray mat, and the two dummies.
- `src/main.ts` hands the shared objects to a technique through
  `TechniqueContext` (`red`, `blue`, `camera`, `controls`). Red performs the
  technique onto blue.
- A technique stores its look as static data: a `ScenePoseData` JSON file that
  captures both dummies' joint rotations/positions plus optional
  `cameraPosition` / `controlsTarget` (see `src/techniques/pose.ts`).
- `setup(ctx)` applies that pose with `applyScenePose(ctx, basePose)`. An
  optional `update(ctx, elapsed, delta, activePose)` runs each frame for
  animation; it is skipped while the editor is animating/paused.
- The start screen (sections + cards), scene bar, HUD, and BJJ Graph link are
  all generated from the registry — no hand-written markup per scene.
- Selecting a scene loads a saved local pose from `localStorage`
  (`bjj-prep:pose:<id>`) if present; otherwise it falls back to `defaultPose`
  and calls `setup()`.

# Adding a New Scene

1. **Create the pose.** Pick a unique `id` (lowercase letters, digits,
   hyphens only — the editor's save endpoint enforces this). Open the app with
   `?editor=1`, pose the dummies and camera, then use **Save to Repo** (`npm run
   dev` must be running). This writes `src/techniques/poses/<id>.json`.
   Alternatively, save the JSON from the editor's "Submit change" output to
   that path manually.
2. **Create the technique file** `src/techniques/<camelCaseName>.ts`:

   ```ts
   import { applyScenePose, type ScenePoseData } from './pose';
   import newPose from './poses/<id>.json';
   import type { TechniqueDefinition } from './types';

   const basePose = newPose as ScenePoseData;

   export const newTechnique: TechniqueDefinition = {
     id: '<id>',                    // matches the pose filename
     name: 'New Technique',
     category: 'submissions',       // 'guards' | 'submissions'
     subtitle: 'Short descriptor',
     description: 'What the technique is and how it is applied.',
     bjjGraphUrl: 'https://bjjgraph.org/...', // optional
     defaultPose: basePose,
     setup(ctx) {
       applyScenePose(ctx, basePose);
     },
     // update(ctx, elapsedSeconds, deltaSeconds, activePose) { ... }, // optional
   };
   ```

   Put red in the role performing the technique onto blue. Add `update()` only
   if the scene needs per-frame animation.
3. **Register it** in `src/techniques/index.ts`: import the technique and add
   it to the `TECHNIQUES` array. To add a new category instead of reusing
   `guards`/`submissions`, extend `TechniqueCategory` in `types.ts` and add the
   matching entry to `TECHNIQUE_SECTIONS` in `index.ts`.
4. **Verify** with `npm run build` and by selecting the new card in the app.
   Card order follows the order in `TECHNIQUES`; section order follows
   `TECHNIQUE_SECTIONS`.

# Interacting

When writing to the user, do not be verbose, use short statements
with bullet points.

