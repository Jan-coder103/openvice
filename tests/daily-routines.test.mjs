import { test } from 'node:test';
import assert from 'node:assert/strict';
import { civicPlazaRoutineArea, civicVisitWalks, residentRoutineOffset, retailRoutineGap, routineFor, routineDirection, parkedRoutineIsHidden, trafficRoutineOffset } from '../src/gameplay/daily-routines.ts';
import { createRetailClock, sampleRetail } from '../src/gameplay/retail.ts';
import { DOWNTOWN_RETAIL, MARKET_RETAIL } from '../src/gameplay/island-retail.ts';
import { buildIslandMesh, sampleIsland, surfaceAt } from '../src/world/island.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { createResidents, RESIDENT_CAP } from '../src/pedestrians/index.ts';
import { TRAFFIC_CAP } from '../src/traffic/traffic.ts';
import { CIVIC, insideCivicSolid } from '../src/world/civic-square.ts';

test('admission preferences follow the four phases within the actor caps', () => {
  const limits = { dawn: [10,4], day: [15,10], dusk: [10,4], night: [5,2] };
  for (const [phase, expected] of Object.entries(limits)) {
    assert.deepEqual([routineFor(phase).residents, routineFor(phase).traffic],expected);
    assert.ok(routineFor(phase).residents <= RESIDENT_CAP);
    assert.ok(routineFor(phase).traffic <= TRAFFIC_CAP);
  }
  assert.ok(routineFor('day').traffic > routineFor('night').traffic);
  assert.ok(routineFor('day').residents > routineFor('night').residents);
  assert.ok(trafficRoutineOffset('day', {lane:{kind:'boulevard'}}) < trafficRoutineOffset('day', {lane:{kind:'local'}}));
  const x = 225, z = sampleIsland(x).spine;
  assert.equal(routineDirection('dawn', {x,z:z+15}, {x,z:z+24}), 1);
  assert.equal(routineDirection('dusk', {x,z:z+15}, {x,z:z+24}), -1);
});

test('night changes new admissions, not already visible residents', () => {
  const view = { min:{x:-4,z:1}, max:{x:18,z:21} }, center = {x:7,z:12};
  const residents = createResidents(() => ({move(){},dispose(){}}));
  const run = (phase, frames) => {
    for (let i=0; i<frames; ++i) {
      residents.step(.33,[],()=>true);
      residents.update(center,view,[],()=>true,phase);
    }
    return residents.snapshot().live.map(a=>a.id);
  };
  const atNight = run('night',30);
  assert.ok(atNight.length > 0 && atNight.length <= routineFor('night').residents);
  const day = run('day',60);
  assert.ok(day.length > atNight.length && day.length <= RESIDENT_CAP);
  assert.deepEqual(run('night',5),day);
  residents.dispose();
});

test('a visit completes across a phase change, pauses at night, and resumes at midday', () => {
  const clock = createRetailClock(), site = MARKET_RETAIL, {id} = site;
  const first = site.routes[0][0].seconds, period = site.routes[0].reduce((n,l)=>n+l.seconds,0);
  const sample = (zone) => sampleRetail(site,clock.seconds(id),zone,clock.onBreak(id));
  clock.advanceVisit(site,first+.01,0);
  const shopper = sample('interior').find(a=>a.id.endsWith(':customer'));
  assert.ok(shopper);
  clock.advanceVisit(site,.2,routineFor('night').retailGap);
  assert.equal(sample('interior').find(a=>a.id.endsWith(':customer')).id,shopper.id);
  clock.advanceVisit(site,period-clock.seconds(id),routineFor('night').retailGap);
  assert.equal(clock.onBreak(id),true);
  assert.equal(sample('interior').length,1); // staff remains available
  assert.equal(sample('exterior').length,0);
  clock.advanceVisit(site,.02,0);
  assert.equal(sample('exterior')[0].id,shopper.id);
});

test('overnight pull-offs stay clear, non-overlapping, and do not add ordinary drivable slots', () => {
  const plan = createParkingPlan('island-v1',true);
  assert.deepEqual(plan.sites,createParkingPlan('island-v1').sites);
  assert.ok(plan.overnight.length >= 5);
  for (const [i,site] of plan.overnight.entries()) {
    assert(site.id.startsWith('overnight:'));
    assert.equal(surfaceAt(site.approach),'concrete');
    for (const other of [...plan.sites,...plan.overnight.slice(i+1)]) {
      const a = site.bounds, b = other.bounds;
      assert(a.max.x <= b.min.x || a.min.x >= b.max.x || a.max.z <= b.min.z || a.min.z >= b.max.z);
    }
    assert.equal(parkedRoutineIsHidden(site.bounds,site.bounds),false);
  }
  const site = plan.overnight[0], [x,,z] = site.pose.position;
  const bounds = { min:{x:x-10,z:z-10},max:{x:x+10,z:z+10} };
  const blank = buildIslandMesh(bounds), pads = buildIslandMesh(bounds,'tile',undefined,[],true,[site]);
  assert.equal(pads.parkedColliders,undefined);
  assert.equal(pads.fallbacks?.some(f=>f.id===site.id) ?? false,false);
  assert.deepEqual(pads.collider,blank.collider);
});

test('F108 lunch favors inbound dining traffic, dusk favors the square and night stays quiet', () => {
  const x = 1130, z = -175;
  const incoming = { x,z,dx:1,dz:0,lane:{kind:'boulevard'} };
  const away = {...incoming,dx:-1};
  assert.ok(trafficRoutineOffset('day',incoming) < trafficRoutineOffset('day',away));
  assert.ok(trafficRoutineOffset('day',incoming) < trafficRoutineOffset('night',incoming));
  assert.ok(residentRoutineOffset('dusk',CIVIC.center) < residentRoutineOffset('day',CIVIC.center));
  assert.ok(residentRoutineOffset('dusk',CIVIC.center) < residentRoutineOffset('night',CIVIC.center));
  assert.equal(trafficRoutineOffset('day',{...incoming,x:190}),0);
  assert.equal(retailRoutineGap('dusk',MARKET_RETAIL.id),routineFor('dusk').retailGap);
});

test('F108 paved dusk approaches produce more plaza visitors without raising the resident cap', () => {
  for (const q of civicVisitWalks.flat()) {
    assert.equal(surfaceAt(q),'concrete');
    assert.equal(insideCivicSolid(q,.29),false);
  }
  const viewer = CIVIC.preview.square;
  const view = { min:{x:viewer.x-9,z:viewer.z-13},max:{x:viewer.x+9,z:viewer.z+14} };
  const samplePhase = phase => {
    const residents = createResidents(() => ({move(){},dispose(){}}));
    let peak = 0, idle = 0;
    for (let i=0;i<180;i++) {
      residents.step(.15,[],()=>true);
      residents.update(viewer,view,[],()=>true,phase);
      const live = residents.snapshot().live, plaza = live.filter(civicPlazaRoutineArea);
      assert.ok(live.length<=routineFor(phase).residents);
      peak = Math.max(peak,plaza.length);
      idle += plaza.filter(p=>p.motion==='idle').length;
    }
    residents.dispose();
    return {peak,idle};
  };
  const day = samplePhase('day'), dusk = samplePhase('dusk'), night = samplePhase('night');
  assert.ok(dusk.peak > day.peak, JSON.stringify({day,dusk,night}));
  assert.ok(dusk.idle > day.idle);
  assert.equal(night.peak,0);
});

test('F108 the diner seats one dusk visitor and a phase change lets the visit finish', () => {
  const diner = DOWNTOWN_RETAIL.find(shop=>shop.id==='sunline-diner');
  const clock = createRetailClock();
  assert.equal(retailRoutineGap('dusk',diner.id),0);
  assert.ok(retailRoutineGap('night',diner.id)>retailRoutineGap('day',diner.id));
  const route = diner.routes[0], sit = route.findIndex(leg=>leg.activity==='sit');
  const elapsed = route.slice(0,sit).reduce((sum,leg)=>sum+leg.seconds,0);
  const actors = () => sampleRetail(diner,clock.seconds(diner.id),'interior',clock.onBreak(diner.id));
  clock.advanceVisit(diner,elapsed+1,retailRoutineGap('dusk',diner.id));
  assert.deepEqual(actors().map(a=>a.activity),['staff','sit']);
  const customer = actors()[1];
  clock.advanceVisit(diner,.5,retailRoutineGap('night',diner.id));
  assert.equal(actors()[1].id,customer.id);
  clock.advanceVisit(diner,route.reduce((sum,leg)=>sum+leg.seconds,0)-clock.seconds(diner.id),retailRoutineGap('night',diner.id));
  assert.deepEqual(actors().map(a=>a.activity),['staff']);
});
