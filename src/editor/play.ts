import { createDebugOverlay } from '../debug/index.ts';
import { buildArrowGeometry, customArrowPaths } from '../debug/traffic-arrows.ts';
import type { QualityTier } from '../quality/index.ts';
import './editor.css';
import type { AssetRegistry } from '../assets/index.ts';
import { createFixedStepClock, PHYSICS_STEP_SECONDS, startFrameLoop } from '../core/index.ts';
import type { PhysicsPose } from '../core/index.ts';
import { createKeyboardInput } from '../input/index.ts';
import { movementAxes } from '../input/movement.ts';
import { createPhysicsSimulation } from '../physics/index.ts';
import { PLAYER_HALF_EXTENTS, createWalkingController } from '../player/index.ts';
import { createMainScene } from '../rendering/index.ts';
import { createTouchControls } from '../ui/touch-controls.ts';
import { initialDrivingState, stepDriving } from '../vehicles/driving.ts';
import { LAND_CARS } from '../world/parking.ts';
import { getPlantTrunks } from '../world/vegetation.ts';
import { clearGround, heightOnLand, surface } from './map.ts';
import type { IslandDraft } from './map.ts';
import { propBox, propContains, propFootprintClear, PROP_SIZES } from './terrain.ts';
import type { CustomPreparation } from '../world/map-preparation-kernel.ts';
import { createCustomTraffic, CUSTOM_CAR_GROUPS, CUSTOM_GROUND_GROUPS } from './traffic.ts';

const dt=PHYSICS_STEP_SECONDS;
const yawOf=(pose:PhysicsPose)=>2*Math.atan2(pose.rotation.y,pose.rotation.w);
type Options={ host:HTMLElement; assets:AssetRegistry; map:IslandDraft; prepared:{data:CustomPreparation; source:'worker'|'cache'|'fallback'}; forceWebGL:boolean; inspect:boolean; touch:boolean; quality:QualityTier;
  exit():void; onError(error:unknown):void };

export async function playCustomIsland({host,assets,map,prepared,forceWebGL,inspect,touch,quality,exit,onError}:Options){
  const point=map.spawn;
  if(!point||!clearGround(map,point)||map.props.some(p=>propContains(p,point,.55)))
    throw Error('This map needs a clear dry start point. Set one in the editor.');
  const floor=heightOnLand(map,point)!;
  const spawn={...point,y:floor+PLAYER_HALF_EXTENTS.y+.04};
  const {roads,mesh:terrain,plants}=prepared.data;
  const scene=await createMainScene(host,{forceWebGL,onError,player:{position:spawn,halfExtents:PLAYER_HALF_EXTENTS},
    vegetationAssets:assets,staticScenery:true});
  const physics=createPhysicsSimulation(dt);
  const cleanups:(()=>void)[]=[];
  let disposed=false;
  async function dispose(){
    if(disposed)return;disposed=true;
    try {
      const errors:unknown[]=[];
      for(const remove of cleanups.splice(0).reverse())try{remove();}catch(error){errors.push(error);}
      if(errors.length)throw new AggregateError(errors,'Custom map cleanup failed.');
    } finally {try{physics.dispose();}finally{await scene.dispose();}}
  }
  try{
    if(terrain.collider)physics.createStaticTriangleMesh(terrain.collider,false,plants.flatMap(getPlantTrunks),CUSTOM_GROUND_GROUPS);
    // Shore edges stay solid for vehicles and pedestrians, even on a raised island.
    if(terrain.vehicleBarrier)physics.createStaticTriangleMesh(terrain.vehicleBarrier);
    const geo=scene.addIslandTile('custom-island',terrain,plants);
    cleanups.push(geo.dispose);
    type Drive = { id:string; body:ReturnType<typeof physics.createDrivingBody>; halfY:number; width:number; length:number;
      motor:ReturnType<typeof initialDrivingState> };
    const cars:Drive[]=[];
    for(const [i,prop] of map.props.entries()){
      if(!propFootprintClear(map,prop))continue;
      const h=heightOnLand(map,prop.point)!;
      const [width,height,length]=PROP_SIZES[prop.kind];
      const id='custom-car:prop-'+i;
      const model=prop.kind==='house'?'single-storey-ranch-house-3880ea':LAND_CARS[prop.kind==='minivan'?0:1].model;
      const scale=prop.kind==='house'?[.67,.82,.78] as const:[.84,.84,.84] as const;
      const r=Math.hypot(width,length)/2;
      const art=scene.addVehicle({id,model,scale,yaw:prop.yaw,position:[prop.point.x,h+.025,prop.point.z],
        bounds:{min:{x:prop.point.x-r,z:prop.point.z-r},max:{x:prop.point.x+r,z:prop.point.z+r}}},[width,height,length]);
      cleanups.push(art.dispose);
      if(prop.kind==='house'){
        physics.createStaticTriangleMesh(propBox(prop,h-.015));continue;
      }
      const half={x:width/2,y:height/2,z:length/2};
      const body=physics.createDrivingBody({position:{...prop.point,y:h+half.y+.04},halfExtents:half,
        yaw:prop.yaw,mass:1500,collisionGroups:CUSTOM_CAR_GROUPS});
      physics.setDrivingActive(body,false);
      cars.push({id,body,halfY:half.y,width,length,motor:initialDrivingState(prop.yaw)});
    }
    const traffic=createCustomTraffic(map,roads,physics,scene);
    cleanups.push(traffic.dispose);
    const debug = createDebugOverlay(host, scene.setDebugVisibility);
    if (touch) debug.mountTouchLauncher();
    debug.addOption('Traffic arrows (cyan lanes / amber turns / pink turnarounds)', enabled => {
      scene.setTrafficArrows(enabled ? buildArrowGeometry(customArrowPaths(roads), p => heightOnLand(map,p)) : null);
    });
    cleanups.push(debug.dispose);
    const newPlayer=(position:PhysicsPose['position'])=>createWalkingController(physics,scene.getGroundDirections(),dt,position);
    let player=newPlayer(spawn), driving:Drive|undefined, heading=Math.PI, gait:'idle'|'walk'|'run'='idle';
    cleanups.push(()=>player.dispose());
    const input=createKeyboardInput(window,document);
    cleanups.push(input.dispose);
    const controls=touch?createTouchControls(host,()=>disposed):null;
    if(controls)cleanups.push(controls.dispose);
    const hud=document.createElement('section');hud.className='custom-map-hud';hud.setAttribute('aria-label','Custom map sandbox');
    const label=document.createElement('span');label.textContent=map.name;
    const hint=document.createElement('output');hint.setAttribute('role','status');
    const back=document.createElement('button');back.type='button';back.textContent='Leave custom map';back.addEventListener('click',exit);
    const diagnostics=document.createElement('output');diagnostics.id='custom-map-diagnostics';diagnostics.hidden=true;
    diagnostics.dataset.preparation = prepared.source;
    hud.append(label,hint,back);
    if(inspect)hud.append(diagnostics);
    host.append(hud);
    cleanups.push(()=>hud.remove());
    const keys=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.repeat)return;
      event.preventDefault();event.stopImmediatePropagation();exit();
    };
    window.addEventListener('keydown',keys,true);cleanups.push(()=>window.removeEventListener('keydown',keys,true));

    const candidate=()=>{
      if(driving)return undefined;
      const p=player.getPose().position;
      let closest=2.65,best:Drive|undefined;
      for(const car of cars){
        const q=physics.getPose(car.body).position,d=Math.hypot(p.x-q.x,p.z-q.z);
        if(d>closest||!physics.canReachBody(p,q,car.body))continue;
        closest=d;best=car;
      }
      return best;
    };
    const action=()=>{
      if(driving){
        const velocity=physics.getDrivingVelocity(driving.body);
        if(Math.hypot(velocity.vx,velocity.vz)>.85)return;
        const pose=physics.getPose(driving.body), yaw=yawOf(pose), offset=driving.width/2+.63;
        for(const sign of [-1,1]){
          const p={ x:pose.position.x+Math.cos(yaw)*offset*sign,z:pose.position.z-Math.sin(yaw)*offset*sign };
          const y=heightOnLand(map,p);
          if(y===null || !clearGround(map,p,.39))continue;
          const stand={...p,y:y+PLAYER_HALF_EXTENTS.y+.04};
          if(!physics.isCharacterClear(stand,PLAYER_HALF_EXTENTS))continue;
          player=newPlayer(stand);heading=yaw;physics.setDrivingActive(driving.body,false);
          input.reset();controls?.reset();driving=undefined;return;
        }
      } else {
        const car=candidate();
        if(car){player.dispose();physics.setDrivingActive(car.body,true);driving=car;input.reset();controls?.reset();}
      }
    };
    const clock=createFixedStepClock(()=>{
      const keys=input.getSnapshot(), actions=controls?.movement(keys)??keys;
      if(driving){
        const p=physics.getPose(driving.body).position;
        const axes=movementAxes(actions), velocity=physics.getDrivingVelocity(driving.body);
        const ground=surface(map,p);
        const moving=stepDriving({...driving.motor,...velocity,yaw:yawOf(physics.getPose(driving.body))},
          {throttle:Math.max(0,axes.forward),brake:Math.max(0,-axes.forward),steer:-axes.horizontal},dt,
          ground==='sand'||ground==='dirt'?{longitudinal:.70,lateral:.64}:undefined);
        driving.motor=moving;physics.setDrivingVelocity(driving.body,moving);
      }else player.step(actions);
      const old=driving?null:player.getPose().position;
      const blockedBy=driving?{...physics.getPose(driving.body).position,halfWidth:driving.width/2,
        halfLength:driving.length/2,honk:true,...physics.getDrivingVelocity(driving.body)}
        : {...player.getPose().position,halfWidth:PLAYER_HALF_EXTENTS.x,halfLength:PLAYER_HALF_EXTENTS.z,honk:true};
      traffic.step(dt,blockedBy);
      physics.step();
      if(driving){
        const pose=physics.getPose(driving.body), y=heightOnLand(map,pose.position);
        if(y!==null)physics.setDrivingHeight(driving.body,y+driving.halfY+.04);
      }else if(old){
        const p=player.getPose().position;
        if(p.y<-.7){player.dispose();player=newPlayer(spawn);}
        const dx=p.x-old.x,dz=p.z-old.z;
        gait=Math.hypot(dx,dz)>.003?(actions.sprint?'run':'walk'):'idle';
        if(gait!=='idle')heading=Math.atan2(dx,dz);
      }
      if(input.takeInteract()||controls?.takeCommand())action();
      return true;
    });
    function render(time:number){
      const simStart = debug.active() ? performance.now() : undefined;
      const {alpha}=clock.advance(time);
      const physicsMs = simStart === undefined ? 0 : performance.now() - simStart;
      for(const car of cars){
        const pose=physics.getPose(car.body,alpha), {x,y,z}=pose.position;
        scene.moveVehicle(car.id,[x,y-car.halfY,z],yawOf(pose));
      }
      traffic.render(alpha);
      const pose=driving?physics.getPose(driving.body,alpha):player.getPose(alpha);
      const nearby=!!candidate();
      const text=driving?'WASD · Drive · E to exit':nearby?'E · Enter vehicle':'WASD · Walk · Esc to leave';
      if(hint.textContent!==text)hint.textContent=text;
      controls?.update(driving?'drive':'walk',driving?'Exit vehicle':nearby?'Enter vehicle':'Interact',!!driving);
      scene.renderFrame(pose,!driving,{ motion:gait,yaw:heading,seconds:physics.getStepCount()*dt });
      if (debug.active()) debug.update(time, () => {
        const r = scene.getRenderCounts();
        return { backend: scene.backend, triangles: r.triangles, drawCalls: r.drawCalls,
          activeTiles: 1, pendingLoads: 0, actors: physics.getSnapshot().characters, physicsMs, quality };
      });
      if(inspect) diagnostics.textContent=JSON.stringify({
        trafficArrowTriangles:scene.getSnapshot().trafficArrowTriangles,
        position:pose.position,driving:driving?.id??null,traffic:traffic.snapshot(),lanes:roads.lanes.length,
        invalidRoads:roads.roads.filter(r=>r.error).length,plantCount:plants.length,props:cars.length,
      });
    }
    scene.setQualityTier(quality);
    render(0);
    const loop=startFrameLoop({ requestFrame:cb=>window.requestAnimationFrame(cb),
      cancelFrame:id=>window.cancelAnimationFrame(id),render,onError });
    cleanups.push(loop.stop);
    return {dispose,backend:scene.backend};
  }catch(error){await dispose();throw error;}
}
