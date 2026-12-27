import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';
import type { SceneryPlacement } from './scenery.ts';
import { FINISH } from './surface-finish.ts';

type Solid = { corners: readonly Point[]; height: number };
type Face = (a: Vertex,b: Vertex,c: Vertex,color: string,finish?: number)=>void;
const layouts = [
  { id: 'city', center: {x:1184,z:-278}, minX:-12,maxX:12,minZ:-20,maxZ:20,gateX:-6,
    preview:{x:1178,z:-251}, worker:'forklift-operator-base' },
  { id: 'rural', center: {x:938,z:-111}, minX:-15,maxX:15,minZ:-15,maxZ:15,gateX:0,
    preview:{x:938,z:-132}, worker:'forklift-mechanic-base' },
] as const;
const point = (center: Point, x: number, z: number): Point => ({ x: center.x+x, z: center.z+z });
const polygon = (center: Point,l:number,r:number,n:number,s:number) =>
  [point(center,l,n),point(center,r,n),point(center,r,s),point(center,l,s)];
const yGround = .018;
const crush = {
  city: [{x:7.7,z:7.8,rx:2.35,rz:1.55,h:1.14},{x:-10,z:-5,rx:1.45,rz:2.18,h:.86}],
  rural: [{x:10.45,z:-10.25,rx:2.94,rz:1.62,h:1.02},{x:-10.1,z:-3.35,rx:2.65,rz:2.1,h:1.27}],
} as const;
const crane = {x:-5.5,z:-15.95, tower:15.9, crown:18.55, heading:.54};
const jitter = (n:number) => {
  const x = Math.imul(n^0x54f3a689,0x45d9f3b);
  return ((x^(x>>>16))>>>0)/4294967296;
};
const ring = (rx:number,rz:number,salt:number) => Array.from({length:10},(_,i)=>{
  const a=i*Math.PI/5, r=.83+jitter(salt+i)*.17;
  return {x:Math.cos(a)*rx*r,z:Math.sin(a)*rz*r};
});
function buildSite(layout: typeof layouts[number]) {
  const {id, center, minX:l,maxX:r,minZ:n,maxZ:s,gateX:g} = layout;
  const city = id==='city';
  const p = (x:number,z:number)=>point(center,x,z);
  const rect = (l:number,r:number,n:number,s:number)=>polygon(center,l,r,n,s);
  const solids: Solid[] = [];
  const solid = (l:number,r:number,n:number,s:number,height:number) => solids.push({corners:rect(l,r,n,s),height});
  const placements: SceneryPlacement[] = [];
  const prop = (name:string, model:SceneryPlacement['model'],x:number,z:number,y:number,
    halfX:number,halfZ:number,yaw=0) => {
    const turn = Math.abs(Math.sin(yaw))>.5;
    const dx = (turn?halfZ:halfX)+.12, dz = (turn?halfX:halfZ)+.12;
    placements.push({id:`construction:${id}:${name}`,model,yaw,position:[center.x+x,y,center.z+z],
      scale:[1,1,1],bounds:{min:p(x-dx,z-dz),max:p(x+dx,z+dz)}});
  };
  const walls: readonly [number,number,number,number][] = city
    ? [[l,l+.18,n,s],[r-.18,r,n,s],[l,r,n,n+.18],[l,g-2.1,s-.18,s],[g+2.1,r,s-.18,s]]
    : [[l,l+.18,n,s],[r-.18,r,n,s],[l,g-2.7,n,n+.18],[g+2.7,r,n,n+.18],[l,r,s-.18,s]];
  const h = city?2.16:1.55;
  for(const [a,b,c,d] of walls) solid(a,b,c,d,h);
  crush[id].forEach((pile,i)=>solids.push({
    corners:ring(pile.rx*.72,pile.rz*.72,33+i).map(({x,z})=>p(pile.x+x,pile.z+z)),
    height:pile.h*.52,
  }));
  if(city) {
    solid(crane.x-1.11,crane.x+1.11,crane.z-1.11,crane.z+1.11,crane.tower);
    // All four sides of the unfinished structure are blocked at ground level.
    solid(1,9,-14,5,8.7);
    solid(-9.5,-4.5,-13,-10,1.35);
    solid(-1,4,10,12,1.15);
    solid(5,9,13,16,.91);
    solid(-10,-8,3,7,.82);
    solid(-10,-8,14,16,.88);
  } else {
    solid(-12,-7,4,11,2.85);
    solid(5,12,5,11,2.85);
    solid(-12,-8,-10,-6,1.2);
    solid(7,12,-8,-5,1.3);
    solid(7,13,1.8,3.8,1.1);
    solid(-12,-7,0,2.1,1.0);
    solid(3.88,8.12,-.27,.27,1.15);
    prop('dispatch-arm','lifting-barrier-arm-64a343',6,0,yGround,2.12,.27);
  }
  const fork = city ? {x:-5.5,z:8} : {x:1.2,z:5};
  prop('forklift','cargo-forklift-91f591',fork.x,fork.z,-.032,.75,1.81);
  solid(fork.x-.79,fork.x+.79,fork.z-2,fork.z+2,2.38);
  for(const [i,x] of (city ? [1.0,6.1] : [-11,10]).entries()) {
    const z=city ? 18.3 : -13.1;
    prop(`road-barrier-${i}`,'crash-barrier-run-b47d1d',x,z,yGround,2,.4);
    solid(x-2,x+2,z-.42,z+.42,1.25);
  }
  const path = (city ? [[-6,14],[-7.35,9],[-7.35,-4],[-5,-6]] : [[-2,-10],[-4,-3],[-4,3],[-4,9]])
    .map(([x,z])=>p(x!,z!));
  const surfaces = [
    {polygon:rect(l-.2,r+.2,n-.2,s+.2),shade:'dirt' as const,y:yGround},
    {polygon:city?rect(g-2,g+2,s,s+3.9):rect(g-2.6,g+2.6,n-3.8,n),shade:'dirt' as const,y:yGround},
    {polygon:city?rect(-9,9,-15,6):rect(-5,5,-11,11),shade:'approach' as const,y:yGround+.003},
  ];
  const bounds: Bounds = {min:p(l-.3,n-(city ? .3 : 3.9)),max:p(r+.3,s+(city?4:.3))};
  return {...layout,walls,solids,placements,path,surfaces,bounds,height:h};
}
export const CONSTRUCTION = layouts.map(buildSite);
export const constructionPreview = Object.fromEntries(CONSTRUCTION.map(s=>[`construction-${s.id}`,s.preview])) as Readonly<Record<string,Point>>;

export function insideConstructionSolid(p: Point, padding: number): boolean {
  return CONSTRUCTION.some(({bounds:{min,max},solids}) =>
    p.x>=min.x-padding&&p.x<=max.x+padding&&p.z>=min.z-padding&&p.z<=max.z+padding
    && solids.some(({corners})=>corners.every((a,i)=>{
      const b=corners[(i+1)%corners.length]!;
      return (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x)>=-padding*Math.hypot(b.x-a.x,b.z-a.z);
    })));
}

const soilPalette = {
  city:[[115,104,89],[145,126,103],[171,142,108],[198,165,124],[221,192,147]],
  rural:[[119,96,76],[147,113,84],[175,133,91],[190,155,112],[217,188,144]],
} as const;

/** Sample in world space so cut tile edges and neighboring triangles agree. */
export function constructionSoilColor(x:number,z:number): string {
  const site=layouts[x>1050?0:1];
  x-=site.center.x; z-=site.center.z;
  const mound=crush[site.id].reduce((amount,p)=>
    Math.max(amount,Math.max(0,1.27-Math.hypot((p.x-x)/p.rx,(p.z-z)/p.rz))),0);
  const local=2.28+1.09*Math.sin(x*.31+z*.18)+.71*Math.cos(z*.54-x*.21)
    +.36*Math.sin(x*1.13+z*.83)*Math.cos(z*.65);
  const t=Math.max(0,Math.min(4,local-mound*1.88));
  const palette=soilPalette[site.id], k=Math.floor(t), a=palette[k]!, b=palette[Math.min(k+1,4)]!;
  return '#'+a.map((v,i)=>Math.round(v+(b[i]!-v)*(t-k)).toString(16).padStart(2,'0')).join('');
}

type ConstructionPrefabPart = 'construction-crane' | 'construction-frame' | 'construction-dispatch-cabin' | 'construction-storage-shed';

/** Original opaque detail joins the tile batch; only the reviewed props stream as models. */
export function emitConstruction(emitFace: Face, select?: ConstructionPrefabPart): void {
  let part: ConstructionPrefabPart | undefined;
  const emit: Face = select === undefined ? emitFace : (...face) => {
    if (part === select) emitFace(...face);
  };
  for(const {id,center,walls,height:h,gateX:g,minX:l,maxX:r,minZ:n,maxZ:s} of CONSTRUCTION) {
    const city = id==='city';
    const world = ([x,y,z]:Vertex):Vertex=>[x+center.x,y,z+center.z];
    const quad = (a:Vertex,b:Vertex,c:Vertex,d:Vertex,color:string,finish?:number) => {
      emit(world(a),world(b),world(c),color,finish); emit(world(a),world(c),world(d),color,finish);
    };
    const box=(l:number,r:number,n:number,s:number,lo:number,hi:number,c:string,top=c,finish?:number)=>{
      quad([l,lo,n],[l,hi,n],[r,hi,n],[r,lo,n],c,finish);
      quad([r,lo,n],[r,hi,n],[r,hi,s],[r,lo,s],c,finish);
      quad([r,lo,s],[r,hi,s],[l,hi,s],[l,lo,s],c,finish);
      quad([l,lo,s],[l,hi,s],[l,hi,n],[l,lo,n],c,finish);
      quad([l,hi,n],[l,hi,s],[r,hi,s],[r,hi,n],top,finish);
    };
    const concrete='#aaa49a', edge='#85817b', steel='#4d555b', rust='#965b43',
      orange='#e18137', amber='#eabb56', ply='#baa17a', paper='#ebe3ca', navy='#324955';
    const crate=(x:number,z:number,w:number,d:number,lo:number,hi:number)=>{
      box(x,x+w,z,z+d,lo,hi,'#927755',ply,FINISH.timber);
      for(const dx of [.12,w-.25]) box(x+dx,x+dx+.14,z-.028,z+d+.028,lo,hi+.035,'#c7ab7d');
    };
    const wheelMarks=(x:number,z0:number,z1:number)=>{
      for(let z=z0;z<z1;z+=.55) for(const offset of [-.68,.68])
        box(x+offset-.11,x+offset+.11,z,z+.43,.040,.044,city?'#9e7f5a':'#8c7c69');
    };
    const cone=(x:number,z:number)=>{
      box(x-.17,x+.17,z-.17,z+.17,.023,.059,steel);
      box(x-.105,x+.105,z-.105,z+.105,.059,.26,orange);
      box(x-.07,x+.07,z-.07,z+.07,.26,.34,paper);
      box(x-.045,x+.045,z-.045,z+.045,.34,.5,orange);
    };
    const drums=(x:number,z:number)=>{
      for(let i=0;i<8;i++){
        const a=i*Math.PI/4,b=(i+1)*Math.PI/4, v=(t:number,y:number,r=.32):Vertex=>[x+Math.cos(t)*r,y,z+Math.sin(t)*r];
        quad(v(a,.02),v(a,.79),v(b,.79),v(b,.02),i<3?'#ae6340':'#754737');
        quad(v(a,.34,.325),v(a,.42,.325),v(b,.42,.325),v(b,.34,.325),'#b89465');
        emit(world([x,.79,z]),world(v(b,.79)),world(v(a,.79)),'#bc8358');
      }
    };
    // Break the uniform top coat into compacted clay, pale fill, and gravel.
    // These meshes share the existing tile batch and sit above the flush dirt
    // surface (.032), below markings. They do not enter the collision mesh.
    const soil=(l:number,r:number,n:number,s:number)=>{
      const columns=Math.ceil((r-l)/1.85), rows=Math.ceil((s-n)/1.85), salt=city?44:83;
      const at=(i:number,j:number):Vertex=>{
        const random=i*127+j*149+salt;
        return [l+(r-l)*(i+(i&&i<columns?(jitter(random)-.5)*.51:0))/columns,.037,
          n+(s-n)*(j+(j&&j<rows?(jitter(random+1)-.5)*.51:0))/rows];
      };
      for(let j=0;j<rows;j++)for(let i=0;i<columns;i++){
        const a=at(i,j),b=at(i+1,j),c=at(i+1,j+1),d=at(i,j+1);
        emit(world(a),world(c),world(b),'#ad8e6e',FINISH.dirt);
        emit(world(a),world(d),world(c),'#ad8e6e',FINISH.dirt);
      }
    };
    const [cl,cr,cn,cs]=city?[-9,9,-15,6]:[-5,5,-11,11];
    soil(l,cl,n,s);soil(cr,r,n,s);soil(cl,cr,n,cn);soil(cl,cr,cs,s);
    if(city) soil(g-2,g+2,s,s+3.9); else soil(g-2.6,g+2.6,n-3.8,n);

    // Low-poly mounds are visibly broken concrete and brick, not smooth dunes.
    crush[id].forEach((p,i)=>{
      const salt=33+i;
      const rim=ring(p.rx,p.rz,salt);
      const palette=city?['#716a63','#91877a','#aaa198','#b6aa99','#8b5a48']
        : ['#785e46','#9d8269','#b1987b','#c1aa8d','#8a7057'];
      const crest:Vertex=[p.x-.13,p.h,p.z+.22];
      const v=(index:number,level:number):Vertex=>{
        const a=rim[index%rim.length]!;
        return [p.x+a.x*level,level===1?.043:p.h*(.47+jitter(index+salt)*.22),p.z+a.z*level];
      };
      for(let j=0;j<rim.length;j++){
        const a=v(j,1),b=v(j+1,1),c=v(j,.47),d=v(j+1,.47);
        quad(a,c,d,b,palette[j%palette.length]!);
        emit(world(c),world(crest),world(d),palette[(j+2)%palette.length]!);
      }
      for(let j=0;j<24;j++){
        const angle=jitter(j*71+salt)*Math.PI*2,k=.27+jitter(j*41+salt)*.67;
        const x=p.x+Math.cos(angle)*p.rx*k,z=p.z+Math.sin(angle)*p.rz*k;
        const w=.08+jitter(j*17+salt)*.18, h=p.h*Math.max(0,1.04-k);
        const color=palette[(j+1)%palette.length]!;
        box(x-w,x+w,z-w*.63,z+w*.77,h-.12,h+.06+jitter(j*13+salt)*.17,color,palette[(j+2)%palette.length]!);
      }
    });
    for(const x of [g-1.5,g+1.5]) for(const z of [city?s-2.7:n+2.9,city?s-4.1:n+4.4]) cone(x,z);
    for(const [l,r,n,s] of walls) {
      const alongX=(r-l)>(s-n), length=alongX?r-l:s-n;
      const count=Math.ceil(length/1.6);
      if(city) box(l,r,n,s,.075,h,navy,'#637784');
      else for(const y of [.42,.92,1.43]) box(l,r,n,s,y,y+.07,steel);
      for(let i=0;i<=count;i++) {
        const x=alongX?l+(r-l)*i/count:(l+r)/2, z=alongX?(n+s)/2:n+(s-n)*i/count;
        box(x-.067,x+.067,z-.067,z+.067,0,h+.075,city?'#788a8f':steel);
        if(i%3===0) box(x-.13,x+.13,z-.13,z+.13,.77,.89,city?amber:orange);
      }
    }
    const front = city?s:n;
    const sign = (x:number,w:number)=> {
      box(x-.055,x+.055,front-.22,front+.22,0,2.05,steel);
      box(x-w/2,x+w/2,front-.27,front+.27,1.35,1.95,orange,amber);
      for(const dx of [-.30,-.10,.10,.30])
        box(x+dx,x+dx+.065,front-.29,front+.29,1.48,1.80,paper);
    };
    sign(g+(city?2.5:3.2),city?1.62:1.35);
    // Yellow edge lines and bollards flank the entrance without closing it.
    for(const dx of [-1,1]){
      const x=g+dx*(city?1.87:2.41);
      box(x-.07,x+.07,front-.9,front+.9,.02,.031,amber);
      box(x-.075,x+.075,front-dx*.09-.10,front-dx*.09+.10,.02,.81,steel,amber);
    }
    if(city) {
      part = 'construction-crane';
      // Site-bounded hammerhead crane. The articulated shapes are static
      // scenery; only the foundation and mast footprint are ground blockers.
      const {x:mx,z:mz,tower,crown,heading}=crane, sy=Math.sin(heading), cy=Math.cos(heading);
      const cp=(across:number,y:number,along:number):Vertex=>[mx+across*cy+along*sy,y,mz-across*sy+along*cy];
      const gold='#e6ac37', deepGold='#ae742b', bright='#f7cb5b', cable='#3a4141';
      const beam=(a:Vertex,b:Vertex,r:number,color:string)=>{
        const dv=b.map((v,i)=>v-a[i]!) as unknown as Vertex;
        const m=Math.hypot(...dv), dir=dv.map(v=>v/m);
        const ref=Math.abs(dir[1]!)>.9?[1,0,0]:[0,1,0];
        const cross=(u:readonly number[],v:readonly number[])=>[
          u[1]!*v[2]!-u[2]!*v[1]!,u[2]!*v[0]!-u[0]!*v[2]!,u[0]!*v[1]!-u[1]!*v[0]!,
        ];
        const raw=cross(dir,ref), len=Math.hypot(...raw);
        const up=raw.map(v=>v/len), right=cross(dir,up);
        const section=(p:Vertex)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>
          p.map((c,i)=>c+r*(u!*up[i]!+v!*right[i]!)) as unknown as Vertex);
        const lo=section(a),hi=section(b);
        for(let i=0;i<4;i++){const j=(i+1)%4;quad(lo[i]!,lo[j]!,hi[j]!,hi[i]!,color);}
        quad(lo[3]!,lo[2]!,lo[1]!,lo[0]!,color);
        quad(hi[0]!,hi[1]!,hi[2]!,hi[3]!,color);
      };
      box(mx-1.11,mx+1.11,mz-1.11,mz+1.11,.032,.64,edge,concrete,FINISH.concrete);
      for(const x of [-.54,.54]) for(const z of [-.54,.54])
        beam(cp(x,.57,z),cp(x,tower,z),.075,gold);
      for(let y=.63,j=0;y<tower-.5;y+=1.36,j++){
        const next=Math.min(tower,y+1.36), p0=j%2===0?-.54:.54,p1=-p0;
        for(const z of [-.54,.54]){
          beam(cp(-.54,y,z),cp(.54,y,z),.045,bright);
          beam(cp(p0,y,z),cp(p1,next,z),.045,deepGold);
        }
        for(const x of [-.54,.54]){
          beam(cp(x,y,-.54),cp(x,y,.54),.045,bright);
          beam(cp(x,y,p1),cp(x,next,p0),.045,gold);
        }
      }
      for(const x of [-.19,.19]) beam(cp(x,.68,-.60),cp(x,tower,-.60),.023,cable);
      for(let y=.76;y<tower;y+=.33) beam(cp(-.19,y,-.61),cp(.19,y,-.61),.02,cable);
      beam(cp(0,tower-.24,-.81),cp(0,tower+.02,.94),.67,steel);
      beam(cp(.83,tower+.25,-.21),cp(.83,tower+.25,1.14),.45,'#646b68');
      beam(cp(.86,tower+.61,.03),cp(.86,tower+.61,1.16),.31,'#598294');
      beam(cp(.83,tower+.96,-.24),cp(.83,tower+.96,1.27),.34,bright);
      beam(cp(0,tower+.91,0),cp(0,crown,0),.09,bright);
      // Lower twin rails, one top chord, diagonal panel braces, support ties.
      for(const [start,end] of [[-4.1,0],[0,23.1]]){
        const panels=Math.ceil((end!-start!)/1.9);
        for(let j=0;j<panels;j++){
          const a=start!+(end!-start!)*j/panels,b=start!+(end!-start!)*(j+1)/panels;
          const bottom=tower+.13, top=tower+1.21;
          beam(cp(0,top,a),cp(0,top,b),.062,bright);
          for(const s of [-1,1]){
            beam(cp(s*.37,bottom,a),cp(s*.37,bottom,b),.055,gold);
            beam(cp(s*.37,bottom,a),cp(0,top,a),.043,gold);
            beam(cp(s*.37,bottom,a),cp(0,top,b),.036,deepGold);
          }
          beam(cp(-.37,bottom,a),cp(.37,bottom,a),.041,bright);
        }
      }
      for(const dist of [-3.75,8.4,16.9])
        beam(cp(0,crown,0),cp(0,tower+1.2,dist),.024,cable);
      for(const dist of [-3.78,-3.23,-2.68]) beam(cp(0,tower-.38,dist),cp(0,tower+.24,dist),.29,'#8e8980');
      const trolley=17.7, drop=10.4;
      for(const dist of [trolley-.24,trolley+.24]) beam(cp(-.48,tower+.01,dist),cp(.48,tower+.01,dist),.115,deepGold);
      for(const x of [-.12,.12]) beam(cp(x,tower,trolley),cp(x,drop,trolley),.019,cable);
      beam(cp(-.22,drop,trolley),cp(.22,drop,trolley),.13,gold);
      const hook=[cp(0,drop-.08,trolley),cp(0,drop-.35,trolley),cp(.11,drop-.49,trolley),cp(.29,drop-.40,trolley),cp(.32,drop-.25,trolley)];
      for(let i=1;i<hook.length;i++)beam(hook[i-1]!,hook[i]!,.045,steel);

      part = 'construction-frame';
      // A framed concrete build: staggered floor plates, unfinished blockwork,
      // exposed rebar, formwork, and a continuous timber edge-protection rail.
      box(1,9,-14,5,yGround,.3,edge,concrete,FINISH.concrete);
      for(const y of [2.83,5.63,8.43]) {
        const last=y>8;
        box(.62,9.43,-14.38,last?-4:5.38,y,y+.26,edge,concrete,FINISH.concrete);
        for(const z of [-14,-8,-2,4]) {
          if(last&&z>-5) continue;
          for(const x of [1.18,8.82]) {
            box(x-.21,x+.21,z-.23,z+.23,y-2.8,y+.23,concrete,'#c5bbac',FINISH.concrete);
            if(last) for(const dx of [-.14,.14]) for(const dz of [-.14,.14])
              box(x+dx-.018,x+dx+.018,z+dz-.018,z+dz+.018,y+.25,y+.94,rust);
          }
        }
        const railZ=last?-4:5.38;
        for(const x of [.8,2.9,5,7.1,9.1]) box(x-.043,x+.043,railZ-.08,railZ+.08,y+.26,y+1.18,steel);
        for(const dy of [.59,1.05]) box(.8,9.1,railZ-.075,railZ+.075,y+dy,y+dy+.075,orange);
      }
      for(let i=0;i<5;i++){
        const z=5-i*1.35;
        box(.47,.59,z-.04,z+.04,.07,5.7,steel);
        for(const y of [1.42,2.78,4.2,5.58]) box(.40,1.13,z-.12,z+.12,y,y+.10,ply,ply,FINISH.timber);
      }
      for(const y of [2.78,5.59]) box(.39,1.18,-.43,5.25,y,y+.12,ply,ply,FINISH.timber);
      for(let i=0;i<6;i++) box(2+i*.97,2.93+i*.97,3.8,4.12,.3,1.47,'#ae9983','#bfa990');
      for(const y of [.67,1.07]) box(2,7.78,3.77,3.81,y,y+.035,'#857870');
      for(const [a,b,c,d] of [[1,1.07,-14,5],[8.93,9,-14,5],[1,9,-14,-13.93],[1,9,4.93,5]]) {
        box(a!,b!,c!,d!,.38,.49,ply,ply,FINISH.timber);
        box(a!,b!,c!,d!,1.02,1.13,orange);
      }
      part = undefined;
      for(const [x,z] of [[-9.4,-12.9],[-7,-12.9],[1.12,10.03]]) {
        crate(x!,z!,2.04,1.2,yGround,.62);
        crate(x!+.15,z!+.08,1.74,1.04,.62,1.10);
      }
      box(4.4,6.6,10.04,11.91,yGround,1.15,navy,'#657c77');
      for(let i=0;i<4;i++) box(4.48+i*.62,4.73+i*.62,11.90,11.97,.16,1.14,steel);
      wheelMarks(g,10,s-1);
      // Tied steel sections, two concrete counterweights, and drum storage.
      for(let z=13;z<=15.6;z+=.55) for(const y of [.23,.52]){
        box(5.1,8.9,z,z+.27,y,y+.12,rust);
        box(5.1,8.9,z+.09,z+.18,y+.12,y+.29,steel);
      }
      for(const z of [3.15,5.25]) box(-9.92,-8.12,z,z+1.32,.024,.72,concrete,edge,FINISH.concrete);
      for(const [x,z] of [[-9.6,14.4],[-8.75,14.7],[-9.65,15.48]]) drums(x!,z!);
    } else {
      part = 'construction-dispatch-cabin';
      // Dispatch cabin and pipe racks frame an open loading lane.
      box(-12,-7,4,11,yGround,2.58,'#b3a38b','#e3d7bd',FINISH.plasterXY);
      box(-12.28,-6.72,3.77,11.22,2.58,2.85,navy,'#61717a');
      box(-9.1,-7.8,3.945,4,.02,2.22,navy);
      box(-11.64,-9.6,3.935,4,.97,2.0,steel,'#acc4ca',FINISH.windowDark);
      for(const x of [-11.64,-10.65,-9.65]) box(x-.04,x+.04,3.89,3.94,.97,2.01,paper);
      part = 'construction-storage-shed';
      box(5,12,5,11,yGround,2.78,'#556a6d','#748b8b');
      for(let x=5.18;x<12;x+=.29) box(x,x+.05,4.92,5,.06,2.71,steel);
      box(4.9,12.1,4.9,11.1,2.73,2.85,steel);
      part = undefined;
      for(let i=0;i<3;i++){
        const x=-11.96+i*1.23;
        crate(x,-9.9,1.12,1.25,yGround,.60);
        crate(x,-8.51,1.12,1.25,yGround,.74);
        if(i!==1) crate(x,-9.9,1.12,1.25,.60,1.18);
      }
      for(const x of [7,11.94]) for(const z of [-7.88,-5.24]) box(x-.05,x+.05,z-.06,z+.06,.02,1.31,rust);
      for(const z of [-7.8,-7.22,-6.64,-6.06,-5.48]){
        // Pipes are eight-sided, with dark recessed round ends.
        const radius=.27, tubeY=.79;
        for(let i=0;i<8;i++){
          const a=i*Math.PI/4,b=(i+1)*Math.PI/4;
          const ya=tubeY+radius*Math.cos(a), za=z+radius*Math.sin(a);
          const yb=tubeY+radius*Math.cos(b), zb=z+radius*Math.sin(b);
          quad([7,ya,za],[11.95,ya,za],[11.95,yb,zb],[7,yb,zb],i<3?'#8f9996':'#657570');
          for(const x of [6.985,11.965]){
            const u:Vertex=[x,ya,za],v:Vertex=[x,yb,zb],c:Vertex=[x,tubeY,z];
            emit(world(c),world(x<7?u:v),world(x<7?v:u),'#384746');
          }
        }
      }
      wheelMarks(0,-12,4);
      // Pallet lumber, tied bundles, a portable generator and service drums.
      for(const z of [1.92,2.44,2.96,3.48]) for(const y of [.21,.43,.65])
        box(7.12,12.85,z,z+.31,y,y+.16,'#a47b4c','#c69b60',FINISH.timber);
      for(const x of [8.52,11.82]) box(x-.08,x+.08,1.89,3.82,.20,.82,steel);
      box(-11.8,-9.6,.35,1.82,.02,.95,orange,amber);
      for(const x of [-11.6,-11.1,-10.6,-10.1]) box(x,x+.22,1.82,1.86,.26,.68,steel);
      for(const [x,z] of [[-8.8,.46],[-7.9,.53],[-8.44,1.48]]) drums(x!,z!);
    }
    // A few restrained diagonal safety markings, baked into the same geometry.
    for(let i=0;i<7;i++){
      const x=g-1.6+i*.48, z=front+(city?-1.35:1.35), y=.043;
      quad([x,y,z],[x+.14,y,z+.42],[x+.32,y,z+.42],[x+.18,y,z],i%2?edge:amber);
    }
  }
}
