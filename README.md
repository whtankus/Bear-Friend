# Bearfriend World

A browser-based 3D exploration game prototype. The first milestone is a polished single-player meadow with third-person movement.

## Stack

- JavaScript (ES modules)
- Three.js for 3D rendering
- Rapier 3D for character collision and physics
- Vite for local development and production builds
- GitHub Pages for the static frontend
- Colyseus + Node.js for a later multiplayer server
- Supabase for a later account and persistence layer

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Production build

```bash
npm run build
npm run preview
```

The static site is generated in `dist/`.

## GitHub Pages

1. Push this project to a GitHub repository.
2. In GitHub, open **Settings → Pages**.
3. Choose **GitHub Actions** as the build and deployment source.
4. Add the workflow in `.github/workflows/deploy.yml` (we will add this after the repository is created and its name is confirmed).

Vite is configured with a relative base path (`./`) so it can be hosted under a GitHub Pages project URL.

## Current milestone

- 3D meadow environment
- Stylized placeholder bear character
- Third-person follow camera
- WASD / arrow-key movement
- Jump and sprint
- Rapier character controller and ground collision
- Basic touch controls

## Not included yet

Multiplayer, authentication, saved player profiles, inventory, custom Blender models, sound design, quests, and gliding are intentionally deferred until the core movement feels right.
