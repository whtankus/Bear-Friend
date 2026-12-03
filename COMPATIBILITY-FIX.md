# Bear-Friend world compatibility fix

This patch updates two files from the stylized forest upgrade:

- `src/world/MeadowLife.js`: exposes `bridgeInfo`, `riverPath`, `riverWidthAt`, `riverQuery`, `inRiver`, `_nearestRiverIndex`, `_dirAt`, `surfaces`, `colliders`, and `lanternMaterial` expected by `WorldExtras` and `Game`. The existing bridge geometry and river visuals are retained.
- `src/world/Terrain.js`: adds `baseHeight`, `platformAt`, and registered platform height handling expected by `WorldExtras` and player ground queries.

Apply these files over the corresponding files in the project root. This archive does not contain the complete game repository; run the project's test and build commands after applying it.
