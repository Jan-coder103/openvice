export type Point3 = Readonly<{ x: number; y: number; z: number }>;
export const DISPATCH_SECONDS = 20;
export const STAR_SECONDS = 30;
const RESPONSE_GRACE = 28;
const SHOT_WINDOW = 10;
const SHOT_LIMIT = 10;
export type Offense = 'run-over' | 'aircraft-theft' | 'witnessed-theft' | 'gunfire' | 'shot-npc' | 'trespass';
export const distance = (a: Pick<Point3,"x"|"z">, b: Pick<Point3,"x"|"z">) => Math.hypot(a.x-b.x,a.z-b.z);

export function createWanted() {
  let time=0, stars=0, dispatchAt=Infinity, hidden=0;
  let incident: Point3|null=null, lastSeen: Point3|null=null, visible=false, searching=false;
  let reason: Offense|null=null;
  const shots: number[]=[];
  function report(offense: Offense, point: Point3) {
    if (!stars) {
      dispatchAt=time+DISPATCH_SECONDS;
      incident={...point};
      lastSeen=null;
      searching=false;
    }
    stars=Math.max(stars,offense==='shot-npc'?2:1);
    hidden=0;
    reason=offense;
  }
  const prune = () => { while (shots.length && time-shots[0]!>SHOT_WINDOW+1e-8) shots.shift(); };
  return {
    report,
    /** F148 arrest settlement on a city: clear without session restart. */
    reset() {
      stars = 0; dispatchAt = Infinity; hidden = 0;
      incident = null; lastSeen = null; visible = false;
      searching = false; reason = null; shots.length = 0;
    },
    pistol(point:Point3, npc:boolean) {
      prune();
      if (shots.length===SHOT_LIMIT) shots.shift();
      shots.push(time);
      if (npc) report('shot-npc',point);
      else if (shots.length===SHOT_LIMIT) report('gunfire',point);
    },
    step(dt:number, sight: Point3|null, atSearchArea:boolean) {
      time+=dt;
      prune();
      if (!stars) return;
      visible=sight!==null;
      if (sight) {
        lastSeen={...sight};
        hidden=0;
        searching=false;
      } else {
        searching ||= lastSeen!==null || atSearchArea || time+1e-8>=dispatchAt+RESPONSE_GRACE;
        if (!searching) return;
        hidden+=dt;
        if (hidden+1e-8>=STAR_SECONDS) {
          hidden=Math.max(0,hidden-STAR_SECONDS);
          if (--stars===0) {
            incident=null;lastSeen=null;searching=false;reason=null;dispatchAt=Infinity;hidden=0;
          }
        }
      }
    },
    snapshot() {
      return { stars, incident, lastSeen, visible, searching,
        nextStarSeconds: searching ? Math.max(0,STAR_SECONDS-hidden) : null,
        dispatchSeconds: stars ? Math.max(0,dispatchAt-time) : null, reason };
    },
  };
}

export type Observer = Readonly<{ point:Point3; yaw:number; range:number; angle:number }>;
export type Clip = (from:Point3,to:Point3)=>Point3|null;
export function sees(observer:Observer, target:Point3, clip:Clip) {
  const x=target.x-observer.point.x,z=target.z-observer.point.z;
  const d=Math.hypot(x,z);
  if (d>observer.range || Math.abs(target.y-observer.point.y)>3.4) return false;
  if (d>.12 && (x*Math.sin(observer.yaw)+z*Math.cos(observer.yaw))/d<Math.cos(observer.angle)) return false;
  return clip(observer.point,target)===null;
}

/** Samples the same obstruction query as detection, at observer eye level. */
export function coneFootprint(observer:Observer, clip:Clip, rays=17) {
  const points:Point3[]=[];
  const from=observer.point;
  for(let i=0;i<rays;i++){
    const yaw=observer.yaw+observer.angle*(2*i/(rays-1)-1);
    const end={x:from.x+Math.sin(yaw)*observer.range,y:from.y,z:from.z+Math.cos(yaw)*observer.range};
    points.push(clip(from,end)??end);
  }
  return points;
}
