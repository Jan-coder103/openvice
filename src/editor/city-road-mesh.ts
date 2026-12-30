import type { CityDocument, RoadEdge } from './city.ts';
import type { Point } from '../world/island.ts';
import { FINISH } from '../world/surface-finish.ts';
import { createCityGroundSampler } from './city-view-data.ts';
import { cityCoastFanAt, citySurfaceIndex } from './city-coast.ts';
import { tileKey } from './city.ts';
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
// A road vertex follows the ground, but a triangle spanning terrain-cell
// diagonals can still cut through a ridge or float over a hollow. Split only
// where the underlying piecewise-linear terrain changes the triangle plane.
// Both rendering and collision consume these same conformed triangles.
type ConformPoint={x:number;z:number;originalY:number;lift:number};
const CLIP_EPS=1e-8;
function splitPolygon(poly:ConformPoint[],distance:(p:ConformPoint)=>number):ConformPoint[][]{
  const ds=poly.map(distance);
  if(!ds.some(d=>d>CLIP_EPS)||!ds.some(d=>d< -CLIP_EPS))return [poly];
  const lo:ConformPoint[]=[],hi:ConformPoint[]=[];
  for(let i=0;i<poly.length;i++){
    const p=poly[i]!,q=poly[(i+1)%poly.length]!,d=ds[i]!,e=ds[(i+1)%poly.length]!;
    if(d<=CLIP_EPS)lo.push(p);
    if(d>=-CLIP_EPS)hi.push(p);
    if(d>CLIP_EPS&&e< -CLIP_EPS||d< -CLIP_EPS&&e>CLIP_EPS){
      const t=d/(d-e),v={x:p.x+(q.x-p.x)*t,z:p.z+(q.z-p.z)*t,
        originalY:p.originalY+(q.originalY-p.originalY)*t,lift:p.lift+(q.lift-p.lift)*t};
      lo.push(v);hi.push(v);
    }
  }
  return [lo,hi];
}
function createRoadConformer(doc:CityDocument,sample:ReturnType<typeof createCityGroundSampler>){
  const cell=doc.cellSize,half=doc.extent/2;
  const gridHeights=new Map<string,number>(),fans=new Map<string,boolean>();
  const tiles=new Map(doc.tiles.map(t=>[tileKey(t.tx,t.tz),t]));
  const lookup=(tx:number,tz:number)=>tiles.get(tileKey(tx,tz)),cellAt=citySurfaceIndex(doc,lookup);
  function beachFan(x:number,z:number){const key=x+','+z;let v=fans.get(key);if(v===undefined){v=cityCoastFanAt(doc,x,z,cellAt,lookup);fans.set(key,v);}return v;}
  function gridHeight(x:number,z:number){
    const key=x+','+z;let y=gridHeights.get(key);
    if(y===undefined){y=sample({x:x*cell-half,z:z*cell-half}).y;gridHeights.set(key,y);}
    return y;
  }
  return (a:V,b:V,c:V):V[][]|null=>{
    const points=[a,b,c].map(v=>({x:v[0],z:v[2],originalY:v[1],lift:v[1]-sample({x:v[0],z:v[2]}).y}));
    const minX=Math.floor((Math.min(a[0],b[0],c[0])+half)/cell),maxX=Math.floor((Math.max(a[0],b[0],c[0])+half)/cell);
    const minZ=Math.floor((Math.min(a[2],b[2],c[2])+half)/cell),maxZ=Math.floor((Math.max(a[2],b[2],c[2])+half)/cell);
    // Flat original triangles need no extra vertices; cached corner heights
    // are cheap even for a long ribbon with many adjacent triangles.
    const y=points[0]!.originalY-points[0]!.lift;
    if(points.every(p=>Math.abs(p.originalY-p.lift-y)<CLIP_EPS)){
      let flat=true;
      for(let x=minX;x<=maxX+1&&flat;x++)for(let z=minZ;z<=maxZ+1;z++)
        if(Math.abs(gridHeight(x,z)-y)>CLIP_EPS){flat=false;break;}
      if(flat)return null;
    }
    let parts=[points];
    for(let x=minX+1;x<=maxX;x++)parts=parts.flatMap(poly=>splitPolygon(poly,p=>p.x-(x*cell-half)));
    for(let z=minZ+1;z<=maxZ;z++)parts=parts.flatMap(poly=>splitPolygon(poly,p=>p.z-(z*cell-half)));
    parts=parts.flatMap(poly=>{
      const x=Math.floor((poly.reduce((n,p)=>n+p.x,0)/poly.length+half)/cell);
      const z=Math.floor((poly.reduce((n,p)=>n+p.z,0)/poly.length+half)/cell);
      // Exact terrain compiler diagonal: u + v = 1.
      const diagonal=(x+z+1)*cell-2*half;
      // Natural city beaches include a centre fan (the additional
      // x-z diagonal). Splitting both keeps road/sidewalk support exactly
      // on those same triangles. Flat triangles still take the old path.
      const otherDiagonal=(x-z)*cell;
      const parts=splitPolygon(poly,p=>p.x+p.z-diagonal);
      return beachFan(x,z)?parts.flatMap(part=>splitPolygon(part,p=>p.x-p.z-otherDiagonal)):parts;
    });
    let changed=false;
    const result:V[][]=[];
    for(const poly of parts){
      const verts:V[]=poly.map(p=>{
        const y=sample(p).y+p.lift;
        if(Math.abs(y-p.originalY)>.00001)changed=true;
        return [p.x,y,p.z];
      });
      for(let i=1;i<verts.length-1;i++){
        const a=verts[0]!,b=verts[i]!,c=verts[i+1]!;
        const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
        if(Math.hypot(uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx)>1e-9)result.push([a,b,c]);
      }
    }
    return changed&&result.length?result:null;
  };
}
/** Road surface and collision are emitted together. Markings are deliberately
 * visual-only. Junctions fill actual cross-sections, not floating decals. */
export function buildCityRoadMesh(doc:CityDocument,edges:readonly RoadEdge[]=doc.roadEdges,options:{preview?:boolean}={}){
  const pos:number[]=[],col:number[]=[],fin:number[]=[],vertices:number[]=[],indices:number[]=[];
  const routes=edges.map(roadRoute).filter((r):r is Route=>!!r&&r.total>.01);
  const signals=options.preview?new Map():citySignalPlan(edges,doc.roadNodes);
  const circulationNodes=new Set(edges.filter(e=>e.profile==='roundabout').flatMap(e=>[e.from,e.to]));
  const arms=new Map<string,{r:Route;end:boolean}[]>();
  for(const r of routes)for(const end of [false,true]){const id=end?r.edge.to:r.edge.from,list=arms.get(id);if(list)list.push({r,end});else arms.set(id,[{r,end}]);}
  const trim=new Map<string,number>();
  for(const [id,list] of arms)if(list.length>1)trim.set(id,Math.max(...list.map(({r})=>roadHalf(r.profile)))+1);
  const sample=createCityGroundSampler(doc),conform=createRoadConformer(doc,sample);
  function vertex(r:Route,sect:Section,lateral:number,up=0):V{
    const p=offset(sect.center,sect.dx,sect.dz,lateral*sect.scale);
    const y=r.profile.bridge?roadDeckY(doc,r,sect.s,p):sample(p).y+.075;
    return [p.x,y+up,p.z];
  }
  let followsGround=false;
  function emit(a:V,b:V,c:V,color:number[],kind:number,solid=true,up=true){
    const ny=(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2]);
    if(up&&ny<0)[b,c]=[c,b];
    pos.push(...a,...b,...c);col.push(...color,...color,...color);fin.push(kind,kind,kind);
    if(solid&&!options.preview){const i=vertices.length/3;vertices.push(...a,...b,...c);indices.push(i,i+1,i+2);}
  }
  function tri(a:V,b:V,c:V,color:number[],kind:number,solid=true,up=true){
    const triangles=followsGround?conform(a,b,c):null;
    if(!triangles){emit(a,b,c,color,kind,solid,up);return;}
    for(const triangle of triangles)emit(triangle[0]!,triangle[1]!,triangle[2]!,color,kind,solid,up);
  }
  function quad(a:V,b:V,c:V,d:V,color:number[],kind:number,solid=true,up=true){
    tri(a,b,c,color,kind,solid,up);tri(b,d,c,color,kind,solid,up);
  }
  const ends=new Map<string,{r:Route;section:Section;end:boolean}[]>();
  function remember(id:string,r:Route,s:Section,end:boolean){const list=ends.get(id);if(list)list.push({r,section:s,end});else ends.set(id,[{r,section:s,end}]);}
  for(const r of routes){
    const p=r.profile,h=carriageHalf(p),w=roadHalf(p);
    followsGround=!p.bridge&&!p.id.startsWith('original-');
    const start=Math.min(r.total*.35,trim.get(r.edge.from)??0),end=r.total-Math.min(r.total*.35,trim.get(r.edge.to)??0);
    const stations=new Set<number>([start,end]);
    for(const s of r.at)if(s>start&&s<end)stations.add(s);
    for(let s=start+2;s<end;s+=2)stations.add(s);
    const sections=[...stations].sort((a,b)=>a-b).map(s=>section(r,s));
    if(start>0)remember(r.edge.from,r,sections[0]!,false);if(end<r.total)remember(r.edge.to,r,sections.at(-1)!,true);
    for(let i=1;i<sections.length;i++){
      const a=sections[i-1]!,b=sections[i]!;
      if(!options.preview&&!p.bridge&&!p.id.startsWith('original-')&&[-w,0,w].some(n=>sample(offset(a.center,a.dx,a.dz,n)).surface==='water'||sample(offset(b.center,b.dx,b.dz,n)).surface==='water'))continue;
      // Use lane-width strips so the road hugs the same triangulated ground.
      const count=Math.max(2,Math.max(1,p.forward+p.backward)*2);
      for(let j=0;j<count;j++){
        const l=-h+2*h*j/count,k=-h+2*h*(j+1)/count;
        quad(vertex(r,a,l),vertex(r,a,k),vertex(r,b,l),vertex(r,b,k),colors[p.material],material[p.material]);
      }
      if(p.originalMedian){
        quad(vertex(r,a,-2.4,.022),vertex(r,a,2.4,.022),vertex(r,b,-2.4,.022),vertex(r,b,2.4,.022),colors.median,FINISH.grass,false);
        for(const sign of [-1,1])quad(vertex(r,a,sign*8.9,.015),vertex(r,a,sign*11,.015),vertex(r,b,sign*8.9,.015),vertex(r,b,sign*11,.015),colors.shoulder,FINISH.concrete,false);
      }
      if(p.sidewalk>0)for(const sign of [-1,1]){
        const v=sign*h,o=sign*w;
        quad(vertex(r,a,v,.12),vertex(r,a,o,.12),vertex(r,b,v,.12),vertex(r,b,o,.12),colors.sidewalk,FINISH.concrete);
        quad(vertex(r,a,v),vertex(r,a,v,.12),vertex(r,b,v),vertex(r,b,v,.12),colors.sidewalk,FINISH.concrete,true,false);
        quad(vertex(r,a,o,.12),vertex(r,a,o),vertex(r,b,o,.12),vertex(r,b,o),colors.sidewalk,FINISH.concrete,true,false);
      }
      if(p.bridge)for(const sign of [-1,1]){
        const v=sign*w; // visible retaining/guard faces, same collision
        quad(vertex(r,a,v,-.45),vertex(r,a,v,.85),vertex(r,b,v,-.45),vertex(r,b,v,.85),colors.rail,FINISH.concrete,true,false);
        quad(vertex(r,a,v,.85),vertex(r,a,v-sign*.14,.85),vertex(r,b,v,.85),vertex(r,b,v-sign*.14,.85),colors.rail,FINISH.concrete);
      }
    }
    if(!options.preview&&p.markings){
      for(let j=1;j<p.forward+p.backward;j++){
        const center=p.backward>0&&p.forward>0&&j===p.backward;
        if(p.originalMedian&&center)continue;
        const side=p.originalLaneCenters&&!center?(j<p.backward?-1:1)*(p.originalMedian?5.65:4.85):-h+j*p.laneWidth;
        for(let s=Math.ceil(start/5)*5;s<end-.3;s+=5){
          const a=section(r,s),b=section(r,Math.min(s+2.6,end));
          quad(vertex(r,a,side-.055,.045),vertex(r,a,side+.055,.045),vertex(r,b,side-.055,.045),vertex(r,b,side+.055,.045),center?colors.yellow:colors.stripe,FINISH.plain,false);
        }
      }
      for(const incomingAtEnd of [false,true]){
        const count=incomingAtEnd?p.forward:p.backward,node=incomingAtEnd?r.edge.to:r.edge.from;
        if(!count)continue;
        if(p.id!=='roundabout'&&circulationNodes.has(node)){
          // Give-way triangles point toward approaching drivers. Paint is
          // visual-only, like the existing stop line and lane arrows.
          const s=incomingAtEnd?Math.max(start,end-1.6):Math.min(end,start+1.6);
          const base=section(r,s),tip=section(r,incomingAtEnd?Math.max(start,s-.8):Math.min(end,s+.8));
          const lo=incomingAtEnd?h-count*p.laneWidth:-h;
          for(let lane=0;lane<count;lane++)for(let k=0;k<3;k++){
            const mid=lo+(lane+(k+.5)/3)*p.laneWidth,w=p.laneWidth*.12;
            tri(vertex(r,base,mid-w,.046),vertex(r,base,mid+w,.046),vertex(r,tip,mid,.046),colors.stripe,FINISH.plain,false);
          }
          continue;
        }
        if(!signals.get(node)?.has(r.edge.id))continue;
        const s=incomingAtEnd?Math.max(start,end-1.5):Math.min(end,start+1.5);
        const a=section(r,s),b=section(r,Math.min(end,s+.18)),lo=incomingAtEnd?h-count*p.laneWidth:-h,hi=incomingAtEnd?h:-h+count*p.laneWidth;
        quad(vertex(r,a,lo,.046),vertex(r,a,hi,.046),vertex(r,b,lo,.046),vertex(r,b,hi,.046),colors.stripe,FINISH.plain,false);
      }
      if(p.backward===0)for(let s=Math.ceil((start+6)/18)*18;s<end-3;s+=18){
        for(let lane=0;lane<p.forward;lane++){
          const side=-h+(lane+.5)*p.laneWidth,a=section(r,s),b=section(r,s+1.5),c=section(r,s+2.4);
          quad(vertex(r,a,side-.08,.047),vertex(r,a,side+.08,.047),vertex(r,b,side-.08,.047),vertex(r,b,side+.08,.047),colors.stripe,FINISH.plain,false);
          tri(vertex(r,b,side-.38,.047),vertex(r,b,side+.38,.047),vertex(r,c,side,.047),colors.stripe,FINISH.plain,false);
        }
      }
    }
    if(!options.preview&&p.bridge)for(let s=18;s<r.total-10;s+=22){
      const sect=section(r,s),p=sect.center,g=sample(p);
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
    followsGround=list.every(({r})=>!r.profile.bridge&&!r.profile.id.startsWith('original-'));
    const center:V=[node.point.x,sample(node.point).y+.08,node.point.z];
    const corners:{inner:V;outer:V;angle:number;arm:number;walk:boolean}[]=[];
    for(const [i,{r,section:s}] of list.entries()){
      const h=carriageHalf(r.profile),w=roadHalf(r.profile);
      for(const sign of [-1,1]){
        const inner=vertex(r,s,sign*h),outer=vertex(r,s,sign*w,.12);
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
