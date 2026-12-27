import type { Vertex } from './building-art.ts';
import { ruralRoadCenter } from './east-island.ts';
import type { Bounds, Point } from './island.ts';

/**
 * F109: small rural farm on the F099 north pasture (x 797-847 field strip),
 * clear of the rural houses and the prison reserve. Local coordinates keep
 * the barn, fences, gate and animal bounds aligned.
 */
const cx = 808, cz = -277;
const pt = (x: number, z: number): Point => ({ x: cx + x, z: cz + z });
const rect = (l: number, r: number, n: number, s: number) => [pt(l,n),pt(r,n),pt(r,s),pt(l,s)];
const roadZ = ruralRoadCenter(cx, -1);
// Dirt track from the north country road to the farm gate.
const track = rect(-2.2, 2.2, -17, roadZ - cz + 2);
const yard = rect(-14, 14, -17, 17);
const pasture = rect(1, 14, -17, 17);
const chickenYard = rect(-14, -3, 6, 17);
// Perimeter fence with a gate gap on the south side at the track.
const fenceRuns = [
  { a: pt(-14,-17), b: pt(14,-17) }, { a: pt(14,-17), b: pt(14,17) },
  { a: pt(14,17), b: pt(2.6,17) }, { a: pt(-2.6,17), b: pt(-14,17) },
  { a: pt(-14,17), b: pt(-14,-17) },
  // Divider between pasture and the barn/chicken side, with a gap.
  { a: pt(1,-17), b: pt(1,2) }, { a: pt(1,6), b: pt(1,17) },
  // Chicken run fence.
  { a: pt(-14,6), b: pt(-3,6) }, { a: pt(-3,6), b: pt(-3,17) },
];
const barn = { l: -13, r: -4, n: -14, s: -4, h: 3.6 };
const coop = { l: -12.5, r: -8.5, n: 8, s: 11.5, h: 1.6 };
const trough = { l: 4, r: 7.5, n: -15.5, s: -14.3 };
const hayBales = [[12,0],[12,-8],[5,12]] as const;
const footprint = (a: Point, b: Point, w: number): readonly Point[] => {
  const scale = w / Math.hypot(b.x-a.x, b.z-a.z), dx = -(b.z-a.z)*scale, dz = (b.x-a.x)*scale;
  return [{x:a.x+dx,z:a.z+dz},{x:a.x-dx,z:a.z-dz},{x:b.x-dx,z:b.z-dz},{x:b.x+dx,z:b.z+dz}];
};
const solids = [
  ...fenceRuns.map(({a,b}) => ({ corners: footprint(a,b,.09), height: 1.15 })),
  { corners: rect(barn.l,barn.r,barn.n,barn.s), height: barn.h },
  { corners: rect(coop.l,coop.r,coop.n,coop.s), height: coop.h },
  { corners: rect(trough.l,trough.r,trough.n,trough.s), height: .55 },
  ...hayBales.map(([x,z]) => ({ corners: rect(x-.8,x+.8,z-.8,z+.8), height: 1.1 })),
];
export const FARM = {
  name: 'Heron Key Farm',
  center: pt(0,0), gate: pt(0,19), yard: pt(0,12),
  bounds: { min: pt(-15,-18), max: pt(15, roadZ-cz+3) } as Bounds,
  track, surfaces: [
    { polygon: yard, shade: 'pasture' as const, y: .008 },
    { polygon: chickenYard, shade: 'dirt' as const, y: .012 },
    { polygon: track, shade: 'dirt' as const, y: .014 },
  ],
  pasture, chickenYard, barn, solids,
  preview: pt(0, 24),
} as const;

export function insideFarmSolid(p: Point, padding: number): boolean {
  const { min, max } = FARM.bounds;
  if (p.x<min.x-padding||p.x>max.x+padding||p.z<min.z-padding||p.z>max.z+padding) return false;
  return solids.some(({corners}) => corners.every((a,i) => {
    const b = corners[(i+1)%corners.length]!;
    return (b.x-a.x)*(p.z-a.z)-(b.z-a.z)*(p.x-a.x) >= -padding*Math.hypot(b.x-a.x,b.z-a.z);
  }));
}

type Face = (a: Vertex,b: Vertex,c: Vertex,color: string,finish?: number)=>void;

/** Low-poly original shapes baked into the corresponding terrain tiles. */
export function emitFarm(emitFace: Face): void {
  const emit: Face = emitFace;
  const timber = '#8a6844', timberDark = '#6d4f31';
  const world = ([x,y,z]: Vertex): Vertex => [cx+x, y, cz+z];
  const quad = (a:Vertex,b:Vertex,c:Vertex,d:Vertex,color:string,finish?:number) => {
    emit(world(a),world(b),world(c),color,finish); emit(world(a),world(c),world(d),color,finish);
  };
  const slab = (q: readonly Point[], lo: number, hi: number, c: string, top = c, finish?: number) => {
    const v = (p: Point, y: number): Vertex => [p.x-cx, y, p.z-cz];
    for (let i=0;i<4;i++){ const a=q[i]!, b=q[(i+1)%4]!; quad(v(a,lo),v(a,hi),v(b,hi),v(b,lo),c,finish); }
    quad(v(q[0]!,hi),v(q[3]!,hi),v(q[2]!,hi),v(q[1]!,hi),top,finish);
  };
  const box = (l:number,r:number,n:number,s:number,lo:number,hi:number,c:string,top=c,finish?:number) =>
    slab(rect(l,r,n,s),lo,hi,c,top,finish);

  // Split-rail fences: posts plus two rails per run.
  for (const {a,b} of fenceRuns) {
    const length = Math.hypot(b.x-a.x, b.z-a.z), count = Math.max(1, Math.round(length/2.8));
    for (let i=0;i<=count;i++) {
      const x = a.x+(b.x-a.x)*i/count-cx, z = a.z+(b.z-a.z)*i/count-cz;
      box(x-.07,x+.07,z-.07,z+.07,0,1.18,timberDark,timber);
    }
    for (const y of [.45,.92]) slab(footprint(a,b,.045), y, y+.11, timber, timberDark);
  }
  // Open gate leaf swung inward beside the track.
  slab(footprint(pt(2.6,17),pt(4.6,14.6),.045), .45, .56, timber, timberDark);
  slab(footprint(pt(2.6,17),pt(4.6,14.6),.045), .92, 1.03, timber, timberDark);

  // Barn: red walls, gambrel-ish stepped roof, cream door and lit window.

  // Chicken coop on short legs with a ramp.

  // Water trough and hay bales in the pasture.


}
