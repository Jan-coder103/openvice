import { test } from 'node:test';
import assert from 'node:assert/strict';
import {createVehicleJobs} from '../src/gameplay/vehicle-jobs.ts';
import {createWallet} from '../src/gameplay/wallet.ts';
import {islandVehicleJobs} from '../src/world/vehicle-jobs.ts';
import {createParkingPlan} from '../src/world/parking.ts';
import {DISTRICT_BUILDINGS,surfaceAt} from '../src/world/island.ts';

const routes=islandVehicleJobs(createParkingPlan('island-v1').sites);
const [a,b]=routes;
test('F059 two distinct attempts pay once each, including a repeat of the same route',()=>{
  const wallet=createWallet(), jobs=createVehicleJobs(routes,wallet.credit);
  for(const id of [11,23]){
    assert.equal(jobs.accept(a,a.offer),true);
    assert.equal(jobs.accept(b,b.offer),false);
    assert.equal(jobs.boarded(a.siteId,id),true);
    assert.equal(jobs.canHandover(id,a.dropoff,.2,0),true);
    assert.equal(jobs.handover(id,a.dropoff),true);
    assert.equal(jobs.handover(id,a.dropoff),false);
  }
  assert.equal(wallet.snapshot().balance,400);
  assert.equal(jobs.snapshot().completed,2);
});
test('F059 wrong site/body, moving chassis and wrong drop do not qualify',()=>{
  const wallet=createWallet(), jobs=createVehicleJobs(routes,wallet.credit);
  assert.equal(jobs.accept(a,b.offer),false);
  assert.equal(jobs.accept(a,a.offer),true);
  assert.equal(jobs.boarded(b.siteId,99),false);
  assert.equal(jobs.canHandover(99,a.dropoff,0,0),false);
  assert.equal(jobs.boarded(a.siteId,14),true);
  assert.equal(jobs.boarded(a.siteId,15),false);
  for(const [id,p,speed,turn] of [[15,a.dropoff,0,0],[14,b.dropoff,0,0],[14,a.dropoff,1,0],[14,a.dropoff,0,.4]])
    assert.equal(jobs.canHandover(id,p,speed,turn),false);
  assert.equal(jobs.handover(15,a.dropoff),false);
  assert.equal(wallet.snapshot().balance,0);
});
test('F059 cancel or vehicle loss clears the award and never completes a replacement chassis',()=>{
  const wallet=createWallet(), jobs=createVehicleJobs(routes,wallet.credit);
  jobs.accept(a,a.offer);jobs.boarded(a.siteId,10);
  assert.equal(jobs.cancel(),true);
  assert.equal(jobs.handover(10,a.dropoff),false);
  jobs.accept(a,a.offer);jobs.boarded(a.siteId,20);
  jobs.fail('Vehicle lost. Pick another job.');
  assert.equal(jobs.active(),null);
  assert.equal(jobs.snapshot().notice,'Vehicle lost. Pick another job.');
  assert.equal(jobs.handover(21,a.dropoff),false);
  assert.equal(wallet.snapshot().balance,0);
  jobs.step(4);
  assert.equal(jobs.notice(),null);
  assert.equal(jobs.accept(b,b.offer),true);
});
test('F059 authored land car bays and handoffs stay on open beach frontages',()=>{
  assert.equal(routes.length,2);
  for(const {offer,dropoff} of routes){
    assert.equal(surfaceAt(offer),'concrete');
    assert.ok(['grass','sand','concrete'].includes(surfaceAt(dropoff)));
    assert.ok(!DISTRICT_BUILDINGS.some(({bounds:p})=>dropoff.x>=p.min.x&&dropoff.x<=p.max.x&&dropoff.z>=p.min.z&&dropoff.z<=p.max.z));
  }
});
