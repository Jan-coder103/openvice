import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEALER_OFFERS } from '../src/gameplay/dealership.ts';
import { createGarage } from '../src/gameplay/workshop.ts';
import { createWallet } from '../src/gameplay/wallet.ts';
import { decodeProgress } from '../src/gameplay/local-save.ts';
import { DEALERSHIP, DEALER_BOXES, DEALER_DISPLAYS, DEALER_WALKWAY } from '../src/world/dealership.ts';
import { isVegetationFootprintClear, ISLAND_PLACEMENT_GRID_SIZE, surfaceAt } from '../src/world/island.ts';
import { createParkingPlan } from '../src/world/parking.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { overlapsRetail, ROADSIDE_FIXTURES, CAFE_PATIO } from '../src/world/retail-fixtures.ts';
import { FIXED_AMBIENT_SITES } from '../src/world/ambient-scenes.ts';
import { BREAKDOWN_SITES } from '../src/world/breakdown-sites.ts';

const saved = (garage, balance=0) => JSON.stringify({version:1,place:null,balance,completedDeliveries:[],vehicleDeliveries:0,garage});

test('dealership requires cash and one completely free slot, debits exactly once and persists a purchased title', () => {
  const wallet = createWallet(), garage = createGarage(wallet.spend);
  assert.equal(garage.purchase('pickup'),false);
  wallet.credit({id:'job',amount:200,label:'Vehicle delivered'});
  assert.equal(garage.purchase('unknown'),false);
  assert.equal(garage.purchase('pickup'),true);
  assert.equal(wallet.snapshot().balance,0);
  assert.equal(garage.purchase('pickup'),false);
  const title = garage.persistentSlot();
  assert.equal(title.source,'dealer:pickup');
  assert.equal(title.paint,'coral');
  assert.equal(garage.retrieve(()=>false),false);
  assert.equal(garage.retrieve(()=>true),true);
  assert.equal(garage.retrieve(()=>true),false);
  wallet.credit({id:'extra',amount:350,label:'Vehicle delivered'});
  assert.equal(garage.purchase('delivery-van'),false);
  assert.equal(wallet.snapshot().balance,350);
  assert.equal(garage.updateDealerCheckout({integrity:.87,paint:'teal'}),true);
  assert.equal(garage.updateDealerCheckout({integrity:.87,paint:'teal'}),false);
  assert.equal(decodeProgress(saved(garage.persistentSlot(),350)).garage.integrity,.87);
  garage.releaseCheckout();
  assert.equal(garage.snapshot().checkedOut,false);
  assert.equal(garage.snapshot().slot.source,'dealer:pickup');
  assert.equal(garage.snapshot().slot.paint,'teal');
});

test('legacy garage records keep their semantics; malformed or mismatched dealer IDs stay unreadable', () => {
  const garage = createGarage(()=>true);
  const legacy = { source:'parked:6',definition:'delivery-van',scale:.84,integrity:.89,paint:'blue' };
  const decoded = decodeProgress(saved(legacy)).garage;
  assert.deepEqual(decoded,legacy);
  assert.equal(garage.store(decoded.source,decoded),true);
  assert.equal(garage.purchase('minivan'),false);
  garage.retrieve(()=>true);
  assert.equal(garage.persistentSlot(),null);
  assert.equal(garage.updateDealerCheckout({integrity:1,paint:'coral'}),false);
  garage.releaseCheckout();
  assert.equal(garage.snapshot().slot,null);
  assert.throws(()=>decodeProgress(saved({...legacy,source:'dealer:pickup'})),/Invalid stored car/);
  assert.throws(()=>decodeProgress(saved({...legacy,source:'dealer:other'})),/Invalid stored car/);
});

test('the expanded, multi-tile dealership leaves the street, gate and glazed entrance clear', () => {
  const lot = DEALERSHIP.bounds;
  assert.equal(isVegetationFootprintClear(lot),true);
  for (const axis of ['x','z'])
    assert.notEqual(Math.floor(lot.min[axis]/ISLAND_PLACEMENT_GRID_SIZE),Math.floor(lot.max[axis]/ISLAND_PLACEMENT_GRID_SIZE));
  for (const x of [DEALER_WALKWAY.min.x,DEALER_WALKWAY.max.x]) {
    assert.equal(surfaceAt({x,z:DEALER_WALKWAY.min.z}),'concrete');
    for (let z=DEALER_WALKWAY.min.z; z<DEALER_WALKWAY.max.z; z+=.2)
      assert.ok(['concrete','grass'].includes(surfaceAt({x,z})), 'Walkway must not reach traffic lanes.');
  }
  for (const site of [...ROADSIDE_FIXTURES,CAFE_PATIO,...FIXED_AMBIENT_SITES,...BREAKDOWN_SITES,
    ...createParkingPlan('island-v1').sites,...createSceneryPlan('island-v1').inTile(lot)])
    assert.equal(overlapsRetail(site.bounds,lot),false,site.id);
  assert.equal(surfaceAt(DEALERSHIP.approach),'grass');
  const blocks = ({x,z},padding=.34) => DEALER_BOXES.some(({solid,position:p,halfExtents:h}) => solid &&
    Math.abs(x-p.x)<h.x+padding && Math.abs(z-p.z)<h.z+padding);
  assert.equal(blocks(DEALERSHIP.gate),false);
  assert.equal(blocks(DEALERSHIP.entrance),false);
  assert.equal(blocks(DEALERSHIP.approach),false);
  assert.equal(blocks({x:DEALERSHIP.anchor.x,z:lot.min.z+.18}),true);
  assert.ok(DEALER_BOXES.some(b=>b.opacity && b.solid && b.halfExtents.y>2));
  assert.ok(DEALER_BOXES.some(b=>b.opacity && b.position.y>5 && !b.solid));
});

test('three catalog cars inside and seven yard cars do not block aisles or overlap',()=>{
  const lot=DEALERSHIP.bounds;
  assert.deepEqual(DEALER_DISPLAYS.filter(d=>d.placement.id.startsWith('showroom:')).map(d=>d.placement.id),
    DEALER_OFFERS.map(offer=>'showroom:'+offer.id));
  assert.equal(DEALER_DISPLAYS.filter(d=>d.placement.id.startsWith('dealer-yard:')).length,7);
  for (const [i,{ placement, collision }] of DEALER_DISPLAYS.entries()) {
    assert.equal(collision.solid,true);
    assert.equal(overlapsRetail(placement.bounds,DEALER_WALKWAY),false);
    assert.equal(overlapsRetail(placement.bounds,DEALERSHIP.showroom),placement.id.startsWith('showroom:'));
    for (const d of DEALER_DISPLAYS.slice(i+1)) assert.equal(overlapsRetail(placement.bounds,d.placement.bounds),false);
    for(const axis of ['x','z']) {
      assert.ok(placement.bounds.min[axis]>=lot.min[axis]);
      assert.ok(placement.bounds.max[axis]<=lot.max[axis]);
    }
  }
});
