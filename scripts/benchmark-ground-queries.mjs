// #161: isolated CPU contact-query A/B; not a frame-time or GC benchmark.
// node --experimental-strip-types scripts/benchmark-ground-queries.mjs [--reference ../base-checkout [--index-only]]
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
import * as world from '../src/world/island.ts';
import { eastRoadCenter } from '../src/world/east-island.ts';
import { downtownPreviewCar } from '../src/world/downtown.ts';
import { QUARRY } from '../src/world/quarry.ts';
import * as traction from '../src/vehicles/driving-traction.ts';
import { createParkingPlan } from '../src/world/parking.ts';

const args = process.argv.slice(2);
const indexOnly = args.length === 3 && args[2] === '--index-only';
assert.ok(args.length === 0 || ((args.length === 2 || indexOnly) && args[0] === '--reference'),
  'optional --reference <checkout> [--index-only]');
const root = fileURLToPath(new URL('../', import.meta.url));
const reference = args.length ? resolve(args[1]) : root;
const oldWorld = await import(pathToFileURL(resolve(reference, 'src/world/island.ts')));
const oldTraction = await import(pathToFileURL(resolve(reference, 'src/vehicles/driving-traction.ts')));
const parking = createParkingPlan('island-v1').sites;
const oldParking = args.length
  ? (await import(pathToFileURL(resolve(reference, 'src/world/parking.ts')))).createParkingPlan('island-v1').sites : parking;
assert.deepEqual(parking, oldParking, 'same authored parking layout');

if (indexOnly) assert.equal(typeof oldTraction.sampleWheelGround, 'function', 'index-only reference must already contain A1');
function oldWheel(point, wet, ground = oldWorld.surfaceAt, curb = oldWorld.curbHeightAt) {
  if (indexOnly) return oldTraction.sampleWheelGround(point, oldParking, ground, curb, wet);
  const surface = oldTraction.surfaceWithParking(point, oldParking, ground);
  return { traction: oldTraction.tractionForSurface(surface, wet),
    height: surface === 'asphalt' && ground(point) === 'concrete' ? 0 : curb(point) };
}
const newWheel = (point, wet, ground = world.surfaceAt, curb = world.curbHeightAt) =>
  traction.sampleWheelGround(point, parking, ground, curb, wet);

// 122 fixed Downtown lane centres; four synthetic wheel contacts per centre.
const contacts = [], centres = [];
for (let i = 0; i < 122; i++) {
  const x = downtownPreviewCar.x + i, z = eastRoadCenter(x) + 3.6;
  centres.push({x,z});
  for (const dx of [-1.45, 1.45]) for (const dz of [-.85, .85]) contacts.push({ x:x+dx, z:z+dz });
}
assert.ok(contacts.every(p => world.surfaceAt(p) === 'asphalt'), 'isolated lane contacts must remain asphalt');

// Broader parity corpus uses actual authored layer edges and boundaries; reference
// checkout is needed to verify the point-query implementation before A1.
const points = [...contacts, QUARRY.center, QUARRY.lakeCenter, QUARRY.gate,
  {x:Infinity,z:0},{x:0,z:NaN},{x:-Infinity,z:Infinity},{x:-10000,z:10000}];
let seed = 0x161;
const random = () => { seed = (Math.imul(seed,1664525)+1013904223)>>>0; return seed/2**32; };
const { min, max } = world.ISLAND_BOUNDS;
for (let i=0;i<2000;i++) points.push({x:min.x+(max.x-min.x)*random(),z:min.z+(max.z-min.z)*random()});
for (let x=Math.ceil(min.x/20)*20;x<=max.x;x+=20) {
  const z = Math.floor((min.z+(max.z-min.z)*random())/20)*20;
  for (const eps of [-1e-7,0,1e-7]) points.push({x:x+eps,z}, {x,z:z+eps});
}
const layers = world.getIslandMapLayers();
for (let i=0;i<layers.length;i+=indexOnly?5:23) {
  const [a,b] = layers[i].polygon;
  if (!a || !b) continue;
  const x = (a.x+b.x)/2, z = (a.z+b.z)/2;
  points.push(a,{x,z},{x:x-1e-7,z:z+1e-7},{x:x+1e-7,z:z-1e-7});
}
for (const site of parking) points.push(...site.pad,site.approach,{x:site.pose.position[0],z:site.pose.position[2]});
for (const point of points) {
  assert.deepEqual(world.surfaceInfoAt(point),oldWorld.surfaceInfoAt(point),'surface '+JSON.stringify(point));
  assert.equal(world.curbHeightAt(point),oldWorld.curbHeightAt(point),'curb '+JSON.stringify(point));
  for (const wet of [0,.8]) assert.deepEqual(newWheel(point,wet),oldWheel(point,wet),'wheel '+JSON.stringify(point));
}
function count(sample, w) {
  let base=0, curb=0;
  const surfaceQuery = p => { base++; return w.surfaceAt(p); };
  const curbQuery = p => { curb++; return w.curbHeightAt(p); };
  for (const p of contacts) sample(p,.8,surfaceQuery,curbQuery);
  return { base,curb,total:base+curb };
}
const counts = { A:count(oldWheel,oldWorld), B:count(newWheel,world) };
assert.equal(counts.A.base,contacts.length*(indexOnly?1:2));
assert.equal(counts.B.base,contacts.length);
assert.equal(counts.A.curb,counts.B.curb);
const repeats = 50;
function run(sample, n) {
  let checksum=0;
  const before=performance.now();
  for (let r=0;r<n;r++) for (const p of contacts) {
    const {traction,height} = sample(p,.8);
    checksum += traction.longitudinal + traction.lateral + height;
  }
  return { ms:performance.now()-before,checksum };
}
const warmA=run(oldWheel,10), warmB=run(newWheel,10);
assert.equal(warmA.checksum,warmB.checksum);
const times={A:[],B:[]};
let checksum;
for (const variant of ['A','B','B','A','A','B','B','A']) {
  const result=run(variant==='A'?oldWheel:newWheel,repeats);
  checksum ??= result.checksum;
  assert.equal(result.checksum,checksum);
  times[variant].push(result.ms);
}
const median = values => { const s=[...values].sort((a,b)=>a-b); return (s[1]+s[2])/2; };
const contactCount = repeats*contacts.length;
const medians={A:median(times.A), B:median(times.B)};
console.log(JSON.stringify({ node:process.version, mode:indexOnly?'index-only A1 vs A2':'old caller vs current',
  reference:args.length?'separate checkout':'same point queries; caller-only A/B',
  centreCandidates:world.groundQueryIndexDiagnostics(centres), contactCandidates:world.groundQueryIndexDiagnostics(contacts),
  parityPoints:points.length, contactPoints:contacts.length, repeats, contactsPerRun:contactCount, counts,
  order:['A','B','B','A','A','B','B','A'], timesMs:times, medianMs:medians,
  reductionPct:100*(1-medians.B/medians.A), medianUsPerContact:{A:medians.A*1000/contactCount,B:medians.B*1000/contactCount},
  notes:'Synthetic wet asphalt contacts, unchanged authored route, no renderer/physics step/GC profiling. No FPS inference.' },null,2));
