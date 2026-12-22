import {test,expect} from '@playwright/test';

for(const missing of [false,true]) test(`F035/F036 local traffic ${missing?'keeps moving with fallback art':'crosses tiles and despawns offscreen'}`,async({page})=>{
 test.setTimeout(360000);
 await page.setViewportSize({width:1000,height:680});
 if(missing) await page.route(/(?:family-minivan-924de0|suburban-pickup-truck-d15ea2|boxy-delivery-van-a3ceae)\.glb$/,route=>route.abort());
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  let time=0,id=0;
  const queue=new Map();
  window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
  window.cancelAnimationFrame=key=>queue.delete(key);
  window.trafficFrames=(count,codes=[],frameMs=1000/30)=>{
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
 const advance=(count=1,codes=[],frameMs)=>page.evaluate(([n,k,ms])=>window.trafficFrames(n,k,ms),[count,codes,frameMs]);
 await page.goto('/?inspect=1&start=traffic&backend=webgl2');
 await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
 if(await status.getAttribute('data-state')==='failed') test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
 await expect(status).toHaveAttribute('data-state','running');

 const seen=new Map();
 let crossing;
 let peakTraffic=0;
 let state;
 for(let i=0;i<130;i++){
  await advance(1,[],1000/8);
  state=await read();
  peakTraffic=Math.max(peakTraffic,state.traffic.live.length);
  expect(state.traffic.live.length).toBeLessThanOrEqual(state.traffic.limit);
  for(const car of state.traffic.live){
   const {x,z}=car.pose.position, tile=`${Math.floor(x/20)},${Math.floor(z/20)}`;
   const first=seen.get(car.id);
   if(!first){seen.set(car.id,{tile,progress:car.navigation?.travelled??car.progress});continue;}
   if(first.tile!==tile && (car.navigation?.travelled??car.progress)-first.progress>14) crossing=car;
  }
  if(peakTraffic>4 && crossing && (missing ? state.scenery.fallbackPieces>0 : state.scenery.placed.some(id=>id.startsWith('traffic:')))) break;
 }
 expect(peakTraffic).toBeGreaterThan(4);
 expect(crossing).toBeTruthy();
 const {x,z}=crossing.pose.position;
 const owner=state.streaming.tiles.find(tile=>tile.id.endsWith(`:${Math.floor(x/20)},${Math.floor(z/20)}`));
 expect(owner?.protected).toBe(true);
 if(missing){
  expect(state.scenery.placed.some(id=>id.startsWith('traffic:'))).toBe(false);
  expect(Object.values(state.scenery.models)).toContain('unavailable');
 }else{
  expect(state.scenery.placed.some(id=>id.startsWith('traffic:'))).toBe(true);
  let nearby;
  for(let i=0;i<94;i++){
   const player=state.player.pose.position;
   nearby=state.traffic.live.find(car=>state.scenery.placed.includes(car.id) &&
    Math.abs(car.pose.position.x-player.x)<18 && Math.abs(car.pose.position.z-player.z)<14);
   if(nearby) break;
   await advance(1,[],1000/8);
   state=await read();
  }
  expect(nearby).toBeTruthy();
  await page.locator('#world-view canvas').screenshot({path:'/tmp/OpenVice-Erster-Verkehr.png',animations:'allow'});
  const ids=new Set(state.traffic.live.map(car=>car.id));
  const baseline=state.traffic.despawned;
  // Walk north from the boulevard over the existing local road and toward the coast.
  let stalls=0, detour=0;
  for(let i=0;i<310;i++){
   const before=state.player.pose.position.z;
   await advance(1,[detour ? 'KeyD' : 'KeyW'],1000/8);
   state=await read();
   if(detour)detour--;
   else if(before-state.player.pose.position.z<.07){
    if(++stalls===8){detour=18;stalls=0;}
   }else stalls=0;
   if(state.player.pose.position.z<-75 && state.traffic.despawned>baseline &&
     state.traffic.live.every(car=>!ids.has(car.id))) break;
  }
  expect(state.player.pose.position.z).toBeLessThan(-75);
  expect(state.traffic.despawned).toBeGreaterThan(baseline);
  expect(state.traffic.live.every(car=>!ids.has(car.id))).toBe(true);
  expect(state.scenery.placed.every(id=>!ids.has(id))).toBe(true);
 }
 await page.locator('#stop-scene').click();
 await expect(status).toHaveAttribute('data-state','stopped');
 state=await read();
 expect(state.traffic.live).toEqual([]);
 expect(state.physics.bodies).toBe(0);
 expect(state.physics.colliders).toBe(0);
 expect(state.gpuBytes).toBe(0);
 expect(errors).toEqual([]);
});
