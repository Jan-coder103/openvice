import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createDeliveries } from '../src/gameplay/deliveries.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { ISLAND_DELIVERIES } from '../src/world/deliveries.ts';
import { DISTRICT_BUILDINGS, surfaceAt } from '../src/world/island.ts';

const delivery=ISLAND_DELIVERIES[0];
test('F058 requires pickup, can cancel and retry, and credits a real destination once',()=>{
  const wallet=createWallet(), missions=createDeliveries(ISLAND_DELIVERIES,wallet.credit);
  assert.equal(missions.objective().kind,'pickup');
  assert.equal(missions.interact(delivery.dropoff),false);
  assert.equal(missions.interact(delivery.pickup),true);
  assert.equal(missions.objective().kind,'dropoff');
  assert.equal(missions.interact(delivery.pickup),false);
  assert.equal(missions.cancel(),true);
  assert.equal(wallet.snapshot().balance,0);
  assert.equal(missions.cancel(),false);
  assert.equal(missions.interact(delivery.dropoff),false);
  assert.equal(missions.interact(delivery.pickup),true);
  assert.equal(missions.interact(delivery.dropoff),true);
  assert.equal(missions.interact(delivery.dropoff),false);
  assert.equal(missions.interact(delivery.pickup),false);
  assert.deepEqual(missions.snapshot(),{active:null,completed:[delivery.id],objective:null});
  assert.equal(wallet.snapshot().balance,150);
});

test('F058 subsequent definitions use their own destination and reward with one active job',()=>{
  const second={...delivery,id:'second',reward:75,pickup:{x:1,z:2,name:'Pickup'},dropoff:{x:10,z:12,name:'Dropoff'}};
  const wallet=createWallet(), missions=createDeliveries([delivery,second],wallet.credit);
  assert.equal(missions.interact(second.pickup),false);
  missions.interact(delivery.pickup);
  assert.equal(missions.interact(second.pickup),false);
  missions.interact(delivery.dropoff);
  missions.interact(second.pickup);missions.interact(second.dropoff);
  assert.equal(wallet.snapshot().balance,225);
  assert.throws(()=>createDeliveries([delivery,delivery],wallet.credit),/Invalid delivery/);
  const retry=createDeliveries([delivery],()=>false);
  retry.interact(delivery.pickup);retry.interact(delivery.dropoff);
  assert.equal(retry.objective().kind,'dropoff');
});

test('F058 both stops are outdoors on real concrete frontages',()=>{
  for(const name of ['pickup','dropoff']){
    const point=delivery[name];
    assert.equal(surfaceAt(point),'concrete');
    assert.equal(DISTRICT_BUILDINGS.some(({bounds:b})=>point.x>=b.min.x&&point.z>=b.min.z&&point.x<=b.max.x&&point.z<=b.max.z),false);
  }
});
