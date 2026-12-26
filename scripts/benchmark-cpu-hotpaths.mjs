// Isolated #163 measurements, not whole-game FPS. Requires Node >=22 and the
// repository's installed dependencies. Optional previous checkout for damage A/B.
import { performance } from 'node:perf_hooks';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Group, PerspectiveCamera, Vector3 } from 'three/webgpu';
import { createGroundViewBounds } from '../src/rendering/ground-view-bounds.ts';
import { createVehicleDamageLayer } from '../src/rendering/vehicle-damage.ts';
import { vehicleDamageAt } from '../src/vehicles/damage.ts';
import { createResidents } from '../src/pedestrians/index.ts';

const reference = process.argv[process.argv.indexOf('--reference') + 1];
const oldDamage = process.argv.includes('--reference') && reference
  ? (await import(pathToFileURL(resolve(reference, 'src/rendering/vehicle-damage.ts')).href)).createVehicleDamageLayer : null;
function oldBounds(camera, floor) {
  camera.updateMatrixWorld();
  const points=[-1,1].flatMap(x=>[-1,1].map(y=>{
    const ray=new Vector3(x,y,0).unproject(camera).sub(camera.position).normalize();
    if(ray.y>=0)throw Error('Ground view crosses the horizon.');
    return camera.position.clone().addScaledVector(ray,(Math.min(0,floor)-camera.position.y)/ray.y);
  }));
  return {min:{x:Math.min(...points.map(p=>p.x)),z:Math.min(...points.map(p=>p.z))},max:{x:Math.max(...points.map(p=>p.x)),z:Math.max(...points.map(p=>p.z))}};
}
function timed(fn){const begin=performance.now();const value=fn();return {ms:performance.now()-begin,...value};}
function mirrored(a,b){a();b();const result={a:[],b:[]};for(const key of ['a','b','b','a','a','b','b','a'])result[key].push(timed(key==='a'?a:b));const med=values=>{const s=values.map(v=>v.ms).sort((a,b)=>a-b);return (s[1]+s[2])/2};return {...result,medianMs:[med(result.a),med(result.b)]};}
const frames=12000;
function cameraRun(optimized) {
  const camera=new PerspectiveCamera(30,1735/801,.1,300);let floor=0,checksum=0;
  const reader=createGroundViewBounds(camera,()=>floor);
  for(let i=0;i<frames;i++){
    floor=i%2===0?0:-4.8;camera.position.set(216+i*.012,41+floor,20+i*.018);camera.rotation.set(-55*Math.PI/180,i*.001,0,'YXZ');
    camera.zoom=.7+(i%200)*.003;camera.updateProjectionMatrix();
    // Same four requests to isolate projection/cache cost (the main-loop
    // callers also pass the accepted view directly rather than re-reading).
    for(let n=0;n<4;n++){const bounds=optimized?reader.read():oldBounds(camera,floor);checksum+=bounds.min.x+bounds.max.z;}
  }
  return {checksum,rays:optimized?reader.snapshot().rays:frames*16};
}
const camera=mirrored(()=>cameraRun(false),()=>cameraRun(true));
if(camera.a[0].checksum!==camera.b[0].checksum)throw Error('Camera parity failed');
const iterations=3000;
function damageRun(factory){
  const world=new Group(),layer=factory(world);const values=Array.from({length:5},(_,i)=>({id:`vehicle-${i}`,position:{x:i*3,y:0,z:0},yaw:0,size:[2,2,5],damage:vehicleDamageAt(i===0?.45:.8)}));
  try {layer.update(values,0);const versions=world.children[0].children.map(group=>group.children[0].instanceMatrix.version);for(let n=0;n<iterations;n++){for(const v of values){v.position.x+=.1;v.yaw=n*.001;}layer.update(values,n/60);}const uploads=world.children[0].children.reduce((sum,g,i)=>sum+g.children[0].instanceMatrix.version-versions[i],0);return {scarUploads:uploads,instances:layer.snapshot().instances};}finally{layer.dispose();}
}
const residents=createResidents(()=>({move(){},dispose(){}}));
try {
  for(let i=0;i<60*26;i++){residents.step(1/60,[],()=>true);residents.update({x:7,z:11},{min:{x:-4,z:1},max:{x:18,z:21}},[],()=>true);}
  const population=residents.snapshot().live.length,repeat=50000;
  const residentRun=optimized=>{let checksum=0;const out=[];for(let i=0;i<repeat;i++){if(optimized){out.length=0;residents.appendTrackSources(out);}else{const mapped=residents.snapshot().live.map(a=>({id:`npc:${a.id}`,x:a.x,z:a.z,yaw:a.yaw,motion:a.motion}));checksum+=mapped[0]?.x??0;continue;}checksum+=out[0]?.x??0;}return {checksum,records:population*repeat};};
  const actor=mirrored(()=>residentRun(false),()=>residentRun(true));
  if(actor.a[0].checksum!==actor.b[0].checksum)throw Error('Actor parity failed');
  console.log(JSON.stringify({camera:{frames,requestsPerFrame:4,...camera},damage:oldDamage?{iterations,actors:5,...mirrored(()=>damageRun(oldDamage),()=>damageRun(createVehicleDamageLayer))}:{iterations,actors:5,optimized:timed(()=>damageRun(createVehicleDamageLayer))},tracks:{population,repeat,...actor},note:'Node CPU only; matrix version increments count requested GPU uploads, not measured GPU time. No simulation or native frame timing.'},null,2));
} finally {residents.dispose();}
