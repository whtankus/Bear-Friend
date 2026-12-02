# Bear-Friend

A browser-based 3D exploration game with a cosy home, living meadow, an account-first login screen, online player accounts, username search, friend requests and shared-world invitations. The current Batch 1 build brings together a cosy living room, a living meadow, a bear player character, a bunny companion, a Memory Spark, emotes, daily quests, collectibles, a friends panel, audio, settings and local progress saving.

## Technology

- JavaScript ES modules
- Three.js `0.128.0` (pinned to the version used to tune the current visuals)
- Vite 7
- GitHub Pages for static website hosting
- Supabase Auth, PostgreSQL and Realtime for online accounts, friends, presence and shared-world sessions
- Players must register or log in on the welcome screen before the game world loads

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

## What's new in this update

- **Connected home:** the cabin in the meadow now has a real open front door. Walk in to enter the living room, walk out of the living room door to step back outside in front of the cabin (with a fade). The 🏠/🌳 button uses the same doors. Dirt paths link the cabin to the meadow trail, and the trail to the bridge.
- **Walkable bridge:** an arched timber bridge across the river with solid rails, lanterns and supports. The ground height follows the deck, so the bear walks over it (and the companion, bunny and camera follow).
- **Living water:** the river flows (animated texture), has reeds, cattails, bank rocks and lily pads, and can be waded through (slower, with ripples and splashes). Stepping stones cross it downstream, there is a pond dock with a bench, and fish leap out of the river and pond.
- **More trees and plants:** pine, birch and cherry-blossom trees, berry bushes, a picket fence, planters, log pile, mailbox, gable-filled roof, chimney smoke and lanterns that glow brighter at night. A stray tree blob that used to sit at the world origin is fixed.
- **Sound:** flowing-water, wind and rain layers (louder near water / in rain), daytime birds, night crickets and an owl, a ticking clock indoors, and footsteps that change on grass, dirt path, wood, stone, water and the indoor floor. Door and splash sounds are included. All synthesised, no audio files.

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
- `src/world/WorldExtras.js`: the connected home, paths, dock, extra trees/bushes, fish and ripples\n- `tests/walkable-world.test.mjs`: bridge, wading, dock, door and collision regression checks
- `tests/verification/`: portable lifecycle, game-loop, save-validation and HTML-injection checks
- `tests/companion-gameplay.test.mjs`: background-tab pause/resume and loop cleanup regression checks\n- `tests/visual-foundation.test.mjs`: bear rig, animation-state, customisation and GLB adapter checks\n- `assets/characters/README.md`: Blender-to-GLB character authoring and export contract

## Current scope and limitations

- The bear and companion are still generated procedurally; custom Blender-authored GLB files are not present yet. The Phase 2 visual-foundation branch adds a GLB loading/animation adapter and an asset contract, but does not silently load a missing model.
- Movement uses a custom controller, not Rapier. Keep it authoritative when adding animated GLB models; locomotion clips should be in-place.
- Quests and game progress are stored in browser `localStorage` on the current device. Online accounts, profiles, friend requests and world invitations use the dedicated Bear-Friend Supabase project.
- Shared-world sessions broadcast player transforms through Supabase Realtime. This is an early multiplayer foundation: authoritative server physics, anti-cheat, persistent player-owned maps, chat and robust reconnect/rejoin flows are not yet implemented.
- The current world includes the living room and meadow; the larger story regions are future development. The meadow has instanced rock/flower details, a terrain-following path, pond lily pads/ripples, butterflies and a lightweight rain cycle. Ambient wildlife recordings and real-time planar water reflections are not included yet.

## GitHub Pages

The repository's GitHub Actions workflow builds the Vite project and deploys `dist/` to GitHub Pages. The relative Vite base path (`./`) supports the repository's project-site URL.


The companion gameplay and character/meadow visual-foundation regression tests run as part of `npm test`.
