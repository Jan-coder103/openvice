/** F112: curated shelters with room to stop between intersection gates.
 * The other D-138 shelters remain scenic rather than blocking a junction. */
export const BUS_STOPS = [
  { id:'harbor-road', name:'Harbor Road', shelter:'street:shelter:0', lane:'boulevard:west:1', x:339.0496003265454, z:-143.42235365823365, paint:[340.0466,-139.497,-.96923,.24616] },
  { id:'west-island', name:'West Island', shelter:'street:shelter:7', lane:'boulevard:east:1', x:-300.310910986848, z:104.90901878739791, paint:[-301.091,100.9736,.98092,-.19443] },
  { id:'downtown-north', name:'Downtown North', shelter:'street:shelter:4', lane:'downtown-north:west', x:1184, z:-250.7, paint:[1184,-247.52,-1,0] },
  { id:'downtown-south', name:'Downtown South', shelter:'street:shelter:12', lane:'downtown-south-outer:east', x:1228, z:-52.3, paint:[1228,-55.48,1,0] },
] as const;


type Shelter = { readonly id:string; readonly x:number; readonly z:number; readonly yaw:number; readonly served:boolean };
const shelter = (index:number,x:number,z:number,yaw:number,served=false): Shelter =>
  ({id:`street:shelter:${index}`,x,z,yaw,served});

/** The 4 × 1.9 m shelter belongs beyond the back of the sidewalk.
 * Keep service points independent: buses still stop at the same curb. */
export const BUS_SHELTERS: readonly Shelter[] = [
  shelter(0,341.75,-146.585,.2487,true),
  shelter(1,-50.5222,1.5638,.3171),
  // There is no grass verge on either bridge: use the island landings.
  shelter(2,-382.78,95.82,.29),
  shelter(3,1152.6,-317.32,0),
  shelter(4,1184,-253.3,0,true),
  shelter(5,1172.6,-125.32,0),
  shelter(6,1152.6,-64.32,0),
  shelter(7,-299.8443,107.2632,-2.9459,true),
  shelter(8,101.356,-21.8827,3.5433),
  shelter(9,381.97168,-126.57283,-2.99383),
  shelter(10,1215.4,-302.68,Math.PI),
  shelter(11,1215.4,-238.68,Math.PI),
  shelter(12,1228,-49.7,Math.PI,true),
  shelter(13,1215.4,-49.68,Math.PI),
];
export const BUS_PAD_HALF_WIDTH=2.16, BUS_PAD_HALF_DEPTH=1.1;

export const shelterPoint = ({x,z,yaw}:Shelter,u:number,v:number) =>
  ({x:x+u*Math.cos(yaw)+v*Math.sin(yaw),z:z-u*Math.sin(yaw)+v*Math.cos(yaw)});

export const busShelterPads = BUS_SHELTERS.map(s=> {
  const u=BUS_PAD_HALF_WIDTH,v=BUS_PAD_HALF_DEPTH;
  return [shelterPoint(s,-u,-v),shelterPoint(s,u,-v),shelterPoint(s,u,v),shelterPoint(s,-u,v)];
});

// Vector stencils sit behind the stopped bus where they remain visible.
export function busStopPaint() {
  const glyphs=[['110','101','110','101','110'],['101','101','101','101','111'],['111','100','111','001','111']];
  return BUS_STOPS.flatMap(({paint:[x,z,dx,dz]})=>{
    const point=(u:number,v:number)=>({x:x-dz*u+dx*v,z:z+dx*u+dz*v});
    const rect=(l:number,r:number,n:number,s:number)=>[point(l,n),point(r,n),point(r,s),point(l,s)];
    const paint = [];
    for(const [letter,rows] of glyphs.entries())
      for(const [i,row] of rows.entries())for(let j=0;j<row.length;j++){
        if(row[j]!=='1')continue;
        const u=(letter*4+j-5.5)*.177,v=-7.65-i*.34;
        paint.push(rect(u,u+.177,v-.34,v));
      }
    for(const z of [-5.6,-3.15,-.7,1.75,4.2]) paint.push(rect(1.02,1.15,z,z+1.15));
    return paint;
  });
}
