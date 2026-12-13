import type { Bounds, Point } from '../world/island.ts';
import type { BreakdownSite } from '../world/breakdown-sites.ts';

const EDGE_BUFFER = 7; // Includes a tall model above the projected ground view.
const MIN_DISTANCE = 18, MAX_DISTANCE = 76;
const MIN_AGE = 20, UNSEEN_LIMIT = 42, EVICT_DISTANCE = 86;
const WARM_TIMEOUT = 7;

export type OffscreenSite = Pick<BreakdownSite, 'id' | 'position' | 'bounds'>;

export function breakdownInView(site: OffscreenSite, view: Bounds): boolean {
  const box = site.bounds;
  return box.min.x <= view.max.x + EDGE_BUFFER && box.max.x >= view.min.x - EDGE_BUFFER
    && box.min.z <= view.max.z + EDGE_BUFFER && box.max.z >= view.min.z - EDGE_BUFFER;
}

export const breakdownHazardsOn = (age: number): boolean => Math.floor(Math.max(0, age) * 2.5) % 2 === 0;
type Instance = { showHazards?(on: boolean): void; animate?(age: number): void; dispose(): void };
type Ports<T> = { ready(site: T): boolean; mount(site: T): Instance | null };

export function createOffscreenEvent<T extends OffscreenSite>(sites: readonly T[], ports: Ports<T>,
  { random = Math.random, firstDelay }: { random?: () => number; firstDelay?: number } = {}) {
  let next = firstDelay ?? 15 + random() * 18;
  let pending: { site: T; until: number } | undefined;
  let active: { site: T; since: number; seen: boolean; art: Instance } | undefined;
  let spawned = 0, released = 0, lit = false, disposed = false;
  function release() {
    if (!active) return;
    const { art } = active;
    active = undefined;
    lit = false;
    released++;
    art.dispose();
  }
  return {
    /** One low-priority tile hint for the existing streaming budget. */
    interest: () => active?.site ?? pending?.site,
    update(seconds: number, player: Point, view: Bounds, allowSpawn = true) {
      if (disposed) return;
      const distance = (site: T) => Math.hypot(site.position.x - player.x, site.position.z - player.z);
      if (active) {
        const { site, since, art } = active;
        const age = seconds - since, inView = breakdownInView(site, view);
        active.seen ||= inView;
        if (!inView && (distance(site) > EVICT_DISTANCE || !ports.ready(site)
          || (age >= MIN_AGE && active.seen) || age >= UNSEEN_LIMIT)) {
          release();
          next = seconds + 36 + random() * 25;
        } else {
          const on = breakdownHazardsOn(age);
          if (art.showHazards && on !== lit) { lit = on; art.showHazards(lit); }
          if (inView) art.animate?.(age);
        }
        return;
      }
      const eligible = (site: T) => {
        const d = distance(site);
        return allowSpawn && d >= MIN_DISTANCE && d <= MAX_DISTANCE && !breakdownInView(site, view);
      };
      if (pending) {
        const { site, until } = pending;
        // A camera move while the chunk loads invalidates the appointment.
        if (!eligible(site) || seconds >= until) { pending = undefined; next = seconds + 2; return; }
        if (!ports.ready(site)) return;
        pending = undefined;
        const art = ports.mount(site);
        if (!art) { next = seconds + 2; return; }
        active = { site, art, since: seconds, seen: false };
        spawned++;
        lit = Boolean(art.showHazards);
        art.showHazards?.(true);
        return;
      }
      if (!allowSpawn || seconds < next) return;
      const available = sites.filter(eligible);
      if (!available.length) { next = seconds + 1; return; }
      const chosen = available[Math.min(available.length - 1, Math.floor(random() * available.length))]!;
      pending = { site: chosen, until: seconds + WARM_TIMEOUT };
    },
    snapshot: () => ({ active: active?.site ?? null, pending: pending?.site.id ?? null, seen: active?.seen ?? false,
      hazardsOn: lit, spawned, released }),
    dispose() {
      if (disposed) return;
      disposed = true;
      pending = undefined;
      release();
    },
  };
}

export const createRoadsideBreakdown = createOffscreenEvent<BreakdownSite>;
