import { CONSTRUCTION } from '../world/construction.ts';
import { sampleIsland } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';

export type WildlifePoint = Point & { readonly y?: number };
type CoastSite = {
  readonly id: string; readonly model: string; readonly clip: string;
  readonly scale: number; readonly speed: number; readonly pause: number; readonly radius: number;
  readonly a: number; readonly b: number; readonly setback: number;
  /** Daytime duty (F111): absent at night and while it rains. */
  readonly daylight?: true;
};
type PathSite = {
  readonly id: string; readonly model: string; readonly clip: string;
  readonly scale: number; readonly speed: number; readonly pause: number; readonly radius: number;
  readonly path: readonly WildlifePoint[];
  /** Rare visitors: present only `active` seconds of every `period`. */
  readonly duty?: { readonly period: number; readonly active: number };
  /** Human marker: play routes it through the shared resident core
   * as a living authored actor, never decorative wildlife. */
  readonly living?: true;
  /** Authored facing for a stand pose (degenerate patrol path). */
  readonly yaw?: number;
};
export type WildlifeSite = CoastSite | PathSite;

// F092: the crocodile patrols inland of the oceanfront promenade band.
// D-138 direct integrations: cats roam freely, rats stay downtown, the
// stingray visits rarely, and the crow flies between street lamps.
export const RAT_MODEL_ID = 'rat-base';
const existingSites: readonly WildlifeSite[] = [
  { id: 'shore-crab', model: 'shore-crab-6889f5', a: 283.5, b: 291, setback: 5.2, scale: 3.2,
    clip: 'Walk Sideways', speed: .85, pause: 1.65, radius: .55 },
  // F111: the lifeguard patrols the waterline in front of the tower
  // post at x 300, clear of the chairs, crab strip and beach pockets.
  { id: 'lifeguard', model: 'lifeguard-321302', a: 293, b: 309, setback: 3.4, scale: 1,
    clip: 'Walk', speed: 1.15, pause: 7, radius: .45, daylight: true },
  // F117: east of the hospital grounds, still inland of the promenade.
  { id: 'crocodile', model: 'crocodile-base', a: 292, b: 299, setback: 20, scale: 1.08,
    clip: 'Walk', speed: .62, pause: 2.4, radius: 2.1 },
  { id: 'cat-arch', model: 'arched-black-cat-407cf6', clip: 'Walk', scale: 1, speed: 1.1,
    pause: 3, radius: .4, path: [{ x: 14, z: -14 }, { x: 26, z: -18 }, { x: 30, z: -6 }, { x: 18, z: 2 }] },
  { id: 'cat-harbor', model: 'cat-option-b-base', clip: 'Walk', scale: 1.1, speed: 1, pause: 3.5,
    radius: .4, path: [{ x: 292, z: -202 }, { x: 300, z: -196 }, { x: 306, z: -202 }, { x: 298, z: -208 }] },
  { id: 'rat-square', model: RAT_MODEL_ID, clip: 'Walk', scale: .32, speed: 1.6, pause: 1.2,
    radius: .35, path: [{ x: 1174, z: -132 }, { x: 1194, z: -132 }, { x: 1194, z: -158 }, { x: 1174, z: -158 }] },
  { id: 'rat-park', model: RAT_MODEL_ID, clip: 'Walk', scale: .32, speed: 1.4, pause: 1.6,
    radius: .35, path: [{ x: 1178, z: -80 }, { x: 1190, z: -80 }, { x: 1190, z: -95 }, { x: 1178, z: -95 }] },
  { id: 'stingray', model: 'stingray-base', clip: 'Swim', scale: 1.2, speed: 1.3, pause: 2,
    radius: 1, duty: { period: 180, active: 35 },
    path: [{ x: 282, z: 38, y: -.35 }, { x: 296, z: 45, y: -.35 }, { x: 310, z: 38, y: -.35 }] },
  { id: 'workshop-mechanic', model: 'forklift-mechanic-base', clip: 'Walk', scale: 1.02,
    speed: .8, pause: 8, radius: .45,
    path: [{ x: 224.8, z: 12.5 }, { x: 229.2, z: 12.5 }, { x: 229.2, z: 10.8 }, { x: 224.8, z: 10.8 }] },
  // F109 farm animals stay inside the fenced pasture and chicken run.
  { id: 'farm-cow-1', model: 'cow-base', clip: 'Walk', scale: 1.15, speed: .55,
    pause: 9, radius: 1.4,
    path: [{ x: 812, z: -286 }, { x: 818, z: -282 }, { x: 819, z: -268 }, { x: 815, z: -263 }] },
  { id: 'farm-cow-2', model: 'cow-base', clip: 'Walk', scale: 1.05, speed: .5,
    pause: 11, radius: 1.4,
    path: [{ x: 819, z: -292 }, { x: 811, z: -284 }, { x: 816, z: -270 }, { x: 820, z: -275 }] },
  { id: 'farm-chicken-1', model: 'chicken-base', clip: 'Walk', scale: .8, speed: .9,
    pause: 2.5, radius: .35,
    path: [{ x: 801, z: -269.5 }, { x: 804, z: -266 }, { x: 804, z: -262 }, { x: 801, z: -261.5 }] },
  { id: 'farm-chicken-2', model: 'chicken-base', clip: 'Walk', scale: .75, speed: 1,
    pause: 3, radius: .35,
    path: [{ x: 804.5, z: -270 }, { x: 800.8, z: -264 }, { x: 803, z: -261.5 }] },
  { id: 'farm-chicken-3', model: 'chicken-base', clip: 'Walk', scale: .85, speed: .85,
    pause: 2, radius: .35,
    path: [{ x: 802, z: -261.8 }, { x: 804.5, z: -268 }, { x: 800.8, z: -270 }] },
  { id: 'crow', model: 'crow-base', clip: 'Fly', scale: 1.1, speed: 7, pause: 7, radius: .5,
    path: [{ x: 293.1, z: -196.2, y: 6.1 }, { x: 284.8, z: -190.7, y: 9.5 }, { x: 276.4, z: -185.2, y: 6.1 }] },
];
export type WildlifePose = Point & { readonly y: number; readonly yaw: number;
  readonly moving: boolean; readonly seconds: number;
  /** Living authored actor knocked down: shared resident reaction
   * pitch/lift, so the authored GLB falls and gets up like a lane
   * resident instead of standing through the hit. */
  readonly reaction?: { readonly stage: 'fall' | 'get-up';
    readonly progress: number } };
export interface WildlifeVisual {
  move(pose: WildlifePose): void;
  dispose(): void;
}
export const WILDLIFE_START = { x: 286, z: sampleIsland(286).ocean - 8.5 };
// F110 reuses the bounded decorative rig pool. New sites are far apart and
// existing actors are never evicted to admit either worksite worker.
export const WILDLIFE_CAP = existingSites.length;
export const WILDLIFE: readonly WildlifeSite[] = [...existingSites, ...CONSTRUCTION.map(site=>({
  id: `construction-worker-${site.id}`, model: site.worker, clip:'Walk', scale:1,
  speed:.86, pause:5, radius:.45, path:site.path,
}))];
const SPAWN_RADIUS = 50;
const EVICT_RADIUS = 70;
const coast = (x: number, setback: number): Point => ({ x, z: sampleIsland(x).ocean - setback });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inView = (p: Point, v: Bounds, r: number) => p.x >= v.min.x-r && p.x <= v.max.x+r
  && p.z >= v.min.z-r && p.z <= v.max.z+r;
const smooth = (t: number) => t*t*(3-2*t);
const mix = (a: number,b: number,t: number) => a+(b-a)*t;

function sampleCoast(site: CoastSite, seconds: number): WildlifePose {
  const a = coast(site.a,site.setback), b = coast(site.b,site.setback);
  const heading = Math.atan2(b.x-a.x,b.z-a.z);
  const travel = distance(a,b)/site.speed, period = 2*(travel+site.pause);
  const t = ((seconds%period)+period)%period;
  const outbound = t < travel+site.pause;
  const leg = outbound ? t : t-(travel+site.pause);
  const progress = Math.min(1,leg/travel);
  const point = coast(mix(outbound ? site.a : site.b, outbound ? site.b : site.a, progress),site.setback);
  const turn = smooth(Math.max(0,Math.min(1,(leg-travel)/site.pause)));
  const yaw = heading + (site.id === 'shore-crab' ? -Math.PI/2 : 0) + (outbound ? 0 : Math.PI) + Math.PI*turn;
  return { ...point,y:.035,yaw,moving:leg<travel,seconds };
}

/** Ping-pong along an authored polyline, pausing (and idling) at both ends. */
function samplePath(site: PathSite, seconds: number): WildlifePose {
  const points = site.path;
  const legs: { from: WildlifePoint; to: WildlifePoint; length: number }[] = [];
  for (let i = 1; i < points.length; i++) {
    const from = points[i-1]!, to = points[i]!;
    legs.push({ from, to, length: Math.hypot(to.x-from.x, to.z-from.z, (to.y ?? 0)-(from.y ?? 0)) });
  }
  const travel = legs.reduce((sum,leg) => sum+leg.length,0)/site.speed;
  const period = 2*(travel+site.pause);
  const t = ((seconds%period)+period)%period;
  const outbound = t < travel+site.pause;
  let legSeconds = outbound ? t : t-(travel+site.pause);
  const ordered = outbound ? legs : [...legs].reverse().map(leg => ({ from: leg.to, to: leg.from, length: leg.length }));
  const end = ordered.at(-1)!.to;
  if (legSeconds >= travel) {
    const last = ordered.at(-1)!;
    return { x: end.x, z: end.z, y: end.y ?? .035,
      yaw: Math.atan2(last.to.x-last.from.x, last.to.z-last.from.z), moving: false, seconds };
  }
  for (const leg of ordered) {
    const duration = leg.length/site.speed;
    if (legSeconds > duration) { legSeconds -= duration; continue; }
    const p = duration === 0 ? 1 : legSeconds/duration;
    return { x: mix(leg.from.x,leg.to.x,p), z: mix(leg.from.z,leg.to.z,p),
      y: mix(leg.from.y ?? .035, leg.to.y ?? .035, p),
      yaw: Math.atan2(leg.to.x-leg.from.x, leg.to.z-leg.from.z), moving: true, seconds };
  }
  return { x: end.x, z: end.z, y: end.y ?? .035, yaw: 0, moving: false, seconds };
}

/** A fixed authored strip or path, with a pause and turn at each endpoint. */
export function sampleWildlife(site: WildlifeSite, seconds: number): WildlifePose {
  const pose = 'path' in site ? samplePath(site,seconds) : sampleCoast(site,seconds);
  if ('path' in site && site.duty) {
    const phase = ((seconds%site.duty.period)+site.duty.period)%site.duty.period;
    if (phase >= site.duty.active) return { ...pose, y: -4, moving: false };
  }
  return pose;
}

/** No bodies, pathfinding or interaction: nearby, tile-gated decorative actors. */
export type WildlifeConditions = Readonly<{ phase?: string; raining?: boolean }>;
export function createWildlife(
  attach: (site: WildlifeSite, mode: 'live' | 'static')=>WildlifeVisual,
  prepare?: (site: WildlifeSite) => Promise<void> | undefined,
  sites: readonly WildlifeSite[] = WILDLIFE,
  cap: number = WILDLIFE_CAP,
  options: { budgetPerSecond?: number } = {}) {
  type Actor = { site: WildlifeSite; visual: WildlifeVisual; pose: WildlifePose; previous: WildlifePose; pathSeconds: number; home: WildlifePose };
  const actors = new Map<WildlifeSite['id'],Actor>();
  // Nearby sites beyond the active cap stay visible as static art
  // (never suddenly missing), promoted when a slot frees.
  const statics = new Map<WildlifeSite['id'],{site:WildlifeSite;visual:WildlifeVisual;pose:WildlifePose}>();
  let released = 0, admittedTotal = 0;
  let activeCap = cap;
  const catalog = sites.map(site => ({site,home:sampleWildlife(site,0)}));
  // Spatial index over site homes: admission scans only nearby cells,
  // however many markers the document contains.
  const cell = 64;
  const index = new Map<string, typeof catalog>();
  for (const entry of catalog) {
    const key = Math.floor(entry.home.x / cell) + ':' + Math.floor(entry.home.z / cell);
    const list = index.get(key) ?? [];
    list.push(entry); index.set(key, list);
  }
  // Admission token bucket over simulated time (burst 2): bounded
  // per frame/second, never multiplied by fixed steps per frame.
  const budgetRate = options.budgetPerSecond ?? Infinity;
  let budgetTokens = budgetRate === Infinity ? Infinity : 2;
  const rats = catalog.filter(({site})=>site.model===RAT_MODEL_ID);
  let ratPreparation: Promise<void> | undefined;
  function prepareNearby(player: Point) {
    if (!ratPreparation && prepare && rats.some(({home})=>distance(player,home)<90)) {
      ratPreparation = prepare(rats[0]!.site);
    }
    return ratPreparation;
  }
  function release(actor: Actor) {
    actors.delete(actor.site.id);
    actor.visual.dispose();
    released++;
  }
  function releaseStatic(id: WildlifeSite['id']) {
    const entry = statics.get(id);
    if (!entry) return;
    statics.delete(id);
    entry.visual.dispose();
    released++;
  }
  return {
    prepareNearby,
    update(player: Point,view: Bounds,ready: (p: Point,radius: number)=>boolean,
      conditions?: WildlifeConditions) {
      void prepareNearby(player);
      for (const actor of [...actors.values()]) {
        const home = actor.home;
        if ('daylight' in actor.site && actor.site.daylight
          && (conditions?.phase === 'night' || conditions?.raining)) {
          release(actor); continue;
        }
        if ([home,actor.pose,actor.previous].every(p=>distance(player,p)>EVICT_RADIUS && !inView(p,view,10)))
          release(actor);
      }
      for (const entry of [...statics.values()]) {
        if (distance(player,entry.pose)>EVICT_RADIUS && !inView(entry.pose,view,10))
          releaseStatic(entry.site.id);
      }
      // A shrunk cap (authored people took the slots) demotes the
      // farthest active actors straight to static art at their
      // current pose: visible continuity, no budget wait, no pop.
      if (actors.size > activeCap) {
        const excess = [...actors.values()]
          .sort((a,b)=>distance(player,b.pose)-distance(player,a.pose));
        for (const actor of excess) {
          if (actors.size <= activeCap) break;
          const {site,pose} = actor;
          release(actor);
          if (!statics.has(site.id)
            && distance(player,pose) < SPAWN_RADIUS + 20) {
            const visual = attach(site,'static');
            visual.move({...pose,moving:false});
            statics.set(site.id,{site,visual,pose});
          }
        }
      }
      // Nearby candidates from the spatial index, nearest first.
      const reach = Math.ceil(SPAWN_RADIUS / cell);
      const cx = Math.floor(player.x / cell), cz = Math.floor(player.z / cell);
      const nearby: typeof catalog = [];
      for (let ix = cx - reach; ix <= cx + reach; ix++)
        for (let iz = cz - reach; iz <= cz + reach; iz++)
          nearby.push(...(index.get(ix + ':' + iz) ?? []));
      nearby.sort((a,b)=>distance(player,a.home)-distance(player,b.home));
      for (const {site,home} of nearby) {
        if (budgetTokens < 1) break;
        if (actors.has(site.id)) continue;
        if ('daylight' in site && site.daylight
          && (conditions?.phase === 'night' || conditions?.raining)) continue;
        if (distance(player,home)>=SPAWN_RADIUS || !ready(home,site.radius)) continue;
        if (actors.size < activeCap) {
          releaseStatic(site.id);
          const visual = attach(site,'live');
          visual.move(home);
          actors.set(site.id,{site,visual,pose:home,previous:home,pathSeconds:0,home});
          budgetTokens -= 1; admittedTotal++;
        } else if (!statics.has(site.id)) {
          const visual = attach(site,'static');
          visual.move(home);
          statics.set(site.id,{site,visual,pose:home});
          budgetTokens -= 1; admittedTotal++;
        }
      }
    },
    step(dt: number,ready: (p: Point,radius: number)=>boolean) {
      if (budgetRate !== Infinity)
        budgetTokens = Math.min(2, budgetTokens + dt * budgetRate);
      for (const actor of actors.values()) {
        const next = sampleWildlife(actor.site, actor.pathSeconds+dt);
        const seconds = actor.pose.seconds+dt;
        actor.previous = actor.pose;
        if (ready(next,actor.site.radius)) {
          actor.pathSeconds += dt;
          actor.pose = {...next,seconds};
        } else actor.pose = {...actor.pose,moving:false,seconds};
      }
    },
    render(alpha: number) {
      for (const { visual, pose:a, previous:b } of actors.values()) {
        const turn = Math.atan2(Math.sin(a.yaw-b.yaw),Math.cos(a.yaw-b.yaw));
        visual.move({...a,x:mix(b.x,a.x,alpha),z:mix(b.z,a.z,alpha),y:mix(b.y,a.y,alpha),yaw:b.yaw+turn*alpha,seconds:mix(b.seconds,a.seconds,alpha)});
      }
    },
    setCap(next: number) { activeCap = Math.max(0, next); },
    snapshot: () => ({cap:activeCap,released,admitted:admittedTotal,staticCount:statics.size,live:[...actors.values()].map(({site,pose})=>({id:site.id,...('living' in site && site.living?{living:true}:{}),...pose}))}),
    dispose() { for (const actor of actors.values()) release(actor); for (const id of [...statics.keys()]) releaseStatic(id); },
  };
}
