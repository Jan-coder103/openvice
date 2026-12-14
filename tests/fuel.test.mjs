import { test } from 'node:test';
import assert from 'node:assert/strict';
import { consumeFuel, fuelPower, fuelStatus, quoteFuel, confirmFuel } from '../src/gameplay/fuel.ts';
import { FUEL_BAY, FUEL_BAY_MARKS, isAtFuelBay, isUnderFuelCanopy } from '../src/world/fuel-station.ts';
import { isInsideBuildingSolid, surfaceAt, sampleIsland } from '../src/world/island.ts';
import { decodeProgress } from '../src/gameplay/local-save.ts';
import { createGarage } from '../src/gameplay/workshop.ts';
import { stepDriving, initialDrivingState } from '../src/vehicles/driving.ts';

test('F082 consumes resolved distance and leaves a slow reserve without weakening steering or brakes',()=>{
  let quarter = 1, whole = consumeFuel(1,1000);
  for (let i=0;i<4;i++) quarter=consumeFuel(quarter,250);
  assert.ok(Math.abs(quarter-whole)<1e-9);
  assert.equal(consumeFuel(whole,0),whole);
  assert.equal(consumeFuel(whole,Infinity),whole);
  assert.equal(consumeFuel(.001,100),0);
  assert.equal(fuelStatus(0),'reserve');
  assert.equal(fuelStatus(.2),'low');
  assert.equal(fuelStatus(.2001),'normal');

  const step = (state,input) => stepDriving(state,input,1/60,undefined,undefined,fuelPower(0,Math.hypot(state.vx,state.vz)));
  let car=initialDrivingState(0);
  for (let i=0;i<600;i++) car=step(car,{throttle:1,brake:0,steer:0});
  assert.ok(car.vz>2.5 && car.vz<4);
  const turned=step(car,{throttle:1,brake:0,steer:1});
  assert.ok(turned.yawRate>0);
  const stopped=step(car,{throttle:0,brake:1,steer:0});
  const normal=stepDriving(car,{throttle:0,brake:1,steer:0},1/60);
  assert.equal(stopped.vz,normal.vz);
});

test('F082 fills up or buys a smaller amount; stale, full and unaffordable purchases never charge',()=>{
  const rich=quoteFuel(.18,75);
  assert.deepEqual(rich,{price:51,filledTo:1,kind:'paid'});
  assert.deepEqual(quoteFuel(.2,4),{price:3,filledTo:.25,kind:'paid'});
  assert.equal(quoteFuel(1,90),null);
  assert.equal(quoteFuel(.999,90),null);
  assert.equal(quoteFuel(.18,2),null);
  let charge=0;
  const spend=n=>{charge+=n;return true;};
  assert.equal(confirmFuel(.18,10,rich,spend),null);
  assert.equal(charge,0);
  assert.equal(confirmFuel(.18,75,rich,spend),1);
  assert.equal(charge,51);
  assert.equal(confirmFuel(1,24,rich,spend),null);
  assert.equal(charge,51);
  const emergency=quoteFuel(0,0);
  assert.deepEqual(emergency,{price:0,filledTo:.08,kind:'emergency'});
  assert.equal(confirmFuel(0,0,emergency,spend),.08);
  assert.equal(quoteFuel(.08,0),null);
  assert.equal(charge,51);
});

test('F082 forecourt is safely clear between the actual pumps and rejects moving or road vehicles',()=>{
  const stopped={vx:0,vz:0,yawRate:0};
  assert.equal(isAtFuelBay(FUEL_BAY,stopped),true);
  assert.equal(isAtFuelBay(FUEL_BAY,{...stopped,vz:.8}),false);
  assert.equal(isAtFuelBay(FUEL_BAY,{...stopped,yawRate:.3}),false);
  assert.equal(isAtFuelBay({x:FUEL_BAY.x,z:sampleIsland(FUEL_BAY.x).spine},stopped),false);
  for(const x of [-1.4,0,1.4]) for (const z of [-5,-3,0,3]) {
    const point={x:FUEL_BAY.x+x,z:FUEL_BAY.z+z};
    assert.notEqual(surfaceAt(point),'water');
    assert.equal(isInsideBuildingSolid(point,.25),false);
  }
  assert.ok(FUEL_BAY_MARKS.every(b=>!b.solid));
});

test('F082 garage retains empty and partial tanks but legacy V1 records default to full at retrieval',()=>{
  const save={version:1,place:null,balance:130,completedDeliveries:[],vehicleDeliveries:0,garage:{
    source:'parked:6',definition:'minivan',scale:.84,integrity:.93,paint:null
  }};
  const decoded=record=>decodeProgress(JSON.stringify({...save,garage:record})).garage;
  assert.equal(decoded(save.garage).fuel,undefined);
  assert.equal(decoded({...save.garage,fuel:0}).fuel,0);
  assert.equal(decoded({...save.garage,fuel:.16}).fuel,.16);
  assert.throws(()=>decoded({...save.garage,fuel:-.1}), /Invalid stored car/);
  assert.throws(()=>decoded({...save.garage,fuel:1.1}), /Invalid stored car/);
  const garage=createGarage(()=>false), record=decoded({...save.garage,fuel:.16});
  assert.equal(garage.store(record.source,record),true);
  assert.ok(garage.retrieve(car=>car.fuel===.16));
});

test('F082 the widened canopy covers the full van bay but not the street or air above it',()=>{
  for (const direction of [-1,1]) {
    const x = FUEL_BAY.x + direction * 3.2;
    for (let z=FUEL_BAY.z-8; z<=FUEL_BAY.z+3; z+=.25) {
      assert.notEqual(surfaceAt({x,z}),'water');
      assert.equal(isInsideBuildingSolid({x,z},1.06),false,JSON.stringify({x,z}));
    }
    assert.equal(isUnderFuelCanopy({x,z:FUEL_BAY.z,y:1.55}),true);
    assert.equal(isUnderFuelCanopy({x,z:FUEL_BAY.z,y:5}),false);
    assert.equal(isUnderFuelCanopy({x,z:FUEL_BAY.z-4.8,y:1.55}),false);
  }
  assert.equal(isUnderFuelCanopy({x:FUEL_BAY.x+9.3,z:FUEL_BAY.z,y:1.55}),false);
  assert.equal(isUnderFuelCanopy({x:FUEL_BAY.x+9.3,z:FUEL_BAY.z,y:1.55},true),true);
});
