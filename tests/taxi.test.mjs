import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTaxiRide, canStopTaxiAt, isTaxiStopped, taxiStopTarget } from '../src/traffic/taxi.ts';

test('F046 the driver remains an NPC during boarding, ride, and safe dropoff', () => {
  const taxi = createTaxiRide('traffic:1', { position: [0,1,0], yaw: 0 });
  assert.deepEqual(taxi.snapshot(), { occupants: { driver: 'npc:traffic:1' }, phase: 'available' });
  assert(taxi.hail(20));
  assert.equal(taxi.snapshot().phase,'pickup');
  taxi.tick(13);
  assert.equal(taxi.stop(),null);
  assert(taxi.hail(20));
  assert(taxi.board());
  assert(!taxi.board());
  assert(!taxi.hail(25));
  assert.deepEqual(taxi.snapshot(), { occupants: { driver: 'npc:traffic:1', passenger: 'player' }, phase: 'riding' });
  taxi.requestExit(45);
  taxi.requestExit(50);
  assert.equal(taxi.stop(),45);
  taxi.cancelExit();
  assert.equal(taxi.snapshot().phase,'riding');
  taxi.requestExit(48);
  assert(taxi.leave(48));
  assert(!taxi.hasPassenger());
  assert.deepEqual(taxi.snapshot().occupants,{ driver: 'npc:traffic:1' });
  taxi.tick(3);
  assert.equal(taxi.stop(),null);
  taxi.dispose();
  assert.deepEqual(taxi.snapshot().occupants,{});
});

test('F046 taxi braking targets avoid junctions and unsafe-speed transfers', () => {
  const gates = [{enter:20,exit:25},{enter:33,exit:37}];
  assert.equal(taxiStopTarget(4,4,80,gates),6.5);
  assert.equal(taxiStopTarget(13,5,80,gates),43);
  assert(!canStopTaxiAt(41,gates));
  assert(canStopTaxiAt(43,gates));
  assert.equal(taxiStopTarget(13,5,43,gates),null);
  assert(!isTaxiStopped({vx:.3,vz:.3,yawRate:0}));
  assert(!isTaxiStopped({vx:0,vz:0,yawRate:.21}));
  assert(isTaxiStopped({vx:.1,vz:.2,yawRate:.05}));
});

test('F046 ordinary spawning offers a single taxi within the existing traffic cap', async () => {
  const {createLocalTraffic} = await import('../src/traffic/residency.ts');
  const {initializePhysicsDependency,createPhysicsSimulation} = await import('../src/physics/index.ts');
  await initializePhysicsDependency();
  const dt = 1/60;
  const simulation = createPhysicsSimulation(dt);
  const traffic = createLocalTraffic(simulation, { addVehicle() { return { dispose() {} }; }, moveVehicle() {} }, false, 'normal');
  const player = {x:-4,z:5};
  const view = {min:{x:-25,z:-24},max:{x:25,z:25}};
  try {
    traffic.update(player,view,0,0,[],()=>true);
    assert.equal(traffic.snapshot().live.filter(actor => actor.taxi).length,1);
    for (let step=0; step<60*20; step++) {
      traffic.update(player,view,0,step*dt,[],()=>true);
      traffic.beforeStep([],dt);
      simulation.step();
      traffic.afterStep();
      const state = traffic.snapshot();
      assert(state.live.length <= state.limit);
      assert(state.live.filter(actor => actor.taxi).length <= 1);
    }
    assert(traffic.snapshot().live.some(actor => actor.taxi));
  } finally { traffic.dispose(); simulation.dispose(); }
});
