import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFishing } from '../src/gameplay/fishing.ts';
import { FISHING_SPOTS,fishingSpotAt } from '../src/world/fishing-spots.ts';
import { ANGLER_POINT } from '../src/world/neighborhood-sites.ts';
import { surfaceAt } from '../src/world/island.ts';
import { decodeProgress } from '../src/gameplay/local-save.ts';

test('F088 distinct supported fishing spots reach open water',()=>{
  assert.equal(fishingSpotAt(ANGLER_POINT),undefined);
  for(const spot of FISHING_SPOTS) {
    assert.equal(fishingSpotAt(spot.stand),spot);
    assert.equal(surfaceAt(spot.water),'water');
  }
});
test('F088 catch once after a bite, miss early/late, and cancel on movement',()=>{
  const spot=FISHING_SPOTS[0],p=spot.stand;
  let catches=0;
  const fishing=createFishing(()=>catches++);
  const start=()=>fishing.interact(spot,p,.92);
  const step=(s,point=p)=>fishing.step(s,point,true);
  start();step(.6); assert.equal(fishing.state().stage,'waiting');
  step(2.6);assert.equal(fishing.state().stage,'bite');
  start();start();assert.equal(catches,1);
  step(2);start();start();assert.equal(fishing.state().stage,'missed');
  step(2);start();step(.6);step(5);step(2.5);
  assert.equal(fishing.state().stage,'missed');assert.equal(catches,1);
  step(2);start();step(.1,{...p,x:p.x+.5});assert.equal(fishing.state(),undefined);
});
test('F088 saves validated catches without requiring a field from old saves',()=>{
  const saved={version:1,place:null,balance:0,completedDeliveries:[],vehicleDeliveries:0,garage:null};
  assert.deepEqual(decodeProgress(JSON.stringify(saved)),saved);
  assert.equal(decodeProgress(JSON.stringify({...saved,fishCaught:3})).fishCaught,3);
  assert.throws(()=>decodeProgress(JSON.stringify({...saved,fishCaught:-1})),/catch count/);
});
