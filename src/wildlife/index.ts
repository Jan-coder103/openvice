import { sampleIsland } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';

// F092: the crocodile patrols inland of the oceanfront promenade band.
export const WILDLIFE = [
  { id: 'shore-crab', model: 'shore-crab-6889f5', a: 283.5, b: 291, setback: 5.2, scale: 3.2,
    clip: 'Walk Sideways', speed: .85, pause: 1.65, radius: .55 },
  { id: 'crocodile', model: 'crocodile-base', a: 262, b: 269, setback: 20, scale: 1.08,
    clip: 'Walk', speed: .62, pause: 2.4, radius: 2.1 },
] as const;
export type WildlifeSite = typeof WILDLIFE[number];
export type WildlifePose = Point & { readonly yaw: number; readonly moving: boolean; readonly seconds: number };
export interface WildlifeVisual {
  move(pose: WildlifePose): void;
  dispose(): void;
}
export const WILDLIFE_START = { x: 286, z: sampleIsland(286).ocean - 8.5 };
export const WILDLIFE_CAP = WILDLIFE.length;
const SPAWN_RADIUS = 50;
const EVICT_RADIUS = 70;
const coast = (x: number, setback: number): Point => ({ x, z: sampleIsland(x).ocean - setback });
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);
const inView = (p: Point, v: Bounds, r: number) => p.x >= v.min.x-r && p.x <= v.max.x+r
  && p.z >= v.min.z-r && p.z <= v.max.z+r;
const smooth = (t: number) => t*t*(3-2*t);
const mix = (a: number,b: number,t: number) => a+(b-a)*t;

/** A fixed authored strip above the waterline, with a pause and turn at each endpoint. */
export function sampleWildlife(site: WildlifeSite, seconds: number): WildlifePose {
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
  return { ...point,yaw,moving:leg<travel,seconds };
}

/** No bodies, pathfinding or interaction: two nearby, tile-gated decorative actors at most. */
export function createWildlife(attach: (site: WildlifeSite)=>WildlifeVisual) {
  type Actor = { site: WildlifeSite; visual: WildlifeVisual; pose: WildlifePose; previous: WildlifePose; pathSeconds: number };
  const actors = new Map<WildlifeSite['id'],Actor>();
  let released = 0;
  const catalog = WILDLIFE.map(site => ({site,home:sampleWildlife(site,0)}));
  function release(actor: Actor) {
    actors.delete(actor.site.id);
    actor.visual.dispose();
    released++;
  }
  return {
    update(player: Point,view: Bounds,ready: (p: Point,radius: number)=>boolean) {
      for (const {site,home} of catalog) {
        const actor = actors.get(site.id);
        if (actor) {
          if ([home,actor.pose,actor.previous].every(p=>distance(player,p)>EVICT_RADIUS && !inView(p,view,10))) release(actor);
        } else if (distance(player,home)<SPAWN_RADIUS && ready(home,site.radius)) {
          const visual = attach(site);
          visual.move(home);
          actors.set(site.id,{site,visual,pose:home,previous:home,pathSeconds:0});
        }
      }
    },
    step(dt: number,ready: (p: Point,radius: number)=>boolean) {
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
        visual.move({...a,x:mix(b.x,a.x,alpha),z:mix(b.z,a.z,alpha),yaw:b.yaw+turn*alpha,seconds:mix(b.seconds,a.seconds,alpha)});
      }
    },
    snapshot: () => ({cap:WILDLIFE_CAP,released,live:[...actors.values()].map(({site,pose})=>({id:site.id,...pose}))}),
    dispose() { for (const actor of actors.values()) release(actor); },
  };
}
