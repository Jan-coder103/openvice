import {test,expect} from '@playwright/test';

test('F037 blocked exit waits, through traffic clears, and the same car completes two turns',async({page})=>{
 test.setTimeout(120000);
 await page.setViewportSize({width:1000,height:690});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.addInitScript(()=>{
  let time=0,id=0;
  const queue=new Map();
  window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
  window.cancelAnimationFrame=key=>queue.delete(key);
  window.junctionFrame=(key)=>{
   if(key)window.dispatchEvent(new KeyboardEvent('keydown',{code:key,bubbles:true}));
   time+=125;
   const pending=[...queue.values()];queue.clear();
   for(const cb of pending)cb(time);
   if(key)window.dispatchEvent(new KeyboardEvent('keyup',{code:key,bubbles:true}));
   return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
  };
 });
 const status=page.locator('#scene-status');
 const frame=key=>page.evaluate(key=>window.junctionFrame(key),key);
 await page.goto('/?inspect=1&start=junction&backend=webgl2');
 await expect(status).toHaveAttribute('data-state',/^(running|failed)$/);
 if(await status.getAttribute('data-state')==='failed')test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context.');
 await expect(status).toHaveAttribute('data-state','running');

 let waiting,through,state;
 for(let i=0;i<140;i++){
  state=await frame();
  waiting=state.traffic.live.find(car=>car.turn);
  through=state.traffic.live.find(car=>!car.turn);
  if(waiting?.exitOpen===false&&Math.hypot(waiting.vx,waiting.vz)<.14&&state.traffic.junctions.cleared>=1)break;
 }
 expect(waiting?.exitOpen).toBe(false);
 expect(Math.hypot(waiting.vx,waiting.vz)).toBeLessThan(.14);
 expect(state.traffic.junctions.cleared).toBeGreaterThanOrEqual(1);
 expect(through).toBeTruthy();
 const id=waiting.id, before=waiting.pose;
 await page.locator('#world-view canvas').screenshot({path:'/tmp/OpenVice-Kreuzung-Warten.png',animations:'allow'});

 // Leave the outbound connector clear by moving the actual player, rather than resetting actors.
 for(let i=0;i<36;i++)state=await frame('KeyA');
 expect(state.player.pose.position.x).toBeLessThan(297);
 let moving;
 let turned;
 for(let i=0;i<220;i++){
  state=await frame();
  const car=state.traffic.live.find(car=>car.id===id);
  if(car?.pose.position.z<before.position.z-13&&!moving){
   moving=car;
   await page.locator('#world-view canvas').screenshot({path:'/tmp/OpenVice-Kreuzung-Abbiegen.png',animations:'allow'});
  }
  if(car&&car.progress>car.turn.end+4){turned=car;break;}
 }
 expect(moving?.id).toBe(id);
 expect(turned?.id).toBe(id);
 expect(state.traffic.junctions.cleared).toBeGreaterThanOrEqual(2);
 expect(state.traffic.spawned).toBe(2);
 await page.locator('#stop-scene').click();
 await expect(status).toHaveAttribute('data-state','stopped');
 expect(errors).toEqual([]);
});
