import test from 'node:test';
import assert from 'node:assert/strict';
import {createResidents,getResidentPaths,sampleResident,RESIDENT_CAP} from '../src/pedestrians/index.ts';
import {curbHeightAt,footHeightAt,surfaceAt} from '../src/world/island.ts';

test('F038 routes stay on real concrete and terminate at asphalt gaps',()=>{
 const paths=getResidentPaths();
 assert(paths.length>20);
 let seam=0;
 for(const path of paths){
  for(let d=0;d<=path.length;d+=.17){
   const point=sampleResident(path,d,1);
   assert.equal(surfaceAt(point),'concrete');
  }
  if(Math.floor(path.points[0].x/20)!==Math.floor(path.points.at(-1).x/20))seam++;
 }
 assert(seam>15);
});

test('F038 spawns only after ready and releases offscreen; F039 jogs with deterministic caps',()=>{
 const art=new Set, states=new Set;
 const residents=createResidents(id=>{
  art.add(id);
  return {move(p){states.add(p.motion);},dispose(){assert(art.delete(id));}};
 });
 const player={x:7,z:11};
 const view={min:{x:-4,z:1},max:{x:18,z:21}};
 residents.update(player,view,[],()=>false);
 assert.equal(art.size,0);
 for(let i=0;i<60*26;i++){
  residents.step(1/60,[],()=>true);
  residents.update(player,view,[],()=>true);
  residents.render(.5);
  assert(art.size<=RESIDENT_CAP);
 }
 // NPC feet ride the raised sidewalk (.172), not the physics datum.
 for(const actor of residents.snapshot().live)
  assert.ok(Math.abs(actor.footY-footHeightAt(actor))<.02,
   `${actor.id} footY ${actor.footY} curb ${curbHeightAt(actor)}`);
 const spawned = art.size;
 assert(spawned >= 6, 'The fixture should populate its available sidewalks');
 assert(states.has('walk')&&states.has('run'));
 const first=residents.snapshot().live[0];
 for(let i=0;i<60;i++)residents.step(1/60,[{...first,radius:1}],()=>true);
 const stalled=residents.snapshot().live.find(a=>a.id===first.id);
 assert.equal(stalled.motion,'idle');
 assert.equal(stalled.x,first.x);assert.equal(stalled.z,first.z);
 residents.update({x:300,z:-180},{min:{x:280,z:-195},max:{x:320,z:-165}},[],()=>false);
 assert.equal(art.size,0);
 assert.equal(residents.snapshot().despawned,spawned);
});
