import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalTraffic,getTrafficReactionInspection} from '../src/traffic/residency.ts';
import {createPhysicsSimulation,initializePhysicsDependency} from '../src/physics/index.ts';
import {createLaneGraph,sampleLane} from '../src/traffic/lanes.ts';
import {planBypass,reactionLane,frontPlayerBlocker,pointGap} from '../src/traffic/reactions.ts';
import {buildTrafficLane} from '../src/traffic/lanes.ts';
import {sampleIsland,surfaceAt,buildIslandMesh} from '../src/world/island.ts';

await initializePhysicsDependency();
const dt=1/60;
const art={addVehicle(){return {dispose(){}}},moveVehicle(){},setVehicleNightState(){},addResident(){return{dispose(){},move(){}}}};
const graph=createLaneGraph();
const box=p=>({min:{x:p.x-30,z:p.z-30},max:{x:p.x+30,z:p.z+30}});
test('passing requires a clear paved corridor, rear gap, no queue or oncoming collision',()=>{
  const lane=reactionLane(buildTrafficLane({id:'test',kind:'local',points:[{x:0,z:0},{x:120,z:0}]}));
  const pose={x:40,z:0}, blocker={x:44,z:0,halfWidth:.45,halfLength:.5,honk:true}, line=lane.at(40);
  assert.equal(frontPlayerBlocker(pose,line,[blocker]),blocker);
  assert.equal(frontPlayerBlocker(pose,line,[blocker,{x:42,z:0,halfWidth:1,halfLength:1}]),undefined);
  const clear=(p,yaw)=>{
    // Simple complete width and obstacle volume check, independent of world asset IDs.
    for(const w of [-1,1]) for(const l of [-2,2]){
      const x=p.x+w*Math.cos(yaw)+l*Math.sin(yaw),z=p.z-w*Math.sin(yaw)+l*Math.cos(yaw);
      if(Math.abs(z)>6 || (Math.abs(x-blocker.x)<.8&&Math.abs(z)<.8))return false;
    }
    return true;
  };
  assert(planBypass(lane,40,pose,blocker,1,2,clear,()=>true));
  assert.equal(planBypass(lane,40,pose,blocker,1,2,()=>false,()=>true),undefined);
  assert.equal(planBypass(lane,40,pose,blocker,1,2,clear,()=>false),undefined);
  // A fast oncoming convoy on either passing side disallows both.
  const moving=[{x:90,z:3.1,halfWidth:1.6,halfLength:3,vx:-7,vz:0},{x:90,z:-3.1,halfWidth:1.6,halfLength:3,vx:-7,vz:0}];
  assert.equal(planBypass(lane,40,pose,blocker,1,2,clear,()=>true,moving),undefined);
});

test('pickup waits, backs up if needed, passes the blocker and resumes with the same Rapier body',()=>{
  const sim=createPhysicsSimulation(dt);
  const traffic=createLocalTraffic(sim,art,false,'off',false,false,false,null,true);
  const fixture=getTrafficReactionInspection(), player=fixture.player;
  const blocker={x:player.x,z:player.z,halfWidth:.45,halfLength:.5,honk:true};
  sim.createCuboid({kind:'fixed',position:{x:player.x,y:1,z:player.z},halfExtents:{x:.45,y:1,z:.5}});
  try{
    traffic.update(player,box(player),0,0,[blocker],()=>true);
    const first=traffic.snapshot().live[0];
    assert(first.reaction);
    let active=false,finished=false,previous=first.pose.position,waited=0;
    for(let i=0;i<60*35;i++){
      traffic.beforeStep([blocker],dt);sim.step();traffic.afterStep();const car=traffic.snapshot().live[0];
      assert.equal(car.bodyId,first.bodyId);
      assert(pointGap(previous,car.pose.position)<.5,'no position jumps');previous=car.pose.position;
      waited=Math.max(waited,car.reaction.blocked);
      if(car.reaction.kind==='bypass')active=true;
      if(active&&car.reaction.kind===null&&car.reaction.bypasses===1&&car.progress>fixture.candidate.progress+20){finished=true;break;}
    }
    assert(waited>=4.9&&active&&finished,JSON.stringify(traffic.snapshot().live[0]));
  }finally{traffic.dispose();sim.dispose();}
});

test('a collision-displaced NPC returns from grass to the nearest clear road on its original body',()=>{
  const sim=createPhysicsSimulation(dt);
  const traffic=createLocalTraffic(sim,art);
  const player={x:135,z:sampleIsland(135).spine};
  const terrain=buildIslandMesh({min:{x:120,z:-45},max:{x:210,z:15}});
  sim.createStaticTriangleMesh(terrain.collider);
  if(terrain.vehicleBarrier)sim.createStaticTriangleMesh(terrain.vehicleBarrier,true);
  try{
    traffic.update(player,{min:{x:113,z:player.z-24},max:{x:157,z:player.z+24}},0,0,[],()=>true);
    let car=traffic.snapshot().live[0]; const id=car.bodyId;
    const lane=graph.lanes.find(l=>l.id===car.lane),p=sampleLane(lane,car.progress),dx=p.dz,dz=-p.dx;
    const striker=sim.createDrivingBody({position:{x:p.x-6*dx,z:p.z-6*dz,y:1},halfExtents:{x:1.1,y:.9,z:2.2},yaw:Math.atan2(dx,dz),mass:7000});
    for(let i=0;i<60;i++){
      sim.setDrivingVelocity(striker,{vx:dx*16,vz:dz*16,yawRate:0});
      traffic.beforeStep([],dt);sim.step();traffic.afterStep();
    }
    sim.removeBody(striker);car=traffic.snapshot().live[0];
    assert.equal(surfaceAt(car.pose.position),'grass');
    assert(pointGap(car.pose.position,p)>6);
    let entered=false,recovered=false,previous=car.pose.position;
    for(let i=0;i<60*20;i++){
      traffic.beforeStep([],dt);sim.step();traffic.afterStep();car=traffic.snapshot().live[0];
      assert.equal(car.bodyId,id);assert(pointGap(previous,car.pose.position)<.5);previous=car.pose.position;
      if(car.reaction.kind==='recover')entered=true;
      if(entered&&car.reaction.kind===null&&surfaceAt(car.pose.position)==='asphalt'&&Math.hypot(car.vx,car.vz)>1){recovered=true;break;}
    }
    assert(entered&&recovered,JSON.stringify(car));
  }finally{traffic.dispose();sim.dispose();}
});

test('custom generated road uses the same clearance planner and passes a block without recreating traffic',async()=>{
  const {createCustomTraffic,CUSTOM_GROUND_GROUPS}=await import('../src/editor/traffic.ts');
  const {createIslandDraft,applyBrush}=await import('../src/editor/map.ts');
  const {buildRoadNetwork,laneAt}=await import('../src/editor/roads.ts');
  const {buildCustomTerrain}=await import('../src/editor/terrain.ts');
  const sim=createPhysicsSimulation(dt);
  const map=createIslandDraft(123);for(const x of [-55,-25,0,25,55])applyBrush(map,{x,z:0},35,'land');
  map.roads=[{kind:'main',points:[{x:-65,z:0},{x:65,z:0}]}];map.spawn={x:0,z:30};
  const network=buildRoadNetwork(map),terrain=buildCustomTerrain(map,network);
  sim.createStaticTriangleMesh(terrain.collider,false,[],CUSTOM_GROUND_GROUPS);
  const traffic=createCustomTraffic(map,network,sim,art);
  try{
    const first=traffic.snapshot()[0],lane=network.lanes.find(l=>l.id===first.lane),p=laneAt(lane,first.metres+20);
    const blocker={...p,halfWidth:.45,halfLength:.5,honk:true};
    sim.createCuboid({kind:'fixed',position:{x:p.x,z:p.z,y:1},halfExtents:{x:.45,y:1,z:.5}});
    let entered=false,finished=false;
    const bodies=sim.getSnapshot().bodies;
    for(let i=0;i<60*38;i++){
      traffic.step(dt,blocker);sim.step();
      const car=traffic.snapshot()[0];
      assert.equal(sim.getSnapshot().bodies,bodies);
      if(car.bypassing)entered=true;
      if(entered&&!car.bypassing&&car.bypasses===1&&car.metres>first.metres+25){finished=true;break;}
    }
    assert(entered&&finished,JSON.stringify(traffic.snapshot()[0]));
  }finally{traffic.dispose();sim.dispose();}
});
