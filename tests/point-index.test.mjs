import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildOrderedPointIndex, pointIndexCell } from '../src/world/point-index.ts';
import { groundQueryIndexDiagnostics, surfaceInfoAt, curbHeightAt, surfaceAt } from '../src/world/island.ts';
import { downtownPreviewCar } from '../src/world/downtown.ts';
import { eastRoadCenter } from '../src/world/east-island.ts';
import { QUARRY } from '../src/world/quarry.ts';

const feature = (x0,z0,x1,z1,include=true) => ({include,range:{min:{x:x0,z:z0},max:{x:x1,z:z1}}});
const eligible = f => f.include;
function candidates(index,point) {
  const cell=pointIndexCell(index,point);
  return cell<0?[]:Array.from(index.indices.subarray(index.offsets[cell],index.offsets[cell+1]));
}

test('#161 closed point cells retain feature order at positive/negative seams and overlapping edges', () => {
  const features=[
    feature(-20,-20,0,0), feature(-.1,-.1,20,20), feature(0,0,0,0),
    feature(-60,-40,40,60,false), feature(-40,0,-20,20), feature(20,-20,40,0),
    feature(-20,-20,0,0), // equal-height-style duplicate must remain after the earlier feature
  ];
  const index=buildOrderedPointIndex(features,eligible,20);
  assert.ok(index);
  const zs=[-80,-40,-20,-20-1e-8,-20+1e-8,-.01,0,1e-8,20-1e-8,20,40,60];
  for(const x of zs)for(const z of zs) {
    const cx=Math.floor(x/20),cz=Math.floor(z/20);
    const expected=features.flatMap((f,i)=>f.include &&
      Math.floor(f.range.min.x/20)<=cx && Math.floor(f.range.max.x/20)>=cx &&
      Math.floor(f.range.min.z/20)<=cz && Math.floor(f.range.max.z/20)>=cz?[i]:[]);
    assert.deepEqual(candidates(index,{x,z}),expected,'cell '+x+','+z);
  }
  assert.deepEqual(candidates(index,{x:0,z:0}),[0,1,2,6]);
  assert.equal(index.eligibleFeatures,6);
  assert.equal(index.offsets.length,index.width*index.height+1);
  assert.equal(index.offsets.at(-1),index.indices.length);
  assert.equal(index.occupiedCells,Array.from(index.offsets).slice(1).filter((n,i)=>n>index.offsets[i]).length);
});

test('#161 oversized, nonfinite, reversed or empty feature ranges fall back safely', () => {
  assert.equal(buildOrderedPointIndex([],eligible,20),null);
  assert.equal(buildOrderedPointIndex([feature(1,1,0,0)],eligible,20),null);
  assert.equal(buildOrderedPointIndex([feature(0,0,Infinity,1)],eligible,20),null);
  assert.equal(buildOrderedPointIndex([feature(0,0,10000000,10000000)],eligible,20),null);
  assert.equal(buildOrderedPointIndex([feature(0,0,1,1),feature(1e8,1e8,1e8+1,1e8+1)],eligible,20),null);
  assert.equal(buildOrderedPointIndex([feature(0,0,1,1)],eligible,0),null);
  const index=buildOrderedPointIndex([feature(-1,-1,1,1)],eligible,20);
  for(const point of [{x:NaN,z:0},{x:0,z:Infinity},{x:-1e30,z:0},{x:0,z:200}])
    assert.equal(pointIndexCell(index,point),-1);
});

test('#161 authored Downtown point queries use bounded packed memberships and preserve result ownership', () => {
  const points=Array.from({length:122},(_,i)=>{
    const x=downtownPreviewCar.x+i;return{x,z:eastRoadCenter(x)+3.6};
  });
  const stats=groundQueryIndexDiagnostics(points);
  assert.equal(stats.fallbackPoints,0);
  assert.ok(stats.pointCandidates>0 && stats.pointCandidates<stats.xBandCandidates);
  assert.ok(stats.occupiedCells>0 && stats.occupiedCells<=stats.gridCells);
  assert.equal(stats.indexBytes,4*(stats.gridCells+1+stats.memberships));
  assert.equal(stats.buildScratchBytes,4*stats.gridCells);
  for(const point of points) {
    assert.equal(surfaceAt(point),'asphalt');
    assert.equal(curbHeightAt(point),0);
  }
  const point=points[0], a=surfaceInfoAt(point), original=surfaceInfoAt(point);
  a.y=-1000;a.kind='water';
  assert.deepEqual(surfaceInfoAt(point),original);
  for(const invalid of [{x:NaN,z:0},{x:0,z:Infinity},{x:-1e10,z:0}]) {
    assert.deepEqual(surfaceInfoAt(invalid),{kind:'water',y:0});
    assert.equal(curbHeightAt(invalid),0);
  }
  assert.deepEqual(surfaceInfoAt(QUARRY.lakeCenter),{kind:'water',y:QUARRY.lakeY});
});
