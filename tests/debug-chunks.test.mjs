import test from 'node:test';
import assert from 'node:assert/strict';
import { chunkMapCells, chunkViewBox } from '../src/debug/chunks.ts';

test('debug map can follow the player or fit the full island without moving world coordinates', () => {
  const island = {min:{x:-468,z:-268}, max:{x:468,z:235}};
  const player = {x:-40,z:67};
  assert.deepEqual(chunkViewBox(island, player, 20, false), {min:{x:-160,z:-13},max:{x:80,z:147}});
  assert.deepEqual(chunkViewBox(island, player, 20, true), {min:{x:-478,z:-278},max:{x:478,z:245}});
  assert.deepEqual(player, {x:-40,z:67});
});

test('debug cells preserve tile state and protection on the exact signed grid', () => {
  const tiles = Object.freeze(['requested','loading','active','inactive'].map((state,i) =>
    Object.freeze({coordinates:Object.freeze({x:i-2,z:1-i}),state,protected:i===0 || i===2})));
  assert.deepEqual(chunkMapCells(tiles,20).map(({x,z,state,protected:flag})=>[x,z,state,flag]), [
    [-40,20,'requested',true], [-20,0,'loading',false], [0,-20,'active',true], [20,-40,'inactive',false],
  ]);
});
