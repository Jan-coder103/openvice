/** Visual-only surface semantics, independent of collision and asset loading. */
export const FINISH = { plain: 0, asphalt: 1, timber: 2, plasterXY: 3, plasterZY: 4, concrete: 5,
  windowLit: 6, windowDark: 7, grass: 8, sand: 9, dirt: 10 } as const;

/** F078: deterministic per-window choice; about 60% of windows glow at night.
 * The 3 m cell keeps both triangles of one pane on the same side. */
export function windowLitAt(x: number, y: number, z: number): boolean {
  let bits = Math.imul(Math.floor(x / 3) + 101, 374761393)
    ^ Math.imul(Math.floor(z / 3) + 57, 668265263)
    ^ Math.imul(Math.floor(y / 3) + 13, 2246822519);
  bits = Math.imul(bits ^ (bits >>> 13), 1274126177);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000 < .6;
}

export function wallFinish(a: readonly [number, number, number], b: typeof a, c: typeof a): number {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  const nx = Math.abs(y * w - z * v), ny = Math.abs(z * u - x * w), nz = Math.abs(x * v - y * u);
  if (ny > .1 * Math.max(nx, nz) || nx + nz === 0) return FINISH.plain;
  return nx > nz ? FINISH.plasterZY : FINISH.plasterXY;
}
