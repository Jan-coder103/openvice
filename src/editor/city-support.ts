import type { EditorCatalog } from '../assets/catalog.ts';
import type { Point } from '../world/island.ts';
import type { CityDocument, Placement } from './city.ts';
import { createCityGroundSampler } from './city-view-data.ts';
import { joinedRoadView, roadRoute } from './city-road-network.ts';

type Route = NonNullable<ReturnType<typeof roadRoute>>;
import { roadHalf } from './city-road-profiles.ts';
import { footprintCorners, objectEntry, objectSourceScale } from './city-objects.ts';

/**
 * F147 immutable spatial support/solid index over one city document.
 * Route segments and placement footprints are bucketed into grid cells
 * once at construction; a query only projects the segments whose
 * corridor can reach the point, never the whole road graph per actor.
 * Answers are exact: per-route projection ties keep the earliest
 * segment (the whole-graph `project` order), bridge decks keep their
 * ramp formula with precomputed abutments, and ground answers come
 * from the shared `createCityGroundSampler` triangle interpolation.
 */

export type CitySupportKind = 'ground' | 'road' | 'bridge';
export type CitySupportHit = {
  readonly y: number;
  readonly kind: CitySupportKind;
  /** Terrain surface, road material, or lot-dressing finish on ground. */
  readonly surface: string;
};

export type CityLotPatchHit = { readonly surface: string; readonly lift: number };

type Segment = {
  route: number; index: number;
  ax: number; az: number; dx: number; dz: number; len: number; travel: number;
};
type RouteEntry = {
  route: Route; half: number; startY: number; endY: number;
};

const ROUTE_CELL = 32;
const SOLID_CELL = 16;

export function createCitySupportIndex(doc: CityDocument, options: {
  /** Lot-dressing finish over terrain (F143 patches), if planned. */
  lotPatchAt?: (point: Point) => CityLotPatchHit | null;
} = {}) {
  const groundAt = createCityGroundSampler(doc);
  const joined = joinedRoadView(doc);
  const routes: RouteEntry[] = [];
  const cells = new Map<string, Segment[]>();
  let segmentCount = 0;
  for (const edge of joined.roadEdges) {
    const route = roadRoute(edge);
    if (!route) continue;
    const half = roadHalf(route.profile);
    const routeIndex = routes.length;
    routes.push({
      route, half,
      startY: groundAt(route.points[0]!).y + .075,
      endY: groundAt(route.points.at(-1)!).y + .075,
    });
    let travel = 0;
    for (let i = 0; i < route.points.length - 1; i++) {
      const a = route.points[i]!, b = route.points[i + 1]!;
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz);
      if (len < 1e-8) continue;
      const segment: Segment = { route: routeIndex, index: i, ax: a.x, az: a.z, dx, dz, len, travel };
      travel += len;
      segmentCount++;
      const minX = Math.min(a.x, b.x) - half, maxX = Math.max(a.x, b.x) + half;
      const minZ = Math.min(a.z, b.z) - half, maxZ = Math.max(a.z, b.z) + half;
      for (let gz = Math.floor(minZ / ROUTE_CELL); gz <= Math.floor(maxZ / ROUTE_CELL); gz++)
        for (let gx = Math.floor(minX / ROUTE_CELL); gx <= Math.floor(maxX / ROUTE_CELL); gx++) {
          const key = gx + ':' + gz;
          const list = cells.get(key) ?? [];
          list.push(segment);
          cells.set(key, list);
        }
    }
  }
  let lastCandidates = 0;

  const deckY = (entry: RouteEntry, s: number, groundY: number): number => {
    const { route } = entry;
    if (!route.profile.bridge) return groundY + .075;
    return Math.min(route.edge.deckHeight!,
      entry.startY + Math.max(0, s) * .20,
      entry.endY + Math.max(0, route.total - s) * .20);
  };

  /** All support levels at a point, highest first, near-duplicates merged. */
  function supports(point: Point): CitySupportHit[] {
    const ground = groundAt(point);
    const found: CitySupportHit[] = ground.surface === 'water'
      ? [] : [{ y: ground.y, kind: 'ground', surface: ground.surface }];
    const key = Math.floor(point.x / ROUTE_CELL) + ':' + Math.floor(point.z / ROUTE_CELL);
    const candidates = cells.get(key) ?? [];
    lastCandidates = candidates.length;
    // Best segment per route, earliest segment winning exact ties.
    const best = new Map<number, { d: number; s: number; index: number }>();
    for (const segment of candidates) {
      const t = Math.max(0, Math.min(1,
        ((point.x - segment.ax) * segment.dx + (point.z - segment.az) * segment.dz)
        / (segment.len * segment.len)));
      const qx = segment.ax + segment.dx * t, qz = segment.az + segment.dz * t;
      const d = Math.hypot(qx - point.x, qz - point.z);
      const current = best.get(segment.route);
      if (!current || d < current.d || (d === current.d && segment.index < current.index))
        best.set(segment.route, { d, s: segment.travel + t * segment.len, index: segment.index });
    }
    // Route order is the document order, as in the whole-graph scan.
    for (const [routeIndex, hit] of [...best.entries()].sort((a, b) => a[0] - b[0])) {
      const entry = routes[routeIndex]!;
      if (hit.d > entry.half) continue;
      found.push({
        y: deckY(entry, hit.s, ground.y),
        kind: entry.route.profile.bridge ? 'bridge' : 'road',
        surface: entry.route.profile.material,
      });
    }
    found.sort((a, b) => b.y - a.y);
    return found.filter((support, index) =>
      index === 0 || Math.abs(support.y - found[index - 1]!.y) > .01);
  }

  /**
   * The support an actor at `preferredY` stands on (foot/wheel height),
   * or the highest support without a preference. Lot dressing recolours
   * ground support only; a road/deck above it keeps its own finish.
   * Null over open water with no deck.
   */
  function surfaceAt(point: Point, preferredY?: number): CitySupportHit | null {
    const candidates = supports(point);
    if (!candidates.length) return null;
    let chosen = candidates[0]!;
    if (preferredY !== undefined && Number.isFinite(preferredY)) {
      for (const candidate of candidates)
        if (Math.abs(candidate.y - preferredY) < Math.abs(chosen.y - preferredY))
          chosen = candidate;
    }
    if (chosen.kind === 'ground' && options.lotPatchAt) {
      const patch = options.lotPatchAt(point);
      if (patch) return { y: chosen.y + patch.lift, kind: 'ground', surface: patch.surface };
    }
    return chosen;
  }

  return {
    groundAt,
    supports,
    surfaceAt,
    /** Lot-dressing finish over ground, for layer-stack consumers. */
    lotPatchAt: options.lotPatchAt ?? null,
    supportY(point: Point, preferredY?: number): number | null {
      return surfaceAt(point, preferredY)?.y ?? null;
    },
    stats: () => ({
      routes: routes.length, segments: segmentCount,
      cells: cells.size, lastCandidates,
    }),
  };
}
export type CitySupportIndex = ReturnType<typeof createCitySupportIndex>;

/** One placement footprint with its vertical span, for occupancy and
 * building-occlusion queries. `blocks` mirrors the play collider rule:
 * visual-only art never blocks, unknown assets block conservatively. */
export type CitySolid = {
  readonly placement: Placement;
  readonly corners: Point[];
  readonly bottom: number;
  readonly top: number;
  readonly blocks: boolean;
  /** Catalog building or authored facade: occlusion-bubble material. */
  readonly building: boolean;
  readonly category: string | null;
  readonly modelId: string | null;
};

export function createCitySolidIndex(doc: CityDocument, catalog: EditorCatalog,
    kindOf: (placement: Placement) => string,
    groundAt: (point: Point) => { surface: string; y: number } =
      createCityGroundSampler(doc)) {
  const grid = new Map<string, CitySolid[]>();
  const solids: CitySolid[] = [];
  for (const placement of doc.placements) {
    if (placement.role === 'actor-marker') continue;
    const entry = objectEntry(catalog, placement.assetId);
    const kind = kindOf(placement);
    const vegetation = entry?.category === 'vegetation' && kind !== 'solid';
    const corners = vegetation
      ? footprintCorners(catalog, { ...placement, scale: placement.scale * .12 })
      : footprintCorners(catalog, placement);
    const ground = groundAt(placement.point);
    const scale = objectSourceScale(placement.assetId);
    const axis = placement.authored?.axisScale ?? [1, 1, 1];
    const bottom = placement.authored?.baseY
      ?? ground.y + (placement.role === 'road-fixture' ? .195 : .025);
    const top = placement.authored?.facade ? bottom + 12
      : entry ? bottom + Math.max(.4, entry.dimensions[1] * scale[1]! * axis[1]! * placement.scale)
      : bottom + 2;
    const solid: CitySolid = {
      placement, corners, bottom, top,
      blocks: !!placement.authored?.detail || !!placement.authored?.collisionBoxes
        || !!placement.authored?.facade || kind === 'solid' || kind === 'drivable'
        || vegetation || !entry,
      building: entry?.category === 'buildings' || !!placement.authored?.facade,
      category: entry?.category ?? null,
      modelId: entry?.source.kind === 'model' ? entry.source.modelId : placement.assetId,
    };
    solids.push(solid);
    if (!solid.blocks && !solid.building) continue;
    const expand = 1;
    const minX = Math.min(...corners.map(c => c.x)) - expand;
    const maxX = Math.max(...corners.map(c => c.x)) + expand;
    const minZ = Math.min(...corners.map(c => c.z)) - expand;
    const maxZ = Math.max(...corners.map(c => c.z)) + expand;
    for (let gz = Math.floor(minZ / SOLID_CELL); gz <= Math.floor(maxZ / SOLID_CELL); gz++)
      for (let gx = Math.floor(minX / SOLID_CELL); gx <= Math.floor(maxX / SOLID_CELL); gx++) {
        const key = gx + ':' + gz;
        const list = grid.get(key) ?? [];
        list.push(solid);
        grid.set(key, list);
      }
  }
  return {
    solids,
    /** Solids whose expanded footprint intersects the point's cell. */
    near(point: Point): CitySolid[] {
      return grid.get(Math.floor(point.x / SOLID_CELL) + ':'
        + Math.floor(point.z / SOLID_CELL)) ?? [];
    },
    stats: () => ({ solids: solids.length, cells: grid.size }),
  };
}
export type CitySolidIndex = ReturnType<typeof createCitySolidIndex>;
