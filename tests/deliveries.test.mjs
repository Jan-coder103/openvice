import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeliveries, deliveryBonus, deliveryParSeconds } from '../src/gameplay/deliveries.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { ISLAND_DELIVERIES } from '../src/world/deliveries.ts';
import { DISTRICT_BUILDINGS, surfaceAt } from '../src/world/island.ts';

const delivery=ISLAND_DELIVERIES[0];
test('F087 requires pickup, pays base plus speed bonus once, then offers the next job',()=>{
  const wallet=createWallet(), missions=createDeliveries(ISLAND_DELIVERIES,wallet.credit);
  assert.equal(missions.objective().kind,'pickup');
  assert.equal(missions.objective().delivery.id,delivery.id);
  assert.equal(missions.interact(delivery.dropoff),false);
  assert.equal(missions.interact(delivery.pickup),true);
  assert.equal(missions.objective().kind,'dropoff');
  assert.equal(missions.interact(delivery.pickup),false);
  missions.step(10);
  assert.equal(missions.objective().elapsed,10);
  assert.equal(missions.interact(delivery.dropoff),true);
  assert.equal(wallet.snapshot().balance,delivery.reward+deliveryBonus(delivery));
  // No double payment for the same handover; the next route is on offer.
  assert.equal(missions.interact(delivery.dropoff),false);
  assert.equal(wallet.snapshot().balance,delivery.reward+deliveryBonus(delivery));
  assert.equal(missions.objective().kind,'pickup');
  assert.equal(missions.objective().delivery.id,ISLAND_DELIVERIES[1].id);
  assert.equal(missions.snapshot().jobsDone,1);
  assert.deepEqual(missions.snapshot().completed,[delivery.id]);
});

test('F087 a slow delivery still pays the base reward after the bonus expires',()=>{
  const wallet=createWallet(), missions=createDeliveries(ISLAND_DELIVERIES,wallet.credit);
  missions.interact(delivery.pickup);
  missions.step(deliveryParSeconds(delivery)+30);
  assert.equal(missions.objective().bonusLeft,0);
  assert.equal(missions.interact(delivery.dropoff),true);
  assert.equal(wallet.snapshot().balance,delivery.reward);
});

test('F087 cancelling pays nothing and re-offers the same job',()=>{
  const wallet=createWallet(), missions=createDeliveries(ISLAND_DELIVERIES,wallet.credit);
  assert.equal(missions.cancel(),false);
  missions.interact(delivery.pickup);
  assert.equal(missions.cancel(),true);
  assert.equal(wallet.snapshot().balance,0);
  assert.equal(missions.objective().kind,'pickup');
  assert.equal(missions.objective().delivery.id,delivery.id);
  // Jobs are repeatable and never exhausted: a full rotation pays every route.
  for(let i=0;i<ISLAND_DELIVERIES.length;i++){
    const offer=missions.objective().delivery;
    missions.interact(offer.pickup);
    missions.interact(offer.dropoff);
  }
  assert.equal(missions.snapshot().jobsDone,ISLAND_DELIVERIES.length);
  assert.equal(missions.objective().kind,'pickup');
  assert.ok(wallet.snapshot().balance>0);
});

test('F087 restored completions resume the rotation and a refused credit keeps the job',()=>{
  const wallet=createWallet();
  const restored=createDeliveries(ISLAND_DELIVERIES,wallet.credit,[delivery.id,ISLAND_DELIVERIES[1].id,'unknown-id']);
  assert.equal(restored.objective().delivery.id,ISLAND_DELIVERIES[2].id);
  assert.deepEqual(restored.snapshot().completed,[delivery.id,ISLAND_DELIVERIES[1].id]);
  const retry=createDeliveries([delivery],()=>false);
  retry.interact(delivery.pickup);retry.interact(delivery.dropoff);
  assert.equal(retry.objective().kind,'dropoff');
  assert.equal(retry.snapshot().jobsDone,0);
  assert.throws(()=>createDeliveries([delivery,delivery],wallet.credit),/Invalid delivery/);
});

test('F087 every route runs from the supermarket to a real concrete frontage',()=>{
  assert.ok(ISLAND_DELIVERIES.length>=5);
  const destinations=new Set();
  for(const route of ISLAND_DELIVERIES){
    assert.deepEqual(route.pickup,delivery.pickup);
    assert.equal(route.pickup.name,'Supermarket');
    assert.ok(!destinations.has(route.dropoff.name),route.dropoff.name);
    destinations.add(route.dropoff.name);
    for(const name of ['pickup','dropoff']){
      const point=route[name];
      assert.equal(surfaceAt(point),'concrete',`${route.id} ${name}`);
      assert.equal(DISTRICT_BUILDINGS.some(({bounds:b})=>point.x>=b.min.x&&point.z>=b.min.z&&point.x<=b.max.x&&point.z<=b.max.z),false);
    }
    // Pay and par time grow with distance and stay in a sane band.
    const metres=Math.hypot(route.dropoff.x-route.pickup.x,route.dropoff.z-route.pickup.z);
    assert.ok(metres>=60&&metres<=200,`${route.id} ${metres}m`);
    assert.ok(route.reward>=50&&route.reward<=120,`${route.id} $${route.reward}`);
    assert.ok(deliveryParSeconds(route)>=30&&deliveryParSeconds(route)<=60);
    assert.ok(deliveryBonus(route)>=25);
  }
});
