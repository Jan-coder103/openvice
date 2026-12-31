import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRainCover, rasterRainCover } from '../src/rendering/rain-cover.ts';
import { FUEL_BAY } from '../src/world/fuel-station.ts';
import { buildIslandMesh } from '../src/world/island.ts';

const horizontal = (x,z,y) => [x,y,z, x+2,y,z, x,y,z+2];
test('rain cover samples the highest projected static triangle and ignores the ground and walls', () => {
  const r=rasterRainCover([new Float32Array([
    ...horizontal(0,0,.03), ...horizontal(5,-2,3), ...horizontal(5,-2,5),
    0,1.8,0, 0,5,0, 0,4,10,
  ])]);
  assert.equal(r.get(0)?.get(0),undefined);
  assert.equal(r.get(-2).get(5),133); // float height 5 + 128 offset
  assert.equal(r.get(-1).get(6),undefined);
});
test('resident real canopy keeps the fuel bay covered and unload releases the mask',()=>{
  const {x,z}=FUEL_BAY;
  const tile=buildIslandMesh({min:{x:x-10,z:z-10},max:{x:x+10,z:z+10}},'tile');
  assert.ok(tile.fuelCanopy?.positions.length);
  const cover=createRainCover();
  cover.add('fuel',[tile.positions,tile.fuelCanopy.positions]);
  cover.update({x,z},false);
  assert.equal(cover.heightAt(x,z),0);
  cover.update({x,z},true);
  assert.ok(cover.heightAt(x,z)>2);
  assert.equal(cover.heightAt(x+8,z+8),0);
  cover.remove('fuel'); cover.update({x,z},true);
  assert.equal(cover.heightAt(x,z),0);
  cover.dispose();
});

test('F147 rain cover keeps exact heights above 64 m city terrain', () => {
  const cover = createRainCover();
  cover.add('roof', [new Float32Array([...horizontal(0, 0, 72.5), ...horizontal(0, 0, 10)])]);
  cover.update({ x: 0, z: 0 }, true);
  assert.equal(cover.heightAt(0, 0), 72.5);
  cover.remove('roof');
  cover.update({ x: 0, z: 0 }, true);
  assert.equal(cover.heightAt(0, 0), 0, 'unload releases shelter');
  cover.dispose();
});
