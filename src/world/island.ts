/** F014: authored OpenVice geography, not a tracing of the reference map. */
export type Point = { readonly x: number; readonly z: number };
export type Bounds = { readonly min: Point; readonly max: Point };
export const ISLAND_TILE_SIZE = 20;
export const ISLAND_SPAWN = { x: -4, y: 0.92, z: 5 } as const;
export const ISLAND_BOUNDS: Bounds = { min: { x: -468, z: -268 }, max: { x: 468, z: 235 } };
export const BRIDGES = [
  { id: 'west', from: { x: -400, z: 113 }, to: { x: -455, z: 113 }, halfWidth: 12 },
  { id: 'east', from: { x: 400, z: -142 }, to: { x: 455, z: -142 }, halfWidth: 12 },
] as const;
export const HARBOR = {
  mouthWest: 286, innerWest: 296, innerEast: 319, mouthEast: 333,
  depth: 32, inspectionSpawn: { x: 307, y: 0.92, z: -198 },
} as const;
export const TOWN = { west: 178, east: 346, localCrossings: [178, 257, 346] } as const;

export const LANDMARKS = [
  { id: 'fuel-station', x: -299, z: 68 },
  { id: 'supermarket', x: 209, z: -114 },
  { id: 'shops', x: 274, z: -149 },
  { id: 'marina', x: 307, z: -216 },
] as const;

type Section = readonly [x: number, spine: number, bay: number, ocean: number, beach: number];
// Bay edge and ocean edge are world Z, not offsets. The south-west tail tapers;
// the north-east town opens out. The harbor is cut into its north-facing shore below.
export const ISLAND_SECTIONS: readonly Section[] = [
  [-400,113,94,132,5], [-369,106,65,161,10], [-318,97,26,166,19],
  [-252,83,4,162,28], [-179,62,-25,159,29], [-106,35,-64,135,31],
  [-46,14,-99,120,28], [0,0,-117,110,24], [56,-19,-144,78,15],
  [108,-39,-169,42,6], [145,-63,-202,22,4], [173,-82,-226,16,4],
  [198,-98,-243,29,6], [238,-114,-250,49,9], [282,-122,-254,34,12],
  [326,-129,-247,0,9], [361,-137,-211,-60,5], [400,-142,-165,-120,4],
];

const palette = {
  land: '#93b177', beach: '#e8cea0', shallows: '#5dc2be', road: '#525c62',
  local: '#727b78', shoulder: '#8b9090', median: '#5c8b58', line: '#fff4dc',
  bridge: '#b5c3c0', harborWater: '#287f8f', quay: '#b0b3a5', leaf: '#397456', lightLeaf: '#78a35c', bay: '#79ae80',
} as const;
type Shade = keyof typeof palette;
type Surface = { polygon: readonly Point[]; shade: Shade; y: number | ((point: Point) => number); ground?: true };
type Barrier = readonly [Point, Point];
export interface IslandMesh {
  readonly positions: Float32Array;
  readonly colors: Float32Array;
  readonly collider: { readonly vertices: Float32Array; readonly indices: Uint32Array } | null;
}

const p = (x: number, z: number): Point => ({ x, z });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const ordered = (a: Point, b: Point, c: Point, d: Point) => [a,b,c,d];
function harborInset(x: number): number {
  const { mouthWest, innerWest, innerEast, mouthEast, depth } = HARBOR;
  if (x <= mouthWest || x >= mouthEast) return 0;
  if (x < innerWest) return depth * (x - mouthWest) / (innerWest - mouthWest);
  if (x > innerEast) return depth * (mouthEast - x) / (mouthEast - innerEast);
  return depth;
}

export function sampleIsland(x: number) {
  const x1 = Math.min(400, Math.max(-400, x));
  const i = ISLAND_SECTIONS.findIndex((s, j) => j > 0 && s[0] >= x1);
  const a = ISLAND_SECTIONS[i - 1]!, b = ISLAND_SECTIONS[i]!;
  const t = (x1 - a[0]) / (b[0] - a[0]);
  const uncutBay = lerp(a[2],b[2],t);
  return { spine: lerp(a[1],b[1],t), bay: uncutBay + harborInset(x1), uncutBay,
    ocean: lerp(a[3],b[3],t), beach: lerp(a[4],b[4],t) };
}
const sectionEdges = [...ISLAND_SECTIONS.map(s => s[0]), HARBOR.mouthWest, HARBOR.innerWest,
  HARBOR.innerEast, HARBOR.mouthEast].sort((a,b) => a - b);
const breaks = (lo: number, hi: number) => [lo, ...sectionEdges.filter(x => x > lo && x < hi), hi];
const surfaces: Surface[] = [];
const barriers: Barrier[] = [];
function strip(lo: number, hi: number, start: (x: number) => number, end: (x: number) => number,
  shade: Shade, y: number, ground?: true): void {
  const xs = breaks(lo,hi);
  for (let i=1;i<xs.length;i++) {
    const a=xs[i-1]!, b=xs[i]!;
    surfaces.push({ polygon: ordered(p(a,start(a)),p(b,start(b)),p(b,end(b)),p(a,end(a))), shade,y, ...(ground ? {ground} : {}) });
  }
}
function rect(x1: number, x2: number, z1: number, z2: number, shade: Shade, y: number, ground?: true): void {
  surfaces.push({ polygon: ordered(p(x1,z1),p(x2,z1),p(x2,z2),p(x1,z2)),shade,y,...(ground ? {ground} : {}) });
}
const bay = (x: number) => sampleIsland(x).bay;
const ocean = (x: number) => sampleIsland(x).ocean;
const spine = (x: number) => sampleIsland(x).spine;
const offset = (center: (x: number) => number, d: number) => (x: number) => center(x) + d;
strip(-400,400,bay,ocean,'land',0,true);
strip(-400,400,(x)=>ocean(x)-sampleIsland(x).beach,ocean,'beach',0.009);
strip(-400,400,offset(bay,-11),bay,'shallows',-0.13);
strip(-400,400,ocean,offset(ocean,16),'shallows',-0.13);
strip(-210,269,offset(bay,2),(x)=>lerp(bay(x),spine(x),0.18),'bay',0.011);
strip(HARBOR.mouthWest,HARBOR.mouthEast,
  x => sampleIsland(x).uncutBay - 3, bay,'harborWater',-0.09);
strip(HARBOR.mouthWest,HARBOR.mouthEast,bay,offset(bay,3.8),'quay',0.035);
for (let i=1;i<sectionEdges.length;i++) {
  const a=sectionEdges[i-1]!, b=sectionEdges[i]!;
  for (const coast of [bay,ocean]) barriers.push([p(a,coast(a)),p(b,coast(b))]);
}
for (const bridge of BRIDGES) {
  const { from, to, halfWidth: w } = bridge;
  const west = Math.min(from.x,to.x), east = Math.max(from.x,to.x);
  const cap = to.x + Math.sign(to.x - from.x) * 10;
  rect(Math.min(cap,to.x),Math.max(cap,to.x),to.z-17,to.z+17,'land',0,true);
  rect(west,east,to.z-w,to.z+w,'bridge',0,true);
  rect(Math.min(cap,from.x),Math.max(cap,from.x),to.z-11,to.z+11,'road',0.038);
  rect(west,east,to.z-w,to.z-w+0.65,'bridge',0.16);
  rect(west,east,to.z+w-0.65,to.z+w,'bridge',0.16);
  const edgeMark = (z: number) => rect(west,east,z-0.1,z+0.1,'line',0.054);
  [-9,-3.3,0,3.3,9].forEach(d => edgeMark(to.z+d));
  barriers.push(
    [p(from.x,bay(from.x)),p(from.x,from.z-w)], [p(from.x,from.z+w),p(from.x,ocean(from.x))],
    [p(west,to.z-w),p(east,to.z-w)], [p(west,to.z+w),p(east,to.z+w)],
    [p(to.x,to.z-17),p(to.x,to.z-w)], [p(to.x,to.z+w),p(to.x,to.z+17)],
    [p(to.x,to.z-17),p(cap,to.z-17)], [p(to.x,to.z+17),p(cap,to.z+17)],
    [p(cap,to.z-17),p(cap,to.z+17)]);
  rect(cap-0.24,cap+0.24,to.z-12,to.z+12,'bridge',0.16);
}

export const JUNCTIONS = [-328,-229,-114,17,109,212,303,354] as const;
// Set roads from the underlying coast, not the harbor cut, so they don't kink into the basin.
const northRoad = (x: number) => lerp(spine(x),sampleIsland(x).uncutBay,0.51);
const southRoad = (x: number) => lerp(spine(x),ocean(x),0.55);
const outerNorth = (x: number) => lerp(spine(x),sampleIsland(x).uncutBay,0.70);
const outerSouth = (x: number) => lerp(spine(x),ocean(x),0.78);
export function sampleLocalRoads(x: number): readonly number[] {
  return x >= TOWN.west && x <= TOWN.east
    ? [outerNorth(x), northRoad(x), southRoad(x), outerSouth(x)]
    : [northRoad(x), southRoad(x)];
}
for (const center of [northRoad,southRoad]) {
  strip(-350,368,offset(center,-3.2),offset(center,3.2),'local',0.024);
}
for (const center of [outerNorth,outerSouth]) {
  strip(TOWN.west,TOWN.east,offset(center,-2.7),offset(center,2.7),'local',0.024);
}
strip(-400,400,offset(spine,-11),offset(spine,11),'shoulder',0.032);
strip(-400,400,offset(spine,-8.9),offset(spine,8.9),'road',0.039);
const isJunction = (x: number, tolerance = 0) => JUNCTIONS.some(at => Math.abs(at-x)<4.25+tolerance);
for (const x of JUNCTIONS) {
  const local = sampleLocalRoads(x);
  strip(x-3.25,x+3.25, offset(local.length === 4 ? outerNorth : northRoad,-1.7),
    offset(local.length === 4 ? outerSouth : southRoad,1.7),'local',0.044);
}
for (const x of TOWN.localCrossings) {
  const start = x === TOWN.west ? x : x - 2.7, end = x === TOWN.east ? x : x + 2.7;
  strip(start,end,offset(outerNorth,-2.7),offset(northRoad,2),'local',0.030);
  strip(start,end,offset(southRoad,-2),offset(outerSouth,2.7),'local',0.030);
}
let cursor = -400;
for (const end of [...JUNCTIONS, 404.25]) {
  if (cursor < end-4.25) {
    strip(Math.max(-394,cursor),Math.min(394,end-4.25),offset(spine,-2.4),offset(spine,2.4),'median',0.049);
    for (const d of [-8.9,8.9]) strip(cursor,end-4.25,offset(spine,d-0.10),offset(spine,d+0.10),'line',0.053);
  }
  cursor=end+4.25;
}
for (let x=-396;x<396;x+=8) {
  if (isJunction(x,3)) continue;
  for (const d of [-5.65,5.65]) strip(x,x+3,offset(spine,d-0.08),offset(spine,d+0.08),'line',0.053);
}
for (let x=-381;x<386;x+=11) {
  if (isJunction(x,3)) continue;
  const z=spine(x)+0.48*Math.sin(x);
  // Tiny original shrubs communicate the median without pulling in F020 vegetation assets.
  for (const [dx,dz,shade] of [[0,0,'leaf'],[0.62,0.42,'lightLeaf'],[-0.66,-0.43,'leaf']] as const) {
    const cx=x+dx, cz=z+dz;
    const tip = p(cx + 0.08, cz - 0.05);
    const rim = [p(cx - 0.58, cz), p(cx - 0.23, cz - 0.48), p(cx + 0.39, cz - 0.43),
      p(cx + 0.58, cz + 0.08), p(cx + 0.29, cz + 0.48), p(cx - 0.29, cz + 0.42)];
    const height = 0.44 + 0.18 * Math.sin(x + dx);
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i]!, b = rim[(i + 1) % rim.length]!;
      const cross = (q: Point) => (b.x - a.x) * (q.z - a.z) - (b.z - a.z) * (q.x - a.x);
      surfaces.push({ polygon: [a, b, tip], shade: i < 2 ? 'lightLeaf' : shade,
        y: q => 0.068 + height * cross(q) / cross(tip) });
    }
  }
}

const media = surfaces.map(s => ({ ...s, range: {
  min: p(Math.min(...s.polygon.map(v=>v.x)),Math.min(...s.polygon.map(v=>v.z))),
  max: p(Math.max(...s.polygon.map(v=>v.x)),Math.max(...s.polygon.map(v=>v.z))),
} }));
const colors = Object.fromEntries(Object.entries(palette).map(([id,hex])=>[id,[1,3,5].map(i=>{
  const c=parseInt(hex.slice(i,i+2),16)/255;
  return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4;
})])) as Record<Shade, number[]>;
const overlaps = (a: Bounds,b: Bounds) => a.min.x<=b.max.x && a.max.x>=b.min.x && a.min.z<=b.max.z && a.max.z>=b.min.z;
type Axis = 'x' | 'z';
const edges = (b: Bounds): readonly [Axis,number,number][] =>
  [['x',b.min.x,1],['x',b.max.x,-1],['z',b.min.z,1],['z',b.max.z,-1]];
function intersect(a: Point,b: Point,axis: Axis,limit: number): Point {
  const other = axis==='x'?'z':'x';
  // Canonical endpoint order, so a shared edge traversed in reverse has identical arithmetic.
  if (a[axis]>b[axis]) [a,b]=[b,a];
  const value=lerp(a[other],b[other],(limit-a[axis])/(b[axis]-a[axis]));
  return axis==='x'?p(limit,value):p(value,limit);
}
function clip(input: readonly Point[],b: Bounds): Point[] {
  let poly=[...input];
  for (const [axis,n,sign] of edges(b)) {
    const next: Point[]=[];
    for (let i=0;i<poly.length;i++) {
      const a=poly[i]!, c=poly[(i+1)%poly.length]!;
      const ia=(a[axis]-n)*sign>=0, ic=(c[axis]-n)*sign>=0;
      if (ia) next.push(a);
      if (ia!==ic) next.push(intersect(a,c,axis,n));
    }
    poly=next;
  }
  return poly;
}
function clipSegment(a: Point,b: Point,bounds: Bounds): Barrier | null {
  for (const [axis,limit,d] of edges(bounds)) {
    // A wall exactly on a seam has one owner (the tile on its positive side).
    if (d<0 && a[axis]===limit && b[axis]===limit) return null;
    const ia=(a[axis]-limit)*d>=0, ib=(b[axis]-limit)*d>=0;
    if (!ia&&!ib) return null;
    if (!ia) a=intersect(a,b,axis,limit);
    else if (!ib) b=intersect(a,b,axis,limit);
  }
  return Math.hypot(a.x-b.x,a.z-b.z)>0.0001?[a,b]:null;
}
const area = (a: Point,b: Point,c: Point) => (b.x-a.x)*(c.z-a.z)-(c.x-a.x)*(b.z-a.z);

/** Clip authored features to exact world-cell borders; physics and visuals share the top surface. */
export function buildIslandMesh(bounds: Bounds, mode: 'tile' | 'overview' = 'tile'): IslandMesh {
  const physics = mode === 'tile';
  const positions:number[]=[], rgb:number[]=[], vertices:number[]=[], indices:number[]=[];
  const vertexIds=new Map<string,number>();
  const vertex=(v: Point,y: number) => {
    const xyz=[v.x,y,v.z].map(n=>Math.round(n*1e5)/1e5), key=xyz.join(',');
    let id=vertexIds.get(key);
    if(id===undefined){id=vertices.length/3; vertexIds.set(key,id); vertices.push(...xyz);}
    return id;
  };
  for (const feature of media) {
    if (!overlaps(bounds, feature.range)
      || (mode === 'overview' && ['line','leaf','lightLeaf'].includes(feature.shade))) continue;
    const poly=clip(feature.polygon,bounds);
    for(let i=2;i<poly.length;i++){
      const a=poly[0]!, b=poly[i-1]!, c=poly[i]!;
      const winding=area(a,b,c);
      if(Math.abs(winding)<0.00001) continue;
      const tri=winding>0?[a,c,b]:[a,b,c];
      for(const q of tri){positions.push(q.x,typeof feature.y === 'number' ? feature.y : feature.y(q),q.z);rgb.push(...colors[feature.shade]);}
      if(physics&&feature.ground) indices.push(...tri.map(v=>vertex(v,0)));
    }
  }
  if(physics) for(const [a,b] of barriers){
    const segment=clipSegment(a,b,bounds);
    if(!segment) continue;
    const [u,v]=segment, a0=vertex(u,-0.35), b0=vertex(v,-0.35), a1=vertex(u,1.25), b1=vertex(v,1.25);
    indices.push(a0,b0,a1,b0,b1,a1);
  }
  return { positions:new Float32Array(positions), colors:new Float32Array(rgb),
    collider:indices.length?{vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}:null };
}
