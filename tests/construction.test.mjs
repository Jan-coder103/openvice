import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONSTRUCTION, insideConstructionSolid } from '../src/world/construction.ts';
import { DOWNTOWN } from '../src/world/downtown.ts';
import { FARM } from '../src/world/farm.ts';
import { EAST_ISLAND } from '../src/world/east-island.ts';
import { buildIslandMesh, DISTRICT_BUILDINGS, getTrafficLanePaths, isInsideBuildingSolid,
  isVegetationFootprintClear, samplePedestrianWalks, surfaceAt } from '../src/world/island.ts';
import { createSceneryPlan } from '../src/world/scenery.ts';
import { createWildlife, sampleWildlife, WILDLIFE, WILDLIFE_CAP } from '../src/wildlife/index.ts';

const intersects=(a,b)=>a.min.x<b.max.x&&a.max.x>b.min.x&&a.min.z<b.max.z&&a.max.z>b.min.z;
const contains=(bounds,p,margin=0)=>p.x>=bounds.min.x-margin&&p.x<=bounds.max.x+margin
  &&p.z>=bounds.min.z-margin&&p.z<=bounds.max.z+margin;
function* sampled(path, step=.75) {
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/step));
    for(let k=0;k<=n;k++) yield {x:a.x+(b.x-a.x)*k/n,z:a.z+(b.z-a.z)*k/n};
  }
}
test('F110 worksites stay inside unused land and clear of traffic and foot routes',()=>{
  const [city,rural]=CONSTRUCTION;
  const parcel=DOWNTOWN.blocks.find(b=>b.id==='north-frontage-3');
  assert.ok(contains(parcel,city.bounds.min)&&contains(parcel,city.bounds.max));
  assert.ok(rural.bounds.max.x<EAST_ISLAND.ruralEnd);
  assert.ok(!intersects(rural.bounds,FARM.bounds));
  assert.ok(!intersects(rural.bounds,EAST_ISLAND.prisonReserve));
  assert.ok(!DISTRICT_BUILDINGS.some(plot=>CONSTRUCTION.some(site=>intersects(plot.bounds,site.bounds))));
  assert.ok(![...getTrafficLanePaths().map(path=>path.points),...samplePedestrianWalks()]
    .some(path=>[...sampled(path)].some(p=>CONSTRUCTION.some(s=>contains(s.bounds,p,.55)))));
  assert.equal(isVegetationFootprintClear(rural.bounds),false);
  assert.equal(surfaceAt(rural.center),'concrete');
  assert.equal(surfaceAt({x:rural.center.x,z:rural.center.z-18}),'dirt');
});

test('F110 both gates admit walkers while shell, perimeter and staged machine stay solid',()=>{
  for(const s of CONSTRUCTION){
    const x=s.center.x+s.gateX;
    const z=s.center.z+(s.id==='city'?s.maxZ:s.minZ);
    for(let dz=-2;dz<=2;dz+=.25) assert.ok(!isInsideBuildingSolid({x,z:z+dz},.34));
    assert.ok(insideConstructionSolid({x:s.center.x+s.minX+.07,z:s.center.z},.03));
    const fork=s.placements.find(p=>p.model==='cargo-forklift-91f591');
    assert.ok(isInsideBuildingSolid({x:fork.position[0],z:fork.position[2]},0));
  }
  assert.ok(isInsideBuildingSolid({x:1189,z:-282},0),'unfinished shell is not occupiable');
});

test('F110 bounded decorative workers move and pause around props on dry yards',()=>{
  assert.equal(WILDLIFE_CAP,WILDLIFE.filter(s=>!s.id.startsWith('construction-worker-')).length);
  for(const site of CONSTRUCTION){
    const worker=WILDLIFE.find(s=>s.id===`construction-worker-${site.id}`);
    const states=Array.from({length:460},(_,i)=>sampleWildlife(worker,i*.25));
    assert.ok(states.some(s=>s.moving)&&states.some(s=>!s.moving));
    for(const p of states){
      assert.ok(contains(site.bounds,p));
      assert.ok(!isInsideBuildingSolid(p,.45),`${site.id} ${p.x},${p.z}`);
      assert.ok(['concrete','dirt'].includes(surfaceAt(p)));
    }
    const disposed=[];
    const system=createWildlife(site=>({move(){},dispose(){disposed.push(site.id);}}));
    system.update(site.center,site.bounds,()=>false);
    assert.ok(!system.snapshot().live.length);
    system.update(site.center,site.bounds,()=>true);
    assert.deepEqual(system.snapshot().live.filter(s=>s.id.startsWith('construction-worker-')).map(s=>s.id),[worker.id]);
    system.update({x:-400,z:0},{min:{x:-410,z:-10},max:{x:-390,z:10}},()=>true);
    assert.ok(disposed.includes(worker.id));
    system.dispose();
  }
});

test('F110 authored geometry is clipped into existing production cells and props share tile lifetime',()=>{
  const scenery=createSceneryPlan('island-v1');
  for(const site of CONSTRUCTION){
    let high=0;
    for(let x=Math.floor(site.bounds.min.x/40)*40;x<site.bounds.max.x;x+=40)
      for(let z=Math.floor(site.bounds.min.z/40)*40;z<site.bounds.max.z;z+=40){
        const bounds={min:{x,z},max:{x:x+40,z:z+40}};
        const {positions,colors,finish,collider}=buildIslandMesh(bounds);
        assert.equal(colors.length,positions.length);
        assert.equal(finish.length,positions.length/3);
        assert.ok(collider);
        for(const xyz of [positions,collider.vertices])
          for(let i=0;i<xyz.length;i+=3) assert.ok(contains(bounds,{x:xyz[i],z:xyz[i+2]},.0001));
        if(positions.some((v,i)=>i%3===1&&v>(site.id==='city'?8:2.7))) high++;
      }
    assert.ok(high>0);
    for(const prop of site.placements){
      assert.ok(scenery.placements.includes(prop));
      assert.ok(contains(site.bounds,prop.bounds.min)&&contains(site.bounds,prop.bounds.max));
    }
  }
});

test('F110 each worksite has contrasting soil above grade and solid rubble; only the city has a tower crane',()=>{
  const pileCenters = [[{x:1191.7,z:-270.2},{x:1174,z:-283}],
    [{x:948.45,z:-121.25},{x:927.9,z:-114.35}]];
  for(const [i,site] of CONSTRUCTION.entries()){
    const mesh=buildIslandMesh(site.bounds);
    const soilColors=new Set();
    for(let k=0;k<mesh.positions.length;k+=3)
      if(Math.abs(mesh.positions[k+1]-.037)<1e-5) soilColors.add(mesh.colors.slice(k,k+3).join(','));
    assert.ok(soilColors.size>=5,`${site.id} soil shades`);
    for(const center of pileCenters[i]){
      assert.ok(isInsideBuildingSolid(center,.25));
      assert.ok(mesh.positions.some((y,j)=>j%3===1&&y>.75&&y<1.6
        &&Math.hypot(mesh.positions[j-1]-center.x,mesh.positions[j+1]-center.z)<1.2));
    }
    const maxY=mesh.positions.reduce((top,v,j)=>j%3===1?Math.max(top,v):top,0);
    assert.ok(i===0?maxY>=18.5&&maxY<19:maxY<4);
  }
  assert.ok(isInsideBuildingSolid({x:1178.5,z:-293.95},.25),'crane mast solid');
});
