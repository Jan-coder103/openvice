import { coneFootprint, createWanted, distance, sees } from './wanted.ts';
import { ARREST_HOLD_SECONDS } from '../gameplay/arrest.ts';
import type { Observer, Point3 } from './wanted.ts';
import { createPoliceRoutes, policeOffscreen } from './routes.ts';
import type { PoliceRoutes } from './routes.ts';
import { RESIDENT_DOWN_SECONDS, RESIDENT_FALL_SECONDS, RESIDENT_GET_UP_SECONDS,
  RESIDENT_HALF_HEIGHT, RESIDENT_RADIUS } from '../pedestrians/index.ts';
import type { ResidentReactionPose } from '../pedestrians/index.ts';
import { curbHeightAt, surfaceAt } from '../world/island.ts';
import type { Bounds, Point } from '../world/island.ts';
import type { PhysicsBody, PhysicsSimulation } from '../physics/index.ts';
import type { MainScene } from '../rendering/index.ts';

const ID='police:response';
const MODEL='police-cruiser-a2d25e';
const SCALE=.9;
const SIZE=[1.76,1.52,4.33] as const;
const HALF={x:SIZE[0]/2,y:SIZE[1]/2,z:SIZE[2]/2};
const FOOT={x:RESIDENT_RADIUS,y:RESIDENT_HALF_HEIGHT,z:RESIDENT_RADIUS};
const CAR_Y=HALF.y+.035;
const OFFICER_STOP=1;
const OFFICER_RESUME=2.5;
const SEARCH_RADIUS=1.1;
const OFFICER_HIT_INTERVAL=1.4;
const OFFICER_HIT_DAMAGE=8;
export type PoliceOptions = {
  /** Lane routing for this world; default original authored lanes. */
  readonly routes?: PoliceRoutes;
  /** Road support height under the cruiser (city terrain/deck). */
  readonly groundY?: (point: Point) => number;
  /** Officer may stand here (not water); default original surface. */
  readonly standOk?: (point: Point) => boolean;
  /**
   * Layer-relative officer stand support: dry support height at the
   * level nearest `nearY` (cruiser deck / officer feet), null on
   * water. City terrain sits at y=.25 and decks far above the
   * original at-grade ray, so every officer stand query (exit,
   * walking sweep, detours, knockdown recovery, return to car) goes
   * through this callback when provided. Absent = original default.
   */
  readonly standSupport?: (point: Point, nearY: number) => number | null;
  /** Extra officer foot lift (original sidewalk curb). */
  readonly standLift?: (point: Point) => number;
};
const yawOf=({y,w}:{y:number;w:number})=>2*Math.atan2(y,w);
const angle=(x:number)=>Math.atan2(Math.sin(x),Math.cos(x));
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));
export const POLICE_FOOTPRINT=4.2;
type Readiness=(point: Point,radius:number)=>boolean;
type DriverView={ point:Point3; body?:PhysicsBody | undefined };
type Car={
  body:PhysicsBody; visual:{dispose():void}; route:number[]; next:number;
  returning:boolean; arrived:boolean; stalled:number; goal:Point3; scan:number;
};
type Knockdown = { since:number; away:Point; reaction:ResidentReactionPose };
type Officer={
  body:PhysicsBody; visual:ReturnType<MainScene['addResident']>;
  point:Point3; previous:Point3; yaw:number; motion:'idle'|'walk'|'run'; stuck:number;
  waypoints:Point[]; waypointAt:number; planAt:number;
  sight:Point3|null; holding:boolean; hitAt:number;
  scan: { target:number; pauseUntil:number; speed:number } | null;
  down:Knockdown|null;
};
export type PoliceCone={ origin:Point3; points:Point3[]; alert:boolean };
type ResponsePulse = { from:Point3; to:Point3; until:number };
export type PoliceVisuals={ cones:readonly PoliceCone[]; cruiser:{position:Point3;yaw:number; lights:boolean} | null;
  seconds:number; pulse:ResponsePulse|null };

export function createPolice(physics: PhysicsSimulation, scene: MainScene, random=Math.random,
    options: PoliceOptions = {}){
  const wanted=createWanted();
  const groundY=options.groundY??(()=>0);
  const ground=(p:Point)=>({...p,y:groundY(p)+CAR_Y});
  const standOk=options.standOk??((p:Point)=>surfaceAt(p)!=='water');
  const standLift=options.standLift??curbHeightAt;
  let roads:PoliceRoutes|undefined;
  const routes=()=>roads??=options.routes??createPoliceRoutes();
  let car:Car|null=null, officer:Officer|null=null, seconds=0, planAt=0, scanAt=0, artAt=0, routeAt=0;
  let candidates:ReturnType<ReturnType<typeof createPoliceRoutes>['spawn']>=[];
  let cones:PoliceCone[]=[], pulse:ResponsePulse|null=null;
  let observation:Point3|null=null, everSpawned=0, arrestHold=0, arrested=false;
  function releaseOfficer(){
    if(!officer)return;
    const a=officer;officer=null;
    try{physics.removeBody(a.body);}finally{a.visual.dispose();}
  }
  function releaseCar(){
    releaseOfficer();candidates=[];cones=[];pulse=null;observation=null;
    if(!car)return;
    const a=car;car=null;
    try{physics.removeBody(a.body);}finally{a.visual.dispose();}
  }
  function spawn(site:typeof candidates[number],goal:Point3){
    const p=site.position;
    const body=physics.createDrivingBody({position:ground(p),halfExtents:HALF,yaw:site.yaw,mass:1800});
    try{
      const visual=scene.addVehicle({id:ID,model:MODEL,position:[p.x,groundY(p)+.035,p.z],yaw:site.yaw,scale:[SCALE,SCALE,SCALE],
        bounds:{min:{x:p.x-3,z:p.z-3},max:{x:p.x+3,z:p.z+3}}},SIZE);
      car={body,visual,route:site.route,next:1,returning:false,arrived:false,stalled:0,goal,scan:site.yaw};
      everSpawned++;
    }catch(error){physics.removeBody(body);throw error;}
  }
  function findStand(p:Point,nearY:number,body?:PhysicsBody,sweep=false){
    if(options.standSupport){
      const support=options.standSupport(p,nearY);
      if(support===null)return null;
      return physics.findCharacterStand(p,FOOT,body,sweep,support);
    }
    return physics.findCharacterStand(p,FOOT,body,sweep);
  }
  function bringOfficer(a:Car,ready:Readiness){
    const pose=physics.getPose(a.body), p=pose.position, yaw=yawOf(pose.rotation);
    // Side exits first, then wider/front/back spots: a narrow sidewalk
    // or a blocked door side must not strand the officer in the car.
    const spots=[1,-1].flatMap(side=>[1.52,2.15,2.85].map(out=>({side,out,along:0})))
      .concat([1,-1].flatMap(side=>[2.9,-2.9].map(along=>({side,out:1.52,along}))));
    for(const {side,out,along} of spots){
      const next={x:p.x+side*out*Math.cos(yaw)+along*Math.sin(yaw),
        z:p.z-side*out*Math.sin(yaw)+along*Math.cos(yaw)};
      if(!ready(next,.55) || (!options.standSupport && !standOk(next)))continue;
      const found=findStand(next,groundY(p));
      if(!found)continue;
      const stand={...found,y:found.y+standLift(next)};
      const body=physics.createResidentBody(stand,RESIDENT_RADIUS,RESIDENT_HALF_HEIGHT);
      try{
        const visual=scene.addResident('police:officer','police');
        officer={body,visual,point:stand,previous:stand,yaw,motion:'idle',stuck:0,waypoints:[],waypointAt:0,planAt:0,
          sight:null,holding:false,hitAt:0,scan:null,down:null};
        return;
      }catch(error){physics.removeBody(body);throw error;}
    }
  }
  const officerView=(o:Officer):Observer=>({point:{...o.point,y:o.point.y+.61},yaw:o.yaw,range:18,angle:.62});
  function observers(playerBody?:PhysicsBody){
    if(!car || car.returning)return [];
    const pose=physics.getPose(car.body), position=pose.position;
    const yaw=officer ? yawOf(pose.rotation) : car.arrived ? car.scan : yawOf(pose.rotation);
    const actors: { view:Observer; ignore:PhysicsBody[] }[]=[{
      view:{point:{...position,y:groundY(position)+1.55},yaw,range:25,angle:.46},ignore:[car.body],
    }];
    if(officer && !officer.down) actors.push({view:officerView(officer),ignore:[officer.body]});
    if(playerBody)for(const a of actors)a.ignore.push(playerBody);
    return actors;
  }
  function stand(p:Point,ready:Readiness,body:PhysicsBody,sweep=false){
    // Officer visual + body floor step onto raised sidewalks too.
    const nearY=officer?officer.point.y-FOOT.y:groundY(p);
    const found=ready(p,.44)&&(options.standSupport||standOk(p)) ? findStand(p,nearY,body,sweep) : null;
    return found ? {...found,y:found.y+standLift(p)} : null;
  }
  /** Short, local dry-ground detours. Searches are lazy and capped. */
  function footRoute(o:Officer,goal:Point3,ready:Readiness){
    const origin=o.point, step=1.35;
    type Node={x:number;z:number;p:Point;score:number;cost:number;prev?:Node};
    const start:Node={x:0,z:0,p:origin,score:distance(origin,goal),cost:0};
    const queue=[start], visited=new Set(['0:0']);
    let best=start;
    for(let i=0;i<65 && queue.length;i++){
      queue.sort((a,b)=>b.score-a.score);
      const n=queue.pop()!;
      if(distance(n.p,goal)<distance(best.p,goal))best=n;
      if(distance(n.p,goal)<1.2)break;
      for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]] as const){
        const x=n.x+dx,z=n.z+dz,key=x+':'+z;
        if(visited.has(key)||Math.abs(x)>14||Math.abs(z)>14)continue;
        visited.add(key);
        const p={x:origin.x+x*step,z:origin.z+z*step};
        if(!stand(p,ready,o.body) ||
          !stand({x:(p.x+n.p.x)/2,z:(p.z+n.p.z)/2},ready,o.body))continue;
        const cost=n.cost+step;
        queue.push({x,z,p,cost,score:cost+distance(p,goal)*1.25,prev:n});
      }
    }
    const result:Point[]=[];
    for(let n=best;n.prev;n=n.prev)result.unshift(n.p);
    return result;
  }
  function search(o:Officer,dt:number){
    const scan=o.scan??={target:o.yaw,pauseUntil:seconds+.22+random()*.46,speed:2.5};
    if(seconds<scan.pauseUntil)return;
    const turn=angle(scan.target-o.yaw);
    const step=scan.speed*dt;
    if(Math.abs(turn)<=step){
      o.yaw=scan.target;
      scan.target=angle(o.yaw+(random()<.5?-1:1)*(.95+random()*1.97));
      scan.pauseUntil=seconds+.32+random()*.90;
      scan.speed=2.1+random()*1.9;
    }else o.yaw=angle(o.yaw+Math.sign(turn)*step);
  }

  function recover(o:Officer,ready:Readiness){
    const down=o.down;
    if(!down)return false;
    const elapsed=seconds-down.since;
    const up=(elapsed-RESIDENT_FALL_SECONDS-RESIDENT_DOWN_SECONDS)/RESIDENT_GET_UP_SECONDS;
    down.reaction=up<0 ? {stage:'fall',progress:Math.min(1,elapsed/RESIDENT_FALL_SECONDS)}
      : {stage:'get-up',progress:Math.min(.85,up)};
    if(up<.82)return true;
    // Keep the low capsule until the tall one fits on supported ground again.
    const p=[0,.18,.36,.54].map(k=>stand({x:o.point.x+k*down.away.x,z:o.point.z+k*down.away.z},ready,o.body))
      .find(candidate=>candidate!==null);
    if(!p)return true;
    if(up<1){down.reaction={stage:'get-up',progress:up};return true;}
    o.point=p;o.down=null;o.hitAt=seconds+OFFICER_HIT_INTERVAL;
    physics.moveResidentBody(o.body,p,false);
    return false;
  }

  function officerStep(o:Officer,known:Point3,dt:number,ready:Readiness,returning:boolean){
    o.previous=o.point;
    if(recover(o,ready))return false;
    const spotted=returning?null:o.sight;
    const goal=spotted??known;
    const d=distance(o.point,goal);
    if(!spotted || d>=OFFICER_RESUME)o.holding=false;
    if(spotted && (d<=OFFICER_STOP+.025 || o.holding)){
      o.holding=true;o.motion='idle';o.stuck=0;o.scan=null;
      o.yaw=Math.atan2(goal.x-o.point.x,goal.z-o.point.z);
      o.waypoints=[];o.waypointAt=0;
      return false;
    }
    const stop=returning?2.45:spotted?OFFICER_STOP:SEARCH_RADIUS;
    if(d<=stop){
      o.motion='idle';o.stuck=0;
      if(!returning)search(o,dt);
      return true;
    }
    const target=o.waypoints[o.waypointAt];
    if(target && Math.hypot(target.x-o.point.x,target.z-o.point.z)<.26)o.waypointAt++;
    const next=o.waypoints[o.waypointAt]??goal;
    const heading=Math.atan2(next.x-o.point.x,next.z-o.point.z);
    const speed=returning?2.4:3.75;
    for(const offset of [0,.45,-.45,.95,-.95]){
      const yaw=heading+offset;
      const length=Math.min(Math.hypot(next.x-o.point.x,next.z-o.point.z),speed*dt,Math.max(0,d-stop));
      const p=stand({x:o.point.x+Math.sin(yaw)*length,z:o.point.z+Math.cos(yaw)*length},ready,o.body,true);
      if(!p||length<.001)continue;
      o.point=p;o.yaw=spotted?Math.atan2(goal.x-p.x,goal.z-p.z):yaw;
      o.motion=returning?'walk':'run';o.scan=null;
      o.stuck=offset===0?0:o.stuck+dt;
      physics.moveResidentBody(o.body,p,false);
      break;
    }
    if(o.point===o.previous){
      o.stuck+=dt;o.motion='idle';
      if(spotted)o.yaw=Math.atan2(goal.x-o.point.x,goal.z-o.point.z);
      else if(!returning)search(o,dt);
    }
    if(o.stuck>.3 && seconds>=o.planAt){
      o.waypoints=footRoute(o,goal,ready);o.waypointAt=0;o.planAt=seconds+1.15;
    }
    return o.stuck>2.8;
  }
  function setRoute(a:Car,route:number[]){
    a.route=route;a.next=0;a.arrived=false;a.stalled=0;
  }
  return {
    wanted,
    update(player:Point3,view:Bounds,ready:Readiness){
      const state=wanted.snapshot();
      if(car){
        const p=physics.getPose(car.body).position;
        const rendered=physics.getPose(car.body,0).position;
        if([p,rendered].every(q=>distance(player,q)>106&&policeOffscreen(q,view)) &&
          (!officer||policeOffscreen(officer.point,view)))releaseCar();
        else if(!state.stars&&car.returning&&!officer&&[p,rendered].every(q=>policeOffscreen(q,view)))releaseCar();
        if(car)return;
      }
      if(!state.incident||state.dispatchSeconds!==0){candidates=[];return;}
      if(seconds>=planAt){
        candidates=routes().spawn(state.incident,player,view);
        planAt=seconds+1.0;
      }
      for(const site of candidates){
        if(!policeOffscreen(site.position,view)||!ready(site.position,POLICE_FOOTPRINT))continue;
        if(!physics.isRoadSpawnClear({...ground(site.position),y:groundY(site.position)+CAR_Y+.06},
          {x:HALF.x+.4,y:HALF.y,z:HALF.z+.5},site.yaw))continue;
        spawn(site,state.incident);candidates=[];break;
      }
    },
    beforeStep(dt:number,ready:Readiness){
      const a=car;if(!a)return;
      const pose=physics.getPose(a.body), p=pose.position,yaw=yawOf(pose.rotation);
      // City terrain/decks: cruiser support follows the road height.
      if(options.groundY)physics.setDrivingHeight(a.body,groundY(p)+CAR_Y);
      const state=wanted.snapshot();
      if(!state.stars&&!a.returning){
        a.returning=true;setRoute(a,routes().departure(p,yaw));
        if(officer){officer.waypoints=[];officer.waypointAt=0;officer.sight=null;officer.holding=false;}
      }else if(state.stars&&a.returning){
        a.returning=false;a.goal=state.incident??p;setRoute(a,routes().route(p,yaw,a.goal));
      }
      if(a.returning&&officer){
        if(officerStep(officer,p,dt,ready,true)&&distance(officer.point,p)<2.65)releaseOfficer();
        else {
          physics.setDrivingVelocity(a.body,{vx:0,vz:0,yawRate:0});
          return;
        }
      }
      const updated=state.lastSeen??state.incident??a.goal;
      if(!a.returning&&state.lastSeen && distance(updated,a.goal)>7 && seconds>=routeAt){
        a.goal=updated;routeAt=seconds+1.35;
        if(!officer){
          const route=routes().route(p,yaw,a.goal);
          if(route.length>2)setRoute(a,route);
        }
      }
      if(officer&&!a.returning){
        officerStep(officer,updated,dt,ready,false);
        physics.setDrivingVelocity(a.body,{vx:0,vz:0,yawRate:0});
        return;
      }
      while(a.next<a.route.length && distance(ground(routes().point(a.route[a.next]!)),p)<.95)a.next++;
      const nextId=a.route[a.next];
      const next=nextId===undefined?null:routes().point(nextId);
      const actual=physics.getDrivingVelocity(a.body);
      if(!next || (a.stalled>3.2&&!a.returning)){
        if(!a.arrived){a.arrived=true;a.scan=yaw;}
        a.scan+=dt*1.25;
        physics.setDrivingVelocity(a.body,{vx:0,vz:0,yawRate:0});
        if(!a.returning && Math.hypot(actual.vx,actual.vz)<.5)bringOfficer(a,ready);
        return;
      }
      const heading=Math.atan2(next.x-p.x,next.z-p.z), gap=Math.hypot(next.x-p.x,next.z-p.z);
      const turn=angle(heading-yaw);
      const last=a.next===a.route.length-1;
      const speedLimit=last?Math.min(7.5,Math.sqrt(Math.max(0,gap-.72)*9)):9.4;
      const desired=Math.max(0,Math.cos(turn))*speedLimit;
      const axis={x:Math.sin(heading),z:Math.cos(heading)};
      const clear=ready(next,POLICE_FOOTPRINT) && [-.8,0,.8].every(side=>{
        const origin={x:p.x+axis.z*side,y:groundY(p)+.62,z:p.z-axis.x*side};
        const length=Math.max(3,2.7+Math.hypot(actual.vx,actual.vz)*.38);
        return !physics.traceSight(origin,{x:origin.x+axis.x*length,y:origin.y,z:origin.z+axis.z*length},[a.body]);
      });
      const signed=Math.max(0,actual.vx*axis.x+actual.vz*axis.z);
      // Blocked or arriving: brake at the hard 4.5 m/s^2 rate, never instantly.
      const speed=clamp(clear?desired:0,Math.max(0,signed-4.5*dt),signed+4.4*dt);
      if(speed<.35&&Math.abs(turn)<.9&&ready(next,POLICE_FOOTPRINT))a.stalled+=dt; else a.stalled=0;
      physics.setDrivingVelocity(a.body,{vx:axis.x*speed,vz:axis.z*speed,yawRate:clamp(turn*4,-2.05,2.05)});
    },
    afterStep(dt:number,player:DriverView){
      seconds+=dt;
      const state=wanted.snapshot(), active=Boolean(car&&!car.returning&&state.stars);
      // F126 arrest: at one star the officer holds instead of
      // shooting; three held seconds in sight at arm's length and
      // the suspect is arrested (main.ts settles and respawns at
      // the police HQ). Breaking sight or range resets the hold.
      if(active && officer?.holding && officer.sight && state.stars===1
        && distance(officer.point,player.point)<OFFICER_RESUME){
        arrestHold+=dt;
        if(arrestHold>=ARREST_HOLD_SECONDS) arrested=true;
      } else arrestHold=0;
      let hit=0;
      if(!active){cones=[];observation=null;}
      else if(seconds+1e-8>=scanAt){
        scanAt=seconds+.075;
        const sightings=observers(player.body)
          .map(({view,ignore})=>sees(view,player.point,(a,b)=>physics.traceSight(a,b,ignore)));
        observation=sightings.some(Boolean) ? player.point : null;
        if(officer){
          const seen=sightings[1]===true;
          if(seen!==Boolean(officer.sight)){
            officer.waypoints=[];officer.waypointAt=0;officer.stuck=0;officer.scan=null;
          }
          officer.sight=seen?player.point:null;
          if(!seen)officer.holding=false;
          if(seen && officer.holding && distance(officer.point,player.point)<OFFICER_RESUME
            && state.stars>=2 && seconds>=officer.hitAt){
            hit=OFFICER_HIT_DAMAGE;
            pulse={from:officerView(officer).point,to:player.point,until:seconds+.12};
            officer.hitAt=seconds+OFFICER_HIT_INTERVAL;
          }
        }
      }
      const area=Boolean(car?.arrived);
      wanted.step(dt,observation,area);
      if(active && seconds+1e-8>=artAt){
        artAt=seconds+.10;
        cones=observers(player.body).map(({view,ignore})=>({origin:view.point,
          points:coneFootprint(view,(a,b)=>physics.traceSight(a,b,ignore)),alert:observation!==null}));
      }
      return hit;
    },
    roadKnockdown(bodies:readonly PhysicsBody[],source:Point){
      const o=officer;
      if(!o || o.down || !bodies.includes(o.body))return false;
      const yaw=Math.atan2(o.point.x-source.x,o.point.z-source.z);
      o.down={since:seconds,away:{x:Math.sin(yaw),z:Math.cos(yaw)},reaction:{stage:'fall',progress:0}};
      o.yaw=angle(yaw+Math.PI);o.motion='idle';o.previous=o.point;
      o.holding=false;o.sight=null;o.scan=null;o.waypoints=[];o.waypointAt=0;
      physics.moveResidentBody(o.body,{...o.point,y:o.point.y-FOOT.y+FOOT.x+.08},true);
      scanAt=seconds;artAt=seconds;
      return true;
    },
    blockers() {
      if (!car) return [];
      const pose = physics.getPose(car.body);
      return [{...pose.position,halfWidth:HALF.x,halfLength:HALF.z,
        halfHeight:HALF.y,yaw:2*Math.atan2(pose.rotation.y,pose.rotation.w)}];
    },
    protectedPoints(): readonly {point:Point;radius:number}[] {
      if(!car)return [];
      return [{point:physics.getPose(car.body).position,radius:POLICE_FOOTPRINT},
        ...(officer?[{point:officer.point,radius:1.2}]:[])];
    },
    nextRoutePoint() {
      const next = car?.route[car.next];
      return next === undefined ? undefined : routes().point(next);
    },
    warming:()=>candidates.map(s=>s.position),
    render(alpha:number):PoliceVisuals {
      if(!car)return {cones:[],cruiser:null,seconds,pulse:null};
      const {position,rotation}=physics.getPose(car.body,alpha),yaw=yawOf(rotation);
      scene.moveVehicle(ID,[position.x,position.y-HALF.y,position.z],yaw); scene.setVehicleNightState(ID,{on:true});
      if(officer){
        const {point:p,previous:q}=officer;
        officer.visual.move({x:q.x+(p.x-q.x)*alpha,z:q.z+(p.z-q.z)*alpha,footY:p.y-FOOT.y,
          motion:officer.motion,yaw:officer.yaw,seconds,...(officer.down?{reaction:officer.down.reaction}:{})});
      }
      return {cones,cruiser:{position:{...position,y:position.y+HALF.y+.11},yaw,lights:!car.returning},seconds,pulse:pulse && seconds<pulse.until?pulse:null};
    },
    hitboxes(alpha:number) {
      return car?[{id:ID,halfExtents:HALF,pose:physics.getPose(car.body,alpha)}]:[];
    },
    snapshot(){return {...wanted.snapshot(),spawned:everSpawned,arrest:{holdSeconds:arrestHold,arrested},
      cruiser:car?{position:physics.getPose(car.body).position,yaw:yawOf(physics.getPose(car.body).rotation),returning:car.returning,arrived:car.arrived}:null,
      officer:officer?{position:officer.point,yaw:officer.yaw,motion:officer.motion,
        holding:officer.holding,reaction:officer.down?.reaction??null}:null,
      coneCount:cones.length};},
    /** Arrest/death settlement: clear wanted and release the unit. */
    reset(){ wanted.reset(); arrestHold=0; arrested=false; releaseCar(); },
    officerPoint:()=>officer&&!officer.down?{...officer.point}:null,
    dispose: releaseCar,
  };
}
