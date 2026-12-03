export const MEADOW_PATH_ANCHORS = [
  [-22, 15], [-18, 15.5], [-14, 19], [-10, 22], [-5, 15], [-1, 8], [2, 1], [7, -5], [14, -11], [19, -14],
];

export const MEADOW_RIVER_ANCHORS = [
  [-88, -35], [-64, -27], [-42, -31], [-19, -21], [4, -24], [27, -14], [51, -18], [76, -7], [96, 1],
];

export const MEADOW_OUTLET_ANCHORS = [[14, -18], [11, -18.7], [8, -19.8], [5, -21], [2, -22]];

export function distanceToPolyline(x, z, anchors) {
  let best = Infinity;
  for (let i = 0; i < anchors.length - 1; i++) {
    const [ax, az] = anchors[i], [bx, bz] = anchors[i + 1];
    const dx = bx - ax, dz = bz - az;
    const length2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / length2));
    best = Math.min(best, Math.hypot(x - (ax + dx * t), z - (az + dz * t)));
  }
  return best;
}
