import test from 'node:test';
import assert from 'node:assert/strict';
import { createCity, createCityHistory, cityJSON, migrateIslandDraft, readCityJSON } from '../src/editor/city.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
import { applyBrush, createIslandDraft, heightOnLand } from '../src/editor/map.ts';
import { cityChunkSurface, cityGround, cityOverview, cityWater, detailTileKeys, legacyTestIsland, starterLandOps } from '../src/editor/city-view-data.ts';

test('F134 actual compiled triangle ground, land stamp seam and delta undo at all presets',()=>{
  for(const extent of [512,1024,2048]){
    const doc=createCity(extent,'Test',1,'city-f134-'+extent),history=createCityHistory();
    assert.equal(cityGround(doc,{x:0,z:0}).surface,'water');
    const before=cityJSON(doc),ops=starterLandOps(doc,{x:0,z:0},24);
    assert.equal(ops.length,4);history.commit(doc,ops);
    assert.equal(cityGround(doc,{x:0,z:0}).surface,'sand');
    const left=cityGround(doc,{x:-.0001,z:0}),right=cityGround(doc,{x:.0001,z:0});
    assert.equal(left.y,right.y);
    for(const tile of doc.tiles){
      const chunk=compileChunk(doc,tile.tx,tile.tz),art=cityChunkSurface(chunk);
      assert.equal(art.positions.length,chunk.positions.length);assert.equal(art.colors.length,chunk.positions.length);
      assert.equal(art.finish.length,chunk.positions.length/3);assert.equal(art.collider,chunk.collider);
      assert.equal(art.waterDepth,0);
    }
    assert.equal(starterLandOps(doc,{x:0,z:0},24).length,0,'stamp on existing land is no-op');
    assert.ok(history.retainedBytes()<50_000);
    history.undo(doc);assert.equal(doc.tiles.length,0);
    const original=readCityJSON(before);original.revision=doc.revision;assert.deepEqual(doc,original);
    history.redo(doc);assert.equal(doc.tiles.length,4);
  }
});
test('F134 signed terrain and explicit water depth remain distinct',()=>{
  const doc=createCity(512,'Signed',1,'city-signed');
  doc.settings.waterLevel=-2;const h=createCityHistory();h.commit(doc,starterLandOps(doc,{x:0,z:0},16));
  for(const t of doc.tiles)t.heights.fill(-1);
  assert.deepEqual(cityGround(doc,{x:0,z:0}),{surface:'sand',y:-1});
  assert.equal(cityChunkSurface(compileChunk(doc,doc.tiles[0].tx,doc.tiles[0].tz)).waterDepth,0);
  assert.equal(cityWater(doc).waterDepth,.53);assert.ok(Math.abs(cityWater(doc).positions[1]+2)<1e-6);
});
test('F134 wide view is bounded and excludes detailed chunks',()=>{
  const doc=createCity(2048,'Dense',1,'city-dense');
  for(let tz=0;tz<32;tz++)for(let tx=0;tx<32;tx++)doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  const keys=detailTileKeys(doc,{x:0,z:0});assert.equal(keys.length,25);
  const overview=cityOverview(doc,new Set(keys));assert.equal(overview.positions.length,(1024-25)*16*18);
  assert.equal(overview.collider,null);assert.equal(overview.waterDepth,0);
  assert.notDeepEqual(keys,detailTileKeys(doc,{x:950,z:950}));
});
test('F134 migrated playable snapshot retains exact v1 road/height/prop/zone/spawn data; incompatible cities cannot be truncated',()=>{
  const map=createIslandDraft(17);map.name='Bay';applyBrush(map,{x:0,z:0},36,'land');applyBrush(map,{x:0,z:0},8,'raise');
  map.roads.push({kind:'main',points:[{x:-25,z:0},{x:25,z:0}]});
  map.props.push({kind:'house',point:{x:0,z:14},yaw:1});
  map.regions.push({density:2,points:[{x:-20,z:-20},{x:20,z:-20},{x:20,z:20}]});map.spawn={x:0,z:0};
  const doc=migrateIslandDraft(map,'city-legacy');assert.deepEqual(legacyTestIsland(doc),map);
  for(let x=-25;x<25;x+=1.3)for(let z=-25;z<25;z+=2.8){
    const y=heightOnLand(map,{x,z});if(y!==null)assert.ok(Math.abs(cityGround(doc,{x,z}).y-y)<1e-9);
  }
  const bad=structuredClone(doc);bad.placements[0].assetId='procedural-village-chapel';assert.equal(legacyTestIsland(bad),null);
  const mismatched=structuredClone(doc);mismatched.roadNodes[0].point.x+=1;assert.equal(legacyTestIsland(mismatched),null);
  assert.equal(legacyTestIsland(createCity(512)),null);
});

test('Custom coast distance is signed, padded, deterministic and marks natural beach versus paved quay',async()=>{
  const {buildCityCoast}=await import('../src/editor/city-coast.ts');
  const doc=createCity(512,'Coast field',1,'city-coast-field');
  doc.tiles.push({tx:4,tz:4,surfaces:[1,256],heights:Array(289).fill(.25)},
    {tx:5,tz:4,surfaces:[5,256],heights:Array(289).fill(.25)});
  const field=buildCityCoast(doc),metresPerPixel=field.extent/field.size;
  const read=(x,z)=>{const i=(Math.floor((z+field.extent/2)/metresPerPixel)*field.size+Math.floor((x+field.extent/2)/metresPerPixel))*4;
    return {d:field.pixels[i]/255*96-48,beach:field.pixels[i+1]/255*16,shelter:field.pixels[i+2]};};
  assert.ok(read(-2,30).d>0&&read(2,30).d<0);
  assert.ok(Math.abs((read(-2,30).d+read(2,30).d)*.5)<.2,'zero contour interpolates the actual shore');
  assert.ok(read(-2,30).beach>8.8);assert.equal(read(-2,30).shelter,0);
  assert.equal(read(130,30).beach,0);assert.equal(read(130,30).shelter,255);
  assert.ok(read(-150,0).d>47);
  assert.deepEqual(buildCityCoast(doc).pixels,field.pixels);
  const empty=createCity(2048,'Open sea',2,'city-open-sea'),wide=buildCityCoast(empty);
  assert.ok(wide.pixels.byteLength<1_300_000,'bounded 2km coastline texture');
  assert.equal(wide.pixels[0],255);
});

test('Natural low beach has a shared sloped edge, exact centres and seams; hard and high shores stay authored',()=>{
  const doc=createCity(512,'Bevel',2,'city-bevel');
  const tile=(tx,tz,surface,y)=>({tx,tz,surfaces:[surface,256],heights:Array(289).fill(y)});
  doc.tiles.push(tile(4,4,1,.25),tile(4,5,1,.25),tile(5,4,5,.25),tile(5,5,1,4));
  const before=cityJSON(doc);
  assert.equal(cityGround(doc,{x:2,z:30}).y,.25,'cell centre unchanged');
  assert.ok(cityGround(doc,{x:.01,z:30}).y<.025,'low beach grades down toward sea');
  assert.equal(cityGround(doc,{x:6,z:30}).y,.25,'inland cell unchanged');
  assert.equal(cityGround(doc,{x:127.99,z:30}).y,.25,'paved quay retains height');
  assert.equal(cityGround(doc,{x:127.99,z:100}).y,4,'high cliffs remain cliffs');
  const mesh=compileChunk(doc,4,4),mesh2=compileChunk(doc,4,5);
  for(const c of [mesh,mesh2]){
    const pos=Array.from(c.collider.indices).flatMap(i=>Array.from(c.collider.vertices.slice(i*3,i*3+3)));
    assert.deepEqual(pos,Array.from(c.positions),'shared coast triangles');
    assert.ok(c.positions.length>c.landCells*18+c.shoreTriangles*9,'extra beach fan triangles');
  }
  for(const x of [.01,.8,1.8,2,2.4,3.8,4.1])for(const z of [1,30,63.999,64.001,68.2]){
    const query=cityGround(doc,{x,z}),c=z<64?mesh:mesh2;let matched=false;
    for(let i=0;i<c.positions.length;i+=9){
      const ps=c.positions.subarray(i,i+9),[ax,ay,az,bx,by,bz,cx,cy,cz]=ps;
      const den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);
      if(Math.abs(den)<1e-10)continue;
      const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/den,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/den,w=1-u-v;
      if(u>=-1e-6&&v>=-1e-6&&w>=-1e-6){
        assert.ok(Math.abs(query.y-(u*ay+v*by+w*cy))<1e-6);matched=true;break;
      }
    }
    assert.ok(matched,'point supported by actual mesh');
  }
  assert.equal(cityJSON(doc),before,'derived bevel never writes city data');
  const art=cityChunkSurface(mesh),overview=cityOverview(doc,new Set());
  assert.equal(art.finish.length,mesh.positions.length/3);
  assert.equal(overview.finish.length,overview.positions.length/3,'coarse render uses same finish');
});

test('A road along a tapered beach keeps both its drive surface and dry sidewalk on the exact derived terrain',async()=>{
  const {planRoads}=await import('../src/editor/city-road-network.ts');
  const {buildCityRoadMesh}=await import('../src/editor/city-road-mesh.ts');
  const doc=createCity(512,'Beach drive',2,'city-beach-drive'),history=createCityHistory();
  doc.tiles.push({tx:4,tz:4,surfaces:[1,256],heights:Array(289).fill(.25)});
  const road=[{x:5,z:8},{x:5,z:56}];
  const planned=planRoads(doc,[road],'local');assert.equal(planned.error,null);
  doc.nextId=planned.nextId;history.commit(doc,planned.ops);
  const mesh=buildCityRoadMesh(doc);assert.ok(mesh.collider);
  let samples=0;
  for(let i=0;i<mesh.collider.indices.length;i+=3){
    const t=Array.from(mesh.collider.indices.subarray(i,i+3)).map(j=>mesh.collider.vertices.subarray(j*3,j*3+3));
    const [a,b,c]=t,area=(b[0]-a[0])*(c[2]-a[2])-(b[2]-a[2])*(c[0]-a[0]);
    if(Math.abs(area)<1e-8)continue; // vertical curb faces
    const x=(a[0]+b[0]+c[0])/3,z=(a[2]+b[2]+c[2])/3,y=(a[1]+b[1]+c[1])/3,g=cityGround(doc,{x,z});
    assert.equal(g.surface,'sand');
    assert.ok(Math.abs(y-g.y-.075)<1e-5||Math.abs(y-g.y-.195)<1e-5,'asphalt/sidewalk support at shared fan');
    samples++;
  }
  assert.ok(samples>200);
  assert.equal(cityGround(doc,{x:2,z:30}).y,.25,'road never modifies the canonical dry centre');
});
