import {test,expect} from '@playwright/test';
for(const missing of [false,true]) test(`F033 main-world car knocks roadside props and stop releases them${missing?' with fallback':''}`,async({page})=>{
 test.setTimeout(120000);
 await page.addInitScript(()=>{
  let time=0,id=0;const queue=new Map();
  window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};window.cancelAnimationFrame=id=>queue.delete(id);
  window.propFrames=(n,codes=[])=>{
   codes.forEach(code=>window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true})));
   for(let i=0;i<n;i++){time+=1000/30;const callbacks=[...queue.values()];queue.clear();callbacks.forEach(cb=>cb(time));}
   codes.forEach(code=>window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true})));
  };
 });
 const read=()=>page.locator('#scene-diagnostics').evaluate(el=>JSON.parse(el.textContent));
 const advance=(n,...codes)=>page.evaluate(([n,codes])=>window.propFrames(n,codes),[n,codes]);
 if(missing) await page.route('**/cobra-head-street-light-3e25b8.glb',route=>route.abort());
 await page.goto('/?inspect=1&start=props&car=parked:4&backend=webgl2');
 await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running');
 await advance(4);expect((await read()).interactiveProps).toHaveLength(3);
 await expect.poll(async()=>{await advance(1);return (await read()).interactiveProps.every(p=>p.art!=='loading');}).toBe(true);
 if(missing) expect((await read()).interactiveProps[0].art).toBe('unavailable');
 await advance(2,'KeyE');expect((await read()).interaction.mounted).toBe('parked:4');
 for(let i=0;i<60;i++){await advance(5,'KeyW');if((await read()).interactiveProps.some(p=>p.active))break;}
 expect((await read()).interactiveProps.some(p=>p.active)).toBe(true);
 await page.getByRole('combobox',{name:'Graphics quality',exact:true}).selectOption('low');
 await page.getByRole('combobox',{name:'Graphics quality',exact:true}).blur();
 await advance(30);
 expect((await read()).interactiveProps.some(p=>p.active)).toBe(true);
 await page.screenshot({path:`/tmp/f033-props-${missing?'fallback':'model'}.png`});
 await page.locator('#stop-scene').click();await expect(page.locator('#scene-status')).toHaveAttribute('data-state','stopped');
 expect((await read()).physics.bodies).toBe(0);expect((await read()).gpuBytes).toBe(0);
});
