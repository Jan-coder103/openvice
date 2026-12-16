import test from 'node:test';
import assert from 'node:assert/strict';
import { DOWNTOWN } from '../src/world/downtown.ts';
import { buildIslandMesh, surfaceAt } from '../src/world/island.ts';
import { PUBLIC_PARKING as parking, emitPublicParking, parkingDriveSupport, parkingUpperSupport } from '../src/world/public-parking.ts';

test('F106 tiers and ramps remain on the reserved parcel with independent access',()=>{
  const plot=DOWNTOWN.blocks.find(b=>b.id===DOWNTOWN.reservations.parkingDeck);
  assert(parking.bounds.min.x>=plot.min.x&&parking.bounds.max.x<=plot.max.x);
  assert(parking.bounds.min.z>=plot.min.z&&parking.bounds.max.z<=plot.max.z);
  const mid=(parking.n+parking.join)/2;
  assert.equal(surfaceAt(parking.car),'concrete');
  assert.equal(surfaceAt(parking.walk),'concrete');
  assert(Math.abs(parkingDriveSupport({x:parking.car.x,z:mid},0)-parking.height/2)<1e-8);
  assert.equal(parkingDriveSupport({x:parking.walk.x,z:mid},0),null);
  const upper={x:parking.car.x,z:parking.join+4};
  assert.equal(parkingDriveSupport(upper,0),null);
  assert.equal(parkingDriveSupport(upper,parking.height),parking.height);
  assert.equal(parkingUpperSupport(upper,parking.height),parking.height);
  assert.equal(parkingUpperSupport(upper,0),null);
  assert.equal(parkingUpperSupport({x:parking.bounds.max.x+1,z:upper.z},parking.height),null);
});

test('F106 the upper cutaway is independent of the tile-clipped physics surfaces',()=>{
  let art=0,upper=0,solid=0;
  emitPublicParking(()=>art++,()=>solid++,()=>upper++);
  assert(art>100&&upper>100&&solid>50);
  let pieces=0;
  for(let x=1200;x<1260;x+=20) for(let z=-110;z<-60;z+=20){
    const bounds={min:{x,z},max:{x:x+20,z:z+20}};
    const mesh=buildIslandMesh(bounds);
    assert(mesh.collider);
    const piece=mesh.skylineUpper?.find(part=>part.id==='public-parking');
    if(!piece)continue;
    pieces++;
    assert.equal(piece.positions.length,piece.colors.length);
    for(let i=0;i<piece.positions.length;i+=3){
      assert(piece.positions[i]>=x&&piece.positions[i]<=x+20);
      assert(piece.positions[i+1]>3);
      assert(piece.positions[i+2]>=z&&piece.positions[i+2]<=z+20);
    }
  }
  assert(pieces>=4);
});
