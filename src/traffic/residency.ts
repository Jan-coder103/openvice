import { connectionReleaseAt, createNavigationGraph } from './navigation.ts';
import { BUS_VARIANT, canAdmitServiceBus, createBusService, planBusStops } from './bus-service.ts';
import { downtownPreview, downtownReviewSignal } from '../world/downtown.ts';
import { routineFor, trafficRoutineOffset } from '../gameplay/daily-routines.ts';
import type { LightPhase } from '../rendering/day-night.ts';
import { createSignalControl, createSignalHeads, signalMovement, signalIsRelevant, SIGNAL_JUNCTIONS } from './signals.ts';
import { createLaneGraph, sampleLane } from './lanes.ts';
import { advanceTrafficProgress, createTrafficCandidates, isTrafficDistant, trafficCommand, TRAFFIC_CAP } from './traffic.ts';
import { createJunctionControl, createJunctionInspection, createJunctionPlans, junctionExitIsOpen, GATE_REQUEST_DISTANCE } from './junctions.ts';
import type { JunctionApproach, JunctionGate, TrafficPlan } from './junctions.ts';
import { createTaxiRide, isTaxiStopped, canStopTaxiAt, nearestTaxiDestination, taxiStopTarget, TAXI_HAIL_RADIUS } from './taxi.ts';
import { VEHICLE_ENTRY_RADIUS, vehicleExitCandidates } from '../vehicles/interaction.ts';
import { LAND_CARS, TRAFFIC_VEHICLES } from '../world/parking.ts';
import { surfaceAt, sampleIsland } from '../world/island.ts';
import { blockedByPlayerObstacle } from '../audio/honk.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { PhysicsSimulation, PhysicsBody } from '../physics/index';
import type { MainScene } from '../rendering/index';
import type { PhysicsPose } from '../core/index';
import type { TrafficCandidate } from './traffic';

type Obstacle = Point & { readonly halfWidth: number; readonly halfLength: number;
  /** Player/driven-vehicle obstacles provoke a honk when they block a car. */
  readonly honk?: boolean };
const FOOTPRINT = 5.5;
const SCALE = .84;
const HEIGHT = .035;
const yawOf = ({rotation}: PhysicsPose) => 2 * Math.atan2(rotation.y,rotation.w);
let lanes: ReturnType<typeof createLaneGraph> | undefined;
let candidates: ReturnType<typeof createTrafficCandidates> | undefined;
let intersectionPlans: ReadonlyMap<string,TrafficPlan> | undefined;
let taxiPlans: readonly TrafficPlan[] | undefined;
let navigationPlans: ReadonlyMap<string,TrafficPlan> | undefined;
let navigationGraph: ReturnType<typeof createNavigationGraph> | undefined;
let busRoutes: ReturnType<typeof planBusStops> | undefined;
const plansForIsland = () => intersectionPlans ??= createJunctionPlans(lanes ??= createLaneGraph());
export const getJunctionInspection = () => createJunctionInspection(plansForIsland());
export function getSignalInspection(region: true | 'downtown' = true) {
  const plans = plansForIsland();
  if(region==='downtown'){
    const id=downtownReviewSignal;
    const through=plans.get('boulevard:east:0')!;
    const side=[...plans.values()].find(p=>p.gates.some(g=>g.id===id &&
      signalMovement(sampleLane(p.lane,g.enter-3.4).dx,sampleLane(p.lane,g.enter-3.4).dz)==='side'))!;
    const start=(plan:TrafficPlan,variant:number,approachDistance:number)=>{
      const progress=plan.gates.find(g=>g.id===id)!.enter-approachDistance;
      return {lane:plan.lane,...sampleLane(plan.lane,progress),progress,variant};
    };
    return {player:downtownPreview.downtown!,candidates:[start(through,0,8),start(side,1,16)]};
  }
  const fixture = getJunctionInspection()!;
  const side = [...plans.values()].find(p => p.gates.some(g => g.id === fixture.gate.id &&
    signalMovement(sampleLane(p.lane,g.enter-3.4).dx,sampleLane(p.lane,g.enter-3.4).dz) === 'side'))!;
  const gate = side.gates.find(g => g.id === fixture.gate.id)!;
  const progress = gate.enter-16, p = sampleLane(side.lane,progress);
  return { player: {x:295,z:sampleIsland(295).spine},
    candidates: [...fixture.candidates,{lane:side.lane,progress,...p,variant:2}] };
}
export function getTaxiInspection() {
  plansForIsland();
  const lane = lanes!.lanes.find(lane => lane.id === 'south:west')!;
  const progress = 416;
  const { x, z, dx, dz } = sampleLane(lane, progress);
  return { candidate: { lane, progress, x, z, dx, dz, variant: 0 },
    player: { x: x + 7 * dz, z: z - 7 * dx } };
}

/** Ordinary lane following from the real street to a real shelter. */
export function getBusInspection(region: 'boulevard'|'downtown') {
  const routes=busRoutes ??= planBusStops(plansForIsland());
  const stop=routes.get(region==='downtown'?'downtown-north:west':'boulevard:west:1')!;
  const lane=lanes!.lanes.find(l=>l.id===stop.lane)!;
  const progress=stop.progress-(region==='downtown'?45:23);
  const {x,z,dx,dz}=sampleLane(lane,progress);
  const target=sampleLane(lane,stop.progress);
  return { player:{x:stop.x+target.dx*2.15,z:stop.z+target.dz*2.15},candidate:{lane,progress,x,z,dx,dz,variant:BUS_VARIANT} };
}

/** F051: a reachable, ordinary local car and sidewalk start on the authored island. */
export function getTakeoverInspection() {
  plansForIsland();
  const lane = lanes!.lanes.find(lane => lane.id === 'north:west')!;
  const progress = 190;
  const { x, z, dx, dz } = sampleLane(lane, progress);
  return { candidate: { lane, progress, x, z, dx, dz, variant: 1 },
    player: { x: x - 2.3 * dz - 1.05 * dx, z: z + 2.3 * dx - 1.05 * dz } };
}

/** Session-owned traffic bodies and art; immutable lanes are reused across restarts. */
export function createLocalTraffic(
  physics: Pick<PhysicsSimulation, 'createDrivingBody' | 'removeBody' | 'getPose' | 'getDrivingVelocity' | 'setDrivingVelocity' | 'canReachBody' | 'getDrivingImpact'>,
  scene: Pick<MainScene, 'addVehicle' | 'moveVehicle' | 'setVehicleNightState' | 'addResident'>,
  inspection = false,
  taxiMode: 'off' | 'normal' | 'inspection' = 'off',
  takeoverInspection = false,
  signalsEnabled = false,
  signalInspection: boolean | 'downtown' = false,
  busInspection: 'boulevard'|'downtown'|null = null,
) {
  candidates ??= createTrafficCandidates((lanes ??= createLaneGraph()).lanes);
  const select = candidates, plans = plansForIsland();
  const routes = busRoutes ??= planBusStops(plans);
  const signals = signalsEnabled ? createSignalControl() : null;
  const heads = signals ? createSignalHeads(lanes!,plans) : [];
  const control = createJunctionControl(a => signals?.allows(a.gate.id,a.movement ?? 'main') ?? true);
  const dynamic = !inspection && taxiMode !== 'inspection' && !takeoverInspection && !signalInspection && !busInspection;
  const navigation = dynamic ? (navigationGraph ??= createNavigationGraph(navigationPlans ??= createJunctionPlans(lanes!,false,true))) : undefined;
  const taxiInspection = taxiMode === 'inspection';
  let initial = busInspection ? [getBusInspection(busInspection).candidate] : signalInspection ? [...getSignalInspection(signalInspection).candidates] : takeoverInspection ? [getTakeoverInspection().candidate]
    : taxiInspection ? [getTaxiInspection().candidate]
    : inspection ? [...(getJunctionInspection()?.candidates??[])] : [];
  const planFor = (site:TrafficCandidate) => plans.get(site.lane.id);
  type Actor = {
    id: string; site: TrafficCandidate; body: PhysicsBody; visual: ReturnType<typeof scene.addVehicle>;
    halfWidth: number; halfHeight: number; halfLength: number;
    taxi?: ReturnType<typeof createTaxiRide>;
    rider?: ReturnType<typeof scene.addResident>;
    routedPlan?: TrafficPlan;
    bus?: ReturnType<typeof createBusService>;
    before: Point; progress: number; serial:number; gate?: JunctionGate | undefined; exitOpen?: boolean | undefined;
    honkBlocked?: boolean;
    impactCooldownSteps?: number;
    navigation?: { next: number; count: number; travelled: number };
  };
  const actors = new Map<string, Actor>();
  let warming: readonly TrafficCandidate[] = [], nextPlan = 0, nextSpawn = 0, serial = 0, removed = 0;
  let previousCenter: Point | undefined, previousPhase: LightPhase | undefined;
  let transferred = 0;

  let taxiActor: Actor | null = null;
  const impactEvents: { id: string; x: number; z: number; speed: number }[] = [];
  function spawn(site: TrafficCandidate) {
    const id = `traffic:${++serial}`, car = TRAFFIC_VEHICLES[site.variant]!;
    const size = car.size.map(value=>value*SCALE) as [number,number,number];
    const halfWidth = size[0]/2, halfHeight = size[1]/2, halfLength = size[2]/2;
    const {x,z,dx,dz} = site, yaw = Math.atan2(dx,dz);
    const body = physics.createDrivingBody({position:{x,y:HEIGHT+halfHeight,z},
      halfExtents:{x:halfWidth,y:halfHeight,z:halfLength},yaw,mass:[1750,1950,2350,9000,11000,3200,90][site.variant]!});
    const taxi = taxiMode !== 'off' && site.variant === 0 && !taxiActor
      ? createTaxiRide(id, { position: [x, HEIGHT + halfHeight, z], yaw }) : undefined;
    try {
      const visual = scene.addVehicle({ id, model:car.model, position:[x,HEIGHT,z], yaw, scale:[SCALE,SCALE,SCALE],
        bounds:{min:{x:x-FOOTPRINT,z:z-FOOTPRINT},max:{x:x+FOOTPRINT,z:z+FOOTPRINT}} },size,taxi ? 'taxi' : undefined);
      const rider = car.id === 'bicycle' ? scene.addResident(`${id}:rider`) : undefined;
      const route=site.variant===BUS_VARIANT?routes.get(site.lane.id):undefined;
      const actor: Actor = {id,site,body,visual,halfWidth,halfHeight,halfLength,...(taxi ? { taxi } : {}),
        ...(rider ? { rider } : {}),...(route?{bus:createBusService(route)}:{}),before:site,progress:site.progress,serial,
        ...(navigation && !taxi && site.variant!==BUS_VARIANT ? {navigation:{next:0,count:0,travelled:0}} : {})};
      actors.set(id,actor);
      if (taxi) taxiActor = actor;
    } catch (error) { taxi?.dispose(); physics.removeBody(body); throw error; }
  }

  const actorPlan = (actor: Actor) => actor.routedPlan ?? planFor(actor.site);

  function release(actor: Actor) {
    actors.delete(actor.id);
    if (actor === taxiActor) taxiActor = null;
    actor.taxi?.dispose();
    actor.rider?.dispose();
    try { physics.removeBody(actor.body); } finally { actor.visual.dispose(); }
    removed++;
  }

  /** Sample chassis corners as well as center before admitting an offscreen body. */
  function fits({x,z,dx,dz,variant}: Pick<TrafficCandidate,'x'|'z'|'dx'|'dz'|'variant'>) {
    const [w,,l] = TRAFFIC_VEHICLES[variant]!.size.map(n=>n*SCALE/2) as [number,number,number];
    return [[0,0],[-w,-l],[-w,l],[w,-l],[w,l]].every(([u,v])=>{
      const ground = surfaceAt({x:x+u!*dz+v!*dx,z:z-u!*dx+v!*dz});
      return ground === 'asphalt' || ground === 'concrete';
    });
  }

  function clear(site: TrafficCandidate, blockers: readonly Obstacle[], closeFixture = false, stagedSignal = false) {
    // The tight downtown inspection places a stopped actor after the prior
    // junction's reservation release point. Ambient admissions keep their
    // larger ten-metre buffer so cars don't appear just beyond a junction.
    const exitBuffer=stagedSignal?3:10;
    if (planFor(site)?.gates.some(g=>site.progress>g.enter-6&&site.progress<g.exit+exitBuffer)) return false;
    const model = TRAFFIC_VEHICLES[site.variant]!;
    return blockers.every(p=>{
      if (!closeFixture) return Math.hypot(site.x-p.x,site.z-p.z)>FOOTPRINT+p.halfLength;
      // Inspection only: admit the staged car beside, but never overlapping, the player.
      const x = p.x-site.x, z = p.z-site.z;
      const radius = Math.max(p.halfWidth,p.halfLength) + .1;
      return Math.abs(x*site.dz-z*site.dx)>model.size[0]*SCALE/2+radius ||
        Math.abs(x*site.dx+z*site.dz)>model.size[2]*SCALE/2+radius;
    }) &&
      [...actors.values()].every(actor=>{
        const {position:p} = physics.getPose(actor.body);
        const limit = actor.site.lane.id === site.lane.id ? 19 : 6.5;
        return Math.hypot(site.x-p.x,site.z-p.z)>limit;
      }) && fits(site);
  }

  function navigate(actor: Actor, reserved: boolean) {
    const state=actor.navigation;
    if(!state || !navigation || !navigationPlans || reserved)return;
    const current=actorPlan(actor);
    if(current?.continuation && current.turn) {
      // Rebase only after the actual curve and its reservations have
      // cleared. Both paths share the exact destination suffix.
      const end=current.turn.end;
      const clearAt=connectionReleaseAt(current);
      if(actor.progress<clearAt)return;
      const next=navigationPlans.get(current.continuation.lane);
      if(!next)return;
      const at=current.continuation.at+(actor.progress-end);
      if(at>=next.lane.length)return;
      actor.site={...actor.site,lane:next.lane};
      actor.routedPlan=next;
      actor.progress=at;
      state.next=0;
    }
    const decisions=navigation.decisions(actor.site.lane.id);
    // Expired choices (e.g. spawn immediately before a junction or a
    // previously reserved approach) are passed straight rather than
    // trying to jump backwards to a turn.
    while(state.next<decisions.length && actor.progress>decisions[state.next]!.deadline)state.next++;
    const decision=decisions[state.next];
    if(!decision || actor.progress<decision.at)return;
    state.next++;
    const selected=navigation.choose(decision,actor.serial,state.count++);
    if(selected){
      actor.routedPlan=selected;
      actor.progress-=selected.sourceAt ?? 0;
      actor.site={...actor.site,lane:selected.lane};
    }
  }

  function taxiAction(player: PhysicsPose['position']) {
    const actor = taxiActor;
    if (!actor?.taxi || actor.taxi.hasPassenger() || actor.site.lane.length - actor.progress < 16) return null;
    const { position } = physics.getPose(actor.body);
    const distance = Math.hypot(position.x - player.x, position.z - player.z);
    if (distance > TAXI_HAIL_RADIUS) return null;
    const gates = actorPlan(actor)?.gates ?? [];
    if (distance < VEHICLE_ENTRY_RADIUS && isTaxiStopped(physics.getDrivingVelocity(actor.body))
      && canStopTaxiAt(actor.progress,gates)
      && physics.canReachBody(player,{ ...position, y: player.y },actor.body)) return 'board' as const;
    if (actor.taxi.stop() !== null) return 'waiting' as const;
    return 'hail' as const;
  }

  function eligibleForTakeover(actor: Actor, player: PhysicsPose['position'], allowTaxi: boolean) {
    // The marked cab keeps its dedicated ride interaction unless explicitly requested,
    // and a passenger or a reserved stop always belongs to the taxi session.
    if (actor.site.variant > 2) return null;
    if (actor.taxi && (!allowTaxi || actor.taxi.hasPassenger() || actor.taxi.stop() !== null)) return null;
    if (!isTaxiStopped(physics.getDrivingVelocity(actor.body))) return null;
    const pose = physics.getPose(actor.body), { position } = pose;
    const distance = Math.hypot(position.x-player.x,position.z-player.z);
    if (!Number.isFinite(distance) || !Number.isFinite(player.y) || distance >= VEHICLE_ENTRY_RADIUS || Math.abs(position.y-player.y) > 1.15 ||
      !physics.canReachBody(player,{...position,y:player.y},actor.body)) return null;
    return { id: actor.id, body: actor.body, pose, distance, definition: LAND_CARS[actor.site.variant as 0|1|2]!,
      scale:SCALE, halfExtents:{x:actor.halfWidth,y:actor.halfHeight,z:actor.halfLength} };
  }

  return {
    footprint: FOOTPRINT,
    signalVisuals(player: Point, view: Bounds) {
      return heads.filter(head => signalIsRelevant(head,player,view)).map(head => ({...head,color:signals!.color(head.junction,head.movement)}));
    },
    takeoverCandidates(player: PhysicsPose['position'], allowTaxi = false) {
      return [...actors.values()].flatMap(actor=>{
        const candidate = eligibleForTakeover(actor,player,allowTaxi);
        return candidate ? [candidate] : [];
      }).sort((a,b)=>a.distance-b.distance || a.id.localeCompare(b.id));
    },
    takeOver(id: string, player: PhysicsPose['position'], allowTaxi = false) {
      const actor = actors.get(id);
      const candidate = actor && eligibleForTakeover(actor,player,allowTaxi);
      if (!actor || !candidate) return null;
      // Move, rather than duplicate, ownership of both the existing hull and its visible model.
      actors.delete(id);
      if (actor === taxiActor) taxiActor = null;
      actor.taxi?.dispose();
      transferred++;
      const active = new Map([...actors.values()].map(other=>[other.id,other.progress]));
      control.step([],active,0);
      return {...candidate,visual:actor.visual};
    },
    update(player: Point, view: Bounds, alpha: number, time: number,
      blockers: readonly Obstacle[], ready: (point: Point) => boolean, phase?: LightPhase) {
      for (const actor of actors.values()) {
        const pose = physics.getPose(actor.body), rendered = physics.getPose(actor.body,alpha);
        if (!actor.taxi?.hasPassenger() && isTrafficDistant(pose.position,rendered.position,player,view,actor.site.lane.length-actor.progress < 4)) release(actor);
      }
      if (inspection || taxiInspection || takeoverInspection || signalInspection || busInspection) {
        warming=initial;
        for(const site of initial) if(ready(site)&&clear(site,blockers,takeoverInspection,signalInspection==='downtown')) { spawn(site); initial=initial.filter(p=>p!==site); }
        warming=initial;
        return;
      }
      const preferred = phase ? Math.min(TRAFFIC_CAP,routineFor(phase).traffic) : TRAFFIC_CAP;
      // Preserve a separate opportunity to admit a taxi without exceeding the hard cap.
      const limit = taxiMode === 'normal' && !taxiActor ? Math.min(TRAFFIC_CAP, preferred + 1) : preferred;
      if (actors.size >= limit) { warming = []; return; }
      // Never use a stale warm request after the view turns or the player moves.
      // Keep at most two neighborhoods warm; the collision budget stays bounded.
      const serviceCandidate = (point:TrafficCandidate) =>
        canAdmitServiceBus(routes.get(point.lane.id),point.lane,point.progress,player);
      const hasServiceBus = [...actors.values()].some(actor=>{
        const state=actor.bus?.snapshot().phase;
        return state==='cruise'||state==='approach'||state==='dwell';
      });
      if (phase !== previousPhase || time >= nextPlan || !previousCenter || Math.hypot(previousCenter.x-player.x,previousCenter.z-player.z)>4) {
        nextPlan = time+.16;
        previousPhase = phase;
        previousCenter = {...player};
        warming = select(player,view,Math.min(2,limit-actors.size),site=>clear(site,blockers),
          site=>(phase ? trafficRoutineOffset(phase,site) : 0) - (!hasServiceBus&&serviceCandidate(site)?18:0));
      }
      if (time < nextSpawn) return;
      const site = warming.find(p=>ready(p) && clear(p,blockers) && Math.hypot(p.x-player.x,p.z-player.z)>=34 &&
        (p.x < view.min.x-10 || p.x > view.max.x+10 || p.z < view.min.z-10 || p.z > view.max.z+10));
      if (!site) return;
      // A taxi takes an existing slot, rather than relying on the random mix
      // to happen to produce a minivan nearby or increasing the cap.
      const offeredTaxi = taxiMode === 'normal' && !taxiActor ? { ...site, variant: 0 } : null;
      if (actors.size >= preferred && (!offeredTaxi || !clear(offeredTaxi,blockers))) return;
      const offeredBus = !hasServiceBus && serviceCandidate(site) ? {...site,variant:BUS_VARIANT} : null;
      const planned = offeredTaxi && clear(offeredTaxi,blockers) ? offeredTaxi
        : offeredBus && clear(offeredBus,blockers) ? offeredBus : site;
      spawn(clear(planned,blockers)?planned:site);
      warming = warming.filter(p=>p!==site);
      nextSpawn = time+.55;
    },
    warming: () => warming,
    protectedPoints: () => [...actors.values()].map(actor=>physics.getPose(actor.body).position),
    collisionActors: () => [...actors.values()].map(actor => ({
      point: physics.getPose(actor.body).position,
      release: actor.taxi?.hasPassenger() ? null : () => release(actor),
    })),
    pedestrianVehicles: () => [...actors.values()].map(actor=>({
      ...physics.getPose(actor.body).position, ...physics.getDrivingVelocity(actor.body),
      halfWidth:actor.halfWidth,halfLength:actor.halfLength,
    })),
    /** F076: lightweight identity/pose/speed feed for simplified engine audio. */
    engineSources: () => [...actors.values()].map(actor=>{
      const position = physics.getPose(actor.body).position;
      const velocity = physics.getDrivingVelocity(actor.body);
      return {
        id: actor.id,
        vehicleId: actor.taxi ? 'taxi' : TRAFFIC_VEHICLES[actor.site.variant]!.id,
        x: position.x, z: position.z,
        speed: Math.hypot(velocity.vx, velocity.vz),
      };
    }),
    /** Cars currently held by the player, for blocked-traffic honking. */
    honkCandidates: () => [...actors.values()].map(actor=>{
      const position = physics.getPose(actor.body).position;
      return { id: actor.id, blocked: actor.honkBlocked === true, x: position.x, z: position.z };
    }),
    beforeStep(blockers: readonly Obstacle[], dt: number) {
      if (takeoverInspection) {
        for (const actor of actors.values()) physics.setDrivingVelocity(actor.body,{vx:0,vz:0,yawRate:0});
        return;
      }
      // Release completed crossings before planning the next junction.
      // Otherwise step() may release one and grant the next in the same
      // tick, leaving no opportunity to choose at tightly spaced streets.
      if(navigation)control.releasePassed(new Map([...actors.values()].map(a=>[a.id,a.progress])));
      const owners=control.snapshot().owners;
      signals?.step(dt,new Set(owners.map(o=>o.id)));
      if(navigation){
        const reserved=new Set(owners.map(o=>o.actor));
        for(const actor of actors.values())navigate(actor,reserved.has(actor.id));
      }
      const poses = [...actors.values()].map(actor=>({actor,pose:physics.getPose(actor.body)}));
      const active=new Map<string,number>(), requests:JunctionApproach[]=[];
      const inputs=poses.map(({actor,pose})=>{
        actor.before=pose.position;
        actor.taxi?.tick(dt);
        active.set(actor.id,actor.progress);
        const plan=actorPlan(actor);
        const obstacles=[...blockers];
        for(const other of poses)if(other.actor!==actor)obstacles.push({...other.pose.position,
          halfWidth:other.actor.halfWidth,halfLength:other.actor.halfLength});
        const gate=plan?.gates.find(g=>actor.progress<=g.exit+3);
        actor.gate=gate;
        if(gate&&gate.enter-actor.progress<=GATE_REQUEST_DISTANCE){
          const line=sampleLane(actor.site.lane,actor.progress);
          const headOfLine=obstacles.every(o=>{
            const x=o.x-pose.position.x,z=o.z-pose.position.z;
            const ahead=x*line.dx+z*line.dz, lateral=Math.abs(z*line.dx-x*line.dz);
            return lateral>1.1+o.halfWidth || ahead<=0 || ahead>Math.max(0,gate.enter-actor.progress+1);
          });
          actor.exitOpen=junctionExitIsOpen(actor.site.lane,gate,obstacles);
          if(headOfLine)requests.push({actor:actor.id,serial:actor.serial,gate,progress:actor.progress,exitOpen:actor.exitOpen,
            ...(signals && SIGNAL_JUNCTIONS.some(id=>id===gate.id) ? {commitDistance:3.4} : {}),
            movement:signalMovement(sampleLane(actor.site.lane,gate.enter-3.4).dx,sampleLane(actor.site.lane,gate.enter-3.4).dz)});
        }else actor.exitOpen=undefined;
        return {actor,pose,plan,gate,obstacles};
      });
      control.step(requests,active,dt);
      for(const {actor,pose,gate,plan,obstacles} of inputs){
        const slow=plan?.slow
          ? plan.slow.some(([start,end])=>actor.progress>=start-9 && actor.progress<=end+3)
          : plan?.turn && actor.progress>=plan.turn.start-9 && actor.progress<=plan.turn.end+3;
        const gateStop=gate&&!control.owns(actor.id,gate.id)?gate.enter-3.4:undefined;
        const taxiStop=actor.taxi?.stop() ?? undefined;
        const velocity = physics.getDrivingVelocity(actor.body);
        const busStop=actor.bus?.step(actor.progress,pose.position,Math.hypot(velocity.vx,velocity.vz),dt);
        const nearestStop=Math.min(gateStop??Infinity,taxiStop??Infinity,busStop??Infinity);
        const stop=Number.isFinite(nearestStop)?nearestStop:undefined;
        // Honk only when this car wants to drive (no junction/signal/taxi
        // stop), is effectively standing, and the player blocks its lane.
        // Queued cars behind traffic, props or police stay silent.
        actor.honkBlocked = stop === undefined
          && actor.site.lane.length - actor.progress > 6
          && Math.hypot(velocity.vx, velocity.vz) < .6
          && blockedByPlayerObstacle(pose.position,
            sampleLane(actor.site.lane, actor.progress), obstacles);
        const variant = actor.site.variant;
        const speedCap = variant === 6 ? 4 : variant >= 3 ? 7 : undefined;
        physics.setDrivingVelocity(actor.body,trafficCommand(actor.site.lane,actor.progress,pose.position,
          yawOf(pose),velocity,obstacles,dt,{stop,slow,...(speedCap ? {speedCap} : {}), ...(actor.bus?{frontClearance:actor.halfLength+.75}:{})}));
      }
    },
    afterStep() {
      for (const actor of actors.values()) {
        const beforeProgress=actor.progress;
        actor.progress = advanceTrafficProgress(actor.site.lane,actor.progress,
          actor.before,physics.getPose(actor.body).position);
        if(actor.navigation)actor.navigation.travelled+=Math.max(0,actor.progress-beforeProgress);
        actor.impactCooldownSteps = Math.max(0, (actor.impactCooldownSteps ?? 0) - 1);
        const impact = physics.getDrivingImpact(actor.body);
        if (impact.speed >= 2 && actor.impactCooldownSteps === 0) {
          const position = physics.getPose(actor.body).position;
          impactEvents.push({ id: actor.id, x: position.x, z: position.z, speed: impact.speed });
          actor.impactCooldownSteps = 33;
        }
      }
    },
    /** Drain traffic crash events for procedural impact audio. */
    takeImpactEvents() {
      return impactEvents.splice(0, impactEvents.length);
    },
    taxiPassengerBody:()=>taxiActor?.taxi?.hasPassenger() ? taxiActor.body : undefined,
    taxiPose(alpha?: number) {
      const actor = taxiActor;
      return actor?.taxi?.hasPassenger() ? physics.getPose(actor.body, alpha) : null;
    },
    taxiAction,
    interactWithTaxi(player: PhysicsPose['position']) {
      const actor = taxiActor, action = taxiAction(player);
      if (!actor?.taxi || !action) return null;
      if (action === 'board' && actor.taxi.board(actor.progress)) return 'boarded' as const;
      if (action === 'hail') {
        const { vx, vz } = physics.getDrivingVelocity(actor.body);
        const stop = taxiStopTarget(actor.progress,Math.hypot(vx,vz),actor.site.lane.length,actorPlan(actor)?.gates ?? []);
        if (actor.taxi.hail(stop)) return 'hailed' as const;
      }
      return null;
    },
    setTaxiDestination(point: Point) {
      const actor = taxiActor;
      if (!actor?.taxi?.hasPassenger()) return false;
      const current = actorPlan(actor);
      if (!current) return false;
      taxiPlans ??= [...createJunctionPlans(lanes!,true).values()].filter(plan=>plan.lane.id.startsWith('taxi-turn:'));
      const hasReservation = control.snapshot().owners.some(o=>o.actor===actor.id);
      const routes = hasReservation ? [current] : [current, ...taxiPlans.filter(plan=>
        plan.turn!.approach===current.lane.id && plan.turn!.start > actor.progress+7)];
      const { vx, vz } = physics.getDrivingVelocity(actor.body);
      const speed = Math.hypot(vx,vz);
      const target = nearestTaxiDestination(point,actor.progress+Math.max(1,speed*speed/6+.5),routes,sample=>
        surfaceAt(sample)==='asphalt' && fits({...sample,variant:0}));
      if (!target || !actor.taxi.selectDestination(target.progress)) return false;
      if (target.plan !== current) {
        actor.routedPlan=target.plan;
        actor.site={...actor.site,lane:target.plan.lane};
      }
      return true;
    },
    cancelTaxiDestinationSelection() { taxiActor?.taxi?.cancelSelection(); },
    taxiDestinationStatus() {
      const actor = taxiActor;
      const target = actor?.taxi?.destination();
      if (!actor || target === null || target === undefined) return null;
      return actor.progress >= target-.35 && isTaxiStopped(physics.getDrivingVelocity(actor.body)) ? 'arrived' : 'en-route';
    },
    requestTaxiExit() {
      const actor = taxiActor;
      if (!actor?.taxi?.hasPassenger()) return;
      const velocity = physics.getDrivingVelocity(actor.body), gates = actorPlan(actor)?.gates ?? [];
      const canStopHere = isTaxiStopped(velocity) && canStopTaxiAt(actor.progress,gates);
      actor.taxi.requestExit(canStopHere ? actor.progress :
        taxiStopTarget(actor.progress,Math.hypot(velocity.vx,velocity.vz),actor.site.lane.length,gates));
    },
    taxiExitPending() { return taxiActor?.taxi?.exitPending() ?? false; },
    taxiDropoff() {
      const actor = taxiActor;
      if (!actor?.taxi?.hasPassenger() || !isTaxiStopped(physics.getDrivingVelocity(actor.body))) return null;
      const stop = actor.taxi.stop();
      if (stop !== null && !actor.taxi.exitPending()) return null;
      if (stop === null ? actor.site.lane.length - actor.progress > 3.6 : actor.progress < stop - .35) return null;
      if (!canStopTaxiAt(actor.progress,actorPlan(actor)?.gates ?? [])) return null;
      const pose = physics.getPose(actor.body);
      return vehicleExitCandidates(LAND_CARS[0], {
        position: [pose.position.x, pose.position.y, pose.position.z], yaw: yawOf(pose),
      },SCALE);
    },
    canReachTaxi(from: PhysicsPose['position']) {
      const actor = taxiActor;
      if (!actor) return false;
      const { position } = physics.getPose(actor.body);
      return physics.canReachBody(from, { ...position, y: from.y },actor.body);
    },
    leaveTaxi() {
      const actor = taxiActor;
      return actor?.taxi?.leave(actor.progress) ?? false;
    },
    cancelTaxiExit() { taxiActor?.taxi?.cancelExit(); },
    render(alpha: number) {
      for (const actor of actors.values()) {
        const pose = physics.getPose(actor.body,alpha);
        scene.moveVehicle(actor.id,[pose.position.x,pose.position.y-actor.halfHeight,pose.position.z],yawOf(pose));
        scene.setVehicleNightState(actor.id,{on:actor.site.variant!==6});
        actor.rider?.move({x:pose.position.x,z:pose.position.z,yaw:yawOf(pose),motion:'idle',
          seconds:actor.progress,footY:.55,...({riding:{lean:0}} as object)} as never);
      }
    },
    hitboxes(alpha: number) {
      return Array.from(actors.values(), actor => ({ id: actor.id, pose: physics.getPose(actor.body, alpha),
        halfExtents: { x: actor.halfWidth, y: actor.halfHeight, z: actor.halfLength } }));
    },
    snapshot() {
      return { limit:TRAFFIC_CAP, spawned:serial, despawned:removed, transferred, junctions:control.snapshot(), signals:signals?.snapshot() ?? [], live:[...actors.values()].map(actor=>({
        id:actor.id, bodyId:actor.body.id, lane:actor.site.lane.id, progress:actor.progress, variant:actor.site.variant, vehicle:TRAFFIC_VEHICLES[actor.site.variant]!.id,
        turn:actorPlan(actor)?.turn, navigation:actor.navigation ? { decisions:actor.navigation.count, travelled:actor.navigation.travelled } : undefined, gate:actor.gate?.id, exitOpen:actor.exitOpen,
        signal: actor.gate ? signals?.color(actor.gate.id,signalMovement(sampleLane(actor.site.lane,actor.gate.enter-3.4).dx,sampleLane(actor.site.lane,actor.gate.enter-3.4).dz)) : undefined, taxi:actor.taxi?.snapshot(), ...(actor.bus ? {bus:actor.bus.snapshot()} : {}),
        pose:physics.getPose(actor.body), ...physics.getDrivingVelocity(actor.body),
      })) };
    },
    dispose() { for (const actor of actors.values()) release(actor); warming = []; control.step([],new Map(),0); },
  };
}
