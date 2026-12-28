import type { CatalogEntry, CatalogRole, EditorCatalog } from '../assets/catalog.ts';
import { CITY_LIMITS, mintId } from './city.ts';
import type { CityDocument, CityOp, Placement } from './city.ts';
import { cityGround } from './city-view-data.ts';
import { carriageHalf, distance, edgePath, project, roadHalf, roadProfile, roadSupported } from './city-road-profiles.ts';
import { suppressRoadFurniture } from './city-road-network.ts';
import type { Point } from '../world/island.ts';

/**
 * F137 object placement: engine-free planning over the F132 catalog.
 * Every catalog entry is placeable; the editor UI and stage only render
 * these plans. Manual placements are explicit data (origin 'manual') and
 * are therefore protected from later zoning generation (F138); generated
 * road furniture is overridden by suppression plus a manual copy, never by
 * editing the generated identity in place.
 */
export const LEGACY_OBJECT_ASSETS = {
  'legacy:house': { modelId: 'single-storey-ranch-house-3880ea', scale: [.67, .82, .78] as const, label: 'Ranch house' },
  'legacy:minivan': { modelId: 'family-minivan-924de0', scale: [.84, .84, .84] as const, label: 'Minivan' },
  'legacy:pickup': { modelId: 'suburban-pickup-truck-d15ea2', scale: [.84, .84, .84] as const, label: 'Pickup' },
} as const;
export type ObjectRole = CatalogRole;
export type ObjectCandidate = {
  assetId: string; point: Point; yaw: number; scale: number; role: string; authored?: NonNullable<Placement['authored']>;
};
export type PlacementCheck = { ok: boolean; errors: string[]; warnings: string[] };
export type ObjectPlan = {
  ops: CityOp[]; error: string | null; warnings: string[];
  placement: Placement | null; nextId: number; placed: number; skipped: number;
};

const plan = (doc: CityDocument, partial: Partial<ObjectPlan> = {}): ObjectPlan => ({
  ops: [], error: null, warnings: [], placement: null, nextId: doc.nextId, placed: 0, skipped: 0, ...partial,
});

export function objectEntry(catalog: EditorCatalog, assetId: string): CatalogEntry | undefined {
  const legacy = LEGACY_OBJECT_ASSETS[assetId as keyof typeof LEGACY_OBJECT_ASSETS];
  return catalog.get(legacy?.modelId ?? assetId);
}
export function objectLabel(catalog: EditorCatalog, assetId: string): string {
  return LEGACY_OBJECT_ASSETS[assetId as keyof typeof LEGACY_OBJECT_ASSETS]?.label
    ?? catalog.get(assetId)?.label ?? assetId;
}
/** Axis scale factors of the rendered source (legacy aliases are fitted). */
export function objectSourceScale(assetId: string): readonly [number, number, number] {
  return LEGACY_OBJECT_ASSETS[assetId as keyof typeof LEGACY_OBJECT_ASSETS]?.scale ?? [1, 1, 1];
}
export function objectCategories(catalog: EditorCatalog): string[] {
  return [...new Set(catalog.entries.map(entry => entry.category))].sort();
}
export function searchObjects(catalog: EditorCatalog, query: string, category?: string,
  role?: ObjectRole): CatalogEntry[] {
  return catalog.search(query, category).filter(entry => !role || entry.roles.includes(role));
}
/** Supported uniform scale variants; buildings/vehicles/actors stay native. */
export function scaleVariants(entry: CatalogEntry | undefined): number[] {
  if (!entry) return [1];
  return entry.category === 'vegetation' || entry.category.startsWith('props/')
    ? [.5, .75, 1, 1.25, 1.5, 2] : [1];
}
export const snapObjectPoint = (point: Point, grid: boolean): Point =>
  grid ? { x: Math.round(point.x), z: Math.round(point.z) } : { ...point };
export const snapObjectYaw = (yaw: number, angle: boolean): number => {
  const wrapped = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return angle ? Math.round(wrapped / (Math.PI / 12)) * (Math.PI / 12) : wrapped;
};

/** Rotated footprint corners in world space. */
export function footprintCorners(catalog: EditorCatalog, candidate: ObjectCandidate): Point[] {
  const entry = objectEntry(catalog, candidate.assetId);
  const facade=candidate.authored?.facade, detail=candidate.authored?.detail;
  const f = detail?{minX:detail.bounds[0],maxX:detail.bounds[1],minZ:detail.bounds[2],maxZ:detail.bounds[3]}:facade?{minX:-facade.width/2,maxX:facade.width/2,minZ:-facade.depth/2,maxZ:facade.depth/2}:entry?.footprint ?? { minX: -.5, maxX: .5, minZ: -.5, maxZ: .5 };
  const [sx, , sz] = candidate.authored?.axisScale ?? objectSourceScale(candidate.assetId);
  const c = Math.cos(candidate.yaw), s = Math.sin(candidate.yaw);
  return [[f.minX, f.minZ], [f.maxX, f.minZ], [f.maxX, f.maxZ], [f.minX, f.maxZ]].map(([x, z]) => {
    const lx = x! * sx * candidate.scale, lz = z! * sz * candidate.scale;
    return { x: candidate.point.x + lx * c + lz * s, z: candidate.point.z - lx * s + lz * c };
  });
}
function axes(corners: Point[]): Point[] {
  return [0, 1].map(i => {
    const a = corners[i]!, b = corners[i + 1]!;
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1;
    return { x: -dz / len, z: dx / len };
  });
}
/** Oriented-rectangle overlap (separating axes), with a small clearance. */
export function footprintsOverlap(a: Point[], b: Point[], clearance = .05): boolean {
  for (const axis of [...axes(a), ...axes(b)]) {
    const projectAll = (corners: Point[]) => corners.map(p => p.x * axis.x + p.z * axis.z);
    const pa = projectAll(a), pb = projectAll(b);
    if (Math.max(...pa) < Math.min(...pb) + clearance || Math.max(...pb) < Math.min(...pa) + clearance)
      return false;
  }
  return true;
}
function overlapExempt(a: CatalogEntry | undefined, b: CatalogEntry | undefined): boolean {
  if (!a || !b) return false;
  const soft = (e: CatalogEntry) => e.category === 'vegetation' || e.category === 'props/garden'
    || e.category === 'characters' || e.category === 'wildlife';
  if (soft(a) && soft(b)) return true;
  // Interior/small props are meant to furnish a building shell.
  const furnishing = (e: CatalogEntry) => e.category === 'props/interior' || e.category === 'props/small';
  return (furnishing(a) && b.category === 'buildings') || (furnishing(b) && a.category === 'buildings');
}

export function validatePlacement(doc: CityDocument, catalog: EditorCatalog,
  candidate: ObjectCandidate, ignoreId?: string, groundAt:(p:Point)=>ReturnType<typeof cityGround>=(p)=>cityGround(doc,p)): PlacementCheck {
  const errors: string[] = [], warnings: string[] = [];
  const entry = objectEntry(catalog, candidate.assetId);
  if (!entry) return { ok: false, errors: ['Unknown catalog asset.'], warnings };
  const role = candidate.role as ObjectRole;
  const profile = entry.placementProfiles.find(p => p.role === role);
  if (!profile) errors.push(entry.label + ' does not support the ' + candidate.role + ' role.');
  if (!candidate.authored && !scaleVariants(entry).includes(candidate.scale)
    && !(candidate.assetId.startsWith('legacy:') && candidate.scale === 1))
    errors.push('Unsupported scale variant for ' + entry.label + '.');
  const corners = footprintCorners(catalog, candidate);
  const half = doc.extent / 2;
  if (corners.some(p => Math.abs(p.x) > half || Math.abs(p.z) > half))
    errors.push('Object footprint leaves the map.');
  const samples = [candidate.point, ...corners,
    ...corners.map((p, i) => ({ x: (p.x + corners[(i + 1) % 4]!.x) / 2, z: (p.z + corners[(i + 1) % 4]!.z) / 2 }))];
  const roads = doc.roadEdges.filter(roadSupported).map(edge => ({
    profile: roadProfile(edge.profile)!, points: edgePath(edge),
  })).filter(road => !road.profile.bridge);
  const roadDistance = (p: Point) => roads.reduce((best, road) =>
    Math.min(best, project(road.points, p)?.d ?? Infinity), Infinity);
  if (profile) {
    const grounds = samples.map(groundAt);
    if (profile.support === 'waterline') {
      if (groundAt(candidate.point).surface !== 'water')
        errors.push(entry.label + ' must float on water.');
      else if (grounds.some(g => g.surface !== 'water' && g.y > doc.settings.waterLevel + .6))
        errors.push('Hull would ground on the shore.');
    } else {
      if (grounds.some(g => g.surface === 'water' || g.y <= doc.settings.waterLevel))
        errors.push('Object needs dry support under its whole footprint.');
      const materials = new Set(grounds.map(g => g.surface));
      // A road ribbon paints asphalt/concrete over the terrain material.
      if (samples.some(p => roads.some(road =>
        (project(road.points, p)?.d ?? Infinity) <= roadHalf(road.profile))))
        materials.add('asphalt'), materials.add('concrete');
      const allowed = profile.groundMaterials as readonly string[];
      if ([...materials].some(m => m !== 'water' && !allowed.includes(m)))
        warnings.push('Ground material is unusual for ' + entry.label + ' (' + [...materials].join(', ') + ').');
      const heights = grounds.map(g => g.y);
      const range = Math.max(...heights) - Math.min(...heights);
      const diag = Math.hypot(entry.dimensions[0], entry.dimensions[2]) * candidate.scale;
      const allowance = Math.tan(profile.maxSlopeDegrees * Math.PI / 180) * Math.max(1, diag)
        + (entry.category === 'buildings' ? .45 : .3);
      if (range > allowance) errors.push('Ground is too steep or uneven; the object would float or sink.');
    }
  }
  // Roads: carriageway stays clear except for vehicles/actors using it;
  // buildings and vegetation also keep the sidewalk clear.
  const mayUseRoad = entry.category.startsWith('vehicles/') || role === 'actor-marker';
  if (!mayUseRoad && profile?.support !== 'waterline') {
    for (const road of roads) {
      const limit = entry.category === 'buildings' || entry.category === 'vegetation'
        ? roadHalf(road.profile) : carriageHalf(road.profile);
      if (samples.some(p => (project(road.points, p)?.d ?? Infinity) < limit - .05)) {
        errors.push(entry.category === 'buildings' || entry.category === 'vegetation'
          ? 'Footprint overlaps the road or sidewalk.' : 'Footprint blocks the carriageway.');
        break;
      }
    }
  }
  if (doc.spawn && footprintsOverlap(corners,
    [{ x: doc.spawn.x - .6, z: doc.spawn.z - .6 }, { x: doc.spawn.x + .6, z: doc.spawn.z - .6 },
     { x: doc.spawn.x + .6, z: doc.spawn.z + .6 }, { x: doc.spawn.x - .6, z: doc.spawn.z + .6 }], 0))
    errors.push('Object would block the start point.');
  for (const other of doc.placements) {
    if (other.id === ignoreId) continue;
    const otherEntry = objectEntry(catalog, other.assetId);
    if (overlapExempt(entry, otherEntry)) continue;
    if (footprintsOverlap(corners, footprintCorners(catalog, other))) {
      errors.push('Overlaps ' + objectLabel(catalog, other.assetId) + '.');
      break;
    }
  }
  if ((entry.category === 'buildings' || role === 'vehicle-spawn') && profile?.support !== 'waterline') {
    const access = entry.access.length ? entry.access.map(([x, , z]) => {
      const c = Math.cos(candidate.yaw), s = Math.sin(candidate.yaw);
      const lx = (x - entry.origin[0]) * candidate.scale, lz = (z - entry.origin[2]) * candidate.scale;
      return { x: candidate.point.x + lx * c + lz * s, z: candidate.point.z - lx * s + lz * c };
    }) : [candidate.point];
    if (!roads.length || Math.min(...access.map(roadDistance)) > 35)
      warnings.push('No road access within 35 m of the entrance.');
  }
  return { ok: errors.length === 0, errors, warnings };
}

function allocateId(doc: CityDocument, taken: Set<string>, nextId: { value: number }): string {
  const scratch = { ...doc, nextId: nextId.value };
  let id = mintId(scratch, 'place');
  while (taken.has(id)) id = mintId(scratch, 'place');
  nextId.value = scratch.nextId;
  taken.add(id);
  return id;
}
const takenIds = (doc: CityDocument) => new Set([
  ...doc.roadNodes, ...doc.roadEdges, ...doc.zones, ...doc.parcels, ...doc.placements,
].map(item => item.id));

export function planPlaceObject(doc: CityDocument, catalog: EditorCatalog,
  candidate: ObjectCandidate): ObjectPlan {
  if (doc.placements.length >= CITY_LIMITS.placements)
    return plan(doc, { error: 'Placement limit reached.' });
  const check = validatePlacement(doc, catalog, candidate);
  if (!check.ok) return plan(doc, { error: check.errors[0]!, warnings: check.warnings });
  const nextId = { value: doc.nextId };
  const id = allocateId(doc, takenIds(doc), nextId);
  const placement: Placement = {
    ...(candidate.authored?{authored:structuredClone(candidate.authored)}:{}),
    id, assetId: candidate.assetId, point: { ...candidate.point }, yaw: candidate.yaw,
    scale: candidate.scale, origin: 'manual', parcelId: null, role: candidate.role,
  };
  return plan(doc, {
    ops: [{ kind: 'placement', id, value: placement }], warnings: check.warnings,
    placement, nextId: nextId.value, placed: 1,
  });
}

const isRoadFixture = (p: Placement) => p.origin === 'generated' && p.role === 'road-fixture';
/** Manual buildings (and any manual object) are never zoning-generated over. */
export const protectedFromZoning = (p: Placement) => p.origin === 'manual';

function planTransform(doc: CityDocument, catalog: EditorCatalog, id: string,
  change: Partial<ObjectCandidate>): ObjectPlan {
  const current = doc.placements.find(p => p.id === id);
  if (!current) return plan(doc, { error: 'Select an object first.' });
  if(current.authored?.detail)return plan(doc,{error:'Authored site detail is a fixed group. Demolish or undo the group as a whole.'});
  if (current.parcelId || (current.origin !== 'manual' && !isRoadFixture(current)))
    return plan(doc, { error: 'Generated or parcel-bound objects are protected. Use Zones to convert to manual or erase the parcel.' });
  const candidate: ObjectCandidate = {
    ...(current.authored?{authored:{...current.authored,baseY:change.point?cityGround(doc,change.point).y:current.authored.baseY}}:{}),
    assetId: current.assetId, point: change.point ?? current.point,
    yaw: change.yaw ?? current.yaw, scale: change.scale ?? current.scale,
    role: change.role ?? (isRoadFixture(current) ? 'static' : current.role),
  };
  const check = validatePlacement(doc, catalog, candidate, id);
  if (!check.ok) return plan(doc, { error: check.errors[0]!, warnings: check.warnings });
  if (isRoadFixture(current)) {
    // Override: suppress the generated identity and keep a manual copy, so
    // road regeneration can neither resurrect nor duplicate it.
    const placed = planPlaceObject(
      { ...doc, placements: doc.placements.filter(p => p.id !== id) }, catalog, candidate);
    if (placed.error) return placed;
    return { ...placed, ops: [...suppressRoadFurniture(doc, current), ...placed.ops] };
  }
  const placement: Placement = { ...current, ...candidate, point: { ...candidate.point } };
  return plan(doc, {
    ops: [{ kind: 'placement', id, value: placement }], warnings: check.warnings, placement, placed: 1,
  });
}
export const planMoveObject = (doc: CityDocument, catalog: EditorCatalog, id: string, point: Point) =>
  planTransform(doc, catalog, id, { point });
export const planRotateObject = (doc: CityDocument, catalog: EditorCatalog, id: string, delta: number) => {
  const current = doc.placements.find(p => p.id === id);
  return current ? planTransform(doc, catalog, id, { yaw: snapObjectYaw(current.yaw + delta, false) })
    : plan(doc, { error: 'Select an object first.' });
};
export const planScaleObject = (doc: CityDocument, catalog: EditorCatalog, id: string, scale: number) =>
  planTransform(doc, catalog, id, { scale });
export function planDuplicateObject(doc: CityDocument, catalog: EditorCatalog, id: string): ObjectPlan {
  const current = doc.placements.find(p => p.id === id);
  if (!current) return plan(doc, { error: 'Select an object first.' });
  if(current.authored?.detail)return plan(doc,{error:'Authored site detail cannot be duplicated.'});
  const entry = objectEntry(catalog, current.assetId);
  const step = Math.max(2, (current.authored?.facade?.width ?? (entry?.dimensions[0] ?? 2)*(current.authored?.axisScale[0]??1)) * current.scale + 1);
  for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
    const result = planPlaceObject(doc, catalog, {
      ...(current.authored?{authored:{...current.authored,baseY:cityGround(doc,{x:current.point.x+dx,z:current.point.z+dz}).y}}:{}),
      assetId: current.assetId, point: { x: current.point.x + dx, z: current.point.z + dz },
      yaw: current.yaw, scale: current.scale,
      role: isRoadFixture(current) ? 'static' : current.role,
    });
    if (!result.error) return result;
  }
  return plan(doc, { error: 'No clear space beside the object for a duplicate.' });
}
export function planDeleteObject(doc: CityDocument, id: string): ObjectPlan {
  const current = doc.placements.find(p => p.id === id);
  if (!current) return plan(doc, { error: 'Select an object first.' });
  if (isRoadFixture(current))
    return plan(doc, { ops: suppressRoadFurniture(doc, current), placed: 1 });
  if (current.parcelId || current.origin !== 'manual')
    return plan(doc, { error: 'Generated or parcel-bound objects are protected. Use Zones to convert to manual or erase the parcel.' });
  return plan(doc, { ops: [{ kind: 'placement', id, value: null }], placed: 1 });
}

/** Deterministic PRNG for seeded brushes: same seed, same scatter. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hashSeed = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
};

function planBatch(doc: CityDocument, catalog: EditorCatalog,
  candidates: ObjectCandidate[]): ObjectPlan {
  const working: CityDocument = { ...doc, placements: [...doc.placements] };
  const nextId = { value: doc.nextId }, taken = takenIds(doc);
  const ops: CityOp[] = [], warnings = new Set<string>();
  let placed = 0, skipped = 0, last: Placement | null = null;
  for (const candidate of candidates) {
    if (working.placements.length >= CITY_LIMITS.placements) { skipped++; continue; }
    const check = validatePlacement(working, catalog, candidate);
    check.warnings.forEach(w => warnings.add(w));
    if (!check.ok) { skipped++; continue; }
    const id = allocateId(doc, taken, nextId);
    last = {
      id, assetId: candidate.assetId, point: { ...candidate.point }, yaw: candidate.yaw,
      scale: candidate.scale, origin: 'manual', parcelId: null, role: candidate.role,
    };
    working.placements.push(last);
    ops.push({ kind: 'placement', id, value: last });
    placed++;
  }
  return plan(doc, {
    ops, warnings: [...warnings], placement: last, nextId: nextId.value, placed, skipped,
    error: placed ? null : 'Nothing could be placed there (support, road or overlap).',
  });
}

/** Line brush: evenly spaced copies from a to b, one undo transaction. */
export function planLineObjects(doc: CityDocument, catalog: EditorCatalog,
  base: Omit<ObjectCandidate, 'point'>, a: Point, b: Point, spacing?: number): ObjectPlan {
  const entry = objectEntry(catalog, base.assetId);
  const step = spacing ?? Math.max(1.5, Math.max(entry?.dimensions[0] ?? 2, entry?.dimensions[2] ?? 2) * base.scale * .9);
  const length = distance(a, b);
  const count = Math.min(256, Math.max(1, Math.floor(length / step) + 1));
  const random = seededRandom(hashSeed(doc.seed + ':' + base.assetId + ':' + a.x + ',' + a.z + ':' + b.x + ',' + b.z));
  const vegetation = entry?.category === 'vegetation';
  const candidates = Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : i / (count - 1);
    return {
      ...base,
      point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t },
      yaw: vegetation ? random() * Math.PI * 2 : base.yaw,
      scale: vegetation ? scaleVariants(entry)[2 + Math.floor(random() * 3)]! : base.scale,
    };
  });
  return planBatch(doc, catalog, candidates);
}

/** Area/seeded vegetation brush: deterministic scatter inside a radius. */
export function planAreaObjects(doc: CityDocument, catalog: EditorCatalog,
  base: Omit<ObjectCandidate, 'point'>, center: Point, radius: number, seed?: number): ObjectPlan {
  const entry = objectEntry(catalog, base.assetId);
  const spacing = Math.max(5, Math.max(entry?.dimensions[0] ?? 3, entry?.dimensions[2] ?? 3) * .8);
  const target = Math.min(96, Math.max(1, Math.round(Math.PI * radius * radius / (spacing * spacing))));
  const random = seededRandom(seed ?? hashSeed(
    doc.seed + ':' + base.assetId + ':' + Math.round(center.x) + ',' + Math.round(center.z) + ':' + radius));
  const variants = scaleVariants(entry);
  const candidates: ObjectCandidate[] = [];
  for (let attempt = 0; attempt < target * 6 && candidates.length < target; attempt++) {
    const angle = random() * Math.PI * 2, r = radius * Math.sqrt(random());
    candidates.push({
      ...base,
      point: { x: center.x + Math.cos(angle) * r, z: center.z + Math.sin(angle) * r },
      yaw: random() * Math.PI * 2,
      scale: variants.length > 1 ? variants[1 + Math.floor(random() * (variants.length - 1))]! : base.scale,
    });
  }
  return planBatch(doc, catalog, candidates);
}
