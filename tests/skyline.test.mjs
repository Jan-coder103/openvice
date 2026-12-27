import { catalogTileArtForTests } from '../src/world/catalog-tile-art.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { DOWNTOWN } from '../src/world/downtown.ts';
import { buildIslandMesh,isInsideBuildingSolid,surfaceAt } from '../src/world/island.ts';
import { SKYLINE,skylineCrownOccludes,skylineUpperOccludes } from '../src/world/skyline.ts';
import { FINISH } from '../src/world/surface-finish.ts';

test('F103 seven shells occupy only the three skyline parcels',()=>{
  assert.equal(SKYLINE.buildings.length,7);
  assert.equal(SKYLINE.buildings.filter(b=>b.tower).length,1);
  const ownerIds=new Set(DOWNTOWN.reservations.skyline);
  assert.deepEqual(new Set(SKYLINE.parcels.map(b=>b.id)),ownerIds);
  for(const s of SKYLINE.solids){
    assert(s.height>s.base);
    assert(SKYLINE.parcels.some(p=>s.corners.every(c=>c.x>=p.min.x&&c.x<=p.max.x&&c.z>=p.min.z&&c.z<=p.max.z)),
      JSON.stringify(s.corners));
  }
  for(const block of DOWNTOWN.blocks.filter(b=>!ownerIds.has(b.id)&&b.id!==DOWNTOWN.reservations.civicSquare)){
    const {min,max}=block;
    assert.equal(isInsideBuildingSolid({x:(min.x+max.x)/2,z:(min.z+max.z)/2},.35),false);
  }
  const seen=new Set();let max=0;
  for (const {verts,color,finish} of catalogTileArtForTests(SKYLINE.viewBounds,'skyline')) {seen.add(finish);max=Math.max(max,...verts.map(v=>v[1]));assert(color.every(Number.isFinite));}
  assert.ok(Math.abs(max-SKYLINE.tops.crown)<1e-5);
  assert(seen.has(FINISH.windowLit));assert(seen.has(FINISH.windowDark));
});
test('F103 the foreground sidewalk leads into an open arcade but not the lobby',()=>{
  assert.equal(surfaceAt(SKYLINE.preview.frontage),'concrete');
  const {x}=SKYLINE.entry;
  for(let z=SKYLINE.preview.frontage.z;z>=SKYLINE.entry.z;z-=.25){
    assert.equal(surfaceAt({x,z}),'concrete',String(z));
    assert(!isInsideBuildingSolid({x,z},.35));
  }
  assert(isInsideBuildingSolid({x,z:SKYLINE.facadeZ-.2},.35));
  // The roof is support overhead only, not a blocking ground footprint.
  const slab=SKYLINE.solids.find(s=>s.base===3.45&&s.corners[0].x<x&&s.corners[1].x>x);
  assert(slab);
  assert(!isInsideBuildingSolid(SKYLINE.entry,.35));
});
test('F103 the crown has tile-clipped visual buffers and occludes only from behind',()=>{
  const front=SKYLINE.preview.frontage,rear=SKYLINE.preview.rear;
  const eye=p=>({x:p.x,y:42,z:p.z+28});
  assert(!skylineCrownOccludes(eye(front),{...front,y:1.2}));
  assert(skylineCrownOccludes(eye(rear),{...rear,y:1.2}));
  assert(!skylineCrownOccludes(eye({...rear,x:rear.x+40}),{...rear,y:1.2,x:rear.x+40}));
  let highest=0,crownTiles=0;
  for(let x=1120;x<1240;x+=20)for(let z=-240;z<-190;z+=20){
    const bounds={min:{x,z},max:{x:x+20,z:z+20}};
    const mesh=buildIslandMesh(bounds);
    assert(mesh.collider);
    const crown=mesh.skylineUpper?.find(part=>part.id==='marlin-tower');
    if(!crown)continue;
    crownTiles++;
    const {positions,colors,finish}=crown;
    assert.equal(positions.length,colors.length);
    assert.equal(positions.length/3,finish.length);
    for(let i=0;i<positions.length;i+=3){
      assert(positions[i]>=x&&positions[i]<=x+20);
      assert(positions[i+2]>=z&&positions[i+2]<=z+20);
      highest=Math.max(highest,positions[i+1]);
    }
  }
  assert(crownTiles>1);
  assert(highest>77);
  assert.equal(SKYLINE.buildings.filter(b=>b.upperHeight!==undefined).length,4);
  const neighbor=SKYLINE.buildings.find(b=>b.id==='tide'), p={x:(neighbor.l+neighbor.r)/2,y:1.2,z:neighbor.n-2};
  assert(skylineUpperOccludes(neighbor.id,eye(p),p));
  assert(!skylineUpperOccludes('marlin-tower',eye(p),p));
});
