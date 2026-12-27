import { catalogTileArtForTests } from '../src/world/catalog-tile-art.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CIVIC } from '../src/world/civic-square.ts';
import { WATERFRONT as w, emitWaterfront, insideWaterfrontSolid } from '../src/world/downtown-waterfront.ts';
import { buildIslandMesh, curbHeightAt, surfaceAt, getIslandMapLayers } from '../src/world/island.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { isSwimmingWater } from '../src/world/swimming.ts';
import { eastSouthShore } from '../src/world/east-island.ts';

const near=(x,z)=>({x,z});
const feet={x:.34,y:.90,z:.34};

test('F107 connects the civic square and park to an uninterrupted dry route and keeps the avenue asphalt',()=>{
  const north=CIVIC.entrances.find(e=>e.id==='park-north');
  const south=CIVIC.entrances.find(e=>e.id==='park-south');
  assert.equal(surfaceAt(north.outside),'concrete');
  assert.equal(surfaceAt(south.outside),'concrete');
  assert.equal(curbHeightAt(near(1184,-61.7)),0);
  assert.equal(curbHeightAt(near(1184,-52.7)),0);
  for(let x=1127;x<1238;x++) assert.equal(surfaceAt(near(x,w.crossingZ)),'asphalt');
  for(let i=1;i<w.spine.length;i++){
    const a=w.spine[i-1],b=w.spine[i];
    for(let j=0;j<=32;j++){
      const point=near(a.x+(b.x-a.x)*j/32,a.z+(b.z-a.z)*j/32);
      assert.ok(['concrete','asphalt'].includes(surfaceAt(point)),JSON.stringify(point));
      assert.ok(!insideWaterfrontSolid(point,.35),JSON.stringify(point));
    }
  }
  for(const {shade,polygon} of w.surfaces)if(shade!=='timber'&&shade!=='timberSeam')
    for(const {x,z} of polygon)assert.ok(z<eastSouthShore(x),`unsupported paving at ${x}/${z}`);
  assert.equal(surfaceAt(w.lookout),'wood');
  assert.ok(getIslandMapLayers().some(s=>s.kind==='wood'&&s.polygon.some(p=>p.z===w.tip)));
  assert.equal(surfaceAt(near(1197,125)),'water');
  assert.ok(isSwimmingWater(near(1197,125)));
});

test('F107 the true clipped pier supports a capsule across shore and two tile boundaries',async()=>{
  await initializePhysicsDependency();
  const phys=createPhysicsSimulation(1/60);
  try{
    for(const x of [1160,1180,1200]) for(const z of [80,100,120]){
      const bounds={min:near(x,z),max:near(x+20,z+20)};
      const mesh=buildIslandMesh(bounds);
      if(mesh.collider)phys.createStaticTriangleMesh(mesh.collider);
    }
    phys.step();
    for(let z=91;z<w.tip-.75;z+=.18){
      const stand=phys.findCharacterStand(near(1184,z),feet);
      assert.ok(stand && stand.y<1.02,'support missing at '+z);
    }
    assert.equal(phys.findCharacterStand(near(1197,125),feet),null);
    assert.equal(phys.findCharacterStand(near(1184,w.tip+1),feet),null);
    assert.equal(phys.findCharacterStand(near(1184,w.tip-.07),feet),null);
  } finally {phys.dispose();}
});

test('F107 artwork is bounded and adds only night-window finish for its lamps',()=>{
  let count=0,glow=0;
  emitWaterfront((a,b,c,color,finish)=>{
    count++;
    if(finish===6)glow++;
    for(const [x,y,z] of [a,b,c]){
      assert.ok(Number.isFinite(y)&&x>=w.bounds.min.x&&x<=w.bounds.max.x&&z>=w.bounds.min.z&&z<=w.bounds.max.z);
    }
    assert.match(color,/^#[a-f0-9]{6}$/);
  });
  for(const {verts,finish,color} of catalogTileArtForTests(w.bounds,'waterfront')) {count++;if(finish===6)glow++;for(const [x,y,z] of verts)assert.ok(Number.isFinite(y)&&x>=w.bounds.min.x-.00001&&x<=w.bounds.max.x+.00001&&z>=w.bounds.min.z-.00001&&z<=w.bounds.max.z+.00001);assert.ok(color.every(Number.isFinite));}
  assert.ok(count>1000&&count<8000,count);
  assert.ok(glow>20&&glow<=170,glow);
});
