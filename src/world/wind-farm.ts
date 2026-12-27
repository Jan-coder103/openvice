import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';
import { FINISH } from './surface-finish.ts';

/**
 * F122: North Ridge Wind Farm on the open north-west ridge of the
 * second island, west of Heron Key Farm and clear of the rural houses
 * along the north country road. Six turbines in two staggered rows
 * face the sea breeze; the towers, nacelles and rotors are dynamic
 * art (rendering/wind-farm-art.ts) so the landmark stays visible
 * beyond tile residency, while pads, the service track, the
 * substation and collision live here with the authored world.
 */
export interface TurbineSite {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  /** Rotor phase offset so the six rotors never turn in sync. */
  readonly phase: number;
  /** Hub height in metres; the rotor radius is shared. */
  readonly hub: number;
}
export const ROTOR_RADIUS = 10.5;
const turbines: readonly TurbineSite[] = [
  { id: 'ridge-1', x: 652, z: -238, phase: 0, hub: 23 },
  { id: 'ridge-2', x: 696, z: -262, phase: 1.37, hub: 24 },
  { id: 'ridge-3', x: 744, z: -280, phase: 2.74, hub: 23 },
  { id: 'ridge-4', x: 668, z: -292, phase: 4.11, hub: 24 },
  { id: 'ridge-5', x: 716, z: -312, phase: 5.48, hub: 25 },
  { id: 'ridge-6', x: 760, z: -332, phase: 0.83, hub: 24 },
];
const pt = (x: number, z: number): Point => ({ x, z });
const rect = (l: number, r: number, n: number, s: number) =>
  [pt(l, n), pt(r, n), pt(r, s), pt(l, s)];
/** Convex octagon footprint around a point, flat sides north/south. */
const octagon = (cx: number, cz: number, radius: number): readonly Point[] =>
  Array.from({ length: 8 }, (_, i) => {
    const angle = Math.PI / 8 + i * Math.PI / 4;
    return pt(cx + Math.cos(angle) * radius, cz + Math.sin(angle) * radius);
  });
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x - a.x, b.z - a.z);
  const dx = -(b.z - a.z) * scale, dz = (b.x - a.x) * scale;
  return [pt(a.x + dx, a.z + dz), pt(a.x - dx, a.z - dz),
    pt(b.x - dx, b.z - dz), pt(b.x + dx, b.z + dz)];
};

// Service track: north from the x=652 rural crossing, then a spine
// linking every pad. Authored as dirt quads between waypoints.
const roadZ = ruralRoadCenter(652, -1);
const trackPoints: readonly Point[] = [
  pt(652, roadZ + 2), pt(652, -232),
  pt(696, -256), pt(740, -278),
  pt(716, -306), pt(672, -282), pt(760, -326),
];
const trackLegs: readonly (readonly [Point, Point])[] = [
  [trackPoints[0]!, trackPoints[1]!],
  [trackPoints[1]!, trackPoints[2]!],
  [trackPoints[2]!, trackPoints[3]!],
  [trackPoints[2]!, trackPoints[5]!],
  [trackPoints[5]!, trackPoints[4]!],
  [trackPoints[4]!, trackPoints[6]!],
  [trackPoints[3]!, trackPoints[6]!],
];
const pads = turbines.map(turbine => octagon(turbine.x, turbine.z, 4.4));

// Substation beside the track entrance: fenced gravel yard, switch
// shed, two transformer tanks and a cable trench to the first pad.
const substation = { l: 658, r: 670, n: -234, s: -224 };
const shed = { l: 659, r: 664, n: -232.5, s: -228.5, h: 2.7 };
const transformers = [666.2, 668.6] as const;
const fenceRuns = [
  { a: pt(substation.l, substation.n), b: pt(substation.r, substation.n) },
  { a: pt(substation.r, substation.n), b: pt(substation.r, substation.s) },
  { a: pt(substation.r, substation.s), b: pt(665.5, substation.s) },
  { a: pt(661.5, substation.s), b: pt(substation.l, substation.s) },
  { a: pt(substation.l, substation.s), b: pt(substation.l, substation.n) },
];
const sign = { x: 646.8, z: roadZ - 6 };

const solids = [
  // Tower bases: narrow octagons, full hub height so aircraft and
  // the player capsule meet the tower, not just its plinth.
  ...turbines.map(turbine => ({
    corners: octagon(turbine.x, turbine.z, 1.15), height: turbine.hub,
  })),
  ...fenceRuns.map(({ a, b }) => ({ corners: footprint(a, b, .07), height: 1.5 })),
  { corners: rect(shed.l, shed.r, shed.n, shed.s), height: shed.h },
  ...transformers.map(x => ({
    corners: rect(x - .8, x + .8, -231.4, -229.2), height: 1.7,
  })),
  { corners: rect(sign.x - .12, sign.x + .12, sign.z - .12, sign.z + .12), height: 2.2 },
];

export const WIND_FARM = {
  name: 'North Ridge Wind Farm',
  center: pt(706, -285),
  turbines,
  substation: pt(664, -229),
  gate: pt(663.5, substation.s + 1),
  sign,
  bounds: { min: pt(642, -342), max: pt(772, roadZ - 4) } as Bounds,
  surfaces: [
    ...trackLegs.map(([a, b]) => ({
      polygon: footprint(a, b, 1.7), shade: 'dirt' as const, y: .014,
    })),
    ...pads.map(polygon => ({ polygon, shade: 'approach' as const, y: .016 })),
    { polygon: rect(substation.l, substation.r, substation.n, substation.s),
      shade: 'dirt' as const, y: .013 },
  ],
  solids,
  preview: pt(696, -240),
} as const;

export function insideWindFarmSolid(p: Point, padding: number): boolean {
  const { min, max } = WIND_FARM.bounds;
  if (p.x < min.x - padding || p.x > max.x + padding
    || p.z < min.z - padding || p.z > max.z + padding) return false;
  return solids.some(({ corners }) => corners.every((a, i) => {
    const b = corners[(i + 1) % corners.length]!;
    return (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)
      >= -padding * Math.hypot(b.x - a.x, b.z - a.z);
  }));
}

type Face = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;
type WindFarmPrefabPart = 'wind-switch-shed' | 'wind-transformer' | 'wind-farm-sign';

/** Static substation, fences, sign and plinths baked into tile mesh. */
export function emitWindFarm(emitFace: Face, select?: WindFarmPrefabPart): void {
  let part: WindFarmPrefabPart | undefined;
  const emit: Face = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  const steel = '#8d979c', steelDark = '#5f6b70', shedWall = '#b9beb4',
    shedRoof = '#6d7a72', concrete = '#c8cbc2', gravel = '#a99f8d',
    cabinet = '#7e8b84', warning = '#d8b13c';
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex,
    color: string, finish?: number) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
  };
  const slab = (q: readonly Point[], lo: number, hi: number,
    c: string, top = c, finish?: number) => {
    const v = (p: Point, y: number): Vertex => [p.x, y, p.z];
    for (let i = 0; i < q.length; i++) {
      const a = q[i]!, b = q[(i + 1) % q.length]!;
      quad(v(a, lo), v(a, hi), v(b, hi), v(b, lo), c, finish);
    }
    for (let i = 2; i < q.length; i++)
      emit(v(q[0]!, hi), v(q[i]!, hi), v(q[i - 1]!, hi), top, finish);
  };
  const box = (l: number, r: number, n: number, s: number,
    lo: number, hi: number, c: string, top = c, finish?: number) =>
    slab(rect(l, r, n, s), lo, hi, c, top, finish);

  // Concrete plinth ring at every tower base.
  for (const turbine of turbines) {
    slab(octagon(turbine.x, turbine.z, 1.7), .02, .34, concrete, '#d6d9d0');
    slab(octagon(turbine.x, turbine.z, 1.25), .34, .52, '#b7bab0', concrete);
    // Access door step on the south face of the plinth.
    box(turbine.x - .45, turbine.x + .45, turbine.z + 1.55, turbine.z + 2.15,
      .02, .18, steelDark, steel);
  }

  // Chain-link substation fence: posts plus two rails per run, gate
  // leaf swung open beside the south gap.
  for (const { a, b } of fenceRuns) {
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.round(length / 2.4));
    for (let i = 0; i <= count; i++) {
      const x = a.x + (b.x - a.x) * i / count, z = a.z + (b.z - a.z) * i / count;
      box(x - .05, x + .05, z - .05, z + .05, 0, 1.55, steelDark, steel);
    }
    for (const y of [.55, 1.32]) slab(footprint(a, b, .035), y, y + .07, steel, steelDark);
  }
  slab(footprint(pt(665.5, substation.s), pt(667.6, substation.s + 1.9), .035),
    .55, .62, steel, steelDark);
  slab(footprint(pt(665.5, substation.s), pt(667.6, substation.s + 1.9), .035),
    1.32, 1.39, steel, steelDark);

  part = 'wind-switch-shed';
  // Switch shed with a lit window, roof lip and warning stripe.
  box(shed.l, shed.r, shed.n, shed.s, .02, shed.h, shedWall, shedWall);
  box(shed.l - .25, shed.r + .25, shed.n - .25, shed.s + .25,
    shed.h, shed.h + .28, shedRoof, '#7d8a80');
  box(shed.l + .7, shed.l + 1.9, shed.s, shed.s + .08, 1.5, 2.3,
    '#37505a', '#46626e', FINISH.windowLit);
  box(shed.r - 1.3, shed.r - .3, shed.s, shed.s + .08, .05, 2.1, steelDark, steel);
  box(shed.l, shed.r, shed.s + .02, shed.s + .1, .95, 1.12, warning, warning);

  part = 'wind-transformer';
  // Transformer tanks with radiator fins and bushings.
  for (const x of transformers) {
    if (select && x !== transformers[0]) continue;
    box(x - .8, x + .8, -231.4, -229.2, .12, 1.7, cabinet, '#93a198');
    for (let i = 0; i < 4; i++)
      box(x - .95, x + .95, -231.1 + i * .48, -230.94 + i * .48,
        .3, 1.45, steelDark, steel);
    for (const dx of [-.45, 0, .45])
      box(x + dx - .07, x + dx + .07, -230.4, -230.26, 1.7, 2.25, '#4c565a', steel);
  }
  part = undefined;
  // Cable trench strip from the yard toward the first pad.
  slab(footprint(pt(658, -228), pt(654.5, -234.5), .3), .03, .09, gravel, '#b7ac97');

  part = 'wind-farm-sign';
  // Entrance sign: twin posts and a pale board facing the road.
  for (const dx of [-1.1, 1.1])
    box(sign.x + dx - .07, sign.x + dx + .07, sign.z - .07, sign.z + .07,
      0, 2.2, steelDark, steel);
  box(sign.x - 1.6, sign.x + 1.6, sign.z - .09, sign.z + .09,
    1.25, 2.25, '#eef0e8', '#f7f8f2');
  box(sign.x - 1.6, sign.x + 1.6, sign.z + .09, sign.z + .14,
    1.92, 2.25, '#3f7d6b', '#4c8a76');
}
