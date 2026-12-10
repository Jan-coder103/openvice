import {test,expect} from '@playwright/test';
async function setup(page,start,missing){
 await page.setViewportSize({width:1000,height:690});
 if(missing)await page.route('**/traffic-light-5e5ae6.glb',route=>route.abort());
 await page.addInitScript(()=>{
  let time=0,id=0;const queue=new Map();
  window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
  window.cancelAnimationFrame=key=>queue.delete(key);
  window.signalFrames=(count,key)=>{
   if(key)window.dispatchEvent(new KeyboardEvent('keydown',{code:key,bubbles:true}));
   for(let i=0;i<count;i++){time+=125;const pending=[...queue.values()];queue.clear();for(const cb of pending)cb(time);}
   if(key)window.dispatchEvent(new KeyboardEvent('keyup',{code:key,bubbles:true}));
   return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
  };
 });
 await page.goto(`/?inspect=1&start=${start}&signals=1&backend=webgl2&quality=low`);
 const status=page.locator('#scene-status');await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
 if(await status.getAttribute('data-state')==='failed')test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
 await expect(status).toHaveAttribute('data-state','running');
 return (n=1,key)=>page.evaluate(([n,key])=>window.signalFrames(n,key),[n,key]);
}
async function capture(page,path){
 const menu=page.locator('#developer-menu');
 await menu.evaluate(el=>{el.open=false;});
 await page.locator('#world-view canvas').screenshot({path});
 await menu.evaluate(el=>{el.open=true;});
}
for(const missing of [false,true])test(`F068 ${missing?'fallback':'model'} lights agree with stopped traffic and release the same car`,async({page},info)=>{
 test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const frames=await setup(page,'signals',missing);
 await expect.poll(async()=>{const s=await frames();return s.signalArt.art.models['traffic-light-5e5ae6'];}).toBe(missing?'unavailable':'ready');
 let state=await frames(40);
 const signal=s=>s.traffic.signals.find(g=>g.id==='crossing:301/boulevard');
 let car=state.traffic.live.find(c=>!c.turn);
 expect(state.traffic.spawned).toBe(3);expect(car.signal).toBe('red');
 expect(Math.hypot(car.vx,car.vz)).toBeLessThan(.14);
 const id=car.id,body=car.bodyId,before=car.progress;
 expect(signal(state).main).toBe('red');
 expect(state.signalArt.heads.length).toBeGreaterThan(0);expect(state.signalArt.heads.length).toBeLessThanOrEqual(8);
 expect(state.signalArt.heads.filter(h=>h.id.includes('301/boulevard/main')).every(h=>h.color==='red')).toBe(true);
 await capture(page,info.outputPath('red.png'));
 await page.getByRole('combobox',{name:'Graphics quality'}).selectOption('high');
 state=await frames();expect(state.qualityTier).toBe('high');expect(state.signalArt.heads.length).toBeGreaterThan(0);
 await page.getByRole('combobox',{name:'Graphics quality'}).selectOption('low');
 state=await frames();expect(state.qualityTier).toBe('low');expect(state.signalArt.heads.length).toBeGreaterThan(0);
 let moved=false;const phases=new Set();
 for(let i=0;i<200;i++){
  state=await frames();const light=signal(state);phases.add(`${light.main}/${light.side}`);
  expect(light.main==='green'&&light.side==='green').toBe(false);
  car=state.traffic.live.find(c=>c.id===id);
  if(car?.progress>before+12){moved=true;break;}
 }
 expect(moved).toBe(true);expect(car.bodyId).toBe(body);
 expect(phases.has('red/amber')).toBe(true);expect(phases.has('red/red')).toBe(true);expect(phases.has('green/red')).toBe(true);
 expect(state.traffic.junctions.cleared).toBeGreaterThanOrEqual(2);
 await capture(page,info.outputPath('green.png'));
 await page.locator('#stop-scene').click();
 await expect(page.locator('#scene-status')).toHaveAttribute('data-state','stopped');
 const stopped=await page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
 expect(stopped.physics.bodies).toBe(0);expect(stopped.physics.colliders).toBe(0);expect(stopped.gpuBytes).toBe(0);expect(stopped.signalArt.heads).toEqual([]);
 await page.locator('#start-scene').click();await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running');
 state=await frames();expect(signal(state).main).toBe('red');expect(signal(state).side).toBe('green');
 await page.locator('#stop-scene').click();expect(errors).toEqual([]);
});

test('F068 a green light preserves blocked-exit gating and recovery without replacing cars',async({page})=>{
 test.setTimeout(180000);const frames=await setup(page,'junction',false);
 let state,waiting,greenBlocked=false;
 for(let i=0;i<210;i++){
  state=await frames();waiting=state.traffic.live.find(c=>c.turn);
  if(waiting?.signal==='green'&&waiting.exitOpen===false&&Math.hypot(waiting.vx,waiting.vz)<.14){greenBlocked=true;break;}
 }
 expect(greenBlocked).toBe(true);const id=waiting.id,body=waiting.bodyId;
 state=await frames(36,'KeyA');
 let cleared=false;
 for(let i=0;i<320;i++){
  state=await frames();const car=state.traffic.live.find(c=>c.id===id);
  if(car&&car.progress>car.turn.end+4){expect(car.bodyId).toBe(body);cleared=true;break;}
 }
 expect(cleared).toBe(true);expect(state.traffic.spawned).toBe(2);
 await page.locator('#stop-scene').click();
});
