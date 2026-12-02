# Bear-Friend

Bear-Friend is a browser-based 3D exploration game prototype with a cosy living room, a forest meadow, a bear player, a hopping bunny, wildlife, emotes, daily quests, collectibles, audio, settings and experimental online rooms.

## Technology

- JavaScript ES modules
- Three.js `0.128.0`
- Vite 7
- Supabase JS client for account-linked services and experimental online rooms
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

## Install and mobile play

Bear-Friend is installable as a Progressive Web App (PWA) from supported browsers. On Android, open the GitHub Pages website in Chrome and use the browser's Install app option (or the in-game install button when offered). The installed app requests a fullscreen, landscape presentation. Browsers that cannot lock orientation show a rotate-device prompt instead. iOS browser installation is available through the browser's Add to Home Screen flow; iOS does not expose the same web orientation-lock behavior.

The service worker caches the app shell for a fallback when the network is unavailable. Game modules, Three.js and authenticated Supabase features still require their respective assets/services to be reachable.

## Controls

- Move: `WASD` or arrow keys
- Run: `Shift`
- Jump: `Space`
- Look: drag the mouse; zoom with the mouse wheel
- Emotes: `1`–`9`, or the bottom emote tray; press `E` to show or hide it
- Touch: on-screen joystick, jump button and drag-to-look controls
- Mobile: install the PWA and play in landscape where the browser/OS permits it
- Multiplayer: create a private room, copy its eight-character code or share an invite URL; friends can join using the code or invite URL after signing into their Cute Bunny account

## Project structure

- `src/core/`: game composition, fixed-step loop, disposal and shared utilities
- `src/player/`: custom character movement, collision response and platform landing
- `src/characters/`: bear rig, bunny, Memory Spark and character animation
- `src/camera/`: third-person camera controller
- `src/world/`: terrain, meadow environment/details/weather, living room, lighting and day/night cycle
- `src/systems/`: account integration, multiplayer rooms, audio, saving, quests and collectibles
- `src/interactions/`: emotes and musical calls
- `src/ui/`: HUD, menus and settings
- `tests/`: lifecycle, movement, platform, meadow-life and visual-foundation regression tests

## Current scope and limitations

- Player movement uses a custom deterministic controller, not a full rigid-body engine. Obstacle collision is still an approximate circular XZ solution; walkable platforms use explicit top-surface definitions.
- The meadow has explicit walkable definitions for the house porch, pond bridge and its ramps, plus the crowned river bridge. Old stepping stones and wooden blocks that cluttered the house approach have been removed. Manual in-browser traversal QA is still required.
- The Friends side-sheet currently contains a hardcoded preview directory and local-only request state. It is not a real user discovery or friend-request service.
- Authenticated users can create and join private multiplayer rooms using the existing Supabase room RPCs, Realtime presence/broadcast and persisted room chat. This is an experimental room system, not a finished friends/social layer. Real two-account browser testing and reconnect testing remain required.
- Cloud save and local fallback behaviour are implemented in the save manager; backend availability, account permissions and offline/reconnect behaviour require environment-backed QA.
- The bear and bunny are generated procedurally. Custom Blender-authored GLB models are not currently bundled as the live character assets.
- The world currently includes the living room and meadow. Larger story regions, quests with server authority and additional gameplay activities remain future work.

## GitHub Pages

The repository's GitHub Actions workflow builds the Vite project and deploys `dist/` to GitHub Pages. The relative Vite base path (`./`) supports the repository's project-site URL.

`npm test` runs the portable lifecycle and regression suites. Automated tests do not replace visual browser testing or real multi-account multiplayer QA.
