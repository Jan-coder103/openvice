import { catalogTileArtForTests } from '../src/world/catalog-tile-art.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DOWNTOWN } from '../src/world/downtown.ts';
import { DOWNTOWN_SHOPS, insideDowntownShopSolid } from '../src/world/downtown-shops.ts';
import { buildIslandMesh, surfaceAt } from '../src/world/island.ts';
import { getIslandInterior, ISLAND_INTERIOR_DOORS } from '../src/world/island-interiors.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { DOWNTOWN_RETAIL } from '../src/gameplay/island-retail.ts';
import { sampleRetail } from '../src/gameplay/retail.ts';

const feet = {x:.32,y:.9,z:.32};
test('F105 ships two bounded, distinctly colored facades on their own reservation and protects the shell', async()=>{
  await initializePhysicsDependency();
  let faces=0;
  const colors=new Set();
  for(const {verts,color} of catalogTileArtForTests({min:{x:-500,z:-600},max:{x:1500,z:300}},'downtown-shops')) {
    faces++; colors.add(color.join(','));
    for(const v of verts)assert.ok(v.every(Number.isFinite));
  }
  assert.ok(faces>500 && faces<4500);
  assert.ok(colors.size>=20);
  for(const shop of DOWNTOWN_SHOPS){
    const plot=DOWNTOWN.blocks.find(p=>p.id===shop.parcel);
    for(const p of shop.footprint){
      assert.ok(p.x>plot.min.x && p.x<plot.max.x);
      assert.ok(p.z>plot.min.z && p.z<plot.max.z);
    }
    const {x,z}=shop.door.entrance;
    assert.equal(surfaceAt({x,z}),'concrete');
    assert.ok(!insideDowntownShopSolid({x,z},.45));
    assert.ok(insideDowntownShopSolid({x,z:shop.frontZ-1}));
    const phys=createPhysicsSimulation(1/60);
    try {
      const tile=buildIslandMesh({min:{x:x-3,z:shop.frontZ-2},max:{x:x+3,z:-123.6}});
      phys.createStaticTriangleMesh(tile.collider); phys.step();
      for(let j=0;j<=20;j++){
        const point={x,z:-124.2+j*(z+124.2)/20};
        assert.ok(phys.findCharacterStand(point,feet),`${shop.id} approach step ${j}`);
      }
      assert.equal(phys.findCharacterStand({x,z:shop.frontZ-.15},feet),null);
    } finally {phys.dispose();}
  }
});

test('F105 generates only the selected layout and both staff and visitor routes have floor clearance',()=>{
  for(const site of DOWNTOWN_RETAIL){
    const room=getIslandInterior(site.id);
    assert.ok(ISLAND_INTERIOR_DOORS.some(d=>d.id===site.id && !('boxes' in d)));
    assert.ok(room.boxes.length>160 && room.boxes.length<430);
    assert.notEqual(getIslandInterior(site.id).boxes,room.boxes);
    const blockers=room.boxes.filter(b=>b.solid && b.position.y>0);
    const check=({x,z}, seating = false)=>assert.ok(!blockers.some(b=>
      !(seating && b.position.x === -5.66 && Math.abs(b.position.z-1.72)<.001 && b.halfExtents.y === .245)
      && Math.abs(x-b.position.x)<b.halfExtents.x+.24 && Math.abs(z-b.position.z)<b.halfExtents.z+.24),
    `${site.id} blocked at ${x.toFixed(2)},${z.toFixed(2)}`);
    check(room.spawn);check(room.exit);check(site.staff.point);
    const route=site.routes[0], duration=route.reduce((s,l)=>s+l.seconds,0);
    const phases=new Set();
    for(let seconds=0;seconds<duration;seconds+=.1){
      for(const actor of sampleRetail(site,seconds,'interior')){
        check(actor.pose,site.id==='sunline-diner' && actor.activity==='sit');
        phases.add(actor.activity);
      }
    }
    for(const activity of ['staff','order','leave'])assert.ok(phases.has(activity));
    assert.equal(phases.has('browse'),site.id==='paradise-records');
    assert.equal(phases.has('sit'),site.id==='sunline-diner');
  }
});
