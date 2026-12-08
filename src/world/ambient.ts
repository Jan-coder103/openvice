import { DISTRICT_BUILDINGS, isVegetationFootprintClear, sampleIsland, surfaceAt } from './island.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import type { Planting } from './vegetation.ts';

const models = ['bottle-ca0f79', 'coffee-cup-90be67'] as const;
const radius = .11;
const enterDistance = 16;
const keepDistance = 19;
export const MAX_AMBIENT_DETAILS = 8;
const footprint = (x: number, z: number): Bounds => ({
  min: { x: x - radius, z: z - radius }, max: { x: x + radius, z: z + radius },
});
const overlaps = (a: Bounds, b: Bounds) =>
  a.min.x < b.max.x && a.max.x > b.min.x && a.min.z < b.max.z && a.max.z > b.min.z;

function seeded(key: string) {
  let bits = 2166136261;
  for (let i = 0; i < key.length; i++) bits = Math.imul(bits ^ key.charCodeAt(i), 16777619);
  return () => {
    bits ^= bits << 13;
    bits ^= bits >>> 17;
    bits ^= bits << 5;
    return (bits >>> 0) / 4294967296;
  };
}

/** Sparse stable addresses near developed ground, marinas and beaches. Never creates colliders. */
export function createAmbientSites(seed: string, existing: readonly Pick<SceneryPlacement, 'bounds'>[],
  vegetation: (bounds: Bounds) => readonly Planting[]): readonly SceneryPlacement[] {
  const sites: SceneryPlacement[] = [];
  function add(name: string, x: number, z: number, ground: 'grass' | 'concrete' | 'sand', model?: number): boolean {
    const bounds = footprint(x, z);
    const { min, max } = bounds;
    if (![min.x, max.x].every(a => [min.z, max.z].every(b => surfaceAt({ x: a, z: b }) === ground))) return false;
    if (ground === 'grass' && !isVegetationFootprintClear(bounds)) return false;
    const nearby = vegetation({ min: { x: x - 5, z: z - 5 }, max: { x: x + 5, z: z + 5 } });
    if (existing.some(p => overlaps(p.bounds, bounds)) || sites.some(p => overlaps(p.bounds, bounds))
      || nearby.some(p => overlaps(p.clearance, bounds))) return false;
    const random = seeded(`${seed}:ambient:${name}`);
    const scale = .8 + .3 * random();
    sites.push({
      id: `ambient:${name}`, model: models[model ?? Math.floor(random() * models.length)]!,
      position: [x, ground === 'concrete' ? .038 : ground === 'sand' ? .015 : .013, z],
      scale: [scale, scale, scale], yaw: random() * Math.PI * 2, bounds, optional: true,
    });
    return true;
  }
  for (const [i, x] of [298, 304, 308, 317.8, 320.5, 324, 329].entries()) {
    add(`quay-${i}`, x, sampleIsland(x).bay + .55, 'concrete', i % 2);
  }
  for (const [i, x] of [274, 281, 294, 302].entries()) {
    add(`beach-${i}`, x, sampleIsland(x).ocean - 4.7, 'sand', i % 2);
  }
  for (const plot of DISTRICT_BUILDINGS) {
    const edge = plot.side === 1 ? plot.bounds.min.z : plot.bounds.max.z;
    const random = seeded(`${seed}:ambient-position:${plot.id}`);
    const side = random() < .5 ? -1 : 1;
    const offset = plot.kind === 'house' ? 1.25 : 2.25;
    for (const sign of [side, -side]) {
      const x = plot.center.x + sign * (offset + random() * .65);
      const z = edge - plot.side * (.75 + random() * .65);
      if (add(plot.id, x, z, 'grass')) break;
    }
  }
  return sites;
}

/** Speed-gated admission, distance hysteresis and bounded, camera-relevant residency. */
export function createAmbientSelector(sites: readonly SceneryPlacement[]) {
  let previous: readonly SceneryPlacement[] = [];
  let movingFast = false;
  return (position: Point, view: Bounds, speed: number, enabled: boolean): readonly SceneryPlacement[] => {
    if (!enabled) { previous = []; movingFast = false; return previous; }
    movingFast = speed >= (movingFast ? 5 : 7);
    const retained = new Set(previous.map(p => p.id));
    const next = sites.flatMap(site => {
      if (!overlaps(site.bounds, view)) return [];
      const active = retained.has(site.id);
      if (movingFast && !active) return [];
      const d = (site.position[0] - position.x) ** 2 + (site.position[2] - position.z) ** 2;
      return d <= (active ? keepDistance : enterDistance) ** 2 ? [{ site, d }] : [];
    }).sort((a, b) => a.d - b.d || a.site.id.localeCompare(b.site.id))
      .slice(0, MAX_AMBIENT_DETAILS).map(({ site }) => site);
    previous = next;
    return next;
  };
}
