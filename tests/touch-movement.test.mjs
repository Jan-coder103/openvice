import { test } from 'node:test';
import assert from 'node:assert/strict';
import { movementAxes, NEUTRAL_AXES, stickAxes } from '../src/input/movement.ts';
import { PLAYER_HALF_EXTENTS, createWalkingController } from '../src/player/index.ts';

test('F064 radial stick rescales the edge uniformly and keeps finite output', () => {
  assert.equal(stickAxes(1,1,25),NEUTRAL_AXES);
  assert.equal(stickAxes(NaN,1,25),NEUTRAL_AXES);
  assert.equal(stickAxes(0,0,0),NEUTRAL_AXES);
  assert.deepEqual(stickAxes(0,-25,25),{horizontal:0,forward:1});
  assert.ok(Math.abs(Math.hypot(...Object.values(stickAxes(40,-40,25)))-1) < 1e-12);
  assert.ok(stickAxes(12,0,25).horizontal > .35 && stickAxes(12,0,25).horizontal < .45);
});

test('F064 optional axes share walking and diagonal clamping without changing WASD', () => {
  let velocity;
  const physics = {createCharacter:()=>1, setCharacterVelocity:(body,v)=>{velocity=v;}, removeBody(){}};
  const walker = createWalkingController(physics,{right:{x:1,z:0},up:{x:0,z:-1}},1/60,{x:0,y:PLAYER_HALF_EXTENTS.y,z:0});
  const base = {moveUp:true,moveDown:false,moveLeft:false,moveRight:false,sprint:false};
  assert.deepEqual(movementAxes(base),{horizontal:0,forward:1});
  walker.step(base);
  assert.deepEqual(velocity,{x:0,z:-4});
  walker.step({...base,axes:{horizontal:.5,forward:0}});
  assert.deepEqual(velocity,{x:2,z:0});
  walker.step({...base,moveRight:true});
  assert.ok(Math.abs(Math.hypot(velocity.x,velocity.z)-4)<1e-12);
  walker.dispose();
});
