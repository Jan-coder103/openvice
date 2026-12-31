import { canonicalCatalogIds } from './catalog-canonical.ts';
import modelBounds from './catalog-model-bounds.json' with { type: 'json' };
import prefabBounds from './catalog-prefab-bounds.json' with { type: 'json' };
import type { AssetRegistry } from './index.ts';

export type CatalogPoint = readonly [x: number, y: number, z: number];
export interface CatalogBox {
  readonly min: CatalogPoint;
  readonly max: CatalogPoint;
}

export type CatalogSurface = 'land' | 'water' | 'runway' | 'helipad';
export type CatalogCollision = { readonly kind: 'authored-boxes'; readonly boxes: readonly CatalogBox[] }
  | { readonly kind: 'source-mesh' }
  | { readonly kind: 'engine-profile'; readonly profile: string }
  | { readonly kind: 'none' };

export type CatalogGround = 'grass' | 'dirt' | 'sand' | 'asphalt' | 'concrete';

export interface PlacementProfile {
  readonly role: CatalogRole;
  readonly surfaces: readonly CatalogSurface[];
  readonly maxSlopeDegrees: number;
  readonly support: 'ground' | 'waterline';
  readonly groundMaterials: readonly CatalogGround[];
  readonly collision: CatalogCollision;
}
export type CatalogRole = 'static' | 'actor-marker' | 'vehicle-spawn';
type CatalogSource =
  | { readonly kind: 'model'; readonly modelId: string }
  | { readonly kind: 'procedural'; readonly recipe: keyof typeof prefabBounds };

export interface CatalogEntry {
  readonly id: string;
  readonly label: string;
  readonly category: string;
  readonly searchTerms: readonly string[];
  readonly source: CatalogSource;
  /** Render the registered source on demand using the editor's existing loader/material ownership. */
  readonly thumbnail: { readonly kind: 'source-preview'; readonly source: CatalogSource };
  readonly origin: CatalogPoint;
  /** Native metre scale; default yaw is zero, frontYaw records oriented recipes. */
  readonly scale: 1;
  readonly frontYaw: number | null;
  readonly dimensions: CatalogPoint;
  readonly footprint: { readonly minX: number; readonly maxX: number; readonly minZ: number; readonly maxZ: number };
  readonly surfaces: readonly CatalogSurface[];
  readonly roles: readonly CatalogRole[];
  readonly collision: CatalogCollision;
  readonly placementProfiles: readonly PlacementProfile[];
  readonly interior: string | null;
  readonly zoning: { readonly kind: 'residential' | 'commercial' | 'industrial' | 'office'; readonly density: 'low' | 'medium' | 'high' } | null;
  readonly lod: 'source';
  readonly parameters: {
    readonly kind: 'facade';
    readonly width: number;
    readonly depth: number;
    readonly styleCount: number;
  } | null;
  readonly access: readonly CatalogPoint[];
  readonly animationClips: readonly string[];
  readonly materialSlots: readonly string[];
}

const vehicleProfiles: ReadonlyMap<string, { readonly id: string; readonly surface: CatalogSurface }> = new Map([
  ['family-minivan-924de0', { id: 'minivan', surface: 'land' }],
  ['suburban-pickup-truck-d15ea2', { id: 'pickup', surface: 'land' }],
  ['boxy-delivery-van-a3ceae', { id: 'delivery-van', surface: 'land' }],
  ['codex-sport-motorbike', { id: 'sport-bike', surface: 'land' }],
  ['ambulance-van-29919a', { id: 'ambulance', surface: 'land' }],
  ['small-fishing-boat-4ac0e3', { id: 'fishing-boat', surface: 'water' }],
  ['codex-jet-ski', { id: 'jet-ski', surface: 'water' }],
  ['helicopter-9d1986', { id: 'helicopter', surface: 'helipad' }],
  ['single-engine-light-aircraft-24478f', { id: 'light-plane', surface: 'runway' }],
]);

const positiveBuildingFronts = new Set([
  'single-storey-ranch-house-3880ea', 'one-storey-shop-row-83c958', 'colonial-house-d6f8fd',
  'split-level-house-40fe1a', 'modern-cube-house-453bc4', 'shopfront-house-43d94d', 'corner-shop-5aec8c',
]);

function zoningFor(id: string, category: string, height: number): CatalogEntry['zoning'] {
  if (category !== 'buildings' || id === 'procedural-courthouse' || id === 'procedural-police-hq') return null;
  const assigned=/^zoning-(residential|commercial|industrial|office)-(low|medium|high)-/.exec(id);
  if(assigned)return Object.freeze({kind:assigned[1] as NonNullable<CatalogEntry['zoning']>['kind'],density:assigned[2] as NonNullable<CatalogEntry['zoning']>['density']});
  const density = height > 22 ? 'high' : height > 9 ? 'medium' : 'low';
  if (/house|motel-(main-wing|room-run)/.test(id) && !/gatehouse|warehouse|lighthouse/.test(id))
    return Object.freeze({ kind: 'residential', density });
  if (/shop|supermarket|diner|records|mall|fuel-station|motel-reception/.test(id))
    return Object.freeze({ kind: 'commercial', density });
  if (/warehouse|hangar|factory|tank-farm|storage-shed/.test(id))
    return Object.freeze({ kind: 'industrial', density });
  if (/office|skyline/.test(id)) return Object.freeze({ kind: 'office', density });
  return null;
}

function modelCollision(category: string): CatalogCollision {
  // Mesh collision preserves the gaps in a canopy, pier, shelter or building shell.
  if (category === 'buildings' || category.startsWith('vehicles/')
    || category === 'props/street' || category === 'props/marina') return { kind: 'source-mesh' };
  return { kind: 'none' };
}

function placementProfile(role: CatalogRole, surfaces: readonly CatalogSurface[], collision: CatalogCollision,
  category: string): PlacementProfile {
  const waterline = surfaces.length === 1 && surfaces[0] === 'water';
  const groundMaterials: CatalogGround[] = waterline ? [] : surfaces[0] === 'runway' || surfaces[0] === 'helipad'
    ? ['concrete', 'asphalt'] : category === 'props/beach' ? ['sand', 'concrete']
    : category === 'vegetation' ? ['grass', 'dirt', 'sand'] : ['grass', 'dirt', 'sand', 'asphalt', 'concrete'];
  return Object.freeze({
    groundMaterials: Object.freeze(groundMaterials),
    role, surfaces: Object.freeze(surfaces), collision: Object.freeze(collision),
    support: waterline ? 'waterline' : 'ground',
    maxSlopeDegrees: role === 'vehicle-spawn' ? 3 : category === 'vegetation' ? 25
      : category === 'buildings' || surfaces.includes('water') ? 0 : 10,
  });
}

function point(values: readonly number[]): CatalogPoint {
  if (values.length !== 3 || !values.every(Number.isFinite)) throw new Error('Invalid catalog point.');
  return Object.freeze([values[0]!, values[1]!, values[2]!] as const);
}

function box(values: { min: readonly number[]; max: readonly number[] }): CatalogBox {
  const min = point(values.min), max = point(values.max);
  if (min.some((value, axis) => value > max[axis]!)) throw new Error('Inverted catalog bounds.');
  return Object.freeze({ min, max });
}

function createEntry(id: string, category: string, source: CatalogSource, bounds: CatalogBox,
  placement: Pick<CatalogEntry, 'origin' | 'frontYaw' | 'placementProfiles' | 'interior' | 'parameters' | 'access' | 'materialSlots' | 'animationClips'>): CatalogEntry {
  const { min, max } = bounds;
  const { origin, placementProfiles } = placement;
  const surfaces = [...new Set(placementProfiles.flatMap(profile => profile.surfaces))];
  const label = id.replace(/-[0-9a-f]{6}$/, '').replace(/^(codex|procedural)-/, '')
    .split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  return Object.freeze({
    id, label, category, source: Object.freeze(source),
    searchTerms: Object.freeze([id, label.toLowerCase(), ...category.split('/')]),
    thumbnail: Object.freeze({ kind: 'source-preview', source }),
    scale: 1,
    dimensions: point(max.map((value, axis) => value - min[axis]!)),
    footprint: Object.freeze({ minX: min[0] - origin[0], maxX: max[0] - origin[0], minZ: min[2] - origin[2], maxZ: max[2] - origin[2] }),
    lod: 'source', zoning: zoningFor(id, category, max[1] - min[1]),
    ...placement,
    parameters: placement.parameters && Object.freeze(placement.parameters),
    surfaces: Object.freeze(surfaces),
    roles: Object.freeze([...new Set(placementProfiles.map(profile => profile.role))]),
    collision: placementProfiles[0]!.collision,
    placementProfiles: Object.freeze(placementProfiles),
    access: Object.freeze(placement.access),
    materialSlots: Object.freeze(placement.materialSlots),
    animationClips: Object.freeze(placement.animationClips),
  });
}

/** F132: query metadata without loading, placing, or allocating model resources. */
export type EditorCatalog = ReturnType<typeof createEditorCatalog>;
export function createEditorCatalog(registry: AssetRegistry) {
  const geometry: Readonly<Record<string, { min: number[]; max: number[]; sha256: string; materials: string[]; animations: string[] }>> = modelBounds;
  const approvedPrefabs = new Map(registry.models
    .filter(model => Object.hasOwn(prefabBounds, model.id)).map(model => [model.id, model]));
  const entries = registry.models.filter(model => !approvedPrefabs.has(model.id)).map(model => {
    const measured = Object.hasOwn(geometry, model.id) ? geometry[model.id] : undefined;
    if (measured?.sha256 !== model.sha256) throw new Error(`Missing current catalog bounds: ${model.id}.`);
    const bounds = box(measured);
    const spawn = vehicleProfiles.get(model.id);
    const actor = model.category === 'characters' || model.category === 'wildlife';
    const origin = point([(bounds.min[0] + bounds.max[0]) / 2, bounds.min[1], (bounds.min[2] + bounds.max[2]) / 2]);
    const frontYaw = model.id.startsWith('codex-') && (spawn || model.category === 'buildings')
      ? Math.PI : model.id.startsWith('zoning-')||positiveBuildingFronts.has(model.id) || spawn ? 0 : null;
    const profiles = [placementProfile('static', ['land'], modelCollision(model.category), model.category)];
    if (model.category === 'vehicles/water') {
      profiles.push(placementProfile('static', ['water'], modelCollision(model.category), model.category));
    }
    if (spawn) profiles.push(placementProfile('vehicle-spawn', [spawn.surface],
      { kind: 'engine-profile', profile: spawn.id }, model.category));
    if (actor) profiles.push(placementProfile('actor-marker', ['land'], { kind: 'none' }, model.category));
    const access = model.category === 'buildings' && frontYaw !== null
      ? [point([origin[0], origin[1], frontYaw === 0 ? bounds.max[2] + .6 : bounds.min[2] - .6])] : [];
    return createEntry(model.id, model.category, { kind: 'model', modelId: model.id }, bounds, {
      origin, frontYaw, placementProfiles: profiles, interior: null, parameters: null,
      access, materialSlots: [...measured.materials], animationClips: [...measured.animations],
    });
  });
  const recipes = Object.keys(prefabBounds) as (keyof typeof prefabBounds)[];
  for (const recipe of recipes) {
    const metadata = prefabBounds[recipe];
    const approved = approvedPrefabs.get(recipe);
    if (canonicalCatalogIds.has(recipe) && !approved) throw new Error(`Missing canonical catalog GLB: ${recipe}`);
    if (approved && (approved.sha256 !== metadata.sha256 || approved.category !== metadata.category))
      throw new Error(`Approved prefab does not match catalog metadata: ${recipe}.`);
    const source: CatalogSource = approved ? { kind: 'model', modelId: approved.id } : { kind: 'procedural', recipe };
    const boxes = Object.freeze(metadata.collision.map(box));
    const collision: CatalogCollision = boxes.length ? { kind: 'authored-boxes', boxes }
      : metadata.collisionMode === 'mesh' ? { kind: 'source-mesh' } : { kind: 'none' };
    entries.push(createEntry(recipe, metadata.category, source, box(metadata), {
      origin: point(metadata.origin), frontYaw: metadata.frontYaw, interior: metadata.interior,
      parameters: metadata.parameters?.kind === 'facade' ? { ...metadata.parameters, kind: 'facade' } : null,
      placementProfiles: [placementProfile('static', [metadata.surface === 'water' ? 'water' : 'land'],
        collision, metadata.category)],
      access: metadata.access.map(point), materialSlots: [...metadata.slots], animationClips: [],
    }));
  }
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  if (byId.size !== entries.length) throw new Error('Duplicate editor catalog ID.');
  return Object.freeze({
    entries: Object.freeze(entries),
    get(id: string): CatalogEntry | undefined { return byId.get(id); },
    search(query: string, category?: string): readonly CatalogEntry[] {
      const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
      return entries.filter(entry => (category === undefined || entry.category === category)
        && words.every(word => entry.searchTerms.some(term => term.includes(word))));
    },
  });
}
