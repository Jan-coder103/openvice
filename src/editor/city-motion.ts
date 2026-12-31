/** Frame-rate independent editor input; no OS key-repeat timing. */
export type MotionVector={x:number;y:number};
export function cameraMotion(previous:MotionVector,x:number,y:number,dt:number){
  const seconds=Math.max(0,Math.min(.12,dt)),length=Math.max(1,Math.hypot(x,y));
  const target={x:x/length*680,y:y/length*680};
  const tau=(x||y) ? .075 : .055,k=1-Math.exp(-seconds/tau);
  const velocity={x:previous.x+(target.x-previous.x)*k,y:previous.y+(target.y-previous.y)*k};
  if(!x&&!y&&Math.hypot(velocity.x,velocity.y)<2)return {velocity:{x:0,y:0},delta:{x:0,y:0}};
  return {velocity,delta:{x:target.x*seconds+(previous.x-target.x)*tau*k,y:target.y*seconds+(previous.y-target.y)*tau*k}};
}
export const OBJECT_TAP_RADIANS=2*Math.PI/180;
/** Starts at 24°/s, ramps smoothly to at most 105°/s after 0.9s. */
export function objectRotationRate(heldSeconds:number){
  const t=Math.max(0,Math.min(1,heldSeconds/.9));
  return (24+81*t*t*(3-2*t))*Math.PI/180;
}

/** Exact integral of the acceleration curve, independent of render frequency. */
export function objectRotationDelta(from:number,to:number){
  function angle(seconds:number){
    const t=Math.max(0,seconds),r=Math.min(1,t/.9);
    return (24*Math.min(t,.9)+81*.9*(r*r*r-.5*r*r*r*r)+105*Math.max(0,t-.9))*Math.PI/180;
  }
  return angle(to)-angle(from);
}
