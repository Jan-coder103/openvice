import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIRCRAFT_GROUND, FLIGHT_CEILING, stepHelicopter } from '../src/vehicles/aircraft.ts';
import { HELICOPTER, HELICOPTER_SPAWN, HELIPADS, helicopterLandingHeight } from '../src/world/helipad.ts';
import { buildIslandMesh, sampleIsland, surfaceAt } from '../src/world/island.ts';

import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';

const dt = 1/60;
const clear = {
  landingAt: (x,z) => HELIPADS.some(p => Math.hypot(x-p.x,z-p.z)<=2.8) ? AIRCRAFT_GROUND : null,
  canMoveTo: () => true,
};
await initializePhysicsDependency();
const run = (state, n, input, env = clear) => {
  for (let i=0; i<n; i++) state=stepHelicopter(state, { throttle: 0, turn: 0, lift: 0, ...input }, dt, env);
  return state;
};

test('F044 both authored helipads clear roads and water', () => {
  for (const p of HELIPADS)
    for (let x = -6; x <= 6; x++)
      for (let z = -6; z <= 6; z++)
        assert.equal(surfaceAt({ x:p.x+x,z:p.z+z }), 'grass');
});

test('F044 vertical takeoff, hover and landing do not require forward speed', () => {
  const up = run(HELICOPTER_SPAWN, 120, { lift: 1 });
  assert.equal(up.grounded, false);
  assert.ok(up.y > 10);
  assert.equal(up.x, HELICOPTER_SPAWN.x);
  const hover = run(up, 40, {});
  assert.equal(hover.verticalSpeed, 0);
  assert.equal(run(hover, 60, {}).y, hover.y);
  const down = run(hover, 360, { lift: -1 });
  assert.equal(down.grounded, true);
  assert.equal(down.y, AIRCRAFT_GROUND);
});

test('F044 return gate rejects unprepared/obstructed footprint before movement', () => {
  const up = run(HELICOPTER_SPAWN, 500, { lift: 1 });
  assert.equal(up.y, FLIGHT_CEILING);
  const rejected = run(up, 60, { throttle: 1, lift: -1 }, { ...clear, canMoveTo: () => false });
  assert.deepEqual(rejected, up);
  const turned = run(up, 55, { throttle: 1, turn: 1 });
  assert.ok(turned.yaw > 1 && turned.x > up.x && turned.z > up.z);
  const offPad = run(turned, 600, { lift: -1 });
  assert.equal(offPad.y, 4);
  assert.equal(offPad.grounded, false);
});

test('helicopter off-pad support uses the rotated footprint, resident ground and real obstruction clearance', () => {
  const x = 20, z = 24, yaw = .42;
  assert.equal(surfaceAt({x,z}), 'grass');
  const sim = createPhysicsSimulation(dt);
  const half = {x:HELICOPTER.size[0]/2,y:HELICOPTER.size[1]/2,z:HELICOPTER.size[2]/2};
  const body = sim.createAircraftBody({x,z,y:9+half.y},half,yaw);
  const landingAt = (x,z,yaw) => helicopterLandingHeight(x,z,yaw,sim.groundHeightAt);
  const env = {
    landingAt,
    canMoveTo: (x,y,z,yaw)=>sim.isAircraftClear(body,{x,y:y+half.y,z},half,yaw),
  };
  const above = {x,y:9,z,yaw,speed:0,verticalSpeed:0,grounded:false};
  try {
    assert.equal(landingAt(x,z,yaw),null);
    for(const tx of [0,20]) for(const tz of [0,20,40]){
      const mesh=buildIslandMesh({min:{x:tx,z:tz},max:{x:tx+20,z:tz+20}});
      if(mesh.collider)sim.createStaticTriangleMesh(mesh.collider);
    }
    sim.step();
    assert.ok(Math.abs(landingAt(x,z,yaw)-AIRCRAFT_GROUND)<1e-5);
    assert.ok(run(above,220,{lift:-1},env).grounded);
    assert.equal(helicopterLandingHeight(0,sampleIsland(0).ocean-1,yaw,()=>0),null);
    assert.equal(helicopterLandingHeight(x,z,yaw,p=>p.x>x?null:0),null);

    sim.createCuboid({kind:'fixed',position:{x:x+2,y:1,z},halfExtents:{x:.4,y:1,z:.4}});
    sim.step();
    const blocked=run(above,240,{lift:-1},env);
    assert.equal(blocked.grounded,false);
    assert.ok(blocked.y>2);
  } finally { sim.dispose(); }
});

test('F149 helicopter altitude band is terrain-relative (ground 60, ceiling 84)', () => {
  const high = {
    landingAt: () => 60,
    canMoveTo: () => true,
    groundY: () => 60,
  };
  const spawn = { x: 0, y: 60, z: 0, yaw: 0, speed: 0, verticalSpeed: 0, grounded: true };
  const up = run(spawn, 600, { lift: 1 }, high);
  assert.equal(up.y, 84, 'ceiling is ground + 24');
  assert.equal(up.grounded, false);
  const down = run(up, 600, { lift: -1 }, high);
  assert.equal(down.grounded, true);
  assert.equal(down.y, 60, 'lands on the terrain datum');
  // Off-pad hover floor is ground + 4, never the absolute original 4.
  const offPad = run(up, 60, { throttle: 1, turn: 1 }, high);
  const sunk = run(offPad, 600, { lift: -1 }, { ...high, landingAt: () => null });
  assert.equal(sunk.y, 64);
  assert.equal(sunk.grounded, false);
  // An explicit ceilingY overrides the relative default.
  const capped = run(spawn, 600, { lift: 1 }, { ...high, ceilingY: () => 70 });
  assert.equal(capped.y, 70);
  // Defaults reproduce the original band exactly.
  assert.equal(run(HELICOPTER_SPAWN, 500, { lift: 1 }).y, FLIGHT_CEILING);
});
