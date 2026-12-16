import type { Point } from '../world/island.ts';
import type { ResidentPose } from '../pedestrians/index.ts';
import type { MainScene } from '../rendering/index.ts';

export type RetailZone = 'exterior' | 'interior';
export type RetailActivity = 'approach' | 'browse' | 'order' | 'carry' | 'sit' | 'leave' | 'staff';
export type RetailLeg = Readonly<{
  zone: RetailZone; from: Point; to: Point; seconds: number; activity: RetailActivity; yaw?: number;
}>;
export type RetailSite = Readonly<{
  id: string; name: string; anchor: Point;
  staff: { zone: RetailZone; point: Point; yaw: number };
  routes: readonly (readonly RetailLeg[])[];
}>;
type RetailActor = Readonly<{
  id: string; activity: RetailActivity; pose: ResidentPose;
}>;

export const place = (x: number, z: number): Point => ({ x, z });
export const walk = (zone: RetailZone, activity: RetailActivity, points: readonly Point[]): RetailLeg[] =>
  points.slice(1).map((to, i) => {
    const from = points[i]!;
    return { zone, from, to, seconds: Math.hypot(to.x - from.x, to.z - from.z) / 1.35, activity };
  });
export const hold = (zone: RetailZone, activity: RetailActivity, point: Point, seconds: number, yaw: number): RetailLeg =>
  ({ zone, from: point, to: point, activity, seconds, yaw });

/** Same shopper ID on either side of the door. The two worlds never share scene handles. */
export function sampleRetail(site: RetailSite, seconds: number, zone: RetailZone, onBreak = false): RetailActor[] {
  const result: RetailActor[] = [];
  if (site.staff.zone === zone) result.push({ id: site.id + ':staff', activity: 'staff',
    pose: { ...site.staff.point, yaw: site.staff.yaw, seconds, motion: 'idle', shopPose: 'serve' } });
  if (onBreak) return result;
  // Each plan returns to its starting point. Alternating plans make one café visit
  // a table visit and the next a takeaway, without adding another simultaneous rig.
  const durations = routeDurations(site);
  const period = durations.reduce((sum, seconds) => sum + seconds, 0);
  let local = (seconds % period + period) % period;
  let plan = 0;
  while (plan < durations.length - 1 && local >= durations[plan]!) local -= durations[plan++]!;
  for (const leg of site.routes[plan]!) {
    if (local >= leg.seconds) { local -= leg.seconds; continue; }
    if (leg.zone === zone) {
      const dx = leg.to.x - leg.from.x, dz = leg.to.z - leg.from.z, moving = dx !== 0 || dz !== 0;
      const t = local / leg.seconds;
      result.push({ id: site.id + ':customer', activity: leg.activity,
        pose: { x: leg.from.x + dx * t, z: leg.from.z + dz * t, seconds,
          yaw: leg.yaw ?? Math.atan2(dx, dz), motion: moving && leg.activity !== 'sit' ? 'walk' : 'idle',
          ...(leg.activity === 'carry' || leg.activity === 'sit' ? { retailDrink: true } : {}),
          ...(leg.activity === 'sit' ? { shopPose: 'sit' as const } : leg.activity === 'order' ? { shopPose: 'order' as const } : {}) } });
    }
    break;
  }
  return result;
}

const cachedDurations = new WeakMap<RetailSite, readonly number[]>();
function routeDurations(site: RetailSite): readonly number[] {
  let durations = cachedDurations.get(site);
  if (!durations) {
    durations = site.routes.map(route => route.reduce((sum, leg) => sum + leg.seconds, 0));
    cachedDurations.set(site, durations);
  }
  return durations;
}

export function createRetailClock() {
  const times = new Map<string, { seconds: number; remaining: number; waited: number; resting: boolean; route: number }>();
  return {
    seconds: (id: string) => times.get(id)?.seconds ?? 0,
    onBreak: (id: string) => times.get(id)?.resting ?? false,
    // Apply phase-dependent admission only at a completed visit. A phase
    // change never cuts short a customer already inside or on the way.
    advanceVisit(site: RetailSite, dt: number, gap: number) {
      const durations = routeDurations(site);
      let visit = times.get(site.id);
      if (!visit) {
        visit = { seconds: 0, remaining: durations[0]!, waited: 0, resting: gap > 0, route: 0 };
        times.set(site.id, visit);
      }
      if (visit.resting) {
        const wait = Math.min(dt, Math.max(0, gap - visit.waited));
        visit.waited += wait;
        dt -= wait;
        if (visit.waited < gap) return;
        visit.resting = false;
      }
      if (dt + 1e-8 < visit.remaining) {
        visit.seconds += dt;
        visit.remaining -= dt;
      } else {
        visit.route = (visit.route + 1) % durations.length;
        // Rebase at the exact boundary so sampling never shows the old
        // route's last walking pose on the first frame of the next visit.
        const start = durations.slice(0, visit.route).reduce((a,b) => a+b, 0);
        const overflow = Math.max(0, dt - visit.remaining);
        visit.seconds = start + (gap > 0 ? 0 : overflow);
        visit.remaining = durations[visit.route]! - (gap > 0 ? 0 : overflow);
        visit.waited = gap > 0 ? overflow : 0;
        visit.resting = gap > 0;
      }
    },
  };
}

export function createRetailCast(scene: Pick<MainScene, 'addResident'>) {
  const actors = new Map<string, ReturnType<MainScene['addResident']>>();
  let present: readonly RetailActor[] = [];
  return {
    update(next: readonly RetailActor[]) {
      for (const [id, actor] of actors) if (!next.some(p => p.id === id)) { actor.dispose(); actors.delete(id); }
      for (const { id, pose, activity } of next) {
        let actor = actors.get(id);
        if (!actor) { actor = scene.addResident(id, activity === 'staff' ? 'retail' : undefined); actors.set(id, actor); }
        actor.move(pose);
      }
      present = next;
    },
    snapshot: () => present,
    dispose() {
      for (const actor of actors.values()) actor.dispose();
      actors.clear();
      present = [];
    },
  };
}
