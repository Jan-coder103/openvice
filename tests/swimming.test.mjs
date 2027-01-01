import test from 'node:test';
import assert from 'node:assert/strict';
import { createWalkingController, SWIM_SPEED, SWIM_CENTER_Y, PLAYER_HALF_EXTENTS } from '../src/player/index.ts';
import { createPhysicsSimulation, initializePhysicsDependency } from '../src/physics/index.ts';
import { createFixedStepClock } from '../src/core/index.ts';
import { buildIslandMesh, sampleIsland, surfaceAt, ISLAND_BOUNDS } from '../src/world/island.ts';
import { isSwimmingWater, isSwimmingShore } from '../src/world/swimming.ts';
import { originalWorldSource, isSwimmableAt } from '../src/world/world-source.ts';
import { canLeaveBoat, BOAT_BERTH, BOAT_HALF, WATER_LIMITS } from '../src/world/boating.ts';
const dt=1/60, basis={right:{x:1,z:0},up:{x:0,z:-1}};
const idle={moveUp:false,moveDown:false,moveLeft:false,moveRight:false};
await initializePhysicsDependency();
function beach(x=-200, ready=()=>true) {
  const sim=createPhysicsSimulation(dt), z=sampleIsland(x).ocean;
  for(let tx=-220;tx<=-180;tx+=20) for(let tz=140;tz<=180;tz+=20) {
    const mesh=buildIslandMesh({min:{x:tx,z:tz},max:{x:tx+20,z:tz+20}});
    if(mesh.collider)sim.createStaticTriangleMesh(mesh.collider);
    if(mesh.vehicleBarrier)sim.createStaticTriangleMesh(mesh.vehicleBarrier,true);
  }
  const world=originalWorldSource(6);
  const player=createWalkingController(sim,basis,dt,{x,y:.935,z:z-2},
    {isWater:p=>isSwimmableAt(world,p,p.y,p.y-.9),isShore:isSwimmingShore,isReady:ready});
  return {sim,player,z,step(actions=idle){player.step({...idle,...actions});sim.step();},
    dispose(){player.dispose();sim.dispose();}};
}
test('F042 real beach entry, normalized swimming, idle flotation, shore return and teardown across tile seams',()=>{
  for(const x of [-200.001,-200,-199.999]) {
    const f=beach(x);
    try {
      for(let i=0;i<120;i++)f.step({moveDown:true});
      assert.equal(f.player.getSnapshot().locomotion,'swimming');
      for(let i=0;i<120;i++)f.step();
      const start=f.player.getPose().position;
      assert(Math.abs(start.y-SWIM_CENTER_Y)<.001,JSON.stringify(start));
      for(let i=0;i<60;i++)f.step({moveDown:true,moveRight:true,sprint:true});
      const end=f.player.getPose().position;
      assert(Math.abs(Math.hypot(end.x-start.x,end.z-start.z)-SWIM_SPEED)<.01);
      for(let i=0;i<240;i++)f.step({moveUp:true});
      assert.equal(f.player.getSnapshot().locomotion,'walking');
      assert.equal(surfaceAt(f.player.getPose().position),'sand');
      assert(f.player.getPose().position.y>.88);
      assert.equal(f.sim.getSnapshot().characters,1);
    }finally{f.dispose();assert.equal(f.sim.getSnapshot().bodies,0);}
  }
});
test('F042 missing shore residency and an occupied landing never transfer the swimmer',()=>{
  const f=beach(-200,()=>false);
  try {
    for(let i=0;i<100;i++)f.step({moveDown:true});
    for(let i=0;i<240;i++)f.step({moveUp:true});
    assert.equal(f.player.getSnapshot().locomotion,'swimming');
    assert(f.player.getPose().position.z>f.z-.01);
  }finally{f.dispose();}
  const blocked=beach();
  try {
    for(let i=0;i<100;i++)blocked.step({moveDown:true});
    blocked.sim.createCuboid({kind:'fixed',position:{x:-200,y:1,z:blocked.z-.2},halfExtents:{x:3,y:1,z:.1}});
    for(let i=0;i<240;i++)blocked.step({moveUp:true});
    assert.equal(blocked.player.getSnapshot().locomotion,'swimming');
  }finally{blocked.dispose();}
});
test('F042 30/60 render cadence preserves swim/shore trajectories and interpolation',()=>{
  const run=fps=>{
    const f=beach();let ticks=0;
    try{
      const clock=createFixedStepClock(()=>{f.step({moveDown:ticks<240,moveUp:ticks>=240});ticks++;});
      clock.advance(0);const samples=[];
      for(let n=1;n<=fps*8;n++){
        const timing=clock.advance(n*1000/fps);
        if(n%(fps/2)===0)samples.push([f.player.getPose(),f.player.getPose(timing.alpha),f.player.getSnapshot()]);
      }
      assert.equal(ticks,480);return samples;
    }finally{f.dispose();}
  };
  assert.deepEqual(run(30),run(60));
});
test('F042 boat exit speed, water footprint, hull clearance and finite swimming bounds',()=>{
  assert(canLeaveBoat({vx:.3,vz:0,yawRate:.1}));
  for(const v of [{vx:.46,vz:0,yawRate:0},{vx:0,vz:0,yawRate:.16},{vx:NaN,vz:0,yawRate:0}])assert(!canLeaveBoat(v));
  assert(isSwimmingWater({x:0,z:200}));
  assert(!isSwimmingWater({x:0,z:sampleIsland(0).ocean+.3}),'whole footprint must be water');
  assert(!isSwimmingWater({x:ISLAND_BOUNDS.max.x,z:200}));
  assert(!isSwimmingWater({x:NaN,z:200}));
  const sim=createPhysicsSimulation(dt);
  try{
    sim.createDrivingBody({position:{...BOAT_BERTH,y:BOAT_BERTH.y+BOAT_HALF.y},halfExtents:BOAT_HALF,yaw:0,mass:1100});
    for(const limit of WATER_LIMITS)sim.createCuboid({kind:'fixed',...limit});
    sim.step();
    assert(!sim.isCharacterClear({...BOAT_BERTH,y:SWIM_CENTER_Y},PLAYER_HALF_EXTENTS));
    assert(sim.isCharacterClear({...BOAT_BERTH,x:BOAT_BERTH.x-2,y:SWIM_CENTER_Y},PLAYER_HALF_EXTENTS));
    const body=sim.createCharacter({x:0,y:SWIM_CENTER_Y,z:230},PLAYER_HALF_EXTENTS);
    for(let i=0;i<300;i++){
      sim.setCharacterSwimming(body,true,SWIM_CENTER_Y);sim.setCharacterVelocity(body,{x:0,z:SWIM_SPEED});sim.step();
    }
    assert(sim.getPose(body).position.z<ISLAND_BOUNDS.max.z-.5);
    assert.throws(()=>sim.setCharacterSwimming(body,true,NaN),/height/);
    sim.removeBody(body);
    assert.throws(()=>sim.setCharacterSwimming(body,true,SWIM_CENTER_Y),/Unknown/);
  }finally{sim.dispose();}
});
test('F042 opening the natural coast preserves physical car and boat containment',()=>{
  const f=beach();
  try{
    const car=f.sim.createDrivingBody({position:{x:-200,y:.7,z:f.z-4},halfExtents:{x:.8,y:.7,z:1.5},yaw:0,mass:1500});
    const boat=f.sim.createDrivingBody({position:{x:-205,y:.14,z:sampleIsland(-205).ocean+4},halfExtents:{x:.8,y:.46,z:1.5},yaw:0,mass:1100});
    for(let i=0;i<120;i++){
      f.sim.setDrivingVelocity(car,{vx:0,vz:6,yawRate:0});
      f.sim.setDrivingVelocity(boat,{vx:0,vz:-6,yawRate:0});f.sim.step();
    }
    assert(f.sim.getPose(car).position.z<f.z-1);
    assert(f.sim.getPose(boat).position.z>sampleIsland(-205).ocean+1);
  }finally{f.dispose();}
});

test('F147 shoreline transect, sea-level walk and fall onto the pier',()=>{
  const world=originalWorldSource(6), z=sampleIsland(-200).ocean;
  // Standing capsule (centre .9, bottom 0) along the shore transect:
  // dry until the authored ground ends, swimmable in open water.
  let entered=null;
  for(let dz=-6;dz<=6;dz+=.25){
    const point={x:-200,z:z+dz};
    const swimmable=isSwimmableAt(world,point,.9,0);
    if(swimmable&&entered===null)entered=dz;
    if(entered===null)assert.equal(swimmable,false,'dry at dz '+dz);
  }
  assert.ok(entered!==null&&entered>=-1&&entered<=2,'entry near shoreline '+entered);
  // Walking at sea level on marina concrete never starts swimming.
  const sim=createPhysicsSimulation(dt);
  try{
    for(let tx=280;tx<=340;tx+=20)for(let tz=-240;tz<=-180;tz+=20){
      const mesh=buildIslandMesh({min:{x:tx,z:tz},max:{x:tx+20,z:tz+20}});
      if(mesh.collider)sim.createStaticTriangleMesh(mesh.collider);
      if(mesh.vehicleBarrier)sim.createStaticTriangleMesh(mesh.vehicleBarrier,true);
    }
    const walker=createWalkingController(sim,basis,dt,{x:314,y:.899,z:-204},
      {isWater:p=>isSwimmableAt(world,p,p.y,p.y-.9),isShore:isSwimmingShore,isReady:()=>true});
    for(let i=0;i<120;i++){walker.step({...idle,moveRight:true});sim.step();
      assert.equal(walker.getSnapshot().locomotion,'walking','marina step '+i);}
    assert.ok(walker.getPose().position.x>315,'walker actually moved');
    walker.dispose();
    // Falling onto the pier deck lands walking; falling beside it swims.
    const pier={x:313.5,z:-230};
    assert.equal(isSwimmableAt(world,pier,1.19,.29),false,'fall onto deck');
    assert.equal(isSwimmableAt(world,pier,.958,.058),false,'standing on deck');
    assert.equal(isSwimmableAt(world,{x:320,z:-230},1.19,.29),true,'fall beside deck');
    const faller=createWalkingController(sim,basis,dt,{x:pier.x,y:2.6,z:pier.z},
      {isWater:p=>isSwimmableAt(world,p,p.y,p.y-.9),isShore:isSwimmingShore,isReady:()=>true});
    for(let i=0;i<180;i++){faller.step(idle);sim.step();
      assert.equal(faller.getSnapshot().locomotion,'walking','pier fall step '+i);}
    assert.ok(Math.abs(faller.getPose().position.y-.958)<.1,
      'landed on pier '+faller.getPose().position.y);
    faller.dispose();
  }finally{sim.dispose();}
});

test('F149 review: a swimmer at a straight city bank can reach the validated dry footprint, but not through a wall', () => {
  const run = (extended, wall) => {
    const sim = createPhysicsSimulation(dt);
    // Flat .25m shore occupies x <= 40. The City standing validator
    // requires every +/- .6m support sample, so x > 39.4 is invalid.
    sim.createCuboid({ kind: 'fixed', position: { x: 30, y: -.25, z: 0 }, halfExtents: { x: 10, y: .5, z: 10 } });
    if (wall) sim.createCuboid({ kind: 'fixed', position: { x: 39.9, y: 1.25, z: 0 }, halfExtents: { x: .1, y: 1, z: 3 } });
    sim.refreshSceneQueries();
    const player = createWalkingController(sim, basis, dt, { x: 40.35, y: .35, z: 0 }, {
      initialSwimming: true, isWater: p => p.x >= 40,
      isShore: p => p.x < 40, isReady: p => p.x <= 39.4,
      shoreSupportAt: () => .25,
      ...(extended ? { shoreReach: [.8, 1.15, 1.5] } : {}),
    });
    try {
      for (let i = 0; i < 10; i++) { player.step({ ...idle, moveLeft: true }); sim.step(); }
      return player.getSnapshot().locomotion;
    } finally { player.dispose(); sim.dispose(); }
  };
  assert.equal(run(false, false), 'swimming', 'old single probe cannot reach valid land');
  assert.equal(run(true, false), 'walking', 'extended swept probe reaches dry support');
  assert.equal(run(true, true), 'swimming', 'sweep refuses an intervening wall');
});
