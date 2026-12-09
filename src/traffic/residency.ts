import { createLaneGraph } from './lanes.ts';
import { advanceTrafficProgress, createTrafficCandidates, isTrafficDistant, trafficCommand, TRAFFIC_CAP } from './traffic.ts';
import { LAND_CARS } from '../world/parking.ts';
import { surfaceAt } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { PhysicsSimulation, PhysicsBody } from '../physics/index';
import type { MainScene } from '../rendering/index';
import type { PhysicsPose } from '../core/index';
import type { TrafficCandidate } from './traffic';

type Obstacle = Point & { readonly halfWidth: number; readonly halfLength: number };
const FOOTPRINT = 5.5;
const SCALE = .84;
const HEIGHT = .035;
const yawOf = ({rotation}: PhysicsPose) => 2 * Math.atan2(rotation.y,rotation.w);
let lanes: ReturnType<typeof createLaneGraph> | undefined;
let candidates: ReturnType<typeof createTrafficCandidates> | undefined;

/** Session-owned traffic bodies and art; immutable lanes are reused across restarts. */
export function createLocalTraffic(
  physics: Pick<PhysicsSimulation, 'createDrivingBody' | 'removeBody' | 'getPose' | 'getDrivingVelocity' | 'setDrivingVelocity'>,
  scene: Pick<MainScene, 'addVehicle' | 'moveVehicle'>,
) {
  candidates ??= createTrafficCandidates((lanes ??= createLaneGraph()).lanes);
  const select = candidates;
  type Actor = {
    id: string; site: TrafficCandidate; body: PhysicsBody; visual: ReturnType<typeof scene.addVehicle>;
    halfWidth: number; halfHeight: number; halfLength: number;
    before: Point; progress: number;
  };
  const actors = new Map<string, Actor>();
  let warming: readonly TrafficCandidate[] = [], nextPlan = 0, nextSpawn = 0, serial = 0, removed = 0;
  let previousCenter: Point | undefined;

  function spawn(site: TrafficCandidate) {
    const id = `traffic:${++serial}`, car = LAND_CARS[site.variant]!;
    const size = car.size.map(value=>value*SCALE) as [number,number,number];
    const halfWidth = size[0]/2, halfHeight = size[1]/2, halfLength = size[2]/2;
    const {x,z,dx,dz} = site, yaw = Math.atan2(dx,dz);
    const body = physics.createDrivingBody({position:{x,y:HEIGHT+halfHeight,z},
      halfExtents:{x:halfWidth,y:halfHeight,z:halfLength},yaw,mass:[1750,1950,2350][site.variant]!});
    try {
      const visual = scene.addVehicle({ id, model:car.model, position:[x,HEIGHT,z], yaw, scale:[SCALE,SCALE,SCALE],
        bounds:{min:{x:x-FOOTPRINT,z:z-FOOTPRINT},max:{x:x+FOOTPRINT,z:z+FOOTPRINT}} },size);
      actors.set(id,{id,site,body,visual,halfWidth,halfHeight,halfLength,before:site,progress:site.progress});
    } catch (error) { physics.removeBody(body); throw error; }
  }

  function release(actor: Actor) {
    actors.delete(actor.id);
    try { physics.removeBody(actor.body); } finally { actor.visual.dispose(); }
    removed++;
  }

  /** Sample chassis corners as well as center before admitting an offscreen body. */
  function fits({x,z,dx,dz,variant}: TrafficCandidate) {
    const [w,,l] = LAND_CARS[variant]!.size.map(n=>n*SCALE/2) as [number,number,number];
    return [[0,0],[-w,-l],[-w,l],[w,-l],[w,l]].every(([u,v])=>{
      const ground = surfaceAt({x:x+u!*dz+v!*dx,z:z-u!*dx+v!*dz});
      return ground === 'asphalt' || ground === 'concrete';
    });
  }

  function clear(site: TrafficCandidate, blockers: readonly Obstacle[]) {
    return blockers.every(p=>Math.hypot(site.x-p.x,site.z-p.z)>FOOTPRINT+p.halfLength) &&
      [...actors.values()].every(actor=>{
        const {position:p} = physics.getPose(actor.body);
        const limit = actor.site.lane.id === site.lane.id ? 19 : 6.5;
        return Math.hypot(site.x-p.x,site.z-p.z)>limit;
      }) && fits(site);
  }

  return {
    footprint: FOOTPRINT,
    update(player: Point, view: Bounds, alpha: number, time: number,
      blockers: readonly Obstacle[], ready: (point: Point) => boolean) {
      for (const actor of actors.values()) {
        const pose = physics.getPose(actor.body), rendered = physics.getPose(actor.body,alpha);
        if (isTrafficDistant(pose.position,rendered.position,player,view,actor.site.lane.length-actor.progress < 4)) release(actor);
      }
      if (actors.size >= TRAFFIC_CAP) { warming = []; return; }
      // Never use a stale warm request after the view turns or the player moves.
      // Keep at most two neighborhoods warm; the collision budget stays bounded.
      if (time >= nextPlan || !previousCenter || Math.hypot(previousCenter.x-player.x,previousCenter.z-player.z)>4) {
        nextPlan = time+.16;
        previousCenter = {...player};
        warming = select(player,view,Math.min(2,TRAFFIC_CAP-actors.size),site=>clear(site,blockers));
      }
      if (time < nextSpawn) return;
      const site = warming.find(p=>ready(p) && clear(p,blockers) && Math.hypot(p.x-player.x,p.z-player.z)>=34 &&
        (p.x < view.min.x-10 || p.x > view.max.x+10 || p.z < view.min.z-10 || p.z > view.max.z+10));
      if (!site) return;
      spawn(site);
      warming = warming.filter(p=>p!==site);
      nextSpawn = time+.55;
    },
    warming: () => warming,
    protectedPoints: () => [...actors.values()].map(actor=>physics.getPose(actor.body).position),
    beforeStep(blockers: readonly Obstacle[], dt: number) {
      const poses = [...actors.values()].map(actor=>({actor,pose:physics.getPose(actor.body)}));
      for (const {actor,pose} of poses) {
        actor.before = pose.position;
        const obstacles = [...blockers];
        for (const other of poses) if (other.actor !== actor) obstacles.push({...other.pose.position,
          halfWidth:other.actor.halfWidth,halfLength:other.actor.halfLength});
        physics.setDrivingVelocity(actor.body,trafficCommand(actor.site.lane,actor.progress,pose.position,
          yawOf(pose),physics.getDrivingVelocity(actor.body),obstacles,dt));
      }
    },
    afterStep() {
      for (const actor of actors.values()) actor.progress = advanceTrafficProgress(actor.site.lane,actor.progress,
        actor.before,physics.getPose(actor.body).position);
    },
    render(alpha: number) {
      for (const actor of actors.values()) {
        const pose = physics.getPose(actor.body,alpha);
        scene.moveVehicle(actor.id,[pose.position.x,pose.position.y-actor.halfHeight,pose.position.z],yawOf(pose));
      }
    },
    snapshot() {
      return { limit:TRAFFIC_CAP, spawned:serial, despawned:removed, live:[...actors.values()].map(actor=>({
        id:actor.id, lane:actor.site.lane.id, progress:actor.progress,
        pose:physics.getPose(actor.body), ...physics.getDrivingVelocity(actor.body),
      })) };
    },
    dispose() { for (const actor of actors.values()) release(actor); warming = []; },
  };
}
