import test from 'node:test';
import assert from 'node:assert/strict';
import { CHARTER_PIER } from '../src/world/charter-pier.ts';
import { BOAT_HALF, PUBLIC_BOAT, CHARTER_BOAT, canDockBoat } from '../src/world/boating.ts';
import { DOCK, surfaceAt } from '../src/world/island.ts';
import { decodeProgress } from '../src/gameplay/local-save.ts';

test('F084 the new pier is connected and its second boat has a clear water approach',()=>{
  const { customer, boarding, berth } = CHARTER_PIER;
  for(let x=DOCK.center;x<=boarding.x;x+=.2) assert.equal(surfaceAt({x,z:customer.z}),'wood');
  for(let z=customer.z;z>=boarding.z;z-=.25) assert.equal(surfaceAt({x:boarding.x,z}),'wood');
  for(const x of [berth.x-BOAT_HALF.x,berth.x+BOAT_HALF.x]) {
    for(let z=berth.z+BOAT_HALF.z;z>=berth.z-12;z-=.125)
      assert.equal(surfaceAt({x,z}),'water',JSON.stringify({x,z}));
  }
  const stopped={vx:0,vz:0,yawRate:0};
  assert.equal(canDockBoat(berth,Math.PI,stopped,CHARTER_BOAT.berth),true);
  assert.equal(canDockBoat(berth,Math.PI,stopped,PUBLIC_BOAT.berth),false);
  assert.equal(canDockBoat(berth,Math.PI,{...stopped,vz:1},CHARTER_BOAT.berth),false);
  assert.notEqual(CHARTER_BOAT.placement.id,PUBLIC_BOAT.placement.id);
});

test('F084 charter state is optional in old V1 saves and invalid values are rejected',()=>{
  const old = { version:1, place:null, balance:150, completedDeliveries:[], vehicleDeliveries:0, garage:null };
  const decode = (extra={})=>decodeProgress(JSON.stringify({...old,...extra}));
  assert.deepEqual(decode(),old);
  assert.equal(decode({marinaCharter:'owned'}).marinaCharter,'owned');
  assert.equal(decode({marinaCharter:'rented'}).marinaCharter,'rented');
  assert.throws(()=>decode({marinaCharter:'free'}),/Invalid marina charter/);
});

test('F115 jet ski rental is optional in old saves and invalid values are rejected',()=>{
  const old = { version:1, place:null, balance:150, completedDeliveries:[], vehicleDeliveries:0, garage:null };
  const decode = (extra={})=>decodeProgress(JSON.stringify({...old,...extra}));
  assert.equal(decode().jetSkiRented,undefined);
  assert.equal(decode({jetSkiRented:true}).jetSkiRented,true);
  assert.throws(()=>decode({jetSkiRented:false}),/Invalid jet ski rental/);
  assert.throws(()=>decode({jetSkiRented:'rented'}),/Invalid jet ski rental/);
});
