import { isPoiRole } from '../gameplay/poi-roles.ts';
import type { PoiRole } from '../gameplay/poi-roles.ts';
import { readOriginalDetail, DETAIL_TRIANGLE_LIMIT } from './city-detail-codec.ts';
import type { OriginalDetail } from './city-detail-codec.ts';
import { CELL_SIZE, MAP_CELLS, SURFACES } from './map.ts';
import type { IslandDraft, Surface } from './map.ts';
import type { Point } from '../world/island.ts';
import { edgePath, roadProfile, roadHalf } from './city-road-profiles.ts';

/**
 * F133 engine-free city document (schema v2).
 * Canonical data only: no renderer handles, physics objects or functions.
 * Surface/height fields are stored per 16x16-cell tile; absent tiles are
 * open water, so a fresh 2 km map serializes to a few hundred bytes.
 */
export const CITY_VERSION = 2;
export const CITY_PRESETS = [512, 1024, 2048] as const;
export type CityExtent = 192 | typeof CITY_PRESETS[number];
export const CITY_TILE_CELLS = 16;
export const CITY_BYTE_LIMIT = 16 * 1024 * 1024;
export const CITY_LIMITS = {
  tiles: 4096, roadNodes: 8192, roadEdges: 8192, roadPoints: 256,
  zones: 2048, parcels: 16384, placements: 32768, polygonPoints: 512,
} as const;
export const ZONE_KINDS = ['vegetation', 'residential', 'commercial', 'office', 'industrial'] as const;
export type ZoneKind = typeof ZONE_KINDS[number];

export type CityTile = {
  tx: number; tz: number;
  /** Run-length pairs [surfaceIndex, count] over CITY_TILE_CELLS^2 cells. */
  surfaces: number[];
  /** (CITY_TILE_CELLS+1)^2 vertex heights in metres. */
  heights: number[];
};
export type RoadNode = { id: string; point: Point; grade: number; originalSignal?: boolean };
export type RoadEdge = {
  id: string; from: string; to: string; profile: string;
  /** Authored centreline control points, endpoints included. */
  points: Point[]; grade: number;
  /** F136 samples exact polylines; absent retains the legacy authored spline. */
  geometry?: 'polyline'; deckHeight?: number;
};
export type Zone = { id: string; kind: ZoneKind; density: 1 | 2 | 3; points: Point[] };
export type Parcel = {
  id: string; zoneId: string; points: Point[]; accessEdgeId: string | null;
  placementId: string | null; pinned: boolean;
  /** Persisted reason why a zoned lot has no eligible building. */
  vacancy?: string;
  /** Derived, seed-stable F143 frontage dressing. Old lots stay unchanged. */
  dressing?: 1;
};
export type AuthoredPlacement = {
  sourceId: string; axisScale: [number, number, number]; baseY: number; trim?: 'deck'; detail?: OriginalDetail; collisionBoxes?: {min:[number,number,number];max:[number,number,number]}[];
  facade?: { kind: 'house' | 'shop' | 'fuel-station' | 'supermarket' | 'marina'; width: number; depth: number; style: number; pumpsSeparate?: boolean };
};
export type OriginalSource = { version: 1; origin: Point; scope: 'neighborhood' | 'both-islands' };
export type Placement = {
  id: string; assetId: string; point: Point; yaw: number; scale: number;
  origin: 'manual' | 'generated'; parcelId: string | null; role: string; authored?: AuthoredPlacement;
  /** Optional functional role: never inferred from decorative art at runtime. */
  poi?: PoiRole;
  /** Optional explicit inventory link to a functional POI placement. */
  stockFor?: string;
};
export type CityDocument = {
  version: 2; id: string; name: string; seed: number; revision: number;
  extent: CityExtent; cellSize: number; nextId: number;
  tiles: CityTile[]; roadNodes: RoadNode[]; roadEdges: RoadEdge[];
  zones: Zone[]; parcels: Parcel[]; placements: Placement[];
  spawn: Point | null;
  settings: { traffic: boolean; waterLevel: number };
  migratedFrom: 1 | null; originalSource?: OriginalSource;
  roadFurnitureSuppressions?: string[];
};

const object = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const finite = (n: unknown, min: number, max: number): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n >= min && n <= max;
const cleanName = (name: unknown) =>
  typeof name === 'string' && name.length <= 64 ? name.trim() || 'New city' : null;
const idOk = (v: unknown): v is string =>
  typeof v === 'string' && /^[a-z0-9][a-z0-9:_-]{0,63}$/i.test(v);

export const cityCells = (doc: Pick<CityDocument, 'extent' | 'cellSize'>) =>
  Math.round(doc.extent / doc.cellSize);
export const cityTilesPerSide = (doc: Pick<CityDocument, 'extent' | 'cellSize'>) =>
  Math.ceil(cityCells(doc) / CITY_TILE_CELLS);
export const tileKey = (tx: number, tz: number) => tx + ':' + tz;

let fallbackCounter = 0;
export function newCityId(seed: number): string {
  // Stable enough for a local document identity; uniqueness is enforced by
  // the store, which rejects a second document with the same id on create.
  fallbackCounter++;
  return 'city-' + (seed >>> 0).toString(36) + '-' + fallbackCounter.toString(36) +
    '-' + Date.now().toString(36);
}

export function createCity(extent: typeof CITY_PRESETS[number], name = 'New city',
  seed = Math.floor(Math.random() * 0x100000000), id = newCityId(seed)): CityDocument {
  if (!CITY_PRESETS.includes(extent)) throw new Error('Unsupported city size.');
  return {
    version: 2, id, name: cleanName(name) ?? 'New city', seed: seed >>> 0, revision: 1,
    extent, cellSize: 4, nextId: 1, tiles: [], roadNodes: [], roadEdges: [],
    zones: [], parcels: [], placements: [], spawn: null,
    settings: { traffic: true, waterLevel: 0 }, migratedFrom: null,
  };
}

/** Deterministic, persistent entity ids: same edit sequence, same ids. */
export function mintId(doc: CityDocument, prefix: string): string {
  return prefix + '-' + (doc.nextId++).toString(36);
}

function rle(values: readonly number[]): number[] {
  const out: number[] = [];
  for (const v of values) {
    if (out.length && out[out.length - 2] === v) out[out.length - 1]!++;
    else out.push(v, 1);
  }
  return out;
}
export function expandRle(pairs: readonly number[], expected: number): number[] {
  const out = new Array<number>(expected);
  let at = 0;
  for (let i = 0; i < pairs.length; i += 2) {
    const value = pairs[i]!, count = pairs[i + 1]!;
    for (let n = 0; n < count; n++) out[at++] = value;
  }
  return out;
}

/**
 * Migrate a validated v1 draft (64x64 cells x 3 m) into a separate v2
 * document. Metres are preserved exactly; the v1 slot/file is untouched.
 */
export function migrateIslandDraft(draft: IslandDraft, id = newCityId(draft.seed)): CityDocument {
  const doc: CityDocument = {
    version: 2, id, name: draft.name, seed: draft.seed, revision: 1,
    extent: 192, cellSize: CELL_SIZE, nextId: 1, tiles: [], roadNodes: [], roadEdges: [],
    zones: [], parcels: [], placements: [], spawn: draft.spawn ? { ...draft.spawn } : null,
    settings: { traffic: true, waterLevel: 0 }, migratedFrom: 1,
  };
  const perSide = MAP_CELLS / CITY_TILE_CELLS;
  for (let tz = 0; tz < perSide; tz++) for (let tx = 0; tx < perSide; tx++) {
    const surfaces: number[] = [], heights: number[] = [];
    for (let z = 0; z < CITY_TILE_CELLS; z++) for (let x = 0; x < CITY_TILE_CELLS; x++)
      surfaces.push(draft.land[(tz * CITY_TILE_CELLS + z) * MAP_CELLS + tx * CITY_TILE_CELLS + x]!);
    for (let z = 0; z <= CITY_TILE_CELLS; z++) for (let x = 0; x <= CITY_TILE_CELLS; x++)
      heights.push(draft.heights[(tz * CITY_TILE_CELLS + z) * (MAP_CELLS + 1) + tx * CITY_TILE_CELLS + x]!);
    doc.tiles.push({ tx, tz, surfaces: rle(surfaces), heights });
  }
  for (const road of draft.roads) {
    const from = mintId(doc, 'node'), to = mintId(doc, 'node');
    doc.roadNodes.push(
      { id: from, point: { ...road.points[0]! }, grade: 0 },
      { id: to, point: { ...road.points.at(-1)! }, grade: 0 });
    doc.roadEdges.push({
      id: mintId(doc, 'edge'), from, to, profile: road.kind,
      points: road.points.map(p => ({ ...p })), grade: 0,
    });
  }
  for (const region of draft.regions)
    doc.zones.push({
      id: mintId(doc, 'zone'), kind: 'vegetation', density: region.density,
      points: region.points.map(p => ({ ...p })),
    });
  for (const prop of draft.props)
    doc.placements.push({
      id: mintId(doc, 'place'), assetId: 'legacy:' + prop.kind, point: { ...prop.point },
      yaw: prop.yaw, scale: 1, origin: 'manual', parcelId: null, role: 'static',
    });
  return readCityDocument(doc);
}

function boundedArray(value: unknown, max: number, label: string): unknown[] {
  if (!Array.isArray(value) || value.length > max)
    throw new Error('Invalid city ' + label + ' or limit exceeded.');
  return value;
}

/** Validate untrusted data before any large allocation derived from it. */
export function readCityDocument(raw: unknown): CityDocument {
  if (!object(raw) || raw.version !== CITY_VERSION) throw new Error('Unsupported city format.');
  const name = cleanName(raw.name);
  if (!idOk(raw.id) || name === null || !finite(raw.seed, 0, 0xffffffff) ||
    !Number.isInteger(raw.seed) || !finite(raw.revision, 1, 0xffffffff) ||
    !Number.isInteger(raw.revision) || !finite(raw.nextId, 1, 0xffffffff) ||
    !Number.isInteger(raw.nextId)) throw new Error('Invalid city identity.');
  const extent = raw.extent as CityExtent;
  if (extent !== 192 && !CITY_PRESETS.includes(extent as typeof CITY_PRESETS[number]))
    throw new Error('Unsupported city size.');
  const cellSize = extent === 192 ? CELL_SIZE : 4;
  if (raw.cellSize !== cellSize) throw new Error('Unsupported city grid resolution.');
  const half = extent / 2;
  const point = (p: unknown): Point => {
    if (!object(p) || !finite(p.x, -half, half) || !finite(p.z, -half, half))
      throw new Error('A city point is outside the map.');
    return { x: p.x, z: p.z };
  };
  const points = (v: unknown, min: number, max: number) => {
    const list = boundedArray(v, max, 'points');
    if (list.length < min) throw new Error('City shape needs more points.');
    return list.map(point);
  };
  const perSide = Math.ceil(Math.round(extent / cellSize) / CITY_TILE_CELLS);
  const seenTiles = new Set<string>();
  const tiles = boundedArray(raw.tiles, Math.min(CITY_LIMITS.tiles, perSide * perSide), 'tiles')
    .map((v): CityTile => {
      if (!object(v) || !finite(v.tx, 0, perSide - 1) || !finite(v.tz, 0, perSide - 1) ||
        !Number.isInteger(v.tx) || !Number.isInteger(v.tz)) throw new Error('Invalid city tile.');
      const key = tileKey(v.tx, v.tz);
      if (seenTiles.has(key)) throw new Error('Duplicate city tile.');
      seenTiles.add(key);
      const pairs = boundedArray(v.surfaces, CITY_TILE_CELLS * CITY_TILE_CELLS * 2, 'tile surfaces');
      if (pairs.length % 2) throw new Error('Invalid tile surface encoding.');
      let total = 0;
      const surfaces = pairs.map((n, i) => {
        if (i % 2 === 0) {
          if (!finite(n, 0, SURFACES.length - 1) || !Number.isInteger(n))
            throw new Error('Invalid tile surface.');
        } else {
          if (!finite(n, 1, CITY_TILE_CELLS * CITY_TILE_CELLS) || !Number.isInteger(n))
            throw new Error('Invalid tile surface run.');
          total += n;
        }
        return n as number;
      });
      if (total !== CITY_TILE_CELLS * CITY_TILE_CELLS)
        throw new Error('Tile surfaces do not cover the tile.');
      const heights = boundedArray(v.heights, (CITY_TILE_CELLS + 1) ** 2, 'tile heights');
      if (heights.length !== (CITY_TILE_CELLS + 1) ** 2 ||
        heights.some(n => !finite(n, -4, 64))) throw new Error('Invalid tile heights.');
      return { tx: v.tx, tz: v.tz, surfaces, heights: heights as number[] };
    });
  const ids = new Set<string>();
  const claim = (v: unknown): string => {
    if (!idOk(v) || ids.has(v)) throw new Error('Invalid or duplicate city id.');
    ids.add(v); return v;
  };
  const roadNodes = boundedArray(raw.roadNodes, CITY_LIMITS.roadNodes, 'road nodes').map((v): RoadNode => {
    if (!object(v) || !finite(v.grade, -32, 32) || (v.originalSignal!==undefined&&typeof v.originalSignal!=='boolean')) throw new Error('Invalid road node.');
    return { id: claim(v.id), point: point(v.point), grade: v.grade,...(typeof v.originalSignal==='boolean'?{originalSignal:v.originalSignal}:{}) };
  });
  const nodeIds = new Set(roadNodes.map(n => n.id));
  const roadEdges = boundedArray(raw.roadEdges, CITY_LIMITS.roadEdges, 'road edges').map((v): RoadEdge => {
    if (!object(v) || !idOk(v.from) || !idOk(v.to) || !nodeIds.has(v.from) || !nodeIds.has(v.to) ||
      typeof v.profile !== 'string' || !/^[a-z0-9-]{1,32}$/.test(v.profile) ||
      !finite(v.grade, -32, 32) || (v.geometry!==undefined&&v.geometry!=='polyline') ||
      (v.deckHeight!==undefined&&!finite(v.deckHeight,-4,96))) throw new Error('Invalid road edge.');
    return {
      id: claim(v.id), from: v.from, to: v.to, profile: v.profile,
      points: points(v.points, 2, CITY_LIMITS.roadPoints), grade: v.grade,
      ...(v.geometry==='polyline'?{geometry:'polyline' as const}:{}),
      ...(typeof v.deckHeight==='number'?{deckHeight:v.deckHeight}:{}),
    };
  });
  const zones = boundedArray(raw.zones, CITY_LIMITS.zones, 'zones').map((v): Zone => {
    if (!object(v) || !ZONE_KINDS.includes(v.kind as ZoneKind) ||
      (v.density !== 1 && v.density !== 2 && v.density !== 3)) throw new Error('Invalid zone.');
    return {
      id: claim(v.id), kind: v.kind as ZoneKind, density: v.density,
      points: points(v.points, 3, CITY_LIMITS.polygonPoints),
    };
  });
  const zoneIds = new Set(zones.map(z => z.id));
  const edgeIds = new Set(roadEdges.map(e => e.id));
  const parcels = boundedArray(raw.parcels, CITY_LIMITS.parcels, 'parcels').map((v): Parcel => {
    if (!object(v) || !idOk(v.zoneId) || !zoneIds.has(v.zoneId) ||
      (v.accessEdgeId !== null && (!idOk(v.accessEdgeId) || !edgeIds.has(v.accessEdgeId))) ||
      (v.placementId !== null && !idOk(v.placementId)) || (v.dressing!==undefined&&v.dressing!==1) || typeof v.pinned !== 'boolean' || (v.vacancy !== undefined && (typeof v.vacancy !== 'string' || v.vacancy.length > 240)))
      throw new Error('Invalid parcel.');
    return {
      id: claim(v.id), zoneId: v.zoneId, points: points(v.points, 3, CITY_LIMITS.polygonPoints),
      accessEdgeId: v.accessEdgeId as string | null,
      placementId: v.placementId as string | null, pinned: v.pinned,
      ...(typeof v.vacancy === 'string' ? {vacancy:v.vacancy} : {}),...(v.dressing===1?{dressing:1 as const}:{}),
    };
  });
  const parcelIds = new Set(parcels.map(p => p.id));
  let detailTriangles=0;
  const placements = boundedArray(raw.placements, CITY_LIMITS.placements, 'placements')
    .map((v): Placement => {
      if (!object(v) || !idOk(v.assetId) || !finite(v.yaw, -Math.PI * 2, Math.PI * 2) ||
        !finite(v.scale, .1, 8) || (v.origin !== 'manual' && v.origin !== 'generated') ||
        (v.parcelId !== null && (!idOk(v.parcelId) || !parcelIds.has(v.parcelId))) ||
        typeof v.role !== 'string' || !/^[a-z0-9-]{1,32}$/.test(v.role)
        || (v.poi !== undefined && !isPoiRole(v.poi))
        || (v.stockFor !== undefined && !idOk(v.stockFor)))
        throw new Error('Invalid placement.');
      let authored: AuthoredPlacement | undefined;
      if (v.authored !== undefined) {
        const a = v.authored;
        if (!object(a) || typeof a.sourceId !== 'string' || a.sourceId.length > 128 ||
          !Array.isArray(a.axisScale) || a.axisScale.length !== 3 || a.axisScale.some(n => !finite(n, .01, 20)) ||
          !finite(a.baseY, -16, 96) || (a.trim!==undefined&&a.trim!=='deck')) throw Error('Invalid authored object transform.');
        authored = { sourceId: a.sourceId, axisScale: a.axisScale as [number,number,number], baseY: a.baseY,...(a.trim==='deck'?{trim:'deck' as const}:{}) };
        if(a.collisionBoxes!==undefined){
          authored.collisionBoxes=boundedArray(a.collisionBoxes,64,'authored collision boxes').map(box=>{
            if(!object(box)||!Array.isArray(box.min)||!Array.isArray(box.max)||box.min.length!==3||box.max.length!==3||
              box.min.some(n=>!finite(n,-256,256))||box.max.some(n=>!finite(n,-256,256))||box.min.some((n,i)=>n>= (box.max as number[])[i]!))
              throw Error('Invalid authored collision box.');
            return {min:box.min as [number,number,number],max:box.max as [number,number,number]};
          });
        }
        if(a.detail!==undefined){
          if(v.assetId!=='original-detail'||a.facade!==undefined||v.role!=='static'||v.scale!==1||v.yaw!==0||a.axisScale.some(n=>n!==1))throw Error('Invalid original site placement.');
          const checked=readOriginalDetail(a.detail);detailTriangles+=checked.triangles;
          if(detailTriangles>DETAIL_TRIANGLE_LIMIT)throw Error('Original site triangle limit exceeded.');
          authored.detail=checked.detail;
        }
        if (a.facade !== undefined) {
          const f = a.facade;
          if (!object(f) || !['house','shop','fuel-station','supermarket','marina'].includes(String(f.kind)) ||
            !finite(f.width, 1, 100) || !finite(f.depth, 1, 100) || !finite(f.style, 0, 65535) || !Number.isInteger(f.style) ||
            (f.pumpsSeparate !== undefined && typeof f.pumpsSeparate !== 'boolean')) throw Error('Invalid authored facade.');
          authored.facade = {kind: f.kind as NonNullable<AuthoredPlacement['facade']>['kind'], width:f.width,depth:f.depth,style:f.style,
            ...(f.pumpsSeparate===true?{pumpsSeparate:true}:{})};
        }
      }
      if(v.assetId==='original-detail'&&!authored?.detail)throw Error('Missing original site geometry.');
      return {
        ...(authored?{authored}:{}),...(isPoiRole(v.poi)?{poi:v.poi}:{}),...(idOk(v.stockFor)?{stockFor:v.stockFor}:{}),
        id: claim(v.id), assetId: v.assetId, point: point(v.point), yaw: v.yaw,
        scale: v.scale, origin: v.origin, parcelId: v.parcelId as string | null, role: v.role,
      };
    });
  if (!object(raw.settings) || typeof raw.settings.traffic !== 'boolean' ||
    !finite(raw.settings.waterLevel, -4, 32)) throw new Error('Invalid city settings.');
  if (raw.migratedFrom !== null && raw.migratedFrom !== 1)
    throw new Error('Invalid city provenance.');
  const omissions=raw.roadFurnitureSuppressions===undefined?undefined:boundedArray(raw.roadFurnitureSuppressions,CITY_LIMITS.placements,'road furniture suppressions').map(v=>{
    if(!idOk(v))throw Error('Invalid furniture suppression.');return v;
  });
  let originalSource: OriginalSource | undefined;
  if (raw.originalSource !== undefined) {
    const source=raw.originalSource;
    if (!object(source)||source.version!==1||!object(source.origin)||!finite(source.origin.x,-4096,4096)||!finite(source.origin.z,-4096,4096)||
      (source.scope!=='neighborhood'&&source.scope!=='both-islands')) throw Error('Invalid original-world provenance.');
    originalSource={version:1,origin:{x:source.origin.x,z:source.origin.z},scope:source.scope};
  }
  return {
    ...(originalSource?{originalSource}:{}),
    ...(omissions?{roadFurnitureSuppressions:[...new Set(omissions)]}:{}),
    version: 2, id: raw.id, name, seed: raw.seed, revision: raw.revision,
    extent, cellSize, nextId: raw.nextId, tiles, roadNodes, roadEdges, zones,
    parcels, placements, spawn: raw.spawn === null ? null : point(raw.spawn),
    settings: { traffic: raw.settings.traffic, waterLevel: raw.settings.waterLevel },
    migratedFrom: raw.migratedFrom as 1 | null,
  };
}

export function cityJSON(doc: CityDocument): string {
  return JSON.stringify(readCityDocument(doc));
}
export function readCityJSON(text: string): CityDocument {
  if (new TextEncoder().encode(text).length > CITY_BYTE_LIMIT)
    throw new Error('City file is too large (16 MB maximum).');
  return readCityDocument(JSON.parse(text) as unknown);
}

export function tileAt(doc: CityDocument, tx: number, tz: number): CityTile | undefined {
  return doc.tiles.find(t => t.tx === tx && t.tz === tz);
}
export function surfaceAtCell(doc: CityDocument, cx: number, cz: number): Surface {
  const cells = cityCells(doc);
  if (cx < 0 || cz < 0 || cx >= cells || cz >= cells) return 'water';
  const tile = tileAt(doc, Math.floor(cx / CITY_TILE_CELLS), Math.floor(cz / CITY_TILE_CELLS));
  if (!tile) return 'water';
  const local = (cz % CITY_TILE_CELLS) * CITY_TILE_CELLS + (cx % CITY_TILE_CELLS);
  return SURFACES[expandRle(tile.surfaces, CITY_TILE_CELLS ** 2)[local]!] ?? 'water';
}
/**
 * Catalog-free menu-list spawn status. Mirrors validateCitySpawn's
 * shore/slope/authored-solid rules; a catalog placement near the spawn
 * cannot be footprint-checked here, so it yields 'unknown' (selectable,
 * fully validated on Play) instead of a false 'ready'.
 */
export function citySpawnStatus(doc: CityDocument):
  { status: 'ready' } | { status: 'missing' | 'invalid' | 'unknown'; reason: string } {
  if (!doc.spawn) return { status: 'missing', reason: 'No start point set — open the City editor to place one' };
  const groundAt = (x: number, z: number): { water: boolean; y: number } => {
    const gx = (x + doc.extent / 2) / doc.cellSize, gz = (z + doc.extent / 2) / doc.cellSize;
    const cx = Math.floor(gx), cz = Math.floor(gz);
    if (surfaceAtCell(doc, cx, cz) === 'water') return { water: true, y: doc.settings.waterLevel };
    const u = gx - cx, v = gz - cz;
    const y = heightAtVertex(doc, cx, cz) * (1 - u) * (1 - v) + heightAtVertex(doc, cx + 1, cz) * u * (1 - v)
      + heightAtVertex(doc, cx, cz + 1) * (1 - u) * v + heightAtVertex(doc, cx + 1, cz + 1) * u * v;
    return { water: false, y };
  };
  const ground = groundAt(doc.spawn.x, doc.spawn.z);
  if (ground.water) return { status: 'invalid', reason: 'Start point is in water — move it in the City editor' };
  for (const [dx, dz] of [[.6, 0], [-.6, 0], [0, .6], [0, -.6]] as const) {
    const sample = groundAt(doc.spawn.x + dx, doc.spawn.z + dz);
    if (sample.water || Math.abs(sample.y - ground.y) > .8)
      return { status: 'invalid', reason: 'Start point needs flatter dry ground — move it in the City editor' };
  }
  let unchecked = false;
  for (const placement of doc.placements) {
    if (placement.role === 'actor-marker') continue;
    const dx = doc.spawn.x - placement.point.x, dz = doc.spawn.z - placement.point.z;
    const authored = placement.authored;
    const rect = authored?.detail
      ? { minX: authored.detail.bounds[0], maxX: authored.detail.bounds[1], minZ: authored.detail.bounds[2], maxZ: authored.detail.bounds[3] }
      : authored?.facade
        ? { minX: -authored.facade.width / 2, maxX: authored.facade.width / 2, minZ: -authored.facade.depth / 2, maxZ: authored.facade.depth / 2 }
        : null;
    if (rect || authored?.collisionBoxes) {
      const c = Math.cos(placement.yaw), s = Math.sin(placement.yaw);
      const lx = (dx * c - dz * s) / placement.scale, lz = (dx * s + dz * c) / placement.scale;
      const inside = rect
        ? lx >= rect.minX - .55 && lx <= rect.maxX + .55 && lz >= rect.minZ - .55 && lz <= rect.maxZ + .55
        : authored!.collisionBoxes!.some(b => lx >= b.min[0] - .55 && lx <= b.max[0] + .55
          && lz >= b.min[2] - .55 && lz <= b.max[2] + .55);
      if (inside) return { status: 'invalid', reason: 'Start point is inside a placed object — move it in the City editor' };
      continue;
    }
    // No catalog footprint here: only a nearby placement can obstruct.
    if (Math.hypot(dx, dz) < 40) unchecked = true;
  }
  if (unchecked)
    return { status: 'unknown', reason: 'Start point not checked yet — select to validate' };
  return { status: 'ready' };
}
export function heightAtVertex(doc: CityDocument, vx: number, vz: number): number {
  const cells = cityCells(doc);
  const cx = Math.min(vx, cells - 1), cz = Math.min(vz, cells - 1);
  if (vx < 0 || vz < 0 || vx > cells || vz > cells) return doc.settings.waterLevel;
  const tile = tileAt(doc, Math.floor(cx / CITY_TILE_CELLS), Math.floor(cz / CITY_TILE_CELLS));
  if (!tile) return doc.settings.waterLevel + .25;
  const lx = vx - tile.tx * CITY_TILE_CELLS, lz = vz - tile.tz * CITY_TILE_CELLS;
  return tile.heights[lz * (CITY_TILE_CELLS + 1) + lx]!;
}

/** One undoable edit. Inverses are computed from the pre-edit document. */
export type CityOp =
  | { kind: 'tile'; tile: CityTile | null; tx: number; tz: number }
  | { kind: 'roadNode'; value: RoadNode | null; id: string }
  | { kind: 'roadEdge'; value: RoadEdge | null; id: string }
  | { kind: 'zone'; value: Zone | null; id: string }
  | { kind: 'parcel'; value: Parcel | null; id: string }
  | { kind: 'placement'; value: Placement | null; id: string }
  | { kind: 'roadFurniture'; value: string[] | null }
  | { kind: 'spawn'; value: Point | null }
  | { kind: 'meta'; name: string; settings: CityDocument['settings'] };

function upsert<T extends { id: string }>(list: T[], value: T | null, id: string) {
  const at = list.findIndex(item => item.id === id);
  if (value === null) { if (at >= 0) list.splice(at, 1); }
  else if (at >= 0) list[at] = structuredClone(value);
  else list.push(structuredClone(value));
}
function inverseOf(doc: CityDocument, op: CityOp): CityOp {
  switch (op.kind) {
    case 'tile': {
      const old = tileAt(doc, op.tx, op.tz);
      return { kind: 'tile', tx: op.tx, tz: op.tz, tile: old ? structuredClone(old) : null };
    }
    case 'roadNode': return { ...op, value: structuredClone(doc.roadNodes.find(n => n.id === op.id) ?? null) };
    case 'roadEdge': return { ...op, value: structuredClone(doc.roadEdges.find(n => n.id === op.id) ?? null) };
    case 'zone': return { ...op, value: structuredClone(doc.zones.find(n => n.id === op.id) ?? null) };
    case 'parcel': return { ...op, value: structuredClone(doc.parcels.find(n => n.id === op.id) ?? null) };
    case 'placement': return { ...op, value: structuredClone(doc.placements.find(n => n.id === op.id) ?? null) };
    case 'roadFurniture': return {kind:'roadFurniture',value:doc.roadFurnitureSuppressions?[...doc.roadFurnitureSuppressions]:null};
    case 'spawn': return { kind: 'spawn', value: doc.spawn ? { ...doc.spawn } : null };
    case 'meta': return { kind: 'meta', name: doc.name, settings: { ...doc.settings } };
  }
}
function applyOp(doc: CityDocument, op: CityOp) {
  switch (op.kind) {
    case 'tile': {
      const at = doc.tiles.findIndex(t => t.tx === op.tx && t.tz === op.tz);
      if (op.tile === null) { if (at >= 0) doc.tiles.splice(at, 1); }
      else if (at >= 0) doc.tiles[at] = structuredClone(op.tile);
      else doc.tiles.push(structuredClone(op.tile));
      break;
    }
    case 'roadNode': upsert(doc.roadNodes, op.value, op.id); break;
    case 'roadEdge': upsert(doc.roadEdges, op.value, op.id); break;
    case 'zone': upsert(doc.zones, op.value, op.id); break;
    case 'parcel': upsert(doc.parcels, op.value, op.id); break;
    case 'placement': upsert(doc.placements, op.value, op.id); break;
    case 'roadFurniture': if(op.value===null)delete doc.roadFurnitureSuppressions;else doc.roadFurnitureSuppressions=[...op.value];break;
    case 'spawn': doc.spawn = op.value ? { ...op.value } : null; break;
    case 'meta': doc.name = op.name; doc.settings = { ...op.settings }; break;
  }
}
/** Tiles a transaction touches, for dirty-chunk invalidation. */
export function transactionTiles(doc: CityDocument, ops: readonly CityOp[]): string[] {
  const keys = new Set<string>();
  const addPoint = (p: Point) => {
    const half = doc.extent / 2;
    const cx = Math.floor((p.x + half) / doc.cellSize), cz = Math.floor((p.z + half) / doc.cellSize);
    keys.add(tileKey(Math.floor(cx / CITY_TILE_CELLS), Math.floor(cz / CITY_TILE_CELLS)));
  };
  for (const op of ops) {
    if (op.kind === 'tile') keys.add(tileKey(op.tx, op.tz));
    else if (op.kind === 'roadEdge' && op.value) {
      const points=edgePath(op.value),span=CITY_TILE_CELLS*doc.cellSize,half=doc.extent/2,profile=roadProfile(op.value.profile),pad=profile?roadHalf(profile)+1:12;
      for(let i=1;i<points.length;i++){
        const a=points[i-1]!,b=points[i]!;
        for(let z=Math.max(0,Math.floor((Math.min(a.z,b.z)+half-pad)/span));z<=Math.min(cityTilesPerSide(doc)-1,Math.floor((Math.max(a.z,b.z)+half+pad)/span));z++)
          for(let x=Math.max(0,Math.floor((Math.min(a.x,b.x)+half-pad)/span));x<=Math.min(cityTilesPerSide(doc)-1,Math.floor((Math.max(a.x,b.x)+half+pad)/span));x++)keys.add(tileKey(x,z));
      }
    }
    else if ((op.kind === 'zone' || op.kind === 'parcel') && op.value) {
      const ps=op.value.points,span=CITY_TILE_CELLS*doc.cellSize,half=doc.extent/2;
      for(let z=Math.max(0,Math.floor((Math.min(...ps.map(p=>p.z))+half)/span));z<=Math.min(cityTilesPerSide(doc)-1,Math.floor((Math.max(...ps.map(p=>p.z))+half)/span));z++)
        for(let x=Math.max(0,Math.floor((Math.min(...ps.map(p=>p.x))+half)/span));x<=Math.min(cityTilesPerSide(doc)-1,Math.floor((Math.max(...ps.map(p=>p.x))+half)/span));x++)keys.add(tileKey(x,z));
    }
    else if (op.kind === 'placement' && op.value) addPoint(op.value.point);
    else if (op.kind === 'roadNode' && op.value) addPoint(op.value.point);
  }
  return [...keys];
}

/**
 * Bounded undo/redo over transaction deltas. A brush stroke over a 2 km
 * map stores only the tiles/entities it changed, never a document clone.
 */
export function createCityHistory(maxTransactions = 64, maxBytes = 8 * 1024 * 1024) {
  type Entry = { undo: CityOp[]; redo: CityOp[]; bytes: number };
  const undoStack: Entry[] = [], redoStack: Entry[] = [];
  const trim = () => {
    let bytes = undoStack.reduce((sum, e) => sum + e.bytes, 0);
    while (undoStack.length > maxTransactions || bytes > maxBytes) {
      const dropped = undoStack.shift();
      if (!dropped) break;
      bytes -= dropped.bytes;
    }
  };
  return {
    /** Apply ops as one transaction; returns dirty tile keys. */
    commit(doc: CityDocument, ops: readonly CityOp[]): string[] {
      const inverse = ops.map(op => inverseOf(doc, op)).reverse();
      const dirty = transactionTiles(doc, [...ops,...inverse]);
      for (const op of ops) applyOp(doc, op);
      doc.revision++;
      const entry = {
        undo: inverse, redo: structuredClone(ops) as CityOp[],
        bytes: JSON.stringify(ops).length + JSON.stringify(inverse).length,
      };
      undoStack.push(entry); redoStack.length = 0; trim();
      return dirty;
    },
    undo(doc: CityDocument): string[] | null {
      const entry = undoStack.pop();
      if (!entry) return null;
      const dirty = transactionTiles(doc, [...entry.undo,...entry.redo]);
      for (const op of entry.undo) applyOp(doc, op);
      doc.revision++; redoStack.push(entry);
      return dirty;
    },
    redo(doc: CityDocument): string[] | null {
      const entry = redoStack.pop();
      if (!entry) return null;
      const dirty = transactionTiles(doc, [...entry.undo,...entry.redo]);
      for (const op of entry.redo) applyOp(doc, op);
      doc.revision++; undoStack.push(entry); trim();
      return dirty;
    },
    canUndo: () => undoStack.length > 0,
    canRedo: () => redoStack.length > 0,
    retainedBytes: () => undoStack.reduce((s, e) => s + e.bytes, 0) +
      redoStack.reduce((s, e) => s + e.bytes, 0),
  };
}
export type CityHistory = ReturnType<typeof createCityHistory>;
