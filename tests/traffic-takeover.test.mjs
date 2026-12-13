import test from 'node:test';
import assert from 'node:assert/strict';
import { createLocalTraffic, getTakeoverInspection, getTaxiInspection } from '../src/traffic/residency.ts';
import { surfaceAt } from '../src/world/island.ts';

const stopped = {vx:0,vz:0,yawRate:0};
function fixture(taxiMode = 'off', inspection = true) {
  const bodies = [], visuals = [], writes = [], moves = [], removed = [], disposed = [];
  let velocity = stopped, reachable = true;
  const physics = {
    createDrivingBody({position, yaw}) {
      const body = {id:bodies.length + 1, pose:{position,rotation:{x:0,y:Math.sin(yaw/2),z:0,w:Math.cos(yaw/2)}}};
      bodies.push(body);
      return body;
    },
    removeBody(body) { removed.push(body); },
    getPose: body=>body.pose,
    getDrivingVelocity: ()=>velocity,
    setDrivingVelocity(body,value) { writes.push({body,value}); },
    canReachBody: ()=>reachable,
  };
  const scene = {
    addVehicle(placement) {
      const handle = {dispose(){disposed.push(placement.id);}};
      visuals.push(handle);
      return handle;
    },
    moveVehicle(...args){moves.push(args);}, setVehicleNightState(){},
  };
  const traffic = createLocalTraffic(physics,scene,false,taxiMode,inspection);
  const spawn = (player, blockers = [], ready = () => true) =>
    traffic.update(player,{min:{x:player.x-20,z:player.z-20},max:{x:player.x+20,z:player.z+20}},1,0,blockers,ready);
  return {traffic,bodies,visuals,writes,moves,removed,disposed,spawn,
    setVelocity: v=>{velocity=v;}, setReachable: x=>{reachable=x;}, physics};
}
const groundPlayer = point=>({...point,y:.9});

test('F051 hands off the original stopped chassis and model without a second owner or duplicate disposal',()=>{
  const { player } = getTakeoverInspection();
  const f = fixture();
  assert.equal(surfaceAt(player),'concrete');
  const walker = groundPlayer(player);
  f.spawn(walker,[{...walker,halfWidth:.35,halfLength:.35}],()=>false);
  assert.equal(f.bodies.length,0);
  f.spawn(walker,[{...walker,halfWidth:.35,halfLength:.35}]);
  assert.equal(f.bodies.length,1);
  f.traffic.beforeStep([],1/60);
  assert.deepEqual(f.writes,[{body:f.bodies[0],value:stopped}]);
  const [offer] = f.traffic.takeoverCandidates(walker);
  assert.equal(offer.body,f.bodies[0]);
  assert.equal(offer.definition.id,'pickup');
  const transferred = f.traffic.takeOver(offer.id,walker);
  assert.equal(transferred.body,offer.body);
  assert.equal(transferred.visual,f.visuals[0]);
  assert.deepEqual(f.traffic.takeoverCandidates(walker),[]);
  assert.equal(f.traffic.snapshot().transferred,1);
  assert.equal(f.traffic.takeOver(offer.id,walker),null);
  f.traffic.beforeStep([],1/60);
  f.traffic.render(1);
  f.traffic.dispose();
  assert.equal(f.writes.length,1);
  assert.deepEqual([f.moves,f.removed,f.disposed],[[],[],[]]);
  f.physics.removeBody(transferred.body);
  transferred.visual.dispose();
  assert.deepEqual(f.removed,[offer.body]);
  assert.deepEqual(f.disposed,[offer.id]);
});

test('F051 revalidates approach, height, blocked reach, speed and turn before transfer',()=>{
  const { player } = getTakeoverInspection();
  const f = fixture();
  const walker = groundPlayer(player);
  f.spawn(walker);
  const [{id}] = f.traffic.takeoverCandidates(walker);
  assert.equal(f.traffic.takeOver(id,{...walker,x:walker.x+10}),null);
  assert.equal(f.traffic.takeOver(id,{...walker,y:walker.y+3}),null);
  f.setReachable(false);
  assert.equal(f.traffic.takeOver(id,walker),null);
  f.setReachable(true);
  for(const velocity of [{vx:.36,vz:0,yawRate:0},{vx:0,vz:0,yawRate:.21}]){
    f.setVelocity(velocity);
    assert.deepEqual(f.traffic.takeoverCandidates(walker),[]);
    assert.equal(f.traffic.takeOver(id,walker),null);
  }
  assert.equal(f.traffic.snapshot().live.length,1);
  f.traffic.dispose();
  assert.deepEqual(f.removed,f.bodies);
  assert.deepEqual(f.disposed,[id]);
});

test('F051 preserves taxi rides; only explicit, unreserved empty-cab takeovers can detach the taxi',()=>{
  const {candidate} = getTaxiInspection();
  const near = groundPlayer({x:candidate.x+2.7*candidate.dz,z:candidate.z-2.7*candidate.dx});
  const far = groundPlayer({x:candidate.x+8*candidate.dz,z:candidate.z-8*candidate.dx});
  const f = fixture('inspection',false);
  f.spawn(near);
  assert.deepEqual(f.traffic.takeoverCandidates(near),[]);
  const [cab] = f.traffic.takeoverCandidates(near,true);
  assert.equal(cab.definition.id,'minivan');
  assert.equal(f.traffic.takeOver(cab.id,near),null);
  assert.equal(f.traffic.interactWithTaxi(far),'hailed');
  assert.equal(f.traffic.takeOver(cab.id,near,true),null);
  assert.equal(f.traffic.interactWithTaxi(near),'boarded');
  assert.equal(f.traffic.takeOver(cab.id,near,true),null);
  f.traffic.dispose();

  const idle = fixture('inspection',false);
  idle.spawn(near);
  const [available]=idle.traffic.takeoverCandidates(near,true);
  const transferred=idle.traffic.takeOver(available.id,near,true);
  assert.equal(transferred.body,idle.bodies[0]);
  assert.equal(idle.traffic.taxiAction(near),null);
  assert.equal(idle.traffic.taxiPose(),null);
  idle.traffic.dispose();
  assert.deepEqual([idle.removed,idle.disposed],[[],[]]);
});
