/** F112: curated shelters with room to stop between intersection gates.
 * The other D-138 shelters remain scenic rather than blocking a junction. */
export const BUS_STOPS = [
  { id:'harbor-road', name:'Harbor Road', shelter:'street:shelter:0', lane:'boulevard:west:1', x:339.0496003265454, z:-143.42235365823365, paint:[340.0466,-139.497,-.96923,.24616] },
  { id:'west-island', name:'West Island', shelter:'street:shelter:7', lane:'boulevard:east:1', x:-300.310910986848, z:104.90901878739791, paint:[-301.091,100.9736,.98092,-.19443] },
  { id:'downtown-north', name:'Downtown North', shelter:'street:shelter:4', lane:'downtown-north:west', x:1184, z:-250.7, paint:[1184,-247.52,-1,0] },
  { id:'downtown-south', name:'Downtown South', shelter:'street:shelter:12', lane:'downtown-south-outer:east', x:1228, z:-52.3, paint:[1228,-55.48,1,0] },
] as const;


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
