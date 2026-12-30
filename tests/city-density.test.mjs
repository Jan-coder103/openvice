import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAssetRegistry } from '../src/assets/index.ts';
import { createEditorCatalog } from '../src/assets/catalog.ts';
import { createCity, cityJSON, readCityJSON, createCityHistory, cityTilesPerSide } from '../src/editor/city.ts';
import { planRoads } from '../src/editor/city-road-network.ts';
import { editRoadUpgrade } from '../src/editor/city-road-edit.ts';
import { planZoning, planParcelOwnership, roadDistance, pointInLot } from '../src/editor/city-zoning.ts';
import { createCityLotDressing, cityLotTileMesh, appendLotMesh, cityLotSurfaceAt } from '../src/editor/city-lot-dressing.ts';
import { footprintCorners, footprintsOverlap } from '../src/editor/city-objects.ts';
import { compileChunk } from '../src/editor/city-compiler.ts';
import { cityChunkSurface, cityGround } from '../src/editor/city-view-data.ts';
import { edgePath, roadProfile, roadHalf } from '../src/editor/city-road-profiles.ts';
const catalog=createEditorCatalog(createAssetRegistry(JSON.parse(await readFile(new URL('../public/models/manifest.json',import.meta.url),'utf8'))));
const P=(x,z)=>({x,z}),lookup=p=>catalog.get(p.assetId)?.footprint??null;
function flat(){const doc=createCity(512,'Density',143,'density-test');for(let z=0;z<cityTilesPerSide(doc);z++)for(let x=0;x<cityTilesPerSide(doc);x++)doc.tiles.push({tx:x,tz:z,surfaces:[2,256],heights:Array(289).fill(.25)});return doc;}
function apply(doc,h,plan){assert.equal(plan.error,null,plan.error);assert.ok(plan.ops.length);doc.nextId=Math.max(doc.nextId,plan.nextId);h.commit(doc,plan.ops);return plan;}
const roads=(doc,h)=>apply(doc,h,planRoads(doc,[[P(-100,0),P(100,0)]],'local',lookup));
const selection=(kind,density)=>({kind,density,mode:'zone-fill',points:[P(0,14)],radius:12});
const snap=doc=>JSON.stringify([doc.parcels,doc.zones,doc.placements,doc.roadEdges].map(list=>[...list].sort((a,b)=>a.id.localeCompare(b.id))),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.entries(v).sort(([a],[b])=>a.localeCompare(b))):v);
const fingerprint=d=>JSON.stringify([...d.tiles].map(([key,v])=>[key,v.signature]));
test('F143 every requested density grows distinct native-size actual models and safe seeded frontage',()=>{
  let total=0,bays=0,plants=0;
  for(const kind of ['residential','commercial','industrial','office']){
    let heights=[];
    for(const density of [1,2,3]){
      const doc=flat(),h=createCityHistory();roads(doc,h);
      const plan=apply(doc,h,planZoning(doc,catalog,selection(kind,density)));
      assert.ok(plan.built>0);assert.equal(plan.fallback,0,kind+density);
      const buildings=doc.placements.filter(p=>p.parcelId);
      assert.ok(buildings.every(p=>p.scale===1&&catalog.get(p.assetId)?.zoning?.density===['low','medium','high'][density-1]));
      heights.push(Math.max(...buildings.map(p=>catalog.get(p.assetId).dimensions[1])));
      const dressing=createCityLotDressing(doc,catalog);
      assert.ok(dressing.dressedLots>0&&dressing.plants.length>0,kind+density);
      if(kind!=='industrial'&&density>=2)assert.ok(dressing.parkedBays>0,kind+density);
      for(const patch of dressing.patches){
        assert.ok(patch.points.every(p=>cityGround(doc,p).surface!=='water'));
        assert.ok(doc.roadEdges.every(e=>roadDistance(patch.points,edgePath(e))>=roadHalf(roadProfile(e.profile))-.02));
        if(patch.kind!=='marking')assert.ok(doc.placements.every(p=>!footprintsOverlap(patch.points,footprintCorners(catalog,p),.01)));
        if(patch.kind==='parking')assert.ok(patch.points.every(p=>pointInLot(p,doc.parcels.find(q=>q.id===patch.owner).points)));
      }
      assert.equal(fingerprint(createCityLotDressing(readCityJSON(cityJSON(doc)),catalog)),fingerprint(dressing));
      total+=plan.built;bays+=dressing.parkedBays;plants+=dressing.plants.length;
    }
    assert.ok(heights[0]<heights[1]&&heights[1]<heights[2],kind+' '+heights);
  }
  console.log('F143 exact density fixture',total,'buildings',bays,'parking bays',plants,'plants');
});
test('F143 chunk dressing is clipped, upward-facing, surface-conforming and leaves actual collision identical',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h);apply(doc,h,planZoning(doc,catalog,selection('commercial',3)));
  const plan=createCityLotDressing(doc,catalog);let area=0,expected=0,vertices=0;
  for(const patch of plan.patches){let a=0;for(let i=0;i<patch.points.length;i++){const p=patch.points[i],q=patch.points[(i+1)%patch.points.length];a+=p.x*q.z-p.z*q.x;}expected+=Math.abs(a/2);}
  for(const [key,tile] of plan.tiles){
    const [tx,tz]=key.split(':').map(Number),chunk=compileChunk(doc,tx,tz),terrain=cityChunkSurface(chunk),m=cityLotTileMesh(doc,chunk,tile);
    if(!m)continue;
    const surface=appendLotMesh(terrain,m);assert.equal(surface.collider,terrain.collider);assert.equal(surface.positions.length,terrain.positions.length+m.positions.length);assert.equal(m.colors.length,m.positions.length);
    for(let i=0;i<m.positions.length;i+=9){const [ax,ay,az,bx,by,bz,cx,cy,cz]=m.positions.subarray(i,i+9);
      const signed=(bz-az)*(cx-ax)-(bx-ax)*(cz-az);assert.ok(signed>=-1e-5);area+=Math.abs(signed)/2;
      for(const [x,y,z] of [[ax,ay,az],[bx,by,bz],[cx,cy,cz]]){
        assert.ok(x>=chunk.bounds.minX-.001&&x<=chunk.bounds.maxX+.001&&z>=chunk.bounds.minZ-.001&&z<=chunk.bounds.maxZ+.001);
        assert.ok(y-cityGround(doc,P(x,z)).y>=.015&&y-cityGround(doc,P(x,z)).y<=.037);
      }vertices+=3;
    }
  }
  assert.ok(vertices>100);assert.ok(Math.abs(area-expected)<.035,'no missing/double area '+area+' vs '+expected);
});
test('F143 old plots stay unchanged until explicit regrow, pins/manual ownership and road edit undo remain exact',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h);apply(doc,h,planZoning(doc,catalog,selection('residential',1)));
  for(const p of doc.parcels)delete p.dressing;
  assert.equal(createCityLotDressing(doc,catalog).patches.length,0);
  assert.equal(planZoning(doc,catalog,selection('residential',1)).ops.length,0);
  const parcel=doc.parcels[0],before=snap(doc),s={...selection('residential',1),parcelId:parcel.id};
  const retry=planZoning(doc,catalog,s);assert.equal(retry.removed,1);assert.equal(snap(doc),before);
  apply(doc,h,retry);assert.equal(doc.parcels.find(p=>p.id===parcel.id).dressing,1);assert.equal(createCityLotDressing(doc,catalog).dressedLots,1);
  const grown=snap(doc);h.undo(doc);assert.equal(snap(doc),before);h.redo(doc);assert.equal(snap(doc),grown);
  h.commit(doc,planParcelOwnership(doc,parcel.id,'pin'));assert.equal(planZoning(doc,catalog,s).locked,1);h.undo(doc);
  const d=createCityLotDressing(doc,catalog),wide=editRoadUpgrade(doc,catalog,doc.roadEdges[0].id,'avenue',false,lookup);
  apply(doc,h,wide);assert.ok(createCityLotDressing(doc,catalog).dressedLots>=1);h.undo(doc);assert.equal(fingerprint(createCityLotDressing(doc,catalog)),fingerprint(d));
  h.commit(doc,planParcelOwnership(doc,parcel.id,'manual'));assert.ok(!doc.parcels.some(p=>p.id===parcel.id));assert.ok(!createCityLotDressing(doc,catalog).patches.some(p=>p.owner===parcel.id));
  h.undo(doc);assert.equal(fingerprint(createCityLotDressing(doc,catalog)),fingerprint(d));
});
test('F143 manual vehicles can use parking; later manual objects suppress conflicting generated planting without deletion',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h);apply(doc,h,planZoning(doc,catalog,selection('residential',1)));
  const d=createCityLotDressing(doc,catalog),pad=d.patches.find(p=>p.kind==='parking');assert.ok(pad);
  const center=p=>p.reduce((r,q)=>P(r.x+q.x/p.length,r.z+q.z/p.length),P(0,0)),car={id:'manual-parked-test',assetId:'legacy:minivan',point:center(pad.points),yaw:Math.PI,scale:1,origin:'manual',parcelId:null,role:'vehicle-spawn'};
  h.commit(doc,[{kind:'placement',id:car.id,value:car}]);const parked=createCityLotDressing(doc,catalog);assert.equal(cityLotSurfaceAt(doc,parked,car.point),'asphalt');
  assert.ok(parked.patches.some(p=>p.owner===pad.owner&&p.kind==='parking'&&JSON.stringify(p.points)===JSON.stringify(pad.points)));
  const plant=parked.plants[0];assert.ok(plant);
  const manual={id:'manual-plant-test',assetId:'palm-tree-a307da',point:plant.origin,yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'};
  const dirty=h.commit(doc,[{kind:'placement',id:manual.id,value:manual}]);const after=createCityLotDressing(doc,catalog);
  const incremental=createCityLotDressing(doc,catalog,parked,dirty);assert.equal(fingerprint(incremental),fingerprint(after));
  assert.ok(!after.plants.some(p=>Math.hypot(p.origin.x-plant.origin.x,p.origin.z-plant.origin.z)<.1));assert.deepEqual(doc.placements.find(p=>p.id===manual.id),manual);
  const undoKeys=h.undo(doc);assert.equal(fingerprint(createCityLotDressing(doc,catalog,incremental,undoKeys)),fingerprint(parked));assert.equal(fingerprint(createCityLotDressing(doc,catalog)),fingerprint(parked));
});

test('F143 local replan reuses unaffected lot plans and agrees with a full rebuild',()=>{
  const doc=flat(),h=createCityHistory();roads(doc,h);apply(doc,h,planZoning(doc,catalog,selection('residential',1)));
  const prior=createCityLotDressing(doc,catalog),p={id:'remote-prop',assetId:'palm-tree-a307da',point:P(220,220),yaw:0,scale:1,origin:'manual',parcelId:null,role:'static'};
  const dirty=h.commit(doc,[{kind:'placement',id:p.id,value:p}]),incremental=createCityLotDressing(doc,catalog,prior,dirty);
  assert.equal(fingerprint(incremental),fingerprint(createCityLotDressing(doc,catalog)));
  assert.ok([...incremental.byParcel].every(([id,record])=>record===prior.byParcel.get(id)));
  const wide=editRoadUpgrade(doc,catalog,doc.roadEdges[0].id,'avenue',false,lookup);assert.equal(wide.error,null,wide.error);
  doc.nextId=wide.nextId;const roadDirty=h.commit(doc,wide.ops),refit=createCityLotDressing(doc,catalog,incremental,roadDirty);
  assert.equal(fingerprint(refit),fingerprint(createCityLotDressing(doc,catalog)));
});
