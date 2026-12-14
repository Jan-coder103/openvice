import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routineFor, routineDirection, parkedRoutineIsHidden, trafficRoutineOffset } from '../src/gameplay/daily-routines.ts';
import { createRetailClock, sampleRetail } from '../src/gameplay/retail.ts';
import { MARKET_RETAIL } from '../src/gameplay/island-retail.ts';
import { buildIslandMesh, sampleIsland, surfaceAt } from '../src/world/island.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { createResidents, RESIDENT_CAP } from '../src/pedestrians/index.ts';
import { TRAFFIC_CAP } from '../src/traffic/traffic.ts';

test('admission preferences follow the four phases without raising caps', () => {
  for (const phase of ['dawn','day','dusk','night']) {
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
  assert.equal(run('night',15).length,2);
  const day = run('day',15);
  assert.ok(day.length > 2);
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
