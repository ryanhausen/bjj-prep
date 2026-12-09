# BJJ Prep - Technique Visualizer

An interactive 3D web app to help Brazilian Jiu-Jitsu (BJJ) practitioners prepare for belt exams by reviewing techniques from memory. Built with TypeScript, Vite, and Three.js.

## Features

- **Technique Selector**: Browse techniques by category (`Guards`, `Submissions`) from the start screen.
- **3D Mat & Dummies**: Each technique is demonstrated on a gray BJJ mat with two Mixamo Y Bot dummies—**Red** always performs the technique onto **Blue**.
- **Camera Controls**:
  - **Drag** to orbit
  - **Scroll** to zoom
  - **Right-drag** to pan
- **Built-in Scene Editor**: Pose both humanoids directly in the browser and save pose JSON back to the repository.

## Getting Started

### Prerequisites

- Node.js and npm

### Install Dependencies

```bash
npm install
```

### Run the Development Server

```bash
npm run dev
```

### Build for Production

Runs TypeScript type-checking (`tsc --noEmit`) and builds the static bundle into `dist/`:

```bash
npm run build
```

### Preview the Production Build

```bash
npm run preview
```

## Editing Scenes

You can pose the Red and Blue humanoids interactively using the built-in **Scene Editor**:

1. Start the dev server with `npm run dev` and open a technique.
2. Press **`Shift+E`** to toggle the **Scene Editor** panel.
3. Click any humanoid part in the 3D scene—or pick a **Humanoid** (`Red` / `Blue`) and **Joint / Part** from the dropdowns—to attach the transform gizmo.
4. Use the editor controls and shortcuts:
   - **`W`**: Switch to **Move** mode
   - **`R`**: Switch to **Rotate** mode
   - **`Space`**: Pause / resume animation
   - **`Ctrl+Z` / `Cmd+Z`**: Undo the last change
   - **Include camera angle on save**: Saves the current camera position and target with the pose
5. Save or reset your changes:
   - **Save to Repo**: Writes the pose directly to `src/techniques/poses/<technique-id>.json` (requires running `npm run dev`).
   - **Copy JSON**: Copies the formatted pose JSON to your clipboard.
   - **Reset**: Clears local browser edits (`localStorage`) and restores the default pose.

## Project Structure

- `index.html`, `src/style.css` — App shell, start screen, scene bar, editor panel, and HUD
- `src/main.ts` — Three.js scene, lighting, orbit controls, technique switching, and render loop
- `src/dummy.ts`, `src/ik.ts`, `src/mat.ts` — Mixamo Y Bot dummy rig, IK helpers, and mat mesh
- `src/assets/y_bot.fbx` — Mixamo Y Bot model/skeleton used for both dummies
- `src/editor.ts` — Interactive `SceneEditor` for posing and saving scenes
- `src/techniques/` — Technique definitions (`closedGuard.ts`, `armbar.ts`), pose helpers (`pose.ts`), registry (`index.ts`), and JSON poses (`poses/`)
- `vite.config.ts` — Vite config with dev middleware (`/__editor/save-pose`) for writing poses to disk
