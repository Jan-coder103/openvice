import {test,expect} from '@playwright/test';

for(const missing of [false,true]) test(`F038/F039 sidewalk residents ${missing?'retain moving fallback':'walk across tiles and jog with loaded rigs'}`,async({page})=>{
 test.setTimeout(90000);
 await page.setViewportSize({width:1000,height:680});
 if(missing) await page.route('**/suburban-resident-a9db9c-lod*.glb',route=>route.abort());
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  let time=0,id=0;
  const queue=new Map();
  window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
  window.cancelAnimationFrame=key=>queue.delete(key);
  window.residentFrames=(count,codes=[],frameMs=125)=>{
   for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
   for(let i=0;i<count;i++){
    time+=frameMs;
    const callbacks=[...queue.values()];queue.clear();
    for(const cb of callbacks) cb(time);
   }
   for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
  };
 });
 const status=page.locator('#scene-status');
 const read=()=>page.locator('#scene-diagnostics').evaluate(el=>JSON.parse(el.textContent));
 const advance=(count=1,codes=[])=>page.evaluate(([n,k])=>window.residentFrames(n,k),[count,codes]);
 await page.goto('/?inspect=1&start=pedestrians&backend=webgl2');
 await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
 if(await status.getAttribute('data-state')==='failed') test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
 await expect(status).toHaveAttribute('data-state','running');

 const seen=new Map();
 const motions=new Set();
 let state,crossed=false,photo=false;
 for(let i=0;i<320;i++){
  await advance();
  state=await read();
  expect(state.residents.cap).toBe(15);
  expect(state.residents.live.length).toBeLessThanOrEqual(state.residents.cap);
  for(const resident of state.residents.live){
   const tile=`${Math.floor(resident.x/20)},${Math.floor(resident.z/20)}`;
   const first=seen.get(resident.id);
   if(!first)seen.set(resident.id,tile);
   if(first && first!==tile)crossed=true;
   motions.add(resident.motion);
   const p=state.player.pose.position;
   if(!missing&&!photo&&state.residents.art.rigs>=2&&Math.hypot(p.x-resident.x,p.z-resident.z)<12&&resident.motion==='walk'){
    await page.locator('#world-view canvas').screenshot({path:'/tmp/OpenVice-Erste-Fussgaenger.png',animations:'allow'});
    photo=true;
   }
  }
  if(crossed&&motions.has('walk')&&motions.has('run')&&(missing?state.residents.art.fallbacks>0:state.residents.art.rigs>=2&&photo))break;
 }
 expect(state.traffic.spawned).toBeGreaterThan(0);
 expect(crossed).toBe(true);
 expect(motions.has('walk')).toBe(true);
 expect(motions.has('run')).toBe(true);
 if(missing) expect(state.residents.art).toMatchObject({state:'unavailable',rigs:0});
 else {
  expect(state.residents.art.rigs).toBeGreaterThanOrEqual(2);
  expect(state.residents.art.near + state.residents.art.far).toBe(state.residents.art.rigs);
  expect(photo).toBe(true);
  const old=state.residents.despawned;
  // The straight old route can now meet a solid actor or wall. Take a real
  // detour east before continuing south, then assert actual distance eviction.
  for(const key of ['KeyS','KeyD','KeyS','KeyD']){
   for(let i=0;i<12 && state.residents.despawned===old;i++){
    await advance(5,[key]);
    state=await read();
   }
   if(state.residents.despawned>old)break;
  }
  expect(state.residents.despawned).toBeGreaterThan(old);
 }
 await page.locator('#stop-scene').click();
 await expect(status).toHaveAttribute('data-state','stopped');
 state=await read();
 expect(state.residents.live).toEqual([]);
 expect(state.residents.art.rigs).toBe(0);
 expect(state.gpuBytes).toBe(0);
 expect(errors).toEqual([]);
});
