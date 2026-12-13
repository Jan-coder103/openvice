import type { Point } from '../world/island.ts';

export const MAP_CELLS = 64;
export const CELL_SIZE = 3;
export const EDGE = MAP_CELLS * CELL_SIZE / 2;
export const MAP_KEY = 'openvice.custom-map.v1';
export const MAP_BYTE_LIMIT = 500_000;
export const SURFACES = ['water', 'sand', 'grass', 'dirt', 'asphalt', 'concrete'] as const;
export type Surface = typeof SURFACES[number];
export const COLORS: Record<Surface, string> = {
  water:'#2985a9', sand:'#e7c894', grass:'#79a360', dirt:'#a67c56', asphalt:'#555d68', concrete:'#bbc4be',
};
export type RoadKind = 'main' | 'side';
export const PROP_KINDS = ['house', 'minivan', 'pickup'] as const;
export type PropKind = typeof PROP_KINDS[number];
export type MapProp = { kind: PropKind; point: Point; yaw: number };
export type Region = { points: Point[]; density: 1 | 2 | 3 };
export type MapRoad = { kind: RoadKind; points: Point[] };
export type IslandDraft = {
  version: 1; name: string; seed: number; land: number[]; heights: number[];
  spawn: Point | null; roads: MapRoad[]; props: MapProp[]; regions: Region[];
};
export const MAP_LIMITS = { roads: 24, roadPoints: 20, props: 72, regions: 20, polygonPoints: 96 } as const;

export const gridIndex = (x: number, z: number) => z * MAP_CELLS + x;
const cellIn = (i: number) => i >= 0 && i < MAP_CELLS;
const grid = (n: number) => Math.floor((n + EDGE) / CELL_SIZE);
const vertexIndex = (x: number, z: number) => z * (MAP_CELLS + 1) + x;
export const mapClamp = (n: number) => Math.min(EDGE - .01, Math.max(-EDGE + .01, n));
export const worldPoint = (x: number, z: number): Point => ({ x: mapClamp(x), z: mapClamp(z) });

export function createIslandDraft(seed = Math.floor(Math.random() * 0x100000000)): IslandDraft {
  return { version: 1, name: 'New island', seed, land: Array(MAP_CELLS ** 2).fill(0),
    heights: Array((MAP_CELLS + 1) ** 2).fill(.25), spawn: null, roads: [], props: [], regions: [] };
}

const object = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (n: unknown, min: number, max: number): n is number => typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const point = (p: unknown): Point => {
  if (!object(p) || !finite(p.x, -EDGE, EDGE - .001) || !finite(p.z, -EDGE, EDGE - .001))
    throw new Error('A point is outside the map.');
  return { x: p.x, z: p.z };
};
const items = (value: unknown, min: number, max: number) => {
  if (!Array.isArray(value) || value.length < min || value.length > max) throw new Error('Invalid map array or limit exceeded.');
  return value as unknown[];
};

/** Fixed-schema, engine-free data only. Imported files are never executable. */
export function readIslandJSON(text: string): IslandDraft {
  if (new TextEncoder().encode(text).length > MAP_BYTE_LIMIT) throw new Error('Map file is too large (500 KB maximum).');
  const raw: unknown = JSON.parse(text);
  if (!object(raw) || raw.version !== 1 || typeof raw.name !== 'string' || raw.name.length > 64 ||
    !finite(raw.seed, 0, 0xffffffff) || !Number.isInteger(raw.seed)) throw new Error('Unsupported or invalid map format.');
  const land = items(raw.land, MAP_CELLS ** 2, MAP_CELLS ** 2).map(n => {
    if (!finite(n, 0, SURFACES.length - 1) || !Number.isInteger(n)) throw new Error('Invalid ground cell.');
    return n;
  });
  const numHeights = (MAP_CELLS + 1) ** 2;
  const heights = items(raw.heights, numHeights, numHeights).map(n => {
    if (!finite(n, .08, 12)) throw new Error('Invalid terrain height.');
    return n;
  });
  const roads = items(raw.roads, 0, MAP_LIMITS.roads).map((v): MapRoad => {
    if (!object(v) || (v.kind !== 'main' && v.kind !== 'side')) throw new Error('Unknown road type.');
    const points = items(v.points, 2, MAP_LIMITS.roadPoints).map(point);
    if (points.some((p,i) => i > 0 && Math.hypot(p.x - points[i-1]!.x, p.z - points[i-1]!.z) < .5))
      throw new Error('Road points must be at least half a metre apart.');
    return { kind:v.kind, points };
  });
  const props = items(raw.props, 0, MAP_LIMITS.props).map((v): MapProp => {
    if (!object(v) || !PROP_KINDS.includes(v.kind as PropKind) || !finite(v.yaw, -Math.PI * 2, Math.PI * 2))
      throw new Error('Unknown prop type or rotation.');
    return { kind: v.kind as PropKind, yaw: v.yaw, point: point(v.point) };
  });
  const regions = items(raw.regions, 0, MAP_LIMITS.regions).map((v): Region => {
    if (!object(v) || (v.density !== 1 && v.density !== 2 && v.density !== 3)) throw new Error('Unknown vegetation density.');
    return { density: v.density, points: items(v.points, 3, MAP_LIMITS.polygonPoints).map(point) };
  });
  return { version:1, name:raw.name.trim() || 'New island', seed:raw.seed, land, heights,
    spawn:raw.spawn === null ? null : point(raw.spawn), roads, props, regions };
}

export const islandJSON = (map: IslandDraft) => JSON.stringify(map);
export type MapStorage = Pick<Storage, 'getItem' | 'setItem'>;
export function loadIsland(storage: MapStorage | null): IslandDraft | null {
  const saved = storage?.getItem(MAP_KEY);
  return saved === null || saved === undefined ? null : readIslandJSON(saved);
}
export function saveIsland(storage: MapStorage | null, map: IslandDraft) {
  if (!storage) throw new Error('Local storage is unavailable. Export JSON to keep this map.');
  const data = islandJSON(map);
  readIslandJSON(data);
  storage.setItem(MAP_KEY, data);
}

export function surface(map: IslandDraft, p: Point): Surface {
  const x = grid(p.x), z = grid(p.z);
  return cellIn(x) && cellIn(z) ? SURFACES[map.land[gridIndex(x,z)]!] ?? 'water' : 'water';
}
export const vertexHeight = (map: IslandDraft, x: number, z: number) => map.heights[vertexIndex(x,z)]!;
export function heightOnLand(map: IslandDraft, p: Point): number | null {
  if (surface(map,p) === 'water') return null;
  const x = grid(p.x), z = grid(p.z);
  const u = (p.x + EDGE) / CELL_SIZE - x, v = (p.z + EDGE) / CELL_SIZE - z;
  const a = vertexHeight(map,x,z), b = vertexHeight(map,x+1,z),
    c = vertexHeight(map,x,z+1), d = vertexHeight(map,x+1,z+1);
  // Interpolate the same two triangles that Rapier receives.
  return u + v <= 1 ? a + u * (b-a) + v * (c-a) : d + (1-u) * (c-d) + (1-v) * (b-d);
}

export type Brush = 'land' | 'erase' | 'raise' | 'lower' | Exclude<Surface, 'water'>;
export function applyBrush(map: IslandDraft, p: Point, radius: number, brush: Brush) {
  const shape = brush === 'raise' || brush === 'lower';
  const lowX = Math.max(0, grid(p.x - radius)), highX = Math.min(MAP_CELLS - (shape ? 0 : 1), grid(p.x + radius) + 1);
  const lowZ = Math.max(0, grid(p.z - radius)), highZ = Math.min(MAP_CELLS - (shape ? 0 : 1), grid(p.z + radius) + 1);
  for (let z=lowZ; z<=highZ; z++) for (let x=lowX; x<=highX; x++) {
    const inset = shape ? 0 : .5;
    const d = Math.hypot((x+inset)*CELL_SIZE-EDGE-p.x, (z+inset)*CELL_SIZE-EDGE-p.z);
    if (d > radius) continue;
    if (shape) {
      // Only vertices incident to a land cell are editable; never lift water.
      const touches = [x-1,x].some(a=>cellIn(a)&&[z-1,z].some(b=>cellIn(b)&&map.land[gridIndex(a,b)]!>0));
      if (!touches) continue;
      const i = vertexIndex(x,z), next = map.heights[i]! + (brush === 'raise' ? 1 : -1) * (.10 + .29 * (1-d/radius));
      map.heights[i] = Math.round(Math.max(.08, Math.min(12,next))*100)/100;
      continue;
    }
    const i = gridIndex(x,z);
    if (brush === 'land') { if (map.land[i] === 0) map.land[i] = 1; }
    else if (brush === 'erase') map.land[i] = 0;
    else if (map.land[i]! > 0) map.land[i] = SURFACES.indexOf(brush);
  }
  if (brush === 'erase' && map.spawn && surface(map,map.spawn) === 'water') map.spawn = null;
}

export function clearGround(map: IslandDraft, p: Point, padding = .45): boolean {
  const height = heightOnLand(map,p);
  return height !== null && [-padding,0,padding].every(x=>[-padding,0,padding].every(z=>{
    const ground = heightOnLand(map,{x:p.x+x,z:p.z+z});
    return ground !== null && Math.abs(ground - height) < Math.max(.25,padding*.52);
  }));
}

export function createEditHistory() {
  const undo: IslandDraft[] = [], redo: IslandDraft[] = [];
  return {
    remember(map: IslandDraft) { undo.push(structuredClone(map)); if (undo.length > 28) undo.shift(); redo.length = 0; },
    undo(map: IslandDraft) { const next = undo.pop(); if (next) redo.push(structuredClone(map)); return next; },
    redo(map: IslandDraft) { const next = redo.pop(); if (next) undo.push(structuredClone(map)); return next; },
    canUndo: () => undo.length > 0, canRedo: () => redo.length > 0,
  };
}
