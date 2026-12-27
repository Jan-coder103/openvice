import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';
import { PLANE_RUNWAY, runwayCoordinates, runwayPosition } from './runway.ts';
import { FINISH } from './surface-finish.ts';

/** F086: the F045 grass strip grows into a small airport. Everything is
 * authored in runway-local coordinates (along/across) on the grass south of
 * the strip, clear of the runway itself, the houses and the shore road, so
 * takeoff, landing and the parked flyable plane keep their exact behavior. */
const rect = (u1: number, u2: number, v1: number, v2: number): Point[] => [
  runwayPosition(u1, v1), runwayPosition(u2, v1),
  runwayPosition(u2, v2), runwayPosition(u1, v2),
];
const boundsOf = (points: readonly Point[]): Bounds => ({
  min: { x: Math.min(...points.map(p => p.x)), z: Math.min(...points.map(p => p.z)) },
  max: { x: Math.max(...points.map(p => p.x)), z: Math.max(...points.map(p => p.z)) },
});

export interface AirportSolid {
  readonly corners: readonly Point[];
  readonly height: number;
  readonly local: readonly [number, number, number, number];
}
const solid = (u1: number, u2: number, v1: number, v2: number, height: number): AirportSolid =>
  ({ corners: rect(u1, u2, v1, v2), height, local: [u1, u2, v1, v2] });

const towerLocal = { u: 44, v: -25 } as const;
const parkedPlaneLocal = { u: 20, v: -15.5 } as const;
const heliPadLocal = { u: 42, v: -16 } as const;

export const AIRPORT = {
  name: 'Palm Field',
  tower: runwayPosition(towerLocal.u, towerLocal.v),
  towerHeight: 10.6,
  beacon: { ...runwayPosition(towerLocal.u, towerLocal.v), y: 10.35 },
  entry: runwayPosition(46, -32.5),
  apron: rect(16, 50, -29, -12),
  taxiway: rect(28, 34, -12, -8.2),
  bounds: boundsOf([...rect(13, 53, -32, -9), runwayPosition(-46, -14), runwayPosition(-42, -10)]),
  parkedPlane: { ...runwayPosition(parkedPlaneLocal.u, parkedPlaneLocal.v),
    yaw: PLANE_RUNWAY.yaw + Math.PI / 2 },
  heliPad: runwayPosition(heliPadLocal.u, heliPadLocal.v),
  floodlights: [runwayPosition(17.5, -27.5), runwayPosition(49, -13.5)]
    .map(p => ({ ...p, y: 6.1 })),
  solids: [
    solid(42.3, 45.7, -26.7, -23.3, 9.4),          // tower shaft and cab
    solid(15, 29, -29, -19.5, 6.1),                // hangar
    solid(32, 40, -29, -24.5, 3.7),                // terminal
    solid(-44.25, -43.75, -12.25, -11.75, 4.6),    // windsock pole
    solid(17.3, 17.7, -27.7, -27.3, 6.1),          // apron floodlight poles
    solid(48.8, 49.2, -13.7, -13.3, 6.1),
    // Perimeter fence, with a taxiway gap on the runway side and a
    // pedestrian gate on the road side.
    solid(14, 28, -10.6, -10.4, 1.6), solid(34, 52, -10.6, -10.4, 1.6),
    solid(14, 44, -31.1, -30.9, 1.6), solid(48, 52, -31.1, -30.9, 1.6),
    solid(13.9, 14.1, -31, -10.5, 1.6), solid(51.9, 52.1, -31, -10.5, 1.6),
  ] as readonly AirportSolid[],
} as const;

/** Runway edge-light positions for the F078 night layer (no real lights). */
export const AIRPORT_EDGE_LIGHTS: readonly Point[] = [
  ...Array.from({ length: 13 }, (_, i) => -60 + i * 10)
    .flatMap(u => [runwayPosition(u, -8.7), runwayPosition(u, 8.7)]),
  ...[28.7, 33.3].flatMap(u => [-11, -9.5].map(v => runwayPosition(u, v))),
];

export function insideAirportSolid(point: Point, padding: number): boolean {
  const { along, across } = runwayCoordinates(point.x, point.z);
  return AIRPORT.solids.some(({ local: [u1, u2, v1, v2] }) =>
    along >= u1 - padding && along <= u2 + padding &&
    across >= v1 - padding && across <= v2 + padding);
}

/** Keep planting off the apron, buildings and fence line. */
export function intersectsAirport(bounds: Bounds, margin = 0): boolean {
  if (bounds.min.x > AIRPORT.bounds.max.x || bounds.max.x < AIRPORT.bounds.min.x
    || bounds.min.z > AIRPORT.bounds.max.z || bounds.max.z < AIRPORT.bounds.min.z) return false;
  const corners = [
    runwayCoordinates(bounds.min.x, bounds.min.z), runwayCoordinates(bounds.max.x, bounds.min.z),
    runwayCoordinates(bounds.min.x, bounds.max.z), runwayCoordinates(bounds.max.x, bounds.max.z),
  ];
  const along = corners.map(c => c.along), across = corners.map(c => c.across);
  return Math.max(...along) >= 13 - margin && Math.min(...along) <= 53 + margin
    && Math.max(...across) >= -32 - margin && Math.min(...across) <= -9 + margin;
}

const DIGITS: Record<string, readonly string[]> = {
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '9': ['111', '101', '111', '001', '111'],
};
function runwayNumber(text: string, end: 1 | -1) {
  const cell = .72;
  return [...text].flatMap((digit, index) => DIGITS[digit]!.flatMap((row, r) =>
    [...row].flatMap((pixel, c) => pixel === '1' ? [{
      // Numbers read from their own approach end: 11 from the west, 29 back.
      ...runwayPosition(end * (50.5 + (2 - r) * cell),
        end * ((index - (text.length - 1) / 2) * 3.1 + (c - 1) * cell)),
      width: cell * .82, length: cell * .82, yaw: PLANE_RUNWAY.yaw,
      color: '#f5ead1', height: .045,
    }] : [])));
}

/** Painted airport markings, drawn with the existing airfield layer. */
export const AIRPORT_MARKINGS = [
  ...runwayNumber('11', -1),
  ...runwayNumber('29', 1),
  // Touchdown-zone bars and aiming points inside both thresholds.
  ...[-1, 1].flatMap(end => [-2.6, 2.6].flatMap(v => [44, 47].map(u => ({
    ...runwayPosition(end * u, v), width: .55, length: 2.2, yaw: PLANE_RUNWAY.yaw,
    color: '#f5ead1', height: .042,
  })))),
  // Yellow taxiway centerline from the strip onto the apron.
  ...[-10.6, -9.2].map(v => ({ ...runwayPosition(31, v), width: .22, length: 1.1,
    yaw: PLANE_RUNWAY.yaw, color: '#e8b93e', height: .04 })),
  { ...runwayPosition(31, -15.5), width: .22, length: 7, yaw: PLANE_RUNWAY.yaw,
    color: '#e8b93e', height: .04 },
  { ...runwayPosition(33.5, -19), width: 5, length: .22, yaw: PLANE_RUNWAY.yaw,
    color: '#e8b93e', height: .04 },
  // Apron parking boxes for the parked plane and the helicopter pad.
  ...[-4.2, 4.2].map(du => ({ ...runwayPosition(parkedPlaneLocal.u + du, parkedPlaneLocal.v),
    width: .25, length: 7.4, yaw: PLANE_RUNWAY.yaw, color: '#f5ead1', height: .04 })),
  ...[-3.7, 3.7].map(dv => ({ ...runwayPosition(parkedPlaneLocal.u, parkedPlaneLocal.v + dv),
    width: 8.65, length: .25, yaw: PLANE_RUNWAY.yaw, color: '#f5ead1', height: .04 })),
  { ...AIRPORT.heliPad, width: 9, length: 9, yaw: PLANE_RUNWAY.yaw, color: '#4c565c', height: .038 },
  ...[-1.3, 1.3].map(du => ({ ...runwayPosition(heliPadLocal.u + du, heliPadLocal.v),
    width: .55, length: 4, yaw: PLANE_RUNWAY.yaw, color: '#f5ead1', height: .044 })),
  { ...AIRPORT.heliPad, width: 3.15, length: .55, yaw: PLANE_RUNWAY.yaw, color: '#f5ead1', height: .044 },
];

type Emit = (a: Vertex, b: Vertex, c: Vertex, color: string, finish?: number) => void;

type AirportPrefabPart = 'airport-control-tower' | 'airport-hangar' | 'airport-terminal' | 'airport-floodlight' | 'airport-windsock';

/** Original low-poly tower, hangar, terminal, fence and windsock. */
export function emitAirport(emitFace: Emit, select?: AirportPrefabPart): void {
  let part: AirportPrefabPart | undefined;
  const emit: Emit = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  const P = (u: number, y: number, v: number): Vertex => {
    const p = runwayPosition(u, v);
    return [p.x, y, p.z];
  };
  const quad = (a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: string, finish?: number) => {
    emit(a, b, c, color, finish); emit(a, c, d, color, finish);
  };
  const box = (u1: number, u2: number, v1: number, v2: number, y1: number, y2: number,
    color: string, top = color, finish?: number) => {
    quad(P(u1, y2, v1), P(u1, y2, v2), P(u2, y2, v2), P(u2, y2, v1), top, finish);
    quad(P(u1, y1, v2), P(u1, y2, v2), P(u2, y2, v2), P(u2, y1, v2), color, finish);
    quad(P(u2, y1, v1), P(u2, y2, v1), P(u1, y2, v1), P(u1, y1, v1), color, finish);
    quad(P(u2, y1, v2), P(u2, y2, v2), P(u2, y2, v1), P(u2, y1, v1), color, finish);
    quad(P(u1, y1, v1), P(u1, y2, v1), P(u1, y2, v2), P(u1, y1, v2), color, finish);
  };
  const ivory = '#efe6d0', teal = '#2f6f6a', glass = '#3d7d84', roof = '#8a5a44';
  const steel = '#7e8a8d', dark = '#33414a', orange = '#e07b39';

  part = 'airport-control-tower';
  // Control tower: tapered-look shaft, lit cab, roof slab and beacon mast.
  box(42.6, 45.4, -26.4, -23.6, 0, .5, steel);
  box(42.9, 45.1, -26.1, -23.9, .5, 7, ivory);
  box(43.7, 44.3, -23.86, -23.8, 1.2, 6.4, glass, glass, FINISH.windowDark);
  box(42.45, 45.55, -26.55, -23.45, 7, 7.35, teal);
  box(42.55, 45.45, -26.45, -23.55, 7.35, 9.1, glass, glass, FINISH.windowLit);
  for (const u of [43.5, 44.5]) box(u - .07, u + .07, -23.52, -23.46, 7.35, 9.1, dark);
  box(42.35, 45.65, -26.65, -23.35, 9.1, 9.45, teal, roof);
  box(43.92, 44.08, -25.08, -24.92, 9.45, 10.6, dark);
  box(43.8, 44.2, -25.2, -24.8, 10.18, 10.5, '#c93b2e');
  box(43.55, 44.45, -23.88, -23.82, 0, 2.2, teal);

  part = 'airport-hangar';
  // Hangar with a gabled roof and segmented door facing the apron.
  box(15, 29, -29, -19.5, 0, 4.2, '#d8cfb8', '#d8cfb8');
  quad(P(15, 4.2, -19.5), P(29, 4.2, -19.5), P(29, 6.1, -24.25), P(15, 6.1, -24.25), '#9c6a4e');
  quad(P(29, 4.2, -29), P(15, 4.2, -29), P(15, 6.1, -24.25), P(29, 6.1, -24.25), '#8a5a44');
  for (const u of [15, 29]) {
    const flip = u === 15 ? 1 : -1;
    emit(P(u, 4.2, -29), P(u, 4.2, -19.5), P(u, 6.1, -24.25), flip > 0 ? '#cfc3a6' : '#c2b496');
  }
  for (let i = 0; i < 5; i++)
    box(16.2 + i * 2.35, 18.35 + i * 2.35, -19.56, -19.48, .15, 3.7,
      i % 2 ? '#6d7f82' : '#7e9094');
  box(15, 29, -19.58, -19.46, 3.7, 4.05, teal);

  part = 'airport-terminal';
  // Small terminal: glass front, flat roof, sign band.
  box(32, 40, -29, -24.5, 0, 3.4, ivory);
  box(32.4, 39.6, -24.56, -24.46, .7, 2.7, glass, glass, FINISH.windowLit);
  for (const u of [34.2, 36, 37.8]) box(u - .08, u + .08, -24.58, -24.44, .7, 2.7, dark);
  box(31.8, 40.2, -29.2, -24.3, 3.4, 3.7, teal, roof);
  box(33, 39, -24.6, -24.42, 2.85, 3.3, orange);

  part = undefined;
  // Apron clutter: fuel drums and crates, kept off the parking boxes.
  for (const [u, v] of [[30.2, -27.8], [30.9, -27.5], [30.5, -26.8]] as const)
    box(u - .3, u + .3, v - .3, v + .3, 0, .95, '#b8542f', '#cf6a3d');
  box(13.2, 14.4, -27.6, -26.4, 0, 1, '#a67c52', '#bd9060');
  box(13.45, 14.15, -27.35, -26.65, 1, 1.65, '#97714a', '#ad8557');

  // Floodlight poles (glow discs join in the night layer).
  part = 'airport-floodlight';
  for (const [u, v] of [[17.5, -27.5], [49, -13.5]] as const) {
    if (select && u !== 17.5) continue;
    box(u - .09, u + .09, v - .09, v + .09, 0, 6.1, dark);
    box(u - .55, u + .55, v - .16, v + .16, 6.1, 6.42, dark, steel);
  }

  part = undefined;
  // Perimeter fence: two rails and posts, gaps at taxiway and gate.
  const fence = (u1: number, u2: number, v1: number, v2: number) => {
    for (const y of [.55, 1.35])
      box(u1, u2, v1, v2, y, y + .09, steel);
    const length = Math.max(u2 - u1, v2 - v1);
    const steps = Math.max(1, Math.round(length / 3));
    for (let i = 0; i <= steps; i++) {
      const u = u1 + (u2 - u1) * i / steps, v = v1 + (v2 - v1) * i / steps;
      box(u - .06, u + .06, v - .06, v + .06, 0, 1.6, dark);
    }
  };
  fence(14, 28, -10.56, -10.44); fence(34, 52, -10.56, -10.44);
  fence(14, 44, -31.06, -30.94); fence(48, 52, -31.06, -30.94);
  fence(13.94, 14.06, -31, -10.5); fence(51.94, 52.06, -31, -10.5);

  part = 'airport-windsock';
  // Windsock by the west threshold, clear of the strip.
  box(-44.09, -43.91, -12.09, -11.91, 0, 4.6, steel);
  box(-43.95, -42.9, -12.28, -11.72, 4.05, 4.6, orange, '#ef8f4d');
  box(-42.9, -42.05, -12.2, -11.8, 4.13, 4.52, ivory);
  box(-42.05, -41.45, -12.13, -11.87, 4.2, 4.45, orange);
}
