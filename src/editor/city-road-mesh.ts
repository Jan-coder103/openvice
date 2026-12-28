import type { CityDocument, RoadEdge } from './city.ts';
import type { Point } from '../world/island.ts';
import { FINISH } from '../world/surface-finish.ts';
import { cityGround } from './city-view-data.ts';
import { roadDeckY, roadRoute, citySignalPlan } from './city-road-network.ts';
import { along, carriageHalf, roadHalf, offset } from './city-road-profiles.ts';

type V=readonly [number,number,number];
type Route=NonNullable<ReturnType<typeof roadRoute>>;
const rgb=(hex:string)=>[1,3,5].map(i=>{const c=parseInt(hex.slice(i,i+2),16)/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;});
const colors={asphalt:rgb('#49535b'),dirt:rgb('#a48a67'),concrete:rgb('#bec6bf'),stripe:rgb('#e8e4cf'),yellow:rgb('#e3c36a'),sidewalk:rgb('#adb5b1'),rail:rgb('#8d9ba0'),median:rgb('#5c8b58'),shoulder:rgb('#8b9090')};
const material={asphalt:FINISH.asphalt,dirt:FINISH.dirt,concrete:FINISH.concrete};
type Section={s:number;center:Point;dx:number;dz:number;scale:number};
function section(r:Route,s:number):Section{
  const cur=along(r.points,r.at,s),a=along(r.points,r.at,Math.max(0,s-.025)),b=along(r.points,r.at,Math.min(r.total,s+.025));
  const dx=b.point.x-a.point.x,dz=b.point.z-a.point.z,d=Math.hypot(dx,dz)||1;
  const scale=Math.min(1.4,1/Math.max(.7,Math.abs((dx/d)*cur.dx+(dz/d)*cur.dz)));
  return {s,center:cur.point,dx:dx/d,dz:dz/d,scale};
}
function vertex(doc:CityDocument,r:Route,sect:Section,lateral:number,up=0):V{
  const p=offset(sect.center,sect.dx,sect.dz,lateral*sect.scale);
  return [p.x,roadDeckY(doc,r,sect.s,p)+up,p.z];
}
/** Road surface and collision are emitted together. Markings are deliberately
 * visual-only. Junctions fill actual cross-sections, not floating decals. */
export function buildCityRoadMesh(doc:CityDocument,edges:readonly RoadEdge[]=doc.roadEdges,options:{preview?:boolean}={}){
  const pos:number[]=[],col:number[]=[],fin:number[]=[],vertices:number[]=[],indices:number[]=[];
  const routes=edges.map(roadRoute).filter((r):r is Route=>!!r&&r.total>.01);
  const signals=options.preview?new Map():citySignalPlan(edges,doc.roadNodes);
  const arms=new Map<string,{r:Route;end:boolean}[]>();
  for(const r of routes)for(const end of [false,true]){const id=end?r.edge.to:r.edge.from,list=arms.get(id);if(list)list.push({r,end});else arms.set(id,[{r,end}]);}
  const trim=new Map<string,number>();
  for(const [id,list] of arms)if(list.length>1)trim.set(id,Math.max(...list.map(({r})=>roadHalf(r.profile)))+1);
  function tri(a:V,b:V,c:V,color:number[],kind:number,solid=true,up=true){
    const ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    if(up&&ny<0)[b,c]=[c,b];
    pos.push(...a,...b,...c);col.push(...color,...color,...color);fin.push(kind,kind,kind);
    if(solid&&!options.preview){const i=vertices.length/3;vertices.push(...a,...b,...c);indices.push(i,i+1,i+2);}
  }
  function quad(a:V,b:V,c:V,d:V,color:number[],kind:number,solid=true,up=true){
    tri(a,b,c,color,kind,solid,up);tri(b,d,c,color,kind,solid,up);
  }
  const ends=new Map<string,{r:Route;section:Section;end:boolean}[]>();
  function remember(id:string,r:Route,s:Section,end:boolean){const list=ends.get(id);if(list)list.push({r,section:s,end});else ends.set(id,[{r,section:s,end}]);}
  for(const r of routes){
    const p=r.profile,h=carriageHalf(p),w=roadHalf(p);
    const start=Math.min(r.total*.35,trim.get(r.edge.from)??0),end=r.total-Math.min(r.total*.35,trim.get(r.edge.to)??0);
    const stations=new Set<number>([start,end]);
    for(const s of r.at)if(s>start&&s<end)stations.add(s);
    for(let s=start+2;s<end;s+=2)stations.add(s);
    const sections=[...stations].sort((a,b)=>a-b).map(s=>section(r,s));
    if(start>0)remember(r.edge.from,r,sections[0]!,false);if(end<r.total)remember(r.edge.to,r,sections.at(-1)!,true);
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1]!,b=sections[i]!;
      if(!options.preview&&!p.bridge&&!p.id.startsWith('original-')&&[-w,0,w].some(n=>cityGround(doc,offset(a.center,a.dx,a.dz,n)).surface==='water'||cityGround(doc,offset(b.center,b.dx,b.dz,n)).surface==='water'))continue;
      // Use lane-width strips so the road hugs the same triangulated ground.
      const count=Math.max(2,Math.max(1,p.forward+p.backward)*2);
      for(let j=0;j<count;j++){
        const l=-h+2*h*j/count,k=-h+2*h*(j+1)/count;
        quad(vertex(doc,r,a,l),vertex(doc,r,a,k),vertex(doc,r,b,l),vertex(doc,r,b,k),colors[p.material],material[p.material]);
      }
      if(p.originalMedian){
        quad(vertex(doc,r,a,-2.4,.022),vertex(doc,r,a,2.4,.022),vertex(doc,r,b,-2.4,.022),vertex(doc,r,b,2.4,.022),colors.median,FINISH.grass,false);
        for(const sign of [-1,1])quad(vertex(doc,r,a,sign*8.9,.015),vertex(doc,r,a,sign*11,.015),vertex(doc,r,b,sign*8.9,.015),vertex(doc,r,b,sign*11,.015),colors.shoulder,FINISH.concrete,false);
      }
      if(p.sidewalk>0)for(const sign of [-1,1]){
        const v=sign*h,o=sign*w;
        quad(vertex(doc,r,a,v,.12),vertex(doc,r,a,o,.12),vertex(doc,r,b,v,.12),vertex(doc,r,b,o,.12),colors.sidewalk,FINISH.concrete);
        quad(vertex(doc,r,a,v),vertex(doc,r,a,v,.12),vertex(doc,r,b,v),vertex(doc,r,b,v,.12),colors.sidewalk,FINISH.concrete,true,false);
        quad(vertex(doc,r,a,o,.12),vertex(doc,r,a,o),vertex(doc,r,b,o,.12),vertex(doc,r,b,o),colors.sidewalk,FINISH.concrete,true,false);
      }
      if(p.bridge)for(const sign of [-1,1]){
        const v=sign*w; // visible retaining/guard faces, same collision
        quad(vertex(doc,r,a,v,-.45),vertex(doc,r,a,v,.85),vertex(doc,r,b,v,-.45),vertex(doc,r,b,v,.85),colors.rail,FINISH.concrete,true,false);
        quad(vertex(doc,r,a,v,.85),vertex(doc,r,a,v-sign*.14,.85),vertex(doc,r,b,v,.85),vertex(doc,r,b,v-sign*.14,.85),colors.rail,FINISH.concrete);
      }
    }
    if(!options.preview&&p.markings){
      for(let j=1;j<p.forward+p.backward;j++){
        const center=p.backward>0&&p.forward>0&&j===p.backward;
        if(p.originalMedian&&center)continue;
        const side=p.originalLaneCenters&&!center?(j<p.backward?-1:1)*(p.originalMedian?5.65:4.85):-h+j*p.laneWidth;
        for(let s=Math.ceil(start/5)*5;s<end-.3;s+=5){
          const a=section(r,s),b=section(r,Math.min(s+2.6,end));
          quad(vertex(doc,r,a,side-.055,.045),vertex(doc,r,a,side+.055,.045),vertex(doc,r,b,side-.055,.045),vertex(doc,r,b,side+.055,.045),center?colors.yellow:colors.stripe,FINISH.plain,false);
        }
      }
      for(const incomingAtEnd of [false,true]){
        const count=incomingAtEnd?p.forward:p.backward,node=incomingAtEnd?r.edge.to:r.edge.from;
        if(!count||!signals.get(node)?.has(r.edge.id))continue;
        const s=incomingAtEnd?Math.max(start,end-1.5):Math.min(end,start+1.5);
        const a=section(r,s),b=section(r,Math.min(end,s+.18)),lo=incomingAtEnd?h-count*p.laneWidth:-h,hi=incomingAtEnd?h:-h+count*p.laneWidth;
        quad(vertex(doc,r,a,lo,.046),vertex(doc,r,a,hi,.046),vertex(doc,r,b,lo,.046),vertex(doc,r,b,hi,.046),colors.stripe,FINISH.plain,false);
      }
      if(p.backward===0)for(let s=Math.ceil((start+6)/18)*18;s<end-3;s+=18){
        for(let lane=0;lane<p.forward;lane++){
          const side=-h+(lane+.5)*p.laneWidth,a=section(r,s),b=section(r,s+1.5),c=section(r,s+2.4);
          quad(vertex(doc,r,a,side-.08,.047),vertex(doc,r,a,side+.08,.047),vertex(doc,r,b,side-.08,.047),vertex(doc,r,b,side+.08,.047),colors.stripe,FINISH.plain,false);
          tri(vertex(doc,r,b,side-.38,.047),vertex(doc,r,b,side+.38,.047),vertex(doc,r,c,side,.047),colors.stripe,FINISH.plain,false);
        }
      }
    }
    if(!options.preview&&p.bridge)for(let s=18;s<r.total-10;s+=22){
      const sect=section(r,s),p=sect.center,g=cityGround(doc,p);
      const top=roadDeckY(doc,r,s,p)-.45,bottom=g.surface==='water'?doc.settings.waterLevel-1:g.y;
      if(top-bottom<.8)continue;
      const x=p.x,z=p.z,hw=.8,vs:V[]=[[x-hw,bottom,z-hw],[x+hw,bottom,z-hw],[x+hw,bottom,z+hw],[x-hw,bottom,z+hw],
        [x-hw,top,z-hw],[x+hw,top,z-hw],[x+hw,top,z+hw],[x-hw,top,z+hw]];
      for(let j=0;j<4;j++)quad(vs[j]!,vs[(j+1)%4]!,vs[j+4]!,vs[(j+1)%4+4]!,colors.rail,FINISH.concrete,true,false);
    }
  }
  // Junction fan through every arm cross-section. Sidewalk corner strips
  // connect outer and carriage boundaries; no curb crosses an open mouth.
  for(const [id,list] of ends){
    if(list.length<2)continue;
    const node=doc.roadNodes.find(n=>n.id===id);if(!node)continue;
    const center:V=[node.point.x,cityGround(doc,node.point).y+.08,node.point.z];
    const corners:{inner:V;outer:V;angle:number;arm:number;walk:boolean}[]=[];
    for(const [i,{r,section:s}] of list.entries()){
      const h=carriageHalf(r.profile),w=roadHalf(r.profile);
      for(const sign of [-1,1]){
        const inner=vertex(doc,r,s,sign*h),outer=vertex(doc,r,s,sign*w,.12);
        corners.push({inner,outer,angle:Math.atan2(inner[2]-center[2],inner[0]-center[0]),arm:i,walk:r.profile.sidewalk>0});
      }
    }
    corners.sort((a,b)=>a.angle-b.angle||a.arm-b.arm);
    const paved=list.some(a=>a.r.profile.material==='asphalt'),shade=paved?colors.asphalt:list[0]!.r.profile.material==='concrete'?colors.concrete:colors.dirt;
    const finish=paved?FINISH.asphalt:material[list[0]!.r.profile.material];
    for(let i=0;i<corners.length;i++){
      const a=corners[i]!,b=corners[(i+1)%corners.length]!;
      tri(center,a.inner,b.inner,shade,finish);
      if(a.arm!==b.arm&&a.walk&&b.walk){
        const aa:V=[a.inner[0],a.inner[1]+.12,a.inner[2]],bb:V=[b.inner[0],b.inner[1]+.12,b.inner[2]];
        quad(aa,a.outer,bb,b.outer,colors.sidewalk,FINISH.concrete);
        quad(a.inner,aa,b.inner,bb,colors.sidewalk,FINISH.concrete,true,false);
      }
    }
  }
  return {positions:Float32Array.from(pos),colors:Float32Array.from(col),finish:Float32Array.from(fin),waterDepth:0,
    collider:indices.length?{vertices:Float32Array.from(vertices),indices:Uint32Array.from(indices)}:null};
}
