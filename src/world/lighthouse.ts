import type { Vertex } from './building-art.ts';
import type { Bounds, Point } from './island.ts';

const center = { x: 367, z: -190 } as const;
const floor = 0.032;
const segments = 12;
const ring = (radius: number, y: number, i: number): Vertex => [
  center.x + Math.cos(i * 2 * Math.PI / segments) * radius,
  y, center.z + Math.sin(i * 2 * Math.PI / segments) * radius,
];
const polygon = (radius: number): Point[] => Array.from({ length: segments }, (_, i) => {
  const [x, , z] = ring(radius, floor, i);
  return { x, z };
});

export const LIGHTHOUSE = {
  center,
  entry: { x: 357.5, z: -190.0 },
  focalHeight: 14.15,
  towerHeight: 16.43,
  footprint: polygon(2.42),
  towerBounds: { min: { x: center.x-3.1, z: center.z-3.1 }, max: { x: center.x+3.1, z: center.z+3.1 } } satisfies Bounds,
  terrace: polygon(5.2),
  // Follow the sidewalk's diagonal edge instead of squaring off onto the road.
  path: [{x:355.85,z:-192.05},{x:363,z:-191.35},{x:363,z:-188.65},{x:357.55,z:-189.2}] satisfies readonly Point[],
} as const;

export function insideLighthouseFootprint(point: Point, padding: number): boolean {
  const ring = LIGHTHOUSE.footprint;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i]!, b = ring[(i+1) % ring.length]!;
    if ((b.x-a.x)*(point.z-a.z)-(b.z-a.z)*(point.x-a.x) < -padding*Math.hypot(b.x-a.x,b.z-a.z)) return false;
  }
  return true;
}

/** Original twelve-sided striped tower, articulated gallery and copper-green lantern. */
export function emitLighthouse(emit: (a: Vertex,b: Vertex,c: Vertex,color: string) => void): void {
  const quad = (a: Vertex,b: Vertex,c: Vertex,d: Vertex,color: string) => {
    emit(a,b,c,color); emit(a,c,d,color);
  };
  function band(from: number,to: number,lower: number,upper: number,palette: readonly string[],cap?: string) {
    for(let i=0;i<segments;i++) {
      quad(ring(lower,from,i),ring(upper,to,i),ring(upper,to,i+1),ring(lower,from,i+1),palette[i%palette.length]!);
      if (cap) emit([center.x,to,center.z],ring(upper,to,i+1),ring(upper,to,i),cap);
    }
  }
  const ivory = ['#ede7d2','#fff0d4','#f4e3c9'];
  const red = ['#a64738','#b95645','#bd5542'];
  const teal = ['#29595a','#32706d','#3a7872'];
  const stone = ['#7d8480','#929890','#848a83'];
  band(floor,.38,2.42,2.42,stone,'#aaafa1');
  band(.38,.57,2.42,2.36,stone,'#bcc2af');
  band(.57,3.35,2.31,2.19,ivory);
  band(3.35,5.51,2.19,2.10,red);
  band(5.51,7.88,2.10,1.98,ivory);
  band(7.88,10.02,1.98,1.88,red);
  band(10.02,12.12,1.88,1.78,ivory);
  band(12.12,12.52,1.78,2.74,teal);
  band(12.52,12.68,2.74,2.78,teal,'#a4aaa0');
  // Slender gallery uprights and a perimeter handrail above the gallery deck.
  band(13.45,13.52,2.73,2.73,teal);
  for(let i=0;i<segments;i++) {
    quad(ring(2.72,12.68,i),ring(2.72,13.48,i),ring(2.72,13.48,i+.08),ring(2.72,12.68,i+.08),'#366a65');
  }
  band(12.68,13.23,1.83,1.83,teal);
  band(13.23,15.10,1.74,1.74,['#327477','#518f90','#467d80']);
  for(let i=0;i<segments;i++) {
    quad(ring(1.748,13.23,i),ring(1.748,15.19,i),ring(1.748,15.19,i+.12),ring(1.748,13.23,i+.12),'#225756');
  }
  band(14.98,15.15,1.90,1.94,teal);
  band(15.15,16.05,1.94,.39,teal,'#3a7770');
  band(16.05,16.43,.17,.12,teal,'#d7c3a0');
  // Service door faces the path. Set it in a faceted segment rather than using a flat billboard.
  quad(ring(2.34,.57,5.70),ring(2.24,2.59,5.70),ring(2.24,2.59,6.30),ring(2.34,.57,6.30),'#7a7467');
  quad(ring(2.35,.61,5.76),ring(2.25,2.50,5.76),ring(2.25,2.50,6.24),ring(2.35,.61,6.24),'#426c68');
  // A pair of slit windows facing the road.
  for(const [lo,hi,r] of [[4.13,4.87,2.18],[8.49,9.23,1.96]] as const) {
    quad(ring(r,lo,5.81),ring(r,hi,5.81),ring(r,hi,6.19),ring(r,lo,6.19),'#345a5a');
  }
}
