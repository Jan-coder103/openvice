import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWanted, coneFootprint, sees } from '../src/police/wanted.ts';
import { createPoliceRoutes, policeOffscreen } from '../src/police/routes.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { ISLAND_SPAWN, surfaceAt } from '../src/world/island.ts';

const place={x:0,y:1.2,z:5};
const seen={x:8,y:1.2,z:12};
const tick=(wanted,s,sight=null,area=false)=>{
  for(let i=0;i<Math.round(s*60);i++)wanted.step(1/60,sight,area);
};
test('F054 one-star offenses keep the incident point and dispatch after 20 simulated seconds',()=>{
  const wanted=createWanted();
  for(const offense of ['run-over','aircraft-theft','witnessed-theft','trespass']){
    wanted.report(offense, place);
    assert.equal(wanted.snapshot().stars,1);
  }
  tick(wanted,19.9);
  assert.ok(wanted.snapshot().dispatchSeconds>0);
  assert.equal(wanted.snapshot().searching,false);
  tick(wanted,.12);
  assert.equal(wanted.snapshot().dispatchSeconds,0);
  wanted.report('shot-npc',seen);
  assert.equal(wanted.snapshot().stars,2);
  assert.deepEqual(wanted.snapshot().incident,place);
  assert.equal(wanted.snapshot().lastSeen,null);
});

test('F054 a rolling ten-second window counts real pistol shots including exact boundary',()=>{
  const wanted=createWanted();
  for(let i=0;i<9;i++) wanted.pistol(place,false);
  assert.equal(wanted.snapshot().stars,0);
  tick(wanted,10);
  wanted.pistol(place,false);
  assert.equal(wanted.snapshot().reason,'gunfire');
  const late=createWanted();
  for(let i=0;i<9;i++)late.pistol(place,false);
  tick(late,10.05);
  late.pistol(place,false);
  assert.equal(late.snapshot().stars,0);
});

test('F054 reacquisition resets the timer; two stars take two separate 30-second periods',()=>{
  const wanted=createWanted();
  wanted.pistol(place,true);
  tick(wanted,21);
  tick(wanted,1,seen);
  assert.deepEqual(wanted.snapshot().lastSeen,seen);
  tick(wanted,26);
  assert.equal(wanted.snapshot().searching,true);
  assert.ok(Math.abs(wanted.snapshot().nextStarSeconds-4)<.05);
  tick(wanted,.1,place);
  assert.deepEqual(wanted.snapshot().lastSeen,place);
  assert.equal(wanted.snapshot().searching,false);
  tick(wanted,29.9);
  assert.equal(wanted.snapshot().stars,2);
  tick(wanted,.1);
  assert.equal(wanted.snapshot().stars,1);
  tick(wanted,30);
  assert.deepEqual(wanted.snapshot(),{stars:0,incident:null,lastSeen:null,visible:false,searching:false,nextStarSeconds:null,dispatchSeconds:null,reason:null});
});

test('F054 even an unreachable dispatch eventually expires without seeing a hidden player',()=>{
  const wanted=createWanted();
  wanted.report('aircraft-theft',place);
  tick(wanted,47);
  assert.equal(wanted.snapshot().searching,false);
  tick(wanted,31.1);
  assert.equal(wanted.snapshot().stars,0);
});

test('F054 real wall clips both the cone footprint and first-hit NPC recognition',async()=>{
  await initializePhysicsDependency();
  const physics=createPhysicsSimulation(1/60);
  try{
    const wall=physics.createCuboid({kind:'fixed',position:{x:0,y:1,z:3},halfExtents:{x:.8,y:2,z:.2}});
    const actor=physics.createResidentBody({x:0,y:.82,z:5},.29,.78);
    physics.step();
    const observer={point:{x:0,y:1.2,z:0},yaw:0,range:10,angle:.6};
    const clip=(a,b)=>physics.traceSight(a,b,[actor]);
    assert.equal(sees(observer,place,clip),false);
    assert.equal(sees(observer,{x:0,y:1,z:-5},clip),false);
    assert.equal(sees(observer,{x:0,y:9,z:5},clip),false);
    assert.ok(coneFootprint(observer,clip)[8].z<3);
    assert.equal(physics.traceCombat(observer.point,place,undefined,true).resident,undefined);
    physics.removeBody(wall);
    physics.step();
    assert.equal(sees(observer,place,clip),true);
    assert.equal(physics.traceCombat(observer.point,place,undefined,true).resident,actor);
    assert.equal(physics.traceCombat(observer.point,place,undefined,false).resident,undefined);
  }finally{physics.dispose();}
});

test('F054 response routes start offscreen on real island asphalt and approach a local incident',()=>{
  const roads=createPoliceRoutes(),p=ISLAND_SPAWN;
  const view={min:{x:p.x-30,z:p.z-20},max:{x:p.x+30,z:p.z+24}};
  const slots=roads.spawn(p,p,view);
  assert.ok(slots.length>0&&slots.length<=3);
  assert.ok(slots.every(s=>policeOffscreen(s.position,view)&&s.gap<s.d/2));
  for(const s of slots)
    for(const id of s.route)assert.equal(surfaceAt(roads.point(id)),'asphalt');
});

test('F054 a solid NPC struck by a dynamic car enters the existing fall and recovery',async()=>{
  const {createResidents, getResidentReactionInspection, sampleResident}=await import('../src/pedestrians/index.ts');
  await initializePhysicsDependency();
  const physics=createPhysicsSimulation(1/60);
  const fixture=getResidentReactionInspection(), p=sampleResident(fixture.path,fixture.progress,1);
  const locals=createResidents(()=>({move(){},dispose(){}}),{fixture,body(q){
    const token=physics.createResidentBody({...q,y:.81},.29,.78);
    return {token,move(){},clear:()=>true,touchesPlayer:()=>false,dispose:()=>physics.removeBody(token)};
  }});
  try{
    locals.update({...p,y:0},{min:{x:p.x-12,z:p.z-12},max:{x:p.x+12,z:p.z+12}},[],()=>true);
    const car=physics.createDrivingBody({position:{x:p.x-3,y:.75,z:p.z},
      halfExtents:{x:.8,y:.7,z:1.75},yaw:Math.PI/2,mass:1500});
    const wanted=createWanted();
    for(let i=0;i<45;i++){
      physics.setDrivingVelocity(car,{vx:5,vz:0,yawRate:0});
      physics.step();
      const hit=physics.getDrivingImpact(car);
      if(hit.speed>1.15 && locals.roadKnockdown(hit.bodies,physics.getPose(car).position)){
        wanted.report('run-over',physics.getPose(car).position);
        break;
      }
    }
    assert.equal(wanted.snapshot().reason,'run-over');
    assert.equal(wanted.snapshot().stars,1);
    assert.equal(locals.snapshot().live[0].reaction.stage,'fall');
    assert.equal(locals.roadKnockdown(physics.getDrivingImpact(car).bodies,physics.getPose(car).position),false);
  }finally{locals.dispose();physics.dispose();}
});

test('F054 officer holds close, reacts to a second star, pursues and searches without a constant spin',async()=>{
  const {createPolice}=await import('../src/police/index.ts');
  const DT=1/60;
  const target={...ISLAND_SPAWN,y:.85};
  await initializePhysicsDependency();
  const physics=createPhysicsSimulation(DT);
  physics.createCuboid({kind:'fixed',position:{x:0,y:-.2,z:0},halfExtents:{x:520,y:.2,z:260}});
  physics.step();
  const sequence=[.1,.4,.6,.35,.8,.99,.1,.75,.9,.13,.49,.79];
  let sample=0;
  let pose;
  const police=createPolice(physics,{
    addVehicle(){return {dispose(){}};}, moveVehicle(){}, setVehicleNightState(){},
    addResident(){return {move(p){pose=p;},dispose(){}};},
  },()=>sequence[sample++%sequence.length]);
  try {
    let avatar=target;
    const ready=()=>true;
    const view={min:{x:target.x-24,z:target.z-18},max:{x:target.x+24,z:target.z+22}};
    const steps=(n,update=false)=>{
      let hits=0;
      for(let f=0;f<n;f++){
        if(update)police.update(avatar,view,ready);
        police.beforeStep(DT,ready);
        physics.step();
        if(police.afterStep(DT,{point:avatar}))hits++;
      }
      return hits;
    };
    police.wanted.report('gunfire',target);
    for(let i=0;i<60&&!police.snapshot().officer;i++)steps(60,true);
    const initial=police.snapshot().officer;
    assert.ok(initial,'Cruiser deploys the responder through the ordinary dispatch paths');
    const d=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
    const point=(from,heading,distance)=>({x:from.x+Math.sin(heading)*distance,y:from.y,z:from.z+Math.cos(heading)*distance});
    avatar=point(initial.position,initial.yaw,3.8);
    assert.equal(steps(180),0,'one star never deals damage');
    const engaged=police.snapshot().officer;
    assert.ok(engaged.holding && d(engaged.position,avatar)>=.97 && d(engaged.position,avatar)<=1.05);
    const at=engaged.position;
    avatar=point(at,engaged.yaw,1.9);
    assert.equal(steps(30),0);
    assert.ok(d(police.snapshot().officer.position,at)<.01,'no restart inside the hysteresis band');

    police.wanted.report('shot-npc',avatar);
    const hits=steps(180);
    assert.ok(hits>=2 && hits<=3,'two-star contact deals bounded, spaced hits');
    avatar=point(at,engaged.yaw,4.2);
    steps(12);
    assert.ok(d(police.snapshot().officer.position,at)>.2 && !police.snapshot().officer.holding);
    steps(100);
    const chased=police.snapshot().officer;
    assert.ok(chased.holding);
    const seen=police.snapshot().lastSeen;
    avatar={...avatar,y:30}; // Out of both cones vertically, without moving the test world or target in X/Z.
    assert.equal(steps(12),0);
    assert.deepEqual(police.snapshot().lastSeen,seen);
    const samples=[];
    for(let i=0;i<420;i++){
      assert.equal(steps(1),0,'no hits without an officer sighting');
      samples.push(police.snapshot().officer.yaw);
    }
    const turns=samples.slice(1).map((a,i)=>Math.atan2(Math.sin(a-samples[i]),Math.cos(a-samples[i])));
    assert.ok(turns.filter(a=>Math.abs(a)<1e-8).length>80,'search pauses between turns');
    assert.ok(turns.some(a=>a>.02)&&turns.some(a=>a<-.02),'search turns in both directions');
    assert.ok(d(police.snapshot().officer.position,seen)<=1.12,'the search stays at the last known point');

    const officer=police.snapshot().officer;
    const heading=officer.yaw;
    const from={...point(officer.position,heading,-3.15),y:.76};
    const car=physics.createDrivingBody({position:from,halfExtents:{x:.8,y:.7,z:1.75},yaw:heading,mass:1500});
    let collided=false;
    for(let f=0;f<45&&!collided;f++){
      physics.setDrivingVelocity(car,{vx:5*Math.sin(heading),vz:5*Math.cos(heading),yawRate:0});
      physics.step();
      const impact=physics.getDrivingImpact(car);
      if(impact.speed>1.15)collided=police.roadKnockdown(impact.bodies,physics.getPose(car).position);
    }
    assert.ok(collided,'a real moving chassis can knock the officer down');
    police.render(1);
    assert.equal(pose.reaction.stage,'fall');
    assert.equal(police.roadKnockdown(physics.getDrivingImpact(car).bodies,from),false);
    physics.removeBody(car);
    steps(120);
    police.render(1);
    assert.equal(pose.reaction,undefined);
    assert.equal(police.snapshot().officer.reaction,null);
  }finally{police.dispose();physics.dispose();}
});

test('F148 police routes run on city lanes with declared continuations', async () => {
  const { createPoliceRoutes } = await import('../src/police/routes.ts');
  const lane = (id, points, next) => ({ id, kind: 'vehicle', points, next });
  const lanes = [
    lane('east', [{ x: -90, z: 2 }, { x: 90, z: 2 }], ['north']),
    lane('north', [{ x: 92, z: 0 }, { x: 92, z: -90 }], []),
    lane('west', [{ x: 90, z: -2 }, { x: -90, z: -2 }], []),
  ];
  const routes = createPoliceRoutes(lanes, { surfaceOk: () => true });
  const view = { min: { x: -20, z: -20 }, max: { x: 20, z: 20 } };
  const spawns = routes.spawn({ x: 0, z: 0 }, { x: 0, z: 10 }, view);
  assert.ok(spawns.length > 0, 'offscreen city spawn candidates');
  for (const spawn of spawns) {
    assert.ok(Math.abs(spawn.position.x) > 28 || Math.abs(spawn.position.z) > 28,
      'spawn offscreen');
    assert.ok(spawn.route.length > 3);
  }
  // Route from the east lane turns onto the north lane via `next`.
  const route = routes.route({ x: 80, z: 2 }, Math.PI / 2, { x: 92, z: -60 });
  assert.ok(route.length > 2);
  const end = routes.point(route.at(-1));
  assert.ok(Math.hypot(end.x - 92, end.z + 60) < 12, 'route reaches target area');
  // No lanes, no invented route.
  const empty = createPoliceRoutes([], {});
  assert.deepEqual(empty.spawn({ x: 0, z: 0 }, { x: 0, z: 0 }, view), []);
});

test('F148 review: officer disembarks and arrests on city support heights', async () => {
  const { createPolice } = await import('../src/police/index.ts');
  await initializePhysicsDependency();
  for (const height of [.25, 10]) {
    const physics = createPhysicsSimulation(1 / 60);
    // Real Rapier ground slab whose top is the city support height.
    physics.createCuboid({ kind: 'fixed', position: { x: 0, y: height - .5, z: 0 },
      halfExtents: { x: 120, y: .5, z: 60 } });
    const scene = {
      addVehicle: () => ({ dispose() {} }),
      addResident: () => ({ move() {}, dispose() {} }),
      moveVehicle() {}, setVehicleNightState() {},
    };
    const lanes = [{ id: 'main', kind: 'vehicle',
      points: [{ x: -90, z: 0 }, { x: 90, z: 0 }], next: [] }];
    const police = createPolice(physics, scene, () => .5, {
      routes: createPoliceRoutes(lanes, { surfaceOk: () => true }),
      groundY: () => height,
      standSupport: () => height,
      standLift: () => 0,
    });
    const player = { x: 0, y: height + .9, z: 4 };
    const view = { min: { x: -14, z: -14 }, max: { x: 14, z: 14 } };
    police.wanted.report('witnessed-theft', player);
    let officerSeen = false;
    for (let i = 0; i < 60 * 90 && !police.snapshot().arrest.arrested; i++) {
      police.update(player, view, () => true);
      police.beforeStep(1 / 60, () => true);
      physics.step();
      police.afterStep(1 / 60, { point: player });
      if (police.snapshot().officer) {
        officerSeen = true;
        assert.ok(Math.abs(police.snapshot().officer.position.y - height) < 1.4,
          'officer feet on support ' + height);
      }
    }
    assert.ok(officerSeen, 'officer created at support ' + height);
    assert.equal(police.snapshot().arrest.arrested, true,
      'arrest completes at support ' + height);
    assert.equal(police.snapshot().stars, 1);
    police.dispose(); physics.dispose();
  }
});

test('F148 review: city police route follows a ring, not the chord', () => {
  const lane = (id, points, next) => ({ id, kind: 'vehicle', points, next });
  const lanes = [
    lane('south', [{ x: -40, z: 40 }, { x: 40, z: 40 }], ['east']),
    lane('east', [{ x: 42, z: 38 }, { x: 42, z: -40 }], ['north']),
    lane('north', [{ x: 40, z: -42 }, { x: -40, z: -42 }], ['west']),
    lane('west', [{ x: -42, z: -40 }, { x: -42, z: 40 }], ['south']),
  ];
  const routes = createPoliceRoutes(lanes, { surfaceOk: () => true });
  const route = routes.route({ x: -38, z: 40 }, Math.PI / 2, { x: -40, z: -42 });
  const points = route.map(id => routes.point(id));
  assert.ok(points.length > 10, 'ring route has intermediate nodes');
  // Every node stays on the ring band; no diagonal across the middle.
  for (const p of points)
    assert.ok(Math.abs(Math.abs(p.x) - 41) < 3 || Math.abs(Math.abs(p.z) - 41) < 3,
      'node on ring: ' + JSON.stringify(p));
  const end = points.at(-1);
  assert.ok(Math.hypot(end.x + 40, end.z + 42) < 14, 'reaches far side');
});
