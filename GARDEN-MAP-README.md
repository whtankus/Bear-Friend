# Bear-Friend Garden / Meadow Map Source Pack

This package contains the existing Bear-Friend meadow and garden source modules, not a replacement project.

## Main map files
- `src/world/MeadowLayout.js` — shared path, river and pond layout anchors.
- `src/world/Terrain.js` — terrain height and ground geometry.
- `src/world/WaterGeometry.js` — pond/river water and shoreline geometry.
- `src/world/MeadowDetails.js` — cabin surroundings, garden flowers, pond details, outlet and bridge group.
- `src/world/MeadowLife.js` — meadow vegetation and ambient life.
- `src/world/Environment.js` — overall environment composition.

## Integration context
`src/core/Game.js` and `src/player/PlayerPhysics.js` are included because the world is composed and interacted with through those systems. Keep their public interfaces and existing gameplay behaviour intact when editing. This is a focused source bundle; it is not a complete installable game archive.

## Important design constraints
- Preserve the existing world coordinate system and shared layout anchors.
- Keep the bridge, stones, logs and other intended props collision-aware and walkable/jumpable where designed.
- Do not move or delete the cabin, pond, river, paths or garden landmarks without updating their shared layout references.
- Reuse the existing flower styles used around the cabin garden.
- Keep procedural geometry/material reuse and disposal patterns.
- Test `npm test` and `npm run build` in the complete project after making changes.


## Visual upgrade in this source pack
- Increased instanced woodland from 90 to 150 trees.
- Increased tree scale range to create taller canopies and thicker trunks.
- Increased trunk collision radii to better match the larger tree silhouettes.
- Increased ambient fireflies for a livelier meadow.
- Increased terrain tessellation and added subtle color variation.
- Improved renderer color management, cinematic tone mapping and forest-wide shadow coverage.
- Preserved the shared world anchors, procedural seeded placement, and existing gameplay interfaces.

This is a focused source patch, not a complete game repository. Integrate these files into the matching paths of the complete Bear-Friend project before running its test and build scripts.
