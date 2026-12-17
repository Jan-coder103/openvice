import {writeFile} from 'node:fs/promises';
import {test,expect} from '@playwright/test';

for(const [region,id] of [['boulevard','harbor-road'],['downtown','downtown-north']]){
  test(`F112 the ${region} bus brakes at a real shelter, dwells and leaves`,async({page})=>{
    test.setTimeout(180_000);
    await page.setViewportSize({width:1150,height:770});
    const errors=[];
    page.on('pageerror',err=>errors.push(err.message));
    await page.addInitScript(()=>{
      let time=0,id=0;
      const queue=new Map();
      window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
      window.cancelAnimationFrame=key=>queue.delete(key);
      window.stepBus=(n,capture=false,code)=>{
        if(code)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
        for(let i=0;i<n;i++){
          time+=85;
          const ready=[...queue.values()];queue.clear();
          for(const cb of ready)cb(time);
        }
        if(code)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
        if(capture){
          const c=document.querySelector('canvas'),out=document.createElement('canvas');
          out.width=c.width;out.height=c.height;out.getContext('2d').drawImage(c,0,0);
          return out.toDataURL('image/png').split(',')[1];
        }
        return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      };
    });
    await page.goto(`/?inspect=1&start=bus-${region}&backend=webgl2&quality=balanced&time=day`);
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:35000});
    const step=(n=1)=>page.evaluate(n=>window.stepBus(n),n);
    const vehicle=s=>s.traffic.live.find(v=>v.vehicle==='city-bus');
    await expect.poll(async()=>vehicle(await step(4))?.bus?.id,{timeout:35000}).toBe(id);
    let s=await step(1),approached=false;
    for(let i=0;i<75;i++){
      const v=vehicle(s);
      if(v?.bus.phase==='dwell')break;
      approached ||= Math.hypot(v?.vx??0,v?.vz??0)>3;
      s=await step(5);
    }
    const arrived=vehicle(s);
    expect(approached).toBe(true);
    expect(arrived?.bus.phase).toBe('dwell');
    expect(Math.abs(arrived.progress-arrived.bus.progress)).toBeLessThan(.5);
    expect(Math.hypot(arrived.vx,arrived.vz)).toBeLessThan(.34);
    const waiting=vehicle(await step(18));
    expect(waiting?.bus.phase).toBe('dwell');
    expect(Math.abs(waiting.progress-arrived.progress)).toBeLessThan(.12);
    if(process.env.OPENVICE_CAPTURE_BUS && page.context().browser()?.browserType().name()==='chromium'){
      const png=await page.evaluate(()=>window.stepBus(2,true));
      await writeFile(`/tmp/OpenVice-F112-${region}.png`,Buffer.from(png,'base64'));
    }
    const origin=arrived.progress;
    for(let i=0;i<42;i++){
      s=await step(5);
      const v=vehicle(s);
      if(v?.bus.phase==='served'&&v.progress>origin+3)break;
    }
    const departed=vehicle(s);
    expect(departed?.id).toBe(arrived.id);
    expect(departed?.bus.phase).toBe('served');
    expect(departed.progress).toBeGreaterThan(origin+3);
    expect(s.traffic.limit).toBe(6);
    if(region==='downtown'){
      const from=s.player.pose.position;
      for(let i=0;i<12&&s.player.pose.position.x-from.x<5;i++){
        s=await page.evaluate(()=>window.stepBus(4,false,'KeyD'));
        expect(s.player.groundSurface).toBe('concrete');
      }
      expect(s.player.pose.position.x-from.x).toBeGreaterThan(5);
      expect(Math.abs(s.player.pose.position.z-from.z)).toBeLessThan(.2);
    }
    expect(errors).toEqual([]);
  });
}
