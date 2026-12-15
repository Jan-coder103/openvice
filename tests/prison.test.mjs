import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EAST_ISLAND, ruralRoadCenter } from '../src/world/east-island.ts';
import { PRISON, insidePrisonSolid } from '../src/world/prison.ts';
import { buildIslandMesh, getIslandMapLayers, isInsideBuildingSolid, isVegetationFootprintClear, surfaceAt } from '../src/world/island.ts';
import { buildMinimapImage } from '../src/ui/minimap.ts';

test('F100 one tower per corner, four building shells and two genuinely open gates',()=>{
  assert.equal(PRISON.outer.length,5);
  assert.equal(PRISON.inner.length,5);
  assert.equal(PRISON.fences.length,12);
  for(const p of PRISON.outer){
    assert.ok(p.x>EAST_ISLAND.prisonReserve.min.x&&p.x<EAST_ISLAND.prisonReserve.max.x);
    assert.ok(p.z>EAST_ISLAND.prisonReserve.min.z&&p.z<EAST_ISLAND.prisonReserve.max.z);
    assert.ok(insidePrisonSolid(p,0));
  }
  assert.equal(PRISON.buildings.length,4);
  for(const {l,r,n,s} of PRISON.buildings)
    assert.ok(isInsideBuildingSolid({x:PRISON.center.x+(l+r)/2,z:PRISON.center.z+(n+s)/2},0));
  for(const {a,b} of PRISON.fences)
    assert.ok(insidePrisonSolid({x:(a.x+b.x)/2,z:(a.z+b.z)/2},0));
  for(const xOff of [-2,0,2]) for(let z=PRISON.entry.z;z>=PRISON.yard.z;z-=.25)
    assert.ok(!insidePrisonSolid({x:PRISON.entry.x+xOff,z},.45));
});
test('F100 paved drive joins the existing road and blocks vegetation',()=>{
  const {x}=PRISON.entry;
  const start=ruralRoadCenter(x,-1);
  for(let z=start;z>=PRISON.yard.z;z-=.5) assert.ok(['asphalt','concrete'].includes(surfaceAt({x,z})),String(z));
  assert.equal(isVegetationFootprintClear({min:{x:x-1,z:-300},max:{x:x+1,z:-298}}),false);
  assert.equal(isVegetationFootprintClear({min:{x:x-5,z:-350},max:{x:x-4,z:-349}}),false);
});
test('F100 each prison tile clips visual vertices and solid surfaces to its own boundaries',()=>{
  let detailed=0;
  for(let x=860;x<960;x+=20) for(let z=-420;z<-300;z+=20){
    const bounds={min:{x,z},max:{x:x+20,z:z+20}};
    const {positions,colors,finish,collider}=buildIslandMesh(bounds);
    assert.equal(colors.length,positions.length);
    assert.equal(finish.length,positions.length/3);
    assert.ok(collider);
    for(const xyz of [positions,collider.vertices]) for(let i=0;i<xyz.length;i+=3){
      assert.ok(xyz[i]>=bounds.min.x&&xyz[i]<=bounds.max.x);
      assert.ok(xyz[i+2]>=bounds.min.z&&xyz[i+2]<=bounds.max.z);
    }
    const heights=positions.filter((value,i)=>i%3===1&&value>3);
    if(heights.length)detailed++;
    assert.ok(collider.indices.every(i=>i<collider.vertices.length/3));
  }
  assert.ok(detailed>=8);
  const marker=decodeURIComponent(buildMinimapImage(PRISON.viewBounds,getIslandMapLayers(),[],[{...PRISON.center,label:'P'}]));
  assert.match(marker,/>P<\/text>/);
});
