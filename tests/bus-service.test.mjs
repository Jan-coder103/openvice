import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BUS_STOPS,BUS_SHELTERS,BUS_PAD_HALF_WIDTH,BUS_PAD_HALF_DEPTH,busStopPaint,shelterPoint} from '../src/world/bus-stops.ts';
import {surfaceAt,curbHeightAt,isInsideBuildingSolid,samplePedestrianWalks} from '../src/world/island.ts';
import {createSceneryPlan} from '../src/world/scenery.ts';
import {createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {createJunctionPlans} from '../src/traffic/junctions.ts';
import {BUS_DWELL_SECONDS,canAdmitServiceBus,createBusService,planBusStops} from '../src/traffic/bus-service.ts';
import {trafficCommand,TRAFFIC_CAP} from '../src/traffic/traffic.ts';

const plans=createJunctionPlans(createLaneGraph()),routes=planBusStops(plans);

test('F112 four served shelters sit at a curb, on the right, and clear of every junction gate',()=>{
  assert.equal(routes.size,4);
  const props=createSceneryPlan('island-v1').placements;
  assert.equal(props.filter(p=>p.model==='bus-shelter-f786b4').length,14);
  for(const s of BUS_STOPS){
    const route=routes.get(s.lane);
    assert.ok(route,s.id);
    assert.ok(Math.hypot(s.paint[0]-route.target.x,s.paint[1]-route.target.z)<.05);
    assert.equal(surfaceAt(s),'concrete');
    assert.ok(curbHeightAt(s)>0);
    assert.ok(!isInsideBuildingSolid(s,1.15));
    const {gates,lane}=plans.get(s.lane);
    assert.ok(gates.every(g=>route.progress<=g.enter-11||route.progress>=g.exit+11));
    const a=sampleLane(lane,route.progress);
    for(const dx of [-1.12,1.12])for(const dz of [-4.62,4.62])
      assert.equal(surfaceAt({x:a.x+a.dx*dz+a.dz*dx,z:a.z+a.dz*dz-a.dx*dx}),'asphalt');
    const prop=props.find(p=>p.id===s.shelter);
    const shelter=BUS_SHELTERS.find(a=>a.id===s.shelter);
    assert.deepEqual(prop.position,[shelter.x,.032,shelter.z]);
    const dx=s.x-shelter.x,dz=s.z-shelter.z;
    assert.ok(dx*Math.sin(shelter.yaw)+dz*Math.cos(shelter.yaw)>1.9,'curb point stays road-side');
    assert.ok(Math.abs(dx*Math.cos(shelter.yaw)-dz*Math.sin(shelter.yaw))<4,'shelter remains alongside the stopped bus');
    assert.ok(!prop.optional);
    assert.ok(canAdmitServiceBus(route,lane,route.progress-30,s));
    assert.ok(!canAdmitServiceBus(route,lane,route.progress-5,s));
  }
  assert.ok(busStopPaint().every(poly=>poly.every(p=>surfaceAt(p)==='asphalt')));
});

test('F112 every shelter and its entire pad are behind, not on, the public sidewalk',()=>{
  const props=createSceneryPlan('island-v1').placements;
  const paths=samplePedestrianWalks();
  for(const shelter of BUS_SHELTERS){
    const u=BUS_PAD_HALF_WIDTH,v=BUS_PAD_HALF_DEPTH;
    const contains=(a,margin=0)=>{
      const x=a.x-shelter.x,z=a.z-shelter.z,c=Math.cos(shelter.yaw),s=Math.sin(shelter.yaw);
      return Math.abs(x*c-z*s)<=u+margin&&Math.abs(x*s+z*c)<=v+margin;
    };
    for(let i=0;i<=8;i++)for(let j=0;j<=4;j++){
      const p=shelterPoint(shelter,(i/4-1)*u,(j/2-1)*v);
      assert.equal(curbHeightAt(p),0,shelter.id);
      assert.equal(surfaceAt(p),'concrete',shelter.id);
      assert.ok(!isInsideBuildingSolid(p,.08),shelter.id);
    }
    assert.ok(!paths.some(path=>path.some(p=>contains(p,.4))),shelter.id);
    assert.ok(!props.some(p=>p.id.startsWith('street:')&&p.model!=='bus-shelter-f786b4'
      &&contains({x:p.position[0],z:p.position[2]},.55)),shelter.id);
    const roadFacing = Array.from({length:14},(_,i)=>shelterPoint(shelter,0,v+.15+i*.16));
    assert.ok(roadFacing.some(p=>curbHeightAt(p)>0),`${shelter.id} adjacent sidewalk`);
  }
});

test('F112 only a true stop starts a dwell, and departure uses the old obstacle brake',()=>{
  const s=routes.get('downtown-north:west'),lane=plans.get(s.lane).lane,bus=createBusService(s);
  assert.equal(bus.step(s.progress-50,s.target,7,.1),undefined);
  assert.equal(bus.step(s.progress-19,s.target,7,.1),s.progress);
  assert.equal(bus.step(s.progress-5,{x:s.target.x+5,z:s.target.z},0,3),s.progress);
  assert.equal(bus.snapshot().phase,'approach','a queue is not an arrival');
  assert.equal(bus.step(s.progress-.09,s.target,0,.1),s.progress);
  assert.equal(bus.snapshot().phase,'dwell');
  assert.equal(bus.step(s.progress-.09,s.target,0,BUS_DWELL_SECONDS-.05),s.progress);
  assert.equal(bus.step(s.progress-.09,s.target,0,.06),undefined);
  assert.equal(bus.snapshot().phase,'served');
  assert.equal(bus.step(s.progress,s.target,0,1),undefined);
  const ph=sampleLane(lane,s.progress+6);
  const ahead=trafficCommand(lane,s.progress,s.target,-Math.PI/2,{vx:0,vz:0},
    [{x:ph.x,z:ph.z,halfLength:2.1,halfWidth:1.2}],1/60,{speedCap:7,frontClearance:5.37});
  assert.equal(Math.hypot(ahead.vx,ahead.vz),0);
  const open=trafficCommand(lane,s.progress,s.target,-Math.PI/2,{vx:0,vz:0},[],1/60,{speedCap:7,frontClearance:5.37});
  assert.ok(open.vx<0);
});

test('F112 late or blocked arrivals and pushed buses never hold a stop indefinitely',()=>{
  const s=routes.get('boulevard:west:1');
  const late=createBusService(s);
  // speed^2/6 normal braking: 8 m is too late at 7 m/s.
  assert.equal(late.step(s.progress-8,s.target,7,.1),undefined);
  assert.equal(late.snapshot().phase,'skipped');
  const later=createBusService(s);
  assert.equal(later.step(s.progress-.3,s.target,6,.1),undefined);
  assert.equal(later.snapshot().phase,'skipped');
  const stalled=createBusService(s);
  stalled.step(s.progress-8,s.target,0,.1);
  assert.equal(stalled.step(s.progress-8,s.target,0,24),undefined);
  assert.equal(stalled.snapshot().phase,'skipped');
  const bumped=createBusService(s);
  bumped.step(s.progress-6,s.target,0,.1);
  bumped.step(s.progress-.1,s.target,0,.1);
  assert.equal(bumped.snapshot().phase,'dwell');
  assert.equal(bumped.step(s.progress-.1,{x:s.target.x+4,z:s.target.z},2,.1),undefined);
});

test('F112 normal offscreen admission puts a real bus on a served route without reserving another slot',async()=>{
  const {createLocalTraffic}=await import('../src/traffic/residency.ts');
  const {createPhysicsSimulation,initializePhysicsDependency}=await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const dt=1/60,sim=createPhysicsSimulation(dt);
  const scene={addVehicle:()=>({dispose(){}}),moveVehicle(){},setVehicleNightState(){},
    addResident:()=>({dispose(){},move(){}})};
  const director=createLocalTraffic(sim,scene);
  const {x,z}=BUS_STOPS[0],player={x,z};
  const bounds={min:{x:x-22,z:z-17},max:{x:x+22,z:z+17}};
  let observed, progressed=false;
  try {
    for(let i=0;i<1200;i++){
      director.update(player,bounds,0,i*dt,[],()=>true,'day');
      director.beforeStep([],dt);
      sim.step();
      director.afterStep();
      const state=director.snapshot();
      assert.equal(state.limit,TRAFFIC_CAP);
      assert.ok(state.live.length<=TRAFFIC_CAP);
      const bus=state.live.find(v=>v.bus?.id===BUS_STOPS[0].id);
      if(!observed&&bus) {
        observed=bus.id;
        assert.ok(Math.hypot(bus.pose.position.x-x,bus.pose.position.z-z)>33);
      }
      if(bus?.id===observed&&bus?.bus.phase==='served'){
        progressed=true;break;
      }
    }
    assert.ok(observed,'normal mode admitted a route bus');
    assert.ok(progressed,'the same real body completed its stop');
  } finally {director.dispose();sim.dispose();}
});
