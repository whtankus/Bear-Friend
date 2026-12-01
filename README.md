# Bear-Friend

A browser-based, single-player 3D exploration prototype. The current Batch 1 build brings together a cosy living room, a living meadow, a bear player character, a bunny companion, a Memory Spark, emotes, daily quests, collectibles, a friends panel, audio, settings and local progress saving.

## Technology

- JavaScript ES modules
- Three.js `0.128.0` (pinned to the version used to tune the current visuals)
- Vite 7
- GitHub Pages for static website hosting

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Verify and build

```bash
npm test
npm run build
npm run preview
```

The production website is generated in `dist/`.

## Controls

- Move: `WASD` or arrow keys
- Run: `Shift`
- Jump: `Space`
- Look: drag the mouse; zoom with the mouse wheel
- Emotes: `1`–`9`, or the bottom emote tray; press `E` to show or hide it
- Touch: on-screen joystick, jump button and drag-to-look controls

## Project structure

- `src/core/`: game composition, fixed-step loop, disposal and shared utilities
- `src/player/`: input, custom character movement/physics and player integration
- `src/characters/`: bear rig, GLB character adapter, bunny, Memory Spark and companion animation
- `src/camera/`: third-person camera controller
- `src/world/`: terrain, meadow environment/details/weather, living room, petals, lighting and day/night cycle
- `src/systems/`: audio, local saving, quests and collectibles
- `src/interactions/`: emotes
- `src/ui/`: HUD, menus and settings
- `tests/verification/`: portable lifecycle, game-loop, save-validation and HTML-injection checks
- `tests/companion-gameplay.test.mjs`: background-tab pause/resume and loop cleanup regression checks\n- `tests/visual-foundation.test.mjs`: bear rig, animation-state, customisation and GLB adapter checks\n- `assets/characters/README.md`: Blender-to-GLB character authoring and export contract

## Current scope and limitations

- The bear and companion are still generated procedurally; custom Blender-authored GLB files are not present yet. The Phase 2 visual-foundation branch adds a GLB loading/animation adapter and an asset contract, but does not silently load a missing model.
- Movement uses a custom controller, not Rapier. Keep it authoritative when adding animated GLB models; locomotion clips should be in-place.
- Friends and quests are local prototype systems. Progress is stored in browser `localStorage` on the current device.
- There is no live multiplayer, Supabase account system, remote profile storage or production chat backend yet.
- The current world includes the living room and meadow; the larger story regions are future development. The meadow has instanced rock/flower details, a terrain-following path, pond lily pads/ripples, butterflies and a lightweight rain cycle. Ambient wildlife recordings and real-time planar water reflections are not included yet.

## GitHub Pages

The repository's GitHub Actions workflow builds the Vite project and deploys `dist/` to GitHub Pages. The relative Vite base path (`./`) supports the repository's project-site URL.


The companion gameplay and character/meadow visual-foundation regression tests run as part of `npm test`.
