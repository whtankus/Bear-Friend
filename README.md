# Bear-Friend

Browser-based 3D exploration prototype with a cosy living room and meadow.

## Run locally

```bash
npm install
npm run dev
```

Build with `npm run build`; preview with `npm run preview`.

## Controls

- Move: WASD or arrow keys. Run: Shift. Jump: Space.
- Look: drag. Zoom: mouse wheel.
- Emotes: keys 1–9 or the bottom tray. E toggles the tray.
- Touch: on-screen joystick, Jump button and drag to look. Landscape is recommended.

## Architecture

- `src/core`: composition root, fixed-step game loop, disposal and helpers.
- `src/world`: terrain, vegetation, pond, lighting, day/night, petals and living room.
- `src/characters`: bear, bunny, companion, Memory Spark and procedural animation.
- `src/player`: input and custom physics controller.
- `src/systems`: audio, local save, quests and collectibles.
- `src/ui`: HUD, menus and settings.

## Prototype limitations

The current prototype uses procedural character geometry and custom physics. Blender-authored GLB models, Rapier, online multiplayer, Supabase persistence and remote player presence are not implemented. Friends and quests are local preview systems backed by browser localStorage.
