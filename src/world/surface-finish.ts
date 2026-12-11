/** Visual-only surface semantics, independent of collision and asset loading. */
export const FINISH = { plain: 0, asphalt: 1, timber: 2, plasterXY: 3, plasterZY: 4, concrete: 5 } as const;

export function wallFinish(a: readonly [number, number, number], b: typeof a, c: typeof a): number {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  const nx = Math.abs(y * w - z * v), ny = Math.abs(z * u - x * w), nz = Math.abs(x * v - y * u);
  if (ny > .1 * Math.max(nx, nz) || nx + nz === 0) return FINISH.plain;
  return nx > nz ? FINISH.plasterZY : FINISH.plasterXY;
}
