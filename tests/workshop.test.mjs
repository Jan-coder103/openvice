import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferGeometry, Float32BufferAttribute } from 'three/webgpu';
import { createGarage, GARAGE_VEHICLE_ID } from '../src/gameplay/workshop.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { paintVehicleGeometry } from '../src/rendering/vehicle-paint.ts';
import { createVehicleInstance } from '../src/vehicles/index.ts';
import { LAND_CARS } from '../src/world/parking.ts';
import { surfaceAt } from '../src/world/island.ts';
import { WORKSHOP, WORKSHOP_BOXES } from '../src/world/workshop.ts';

test('workshop needs earned cash and repairs damaged vehicles without buying twice', () => {
  const wallet = createWallet();
  const garage = createGarage(wallet.spend);
  const car = createVehicleInstance('parked:test', LAND_CARS[0], {position:[0,0,0],yaw:0});
  car.applyImpact(19);
  assert.equal(car.getDamage().disabled, true);
  assert.equal(garage.repair(car.getDamage(),car.repair), false);
  assert.equal(wallet.credit({id:'job-1',amount:150,label:'Job'}), true);
  assert.equal(garage.repair(car.getDamage(),car.repair), true);
  assert.equal(car.getDamage().integrity, 1);
  assert.equal(car.getDamage().smoking, false);
  assert.equal(garage.repair(car.getDamage(),car.repair), false);
  assert.equal(garage.repaint(null,'teal',()=>{}), true);
  assert.equal(garage.repaint('teal','teal',()=>assert.fail()), false);
  assert.equal(wallet.snapshot().balance, 0);
  assert.equal(wallet.spend(-1), false);
  assert.equal(wallet.credit({id:'job-1',amount:150,label:'Job again'}), false);
});

test('one slot retains integrity/color and never duplicates a blocked or already retrieved car', () => {
  const garage = createGarage(() => false);
  const record={source:'parked:6',definition:'delivery-van',scale:.84,integrity:.63,paint:'coral'};
  assert.equal(garage.store('parked:6',record), true);
  assert.equal(garage.suppresses('parked:6'), true);
  assert.equal(garage.store('parked:7',record), false);
  assert.equal(garage.retrieve(() => false), false);
  assert.equal(garage.retrieve(actual => {assert.deepEqual(actual,record); return true;}), true);
  assert.equal(garage.retrieve(() => assert.fail()), false);
  assert.equal(garage.store(GARAGE_VEHICLE_ID,{...record,source:GARAGE_VEHICLE_ID,integrity:.4}),true);
  assert.equal(garage.snapshot().slot.source,'parked:6');
  assert.equal(garage.snapshot().slot.integrity,.4);
  assert.equal(garage.retrieve(() => true), true);
  garage.releaseCheckout();
  assert.equal(garage.snapshot().slot,null);
});

test('car paint changes only body-color vertices in private geometry', () => {
  const source = new BufferGeometry();
  source.setAttribute('color',new Float32BufferAttribute([1,1,1,.04,.05,.06],3));
  const result = paintVehicleGeometry(source, 'boxy-delivery-van-a3ceae', '#26978a');
  assert.ok(result);
  assert.notDeepEqual([...result.getAttribute('color').array].slice(0,3),[1,1,1]);
  assert.deepEqual([...source.getAttribute('color').array].slice(0,3),[1,1,1]);
  assert.deepEqual([...result.getAttribute('color').array].slice(3),[...source.getAttribute('color').array].slice(3));
  result.dispose(); source.dispose();
});

test('the workshop bay is on supported island terrain, clear of its own walls for all eligible cars', () => {
  for (const def of LAND_CARS) {
    for (const dx of [-def.size[0]/2,0,def.size[0]/2]) for (const dz of [-def.size[2]/2,0,def.size[2]/2]) {
      const point={x:WORKSHOP.x+dx,z:WORKSHOP.z+dz};
      assert.notEqual(surfaceAt(point),'water');
      assert.ok(WORKSHOP_BOXES.filter(b=>b.solid && b.position.y-b.halfExtents.y < def.size[1]+.05).every(b=>Math.abs(point.x-b.position.x)>b.halfExtents.x ||
        Math.abs(point.z-b.position.z)>b.halfExtents.z));
    }
  }
});


test('the garage has a real roof and solid walls but an unobstructed front opening', () => {
  const roof = WORKSHOP_BOXES.find(box=>box.part==='cutaway' && box.solid);
  assert.ok(roof);
  assert.ok(roof.position.y-roof.halfExtents.y>3.1);
  assert.ok(Math.abs(roof.position.z-WORKSHOP.z)<roof.halfExtents.z);
  const blocks = (x,y,z) => WORKSHOP_BOXES.some(box=>box.solid &&
    Math.abs(x-box.position.x)<box.halfExtents.x &&
    Math.abs(y-box.position.y)<box.halfExtents.y &&
    Math.abs(z-box.position.z)<box.halfExtents.z);
  assert.ok(blocks(224.1,2.5,16));
  assert.ok(blocks(227,2.5,19.58));
  for (const x of [225.65, 227, 228.35]) for (const y of [.15, 2.95]) for (const z of [13, 14.42, 16, 18.9]) {
    assert.equal(blocks(x,y,z),false, 'clear drive-in footprint');
  }
});
