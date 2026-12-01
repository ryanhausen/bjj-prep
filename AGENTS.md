# Purpose

This app to help bjj practioners prepare for a belt exam by showing
them the different techniques they will need to recall from memory.

# Project Summary

- **Stack**: TypeScript, Vite, and Three.js (`npm run dev`, `npm run build`).
- **Architecture**: Single-page 3D viewer (`index.html` + `src/main.ts`) with a technique selector start screen, a Three.js scene (gray mat + red/blue articulated crash-test dummies), and an interactive scene/pose editor (`src/editor.ts`).
- **Techniques**: Defined as `TechniqueDefinition` objects in `src/techniques/` and registered in `src/techniques/index.ts`, backed by JSON pose data in `src/techniques/poses/`.

# Project Layout

- `index.html`, `src/style.css` — App shell, start screen, scene bar, and HUD markup/styles.
- `src/main.ts` — Three.js scene setup, lighting, camera/orbit controls, technique switching, and render loop.
- `src/dummy.ts` — Articulated crash-test dummy rig (`DummyRig`) builder.
- `src/mat.ts` — Gray BJJ mat mesh builder.
- `src/editor.ts` — Interactive `SceneEditor` for posing dummies and saving/loading local poses.
- `src/techniques/`
  - `index.ts` — Exports the `TECHNIQUES` registry.
  - `types.ts` — `TechniqueContext` and `TechniqueDefinition` interfaces.
  - `pose.ts` — Pose data types (`ScenePoseData`), application, and local storage helpers.
  - `standing.ts`, `closedGuard.ts` — Technique implementations.
  - `poses/` — Default JSON pose files (`standing.json`, `closed-guard.json`).

# Layout

The red humanoid is always the one that is performing the techique
onto the blue humanoid.

# Interacting

When writing to the user, do not be verbose, use short statements
with bullet points.

