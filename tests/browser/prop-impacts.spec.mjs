import {test,expect} from '@playwright/test';
for(const missing of [false,true]) test(`F033/F034 roadside props ${missing?'retain fallback collision and release on stop':'unload offscreen and restore on return'}`,async({page})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width:800,height:640});
 await page.addInitScript(()=>{
  let time=0,id=0;const queue=new Map();
  window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};window.cancelAnimationFrame=id=>queue.delete(id);
  window.propFrames=(n,codes=[],frameMs=1000/30)=>{
   codes.forEach(code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true})));
   for(let i=0;i<n;i++){time+=frameMs;const callbacks=[...queue.values()];queue.clear();callbacks.forEach(cb=>cb(time));}
   codes.forEach(code=>window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true})));
  };
 });
 const read=()=>page.locator('#scene-diagnostics').evaluate(el=>JSON.parse(el.textContent));
 const advance=(n,...codes)=>page.evaluate(([n,codes])=>window.propFrames(n,codes),[n,codes]);
 if(missing) await page.route('**/cobra-head-street-light-3e25b8.glb',route=>route.abort());
 await page.goto('/?inspect=1&start=props&car=parked:4&backend=webgl2');
 const status=page.locator('#scene-status');
 await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
 if(await status.getAttribute('data-state')==='failed') test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
 await expect(status).toHaveAttribute('data-state','running');
 await advance(4);expect((await read()).interactiveProps).toHaveLength(3);
 await expect.poll(async()=>{await advance(1);return (await read()).interactiveProps.every(p=>p.art!=='loading');}).toBe(true);
 const initial=new Map((await read()).interactiveProps.map(prop=>[prop.id,prop.pose]));
 if(missing) expect((await read()).interactiveProps[0].art).toBe('unavailable');
 await advance(2,'KeyE');expect((await read()).interaction.mounted).toBe('parked:4');
 for(let i=0;i<60;i++){await advance(5,'KeyW');if((await read()).interactiveProps.some(p=>p.active))break;}
 expect((await read()).interactiveProps.some(p=>p.active)).toBe(true);
 await page.getByRole('combobox',{name:'Graphics quality',exact:true}).selectOption('low');
 await page.getByRole('combobox',{name:'Graphics quality',exact:true}).blur();
 await advance(30);
 expect((await read()).interactiveProps.some(p=>p.active)).toBe(true);
 await page.screenshot({path:`/tmp/f033-props-${missing?'fallback':'model'}.png`});
 if(!missing) {
  // Leave via the real island under normal walking/collision, then retrace it.
  for(let i=0;i<5 && (await read()).interaction.mounted;i++){
   await advance(20);
   await advance(2,'KeyE');
  }
  expect((await read()).interaction.mounted).toBeNull();
  const walkZ=async(target,key,increasing)=>{
   for(let i=0;i<250;i++){
    const z=(await read()).player.pose.position.z;
    if(increasing?z>=target:z<=target)return;
    await page.evaluate(key=>window.propFrames(1,[key],1000/8),key);
   }
   throw new Error(`Roadside walking route blocked on ${key}: ${JSON.stringify((await read()).player.pose.position)}`);
  };
  const entryZ=(await read()).player.pose.position.z;
  await walkZ(entryZ+27,'KeyS',true);
  expect((await read()).interactiveProps.some(p=>p.active)).toBe(true);
  await walkZ(entryZ+92,'KeyS',true);
  expect((await read()).interactiveProps).toEqual([]);
  await walkZ(entryZ+30,'KeyW',false);
  await expect.poll(async()=>{await advance(1);return (await read()).interactiveProps.filter(p=>p.art==='ready').length;}).toBe(3);
  const restored=(await read()).interactiveProps;
  expect(restored).toHaveLength(3);
  for(const prop of restored){
   expect(prop.active).toBe(false);
   expect(prop.pose).toEqual(initial.get(prop.id));
  }
  await walkZ(entryZ,'KeyW',false);
  await page.screenshot({path:'/tmp/f034-props-restored.png'});
 }
 await page.locator('#stop-scene').click();await expect(page.locator('#scene-status')).toHaveAttribute('data-state','stopped');
 expect((await read()).physics.bodies).toBe(0);expect((await read()).gpuBytes).toBe(0);
});
