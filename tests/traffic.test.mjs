import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTrafficLane,createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {createLocalTraffic} from '../src/traffic/residency.ts';
import {createPhysicsSimulation,initializePhysicsDependency} from '../src/physics/index.ts';
import {createTrafficCandidates,trafficCommand,isTrafficDistant,TRAFFIC_CAP,TRAFFIC_NORMAL_DECEL,TRAFFIC_HARD_DECEL,TRAFFIC_DETECTION_DISTANCE} from '../src/traffic/traffic.ts';

const graph=createLaneGraph();
const dt=1/60;
const player={x:0,z:0};
const view={min:{x:-22,z:-24},max:{x:22,z:24}};
const far={x:380,z:160};
const farView={min:{x:355,z:120},max:{x:405,z:200}};

test('F036 candidate warmup is offscreen and follows useful incoming lanes',()=>{
 const select=createTrafficCandidates(graph.lanes);
 const points=select(player,view,4,()=>true);
 assert.equal(points.length,4);
 for(const p of points){
  assert(p.x<view.min.x-10||p.x>view.max.x+10||p.z<view.min.z-10||p.z>view.max.z+10);
  assert.notEqual(p.lane.kind,'connector');
  assert((player.x-p.x)*p.dx+(player.z-p.z)*p.dz>=8);
 }
 assert.deepEqual(select(player,view,4,()=>false),[]);
 assert(!isTrafficDistant({x:125,z:0},{x:22,z:0},player,view,false));
 assert(!isTrafficDistant({x:35,z:0},{x:35,z:0},player,view,false));
 assert(isTrafficDistant({x:125,z:0},{x:125,z:0},player,view,false));
});

test('F036 lane following brakes for a close obstacle but not adjacent lanes',()=>{
 const lane=graph.lanes.find(l=>l.id==='boulevard:east:0');
 const s=55, pose=sampleLane(lane,s);
 const yaw=Math.atan2(pose.dx,pose.dz);
 const stopped={vx:0,vz:0};
 const blocker={x:pose.x+3*pose.dx,z:pose.z+3*pose.dz,halfWidth:.45,halfLength:.5};
 const adjacent={...blocker,x:blocker.x+3*pose.dz,z:blocker.z-3*pose.dx};
 const nominal=trafficCommand(lane,s,pose,yaw,stopped,[],dt);
 assert(Math.hypot(nominal.vx,nominal.vz)>0);
 assert.deepEqual(trafficCommand(lane,s,pose,yaw,stopped,[adjacent],dt),nominal);
 const brake=trafficCommand(lane,s,pose,yaw,{vx:5*pose.dx,vz:5*pose.dz},[blocker],dt);
 // Emergency braking is hard but finite, never an instant stop.
 assert.ok(Math.abs(Math.hypot(brake.vx,brake.vz)-(5-TRAFFIC_HARD_DECEL*dt))<.01);
});


test('traffic braking uses a normal profile, hard cut-in rate and 34 m detection',()=>{
 const lane=buildTrafficLane({id:'braking',kind:'boulevard',points:[{x:0,z:0},{x:200,z:0}]});
 const s=55, pose=sampleLane(lane,s), yaw=Math.atan2(pose.dx,pose.dz);
 const at=(speed)=>({vx:speed*pose.dx,vz:speed*pose.dz});
 const speedOf=(cmd)=>Math.hypot(cmd.vx,cmd.vz);
 assert.equal(TRAFFIC_NORMAL_DECEL,3);assert.equal(TRAFFIC_HARD_DECEL,4.5);
 assert.equal(TRAFFIC_DETECTION_DISTANCE,34);
 // Planned stop on the normal profile: one step sheds exactly 3*dt.
 const remaining=((11)**2-(TRAFFIC_NORMAL_DECEL*dt)**2)/(2*TRAFFIC_NORMAL_DECEL);
 const planned=trafficCommand(lane,s,pose,yaw,at(11),[],dt,{stop:s+remaining});
 assert.ok(Math.abs(speedOf(planned)-(11-TRAFFIC_NORMAL_DECEL*dt))<1e-6,speedOf(planned));
 // A close cut-in sheds the hard rate, but does not stop instantly.
 const cutIn={x:pose.x+4*pose.dx,z:pose.z+4*pose.dz,halfWidth:.45,halfLength:.5};
 const hard=trafficCommand(lane,s,pose,yaw,at(11),[cutIn],dt);
 assert.ok(Math.abs(speedOf(hard)-(11-TRAFFIC_HARD_DECEL*dt))<1e-9);
 // Obstacles are seen at 34 m and ignored beyond it.
 const long=(d)=>({x:pose.x+d*pose.dx,z:pose.z+d*pose.dz,halfWidth:.45,halfLength:12});
 assert.ok(speedOf(trafficCommand(lane,s,pose,yaw,at(11),[long(33)],dt))<11);
 assert.ok(Math.abs(speedOf(trafficCommand(lane,s,pose,yaw,at(11),[long(35)],dt))-11)<1e-9);
 // Closed loop: cruise speed stops at the line within the normal rate.
 let progress=s,speed=11,maxDecel=0;
 for(let i=0;i<60*10&&speed>.01;i++){
  const here=sampleLane(lane,progress);
  const cmd=trafficCommand(lane,progress,here,Math.atan2(here.dx,here.dz),
   {vx:speed*here.dx,vz:speed*here.dz},[],dt,{stop:s+30});
  const next=speedOf(cmd);maxDecel=Math.max(maxDecel,(speed-next)/dt);
  progress+=next*dt;speed=next;
 }
 assert.ok(maxDecel<=TRAFFIC_NORMAL_DECEL+.05,`maxDecel ${maxDecel}`);
 assert.ok(Math.abs(progress-(s+30))<.35,`progress ${progress}`);
});

await initializePhysicsDependency();
function run(fps){
 const sim=createPhysicsSimulation(dt);
 const art=new Set();
 const traffic=createLocalTraffic(sim,{
  addVehicle({id}){art.add(id);return {dispose(){assert(art.delete(id));}}},
  moveVehicle(id){assert(art.has(id));}, setVehicleNightState(){},
 });
 let earlier;
 try{
  traffic.update(player,view,0,0,[],()=>false);
  assert.equal(traffic.snapshot().spawned,0);
  assert(traffic.warming().length>0);
  traffic.update(player,view,0,0,[],()=>true);
  assert.equal(traffic.snapshot().spawned,1);
  earlier=traffic.snapshot().live[0];
  let step=0;
  for(let f=0;f<fps*5;f++){
   for(let i=0;i<60/fps;i++){
    traffic.beforeStep([],dt);
    sim.step();
    traffic.afterStep();
    traffic.update(player,view,0,++step*dt,[],()=>true);
   }
   traffic.render(.5);
   assert(art.size<=TRAFFIC_CAP);
  }
  const now=traffic.snapshot();
  const feed=[];traffic.appendTrackSources(feed);
  const sizes=new Map(traffic.hitboxes(1).map(a=>[a.id,a.halfExtents]));
  assert.deepEqual(feed,now.live.map(a=>{
    const yaw=2*Math.atan2(a.pose.rotation.y,a.pose.rotation.w),size=sizes.get(a.id);
    return {id:`traffic:${a.id}`,x:a.pose.position.x,z:a.pose.position.z,yaw,
      speed:a.vx*Math.sin(yaw)+a.vz*Math.cos(yaw),halfWidth:size.x,halfLength:size.z};
  }));
  assert(now.live.length >= 6 && now.live.length <= TRAFFIC_CAP);
  assert(now.live.find(a=>a.id===earlier.id).progress-earlier.progress>20);
  traffic.update(far,farView,.5,6,[],()=>false);
  assert.equal(traffic.snapshot().live.length,0);
  feed.length=0;traffic.appendTrackSources(feed);assert.equal(feed.length,0);
  assert.equal(traffic.snapshot().despawned,now.spawned);
  assert.equal(sim.getSnapshot().bodies,0);
  assert.equal(sim.getSnapshot().colliders,0);
  return now;
 } finally {
  traffic.dispose();
  sim.dispose();
  assert.equal(art.size,0);
 }
}

test('F036 real Rapier traffic keeps fixed-step parity, bounded residency and cleanup',()=>{
 assert(TRAFFIC_CAP>4, 'F069 must allow more traffic than the original cap');
 assert.deepEqual(run(30),run(60));
});

test('D-138 service vehicles and cyclists join traffic, denser downtown, cyclists slower', async () => {
  const { createLaneGraph } = await import('../src/traffic/lanes.ts');
  const { createTrafficCandidates, trafficCommand } = await import('../src/traffic/traffic.ts');
  const lanes = createLaneGraph().lanes;
  const select = createTrafficCandidates(lanes);
  const view = { min: { x: -1e5, z: -1e5 }, max: { x: -9e4, z: -9e4 } };
  const downtown = [1184,1120,1250].flatMap(x=>[-100,-180,-260].flatMap(z=>select({x,z},view,200,()=>true)));
  const rural = [100,200,300].flatMap(x=>select({x,z:-120},view,200,()=>true));
  const share = (list) => list.filter(c => c.variant >= 3).length / Math.max(1, list.length);
  assert.ok(downtown.some(c => c.variant === 4), 'bus downtown');
  assert.ok(downtown.some(c => c.variant === 6), 'cyclist downtown');
  assert.ok(share(downtown) > share(rural), `downtown ${share(downtown)} vs rural ${share(rural)}`);
  const lane = lanes.find(l => l.kind === 'boulevard');
  const pose = { x: 0, z: 0 };
  const { sampleLane } = await import('../src/traffic/lanes.ts');
  const at = sampleLane(lane, 60);
  const cmd = trafficCommand(lane, 60, at, Math.atan2(at.dx, at.dz), { vx: 0, vz: 0 }, [], 1, { speedCap: 4 });
  assert.ok(Math.hypot(cmd.vx, cmd.vz) <= 4.01);
});

test('lane controller parity: original and city adapter configs decide identically', async () => {
  const { authoredCruise, cruiseSpeed, decideSpeed, honkDecision,
    createManeuverBrain, createManeuverBudget, maneuverBrainStep, passableBlocker }
    = await import('../src/traffic/lane-controller.ts');
  // The two adapters differ only in data: original lanes supply the
  // class limit (11 boulevard / 7 local), city lanes the authored
  // speed limit. Below both caps every decision must be identical.
  // A service vehicle (variant 3, shared cap 7) binds below both
  // road limits, so the full trajectory must match exactly.
  const configs = [
    { cruise: cruiseSpeed(11, 3, false) },
    { cruise: cruiseSpeed(authoredCruise(60), 3, false) },
  ];
  const run = ({ cruise }, scenario) => {
    let progress = 0, speed = scenario.speed;
    const brain = createManeuverBrain(), budget = createManeuverBudget();
    const trace = [];
    for (let i = 0; i < 60 * 20; i++) {
      budget.cooldown = Math.max(0, budget.cooldown - dt);
      const decision = decideSpeed({
        pose: { x: progress, z: 0 }, dir: { dx: 1, dz: 0 },
        halfWidth: 1, halfLength: 2.1, cruise, progress,
        stops: scenario.stops, obstacles: scenario.obstacles,
        actualSpeed: speed, dt,
      });
      const honk = honkDecision({ front: decision.front, speed,
        stopDistance: decision.stopDistance, remaining: 100, maneuver: false });
      const plan = maneuverBrainStep(brain, {
        dt, speed, eligible: true, reserved: false, displaced: false,
        nearJunction: false, stopDistance: decision.stopDistance,
        blocker: passableBlocker(decision.front), budget,
      }, { planBypass: () => 'planned' });
      trace.push([progress.toFixed(4), speed.toFixed(4), honk, plan?.kind ?? null]);
      speed = decision.speed; progress += speed * dt;
      if (plan) break;
    }
    return trace;
  };
  // Gap stop + honk + bypass: player standing in the lane.
  const blocked = { speed: 7, stops: [],
    obstacles: [{ x: 30, z: 0, halfWidth: .45, halfLength: .5, honk: true, small: true }] };
  const [original, city] = configs.map(config => run(config, blocked));
  assert.deepEqual(city, original, 'gap/honk/bypass decisions identical');
  assert.ok(original.some(([, , honk]) => honk), 'honks while waiting');
  assert.equal(original.at(-1)[3], 'bypass', 'bypass planned after the wait');
  const stoppedAt = Number(original.at(-1)[0]);
  assert.ok(stoppedAt > 24 && stoppedAt < 27,
    'stops with the shared front clearance: ' + stoppedAt);
  // Gate stop: signal/junction stop position supplied as data.
  const gate = { speed: 7, stops: [40], obstacles: [] };
  const [gateOriginal, gateCity] = configs.map(config => run(config, gate));
  assert.deepEqual(gateCity, gateOriginal, 'gate braking identical');
  assert.ok(Math.abs(Number(gateOriginal.at(-1)[0]) - 40) < .5,
    'stops at the gate line: ' + gateOriginal.at(-1)[0]);
  // Variant cap is shared: a cyclist cruises at 4 in both runtimes.
  assert.equal(cruiseSpeed(11, 6, false), 4);
  assert.equal(cruiseSpeed(authoredCruise(60), 6, false), 4);
});
