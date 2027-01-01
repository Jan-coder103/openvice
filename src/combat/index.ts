export type CombatSlot = 'hands' | 'pistol' | 'snowball';
export type CombatPoint = { readonly x:number; readonly y:number; readonly z:number };
export type GroundPoint = Pick<CombatPoint,'x'|'z'>;
export type SegmentHit = { readonly point:CombatPoint; readonly prop:boolean; readonly resident?: Readonly<{ id:number }> };
export type CombatCast = (from:CombatPoint,to:CombatPoint,knock:boolean)=>SegmentHit|null;
export const AIM_PACE = .57;
/** F114 pistol magazine and reload tuning; reserve ammunition is unlimited. */
export const PISTOL_MAGAZINE_SIZE = 12;
export const PISTOL_RELOAD_SECONDS = 1.8;
export type CombatEvent = 'reload-started' | 'reload-finished';
export const CROSSHAIR_SPREAD = Object.freeze({ hip:.13, aim:.038 });
const RANGE = 36;
const THROW_RANGE = 15;
const MAX_VISIBLE = 8;
const mix=(from:CombatPoint,to:CombatPoint,t:number):CombatPoint=>({
  x:from.x+(to.x-from.x)*t,y:from.y+(to.y-from.y)*t,z:from.z+(to.z-from.z)*t,
});

export function pointerHeading(from:GroundPoint,to:GroundPoint):number|null{
  const x=to.x-from.x,z=to.z-from.z;
  return Number.isFinite(x) && Number.isFinite(z) && Math.hypot(x,z)>.12 ? Math.atan2(x,z) : null;
}

/** Touch aim follows the camera: yaw 0 looks north (-Z), which is heading
 * PI in the atan2(x,z) convention pointerHeading uses. */
export function cameraAimHeading(cameraYaw:number):number{
  return Math.atan2(Math.sin(cameraYaw+Math.PI),Math.cos(cameraYaw+Math.PI));
}

/** Soft lock for touch fire: nearest-to-centre person inside a cone around
 * the camera heading. Aiming widens the cone; hip fire stays stricter so
 * spraying past a crowd does not snap to bystanders. */
export const TOUCH_AIM = Object.freeze({ hipCone:.30, aimCone:.48, range:30 });
export interface TouchAimTarget { readonly point:GroundPoint; readonly heading:number; readonly locked:boolean }
export function touchAimTarget(player:GroundPoint,cameraYaw:number,
  candidates:readonly GroundPoint[],aiming:boolean,fallbackDistance:number):TouchAimTarget{
  const heading=cameraAimHeading(cameraYaw);
  const cone=aiming?TOUCH_AIM.aimCone:TOUCH_AIM.hipCone;
  let best:GroundPoint|null=null,bestScore=Infinity;
  for(const candidate of candidates){
    if(!Number.isFinite(candidate.x)||!Number.isFinite(candidate.z))continue;
    const dx=candidate.x-player.x,dz=candidate.z-player.z;
    const distance=Math.hypot(dx,dz);
    if(distance<1||distance>TOUCH_AIM.range)continue;
    const diff=Math.atan2(Math.sin(Math.atan2(dx,dz)-heading),Math.cos(Math.atan2(dx,dz)-heading));
    if(Math.abs(diff)>cone)continue;
    const score=Math.abs(diff)+.08*distance/TOUCH_AIM.range;
    if(score<bestScore){bestScore=score;best=candidate;}
  }
  if(best)return {point:{x:best.x,z:best.z},heading:pointerHeading(player,best)??heading,locked:true};
  const distance=Number.isFinite(fallbackDistance)&&fallbackDistance>0?fallbackDistance:12;
  return {point:{x:player.x+Math.sin(heading)*distance,z:player.z+Math.cos(heading)*distance},
    heading,locked:false};
}

type Trace = { from:CombatPoint; to:CombatPoint; expires:number; prop:boolean; blocked:boolean };
type Puff = { point:CombatPoint; expires:number; snow:boolean };
type Ball = { from:CombatPoint; to:CombatPoint; point:CombatPoint; elapsed:number; duration:number };

export function createCombatSession(){
  let selected:CombatSlot='hands', time=0, serial=0, launches=0, impacts=0;
  let ammo=PISTOL_MAGAZINE_SIZE, reloadEndsAt:number|null=null;
  const events:CombatEvent[]=[];
  const startReload=()=>{ if(selected!=='pistol'||reloadEndsAt!==null||ammo>=PISTOL_MAGAZINE_SIZE)return false;
    reloadEndsAt=time+PISTOL_RELOAD_SECONDS;events.push('reload-started');return true; };
  const readyAt={pistol:0,snowball:0};
  let last: { slot:'pistol'|'snowball'; aimed:boolean; heading:number; offset:number; point:CombatPoint;
    end:CombatPoint; blocked:boolean; prop:boolean; npc?:boolean } | null=null;
  const shotLines:Trace[]=[], puffs:Puff[]=[], balls:Ball[]=[];
  const keep=<T>(list:T[],value:T)=>{ if(list.length===MAX_VISIBLE)list.shift();list.push(value); };
  return {
    select(slot:CombatSlot){ if(slot!==selected)reloadEndsAt=null; selected=slot; },
    /** Manual reload (R key); auto-reload starts after the last round. */
    reload:startReload,
    drainEvents(){return events.splice(0);},
    slot:()=>selected,
    fire(player:CombatPoint, pointer:GroundPoint, aimed:boolean, cast:CombatCast) {
      if(selected==='hands' || time<readyAt[selected] || reloadEndsAt!==null)return false;
      if(selected==='pistol' && ammo===0){startReload();return false;}
      const heading=pointerHeading(player,pointer);
      if(heading===null)return false;
      if(selected==='pistol'){
        // Repeatable arcade spread, in radians of the in-game heading only.
        const variation=((++serial*.618033988749895)%1)*2-1;
        const offset=variation*(aimed?CROSSHAIR_SPREAD.aim:CROSSHAIR_SPREAD.hip);
        const angle=heading+offset;
        const from={x:player.x+Math.sin(heading)*.32,y:player.y+.23,z:player.z+Math.cos(heading)*.32};
        const to={x:from.x+Math.sin(angle)*RANGE,y:from.y,z:from.z+Math.cos(angle)*RANGE};
        const hit=cast(from,to,true), end=hit?.point??to;
        keep(shotLines,{from,to:end,expires:time+.11,prop:hit?.prop??false,blocked:hit!==null});
        if(hit)keep(puffs,{point:end,expires:time+.18,snow:false});
        last={slot:selected,aimed,heading,offset,point:from,end,blocked:hit!==null,prop:hit?.prop??false,npc:hit?.resident!==undefined};
        readyAt.pistol=time+.19; ammo-=1; if(ammo===0)startReload();
      }else{
        const distance=Math.min(THROW_RANGE,Math.hypot(pointer.x-player.x,pointer.z-player.z));
        const from={x:player.x+Math.sin(heading)*.35,y:player.y+.48,z:player.z+Math.cos(heading)*.35};
        const to={x:player.x+Math.sin(heading)*distance,y:player.y-.78,z:player.z+Math.cos(heading)*distance};
        keep(balls,{from,to,point:from,elapsed:0,duration:.46+distance*.029});
        last={slot:selected,aimed:false,heading,offset:0,point:from,end:to,blocked:false,prop:false};
        readyAt.snowball=time+.47;
      }
      launches++;
      return true;
    },
    step(dt:number,cast:CombatCast){
      time+=dt;
      if(reloadEndsAt!==null && time>=reloadEndsAt){reloadEndsAt=null;ammo=PISTOL_MAGAZINE_SIZE;events.push('reload-finished');}
      while(shotLines[0]&&shotLines[0].expires<=time)shotLines.shift();
      for(let i=puffs.length-1;i>=0;i--)if(puffs[i]!.expires<=time)puffs.splice(i,1);
      for(let i=balls.length-1;i>=0;i--){
        const ball=balls[i]!;
        const t=Math.min(1,(ball.elapsed+=dt)/ball.duration);
        const arc=mix(ball.from,ball.to,t);
        const point={...arc,y:arc.y+5*t*(1-t)};
        const hit=cast(ball.point,point,false);
        if(hit || t===1){
          keep(puffs,{point:hit?.point??point,expires:time+.25,snow:true});
          balls.splice(i,1);impacts++;
        }else ball.point=point;
      }
    },
    visuals(){return { traces:shotLines, balls:balls.map(ball=>ball.point), puffs,
      time };},
    snapshot(){return {slot:selected,launches,snowImpacts:impacts,liveSnowballs:balls.length,last,
      ammo,magazineSize:PISTOL_MAGAZINE_SIZE,reloading:reloadEndsAt!==null};},
    dispose(){shotLines.length=0;balls.length=0;puffs.length=0;},
  };
}

export type CombatVisuals = ReturnType<ReturnType<typeof createCombatSession>['visuals']>;
