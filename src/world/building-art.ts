export type BuildingKind = 'house' | 'shop' | 'fuel-station' | 'supermarket' | 'marina';
export type Vertex = readonly [x: number, y: number, z: number];
type EmitTriangle = (a: Vertex, b: Vertex, c: Vertex, color: string, slot?: string, plaster?: boolean) => void;

const facades = [
  ['#f4bca3', '#de977f', '#893f4c', '#ac5960'],
  ['#a8d7ba', '#7caf9e', '#306e73', '#44858a'],
  ['#f5db94', '#dabb76', '#597481', '#74919a'],
  ['#c7c0e5', '#a8a0cc', '#4b5c82', '#68769c'],
  ['#f1ae93', '#ce8c74', '#627c68', '#7d957b'],
  ['#b2d8e6', '#90b9cc', '#9c5946', '#b47158'],
] as const;
export const BUILDING_STYLE_COUNT = facades.length;

const cream = '#fff0d4';
const window = '#408087';
const windowShade = '#326272';

type BuildingSolid = {
  readonly left: number;
  readonly right: number;
  readonly front: number;
  readonly back: number;
  readonly height: number;
};

function solid(left: number, right: number, front: number, back: number, height: number): BuildingSolid {
  return { left, right, front, back, height };
}
const houseWall = (style: number) => solid(-.43,.43,-.30,.43,style % 3 === 0 ? 3.08 : 3.53);
const shopWall = solid(-.46,.46,-.32,.46,3.8);
const fuelWall = solid(-.39,.38,.16,.43,3.55);
export const FUEL_CANOPY = { halfWidth: .46, front: -.467, back: .161, underside: 4.25 } as const;
export const FUEL_PUMP_OFFSET = { x: .28, z: -.22 } as const;
const supermarketWall = solid(-.48,.48,-.32,.48,4.57);
const marinaWall = solid(-.42,.42,-.26,.43,3.14);
const housePosts = [-.176,.176].map(x => solid(x-.012,x+.012,-.438,-.416,2.63));
const marinaPosts = [-.39,.39].map(x => solid(x-.018,x+.018,-.43,-.395,2.68));
const fuelPosts = [-.28,.28].map(x => solid(x-.017,x+.017,-.163,-.112,FUEL_CANOPY.underside));
const fuelPumps = [-1,1].map(side => {
  const { x, z } = FUEL_PUMP_OFFSET;
  return solid(side * x - .047, side * x + .047, z - .026, z + .026, 1.58);
});

/** At-grade exterior blocks only; open porch and canopy paths stay walkable. */
export function buildingSolids(kind: BuildingKind, style: number): readonly BuildingSolid[] {
  switch (kind) {
    case 'house': return [houseWall(style), ...housePosts];
    case 'shop': return [shopWall];
    case 'fuel-station': return [fuelWall, ...fuelPosts, ...fuelPumps];
    case 'supermarket': return [supermarketWall];
    case 'marina': return [marinaWall, ...marinaPosts];
  }
}

/** Original low-poly, exterior-only Florida facades; front faces local negative Z.
 * X and Z in the design are footprint fractions; heights are in world metres.
 */
export function emitBuilding(kind: BuildingKind, width: number, depth: number, style: number, emit: EmitTriangle): void {
  const palette = facades[((style % facades.length) + facades.length) % facades.length]!;
  const [wall, side, roof, roofLit] = palette;
  const scale = ([x, y, z]: Vertex): Vertex => [x * width, y, z * depth];
  const wallPaint = new Set([wall, side, '#f9dfb6', '#dec4a2', '#f7d8aa', '#d8b186', '#deece2', '#b3d2c8']);
  let slot: string | undefined;
  function triangle(a: Vertex, b: Vertex, c: Vertex, color: string): void {
    emit(scale(a), scale(b), scale(c), color, slot, wallPaint.has(color));
  }
  function quad(a: Vertex, b: Vertex, c: Vertex, d: Vertex, color: string): void {
    triangle(a, b, c, color);
    triangle(a, c, d, color);
  }
  function front(l: number, r: number, b: number, t: number, z: number, color: string): void {
    quad([l,b,z], [l,t,z], [r,t,z], [r,b,z], color);
  }
  function box(l: number, r: number, f: number, k: number, b: number, t: number,
    face: string, sides = face, top = face, underside = false): void {
    front(l, r, b, t, f, face);
    quad([r,b,k], [r,t,k], [l,t,k], [l,b,k], sides);
    quad([l,b,f], [l,b,k], [l,t,k], [l,t,f], sides);
    quad([r,b,k], [r,b,f], [r,t,f], [r,t,k], sides);
    quad([l,t,f], [l,t,k], [r,t,k], [r,t,f], top);
    if (underside) quad([l,b,k], [l,b,f], [r,b,f], [r,b,k], sides);
  }
  function solidBox({ left, right, front, back, height }: BuildingSolid, bottom: number,
    face: string, sides = face, top = face): void {
    box(left,right,front,back,bottom,height,face,sides,top);
  }
  function gable(l: number, r: number, f: number, k: number, base: number, peak: number,
    slope: string, sunnySlope: string): void {
    const ridge = (f + k) / 2;
    quad([l,base,f], [l,peak,ridge], [r,peak,ridge], [r,base,f], sunnySlope);
    quad([l,peak,ridge], [l,base,k], [r,base,k], [r,peak,ridge], slope);
    triangle([l,base,f], [l,base,k], [l,peak,ridge], wall);
    triangle([r,base,k], [r,base,f], [r,peak,ridge], side);
  }
  function glazed(l: number, r: number, b: number, t: number, z: number, glass = window): void {
    front(l,r,b,t,z,cream);
    front(l + .012,r - .012,b + .10,t - .10,z - .002,glass);
    front((l+r)/2 - .004,(l+r)/2 + .004,b,t,z - .004,cream);
  }
  function awning(l: number, r: number, frontZ: number, backZ: number, h: number, color: string): void {
    quad([l,h-.34,frontZ], [l,h,backZ], [r,h,backZ], [r,h-.34,frontZ], color);
    front(l,r,h-.48,h-.34,frontZ,color);
  }
  function frontMedallion(x: number, y: number, z: number, rx: number, ry: number, color: string): void {
    const arc = (i: number): Vertex => {
      const angle = -Math.PI * i / 4;
      return [x + rx * Math.cos(angle), y + ry * Math.sin(angle), z];
    };
    for (let i = 0; i < 8; i++) triangle([x,y,z], arc(i), arc(i+1), color);
  }

  if (kind === 'house') {
    const low = style % 3 === 0;
    const body = houseWall(style), eave = body.height;
    slot = 'shell';
    box(-.43,.43,-.30,.43,0,.40,'#cec0a5','#ac9b83');
    solidBox(body,.40,wall,side);
    gable(-.48,.48,-.38,.49,eave,eave + (low ? .9 : 1.42),roof,roofLit);
    slot = undefined;
    box(-.20,.20,-.47,-.30,0,.24,'#b3a58d','#9c907f','#e2d4b8');
    slot = 'shell';
    front(-.059,.063,.39,2.31,-.302,cream);
    front(-.045,.049,.40,2.22,-.305,roof);
    glazed(-.365,-.151,1.15,2.34,-.302);
    glazed(.147,.361,1.15,2.34,-.302,windowShade);
    slot = undefined;
    awning(-.20,.20,-.46,-.295,2.95,roofLit);
    for (const post of housePosts) solidBox(post,.24,cream);
    slot = 'shell';
    // Always give the long side walls a visible window, without adding full window boxes.
    quad([-.431,1.17,-.03],[-.431,1.17,.23],[-.431,2.30,.23],[-.431,2.30,-.03],windowShade);
    quad([.431,1.17,.23],[.431,1.17,-.03],[.431,2.30,-.03],[.431,2.30,.23],window);
    return;
  }

  if (kind === 'shop') {
    slot = 'shell';
    solidBox(shopWall,0,wall,side,roof);
    box(-.47,.47,-.33,.47,3.72,4.14,cream,side,cream);
    box(-.235,.235,-.34,-.30,3.14,3.60,roof);
    front(-.146,.146,3.29,3.44,-.342,cream);
    glazed(-.40,-.091,.50,2.52,-.324);
    glazed(.090,.40,.50,2.52,-.324,windowShade);
    front(-.072,.072,.10,2.52,-.325,cream);
    front(-.056,.056,.11,2.42,-.328,windowShade);
    const colors = [roofLit,cream,roofLit,cream,roofLit,cream,roofLit];
    colors.forEach((color, i) => awning(-.456 + .13*i,-.456 + .13*(i+1),-.48,-.329,3.10,color));
    return;
  }

  if (kind === 'fuel-station') {
    box(-.47,.47,-.47,.46,0,.08,'#a8aca4','#7d8988','#b9bcb0');
    solidBox(fuelWall,.08,'#f9dfb6','#dec4a2','#fae5c9');
    glazed(-.32,-.07,.71,2.45,.157);
    glazed(.08,.31,.71,2.45,.157);
    front(-.059,.063,.08,2.52,.157,cream);
    front(-.045,.049,.10,2.46,.154,'#326272');
    box(-.41,.4,.147,.45,3.47,3.71,'#d7c8ab','#c7b596','#f5e1b8');
    slot = 'roof';
    const { halfWidth: w, front: f, back: k, underside: y } = FUEL_CANOPY;
    box(-w,w,f+.004,k-.004,y,y+.12,'#faf1d8','#e7dac0','#fff3d4',true);
    box(-w,w,f,k,y+.12,y+.43,'#e66b45','#b64d3e','#f7e1b9');
    box(-w,w,f+.003,k-.003,y+.43,y+.50,'#f8bc6d','#db9d63','#fff3d4');
    slot = undefined;
    for (const post of fuelPosts) solidBox(post,.08,'#466e71','#365e63');
    for (const [i, pump] of fuelPumps.entries()) {
      const x = (pump.left + pump.right) / 2;
      slot = undefined;
      box(x-.065,x+.065,-.266,-.084,.08,.23,'#d7c8ab');
      slot = `pump-${i}`;
      solidBox(pump,.23,'#329a9b','#2d757d','#85c4bc');
      front(x-.036,x+.036,.91,1.38,-.248,cream);
      front(x-.026,x+.026,1.05,1.30,-.250,'#264e58');
    }
    return;
  }

  if (kind === 'supermarket') {
    solidBox(supermarketWall,0,'#f7d8aa','#d8b186','#9fb3ab');
    box(-.487,.487,-.328,.486,4.35,4.68,'#73bcad','#4b9689','#add2b9');
    box(-.25,.25,-.36,-.28,3.46,5.08,'#f8ead0','#c9a981');
    box(-.219,.219,-.359,-.30,5.06,5.33,'#f5d399','#d8af73');
    box(-.17,.17,-.363,-.30,5.32,5.56,'#ecb477','#d5a26e');
    frontMedallion(0,4.78,-.364,.086,.36,'#e98255');
    front(-.165,.165,3.95,4.14,-.365,'#40887d');
    for (const x of [-.36,-.23,.23,.36]) glazed(x-.055,x+.055,.65,2.78,-.324);
    glazed(-.128,-.003,.11,2.62,-.329,windowShade);
    glazed(.003,.128,.11,2.62,-.329,windowShade);
    awning(-.44,.44,-.47,-.33,3.39,'#4e9d8e');
    return;
  }

  // Harborside office: teal metal roof, raised porch and a simple nautical sign.
  box(-.45,.45,-.43,.44,0,.35,'#c7b59d','#a99a84','#edddc5');
  solidBox(marinaWall,.35,'#deece2','#b3d2c8');
  gable(-.48,.48,-.35,.49,3.14,4.56,'#3c7685','#578d9a');
  box(-.085,.085,-.05,.17,4.29,4.93,'#f4e3bf','#d4c6a9');
  gable(-.10,.10,-.071,.193,4.93,5.35,'#3c7685','#578d9a');
  awning(-.44,.44,-.46,-.265,2.99,'#479399');
  for (const post of marinaPosts) solidBox(post,.35,cream);
  glazed(-.33,-.125,.98,2.32,-.263);
  glazed(.125,.33,.98,2.32,-.263);
  front(-.076,.076,.35,2.39,-.264,'#367981');
  front(-.12,.12,2.94,3.39,-.289,'#367981');
  frontMedallion(0,3.24,-.291,.025,.13,cream);
  front(-.008,.008,3.02,3.23,-.293,cream);
  front(-.031,.031,3.16,3.20,-.293,cream);
  front(-.045,.045,3.00,3.044,-.293,cream);
  triangle([-.071,3.11,-.293],[-.035,3.03,-.293],[-.045,3.00,-.293],cream);
  triangle([.071,3.11,-.293],[.045,3.00,-.293],[.035,3.03,-.293],cream);
}
