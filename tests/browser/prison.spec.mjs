import { expect,test } from '@playwright/test';

test('F100 both open gates admit the player and solid fences and buildings stop movement', async({page})=>{
  test.setTimeout(180_000);
  await page.setViewportSize({width:900,height:620});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepPrison=(frames,codes)=>{
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...pending.values()];
        pending.clear();
        for(const cb of batch) cb(time);
      }
      for(const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const tick=(n,codes=[])=>page.evaluate(([n,c])=>window.stepPrison(n,c),[n,codes]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await page.goto('/?inspect=1&start=prison&backend=webgl2&quality=balanced&time=day');
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:35000});
  if(await status.getAttribute('data-state')==='failed')
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state','running');
  await expect.poll(async()=>{ await tick(4);return (await read()).streaming.waitingForCollision; },{timeout:25000}).toBe(false);
  const position=async()=> (await read()).player.pose.position;
  async function walk(key,predicate){
    for(let i=0;i<36;i++){
      await tick(12,[key]);
      const p=await position();
      expect(p.y).toBeGreaterThan(0);
      if(predicate(p))return;
    }
    throw new Error('Movement did not reach target: '+JSON.stringify(await position()));
  }
  expect(await position()).toMatchObject({x:906,z:-322});
  // First try to enter through the solid frontage west of both gate openings.
  await walk('KeyA',p=>p.x<897);
  await tick(80,['KeyW']);
  let p=await position();
  expect(p.z).toBeGreaterThan(-327);
  expect(p.z).toBeLessThan(-325);
  await walk('KeyD',p=>p.x>905.6);
  // Then walk through both actual gates and into the yard.
  await walk('KeyW',p=>p.z<-351);
  p=await position();
  expect(Math.abs(p.x-906)).toBeLessThan(2);
  await tick(110,['KeyW']);
  p=await position();
  expect(p.z).toBeGreaterThan(-373);
  expect(p.z).toBeLessThan(-371);
  await page.keyboard.press('KeyM');
  const map=page.getByRole('dialog',{name:'Island map'});
  await expect(map).toBeVisible();
  await expect(map.getByText('P: Heron Key Correctional Center',{exact:false})).toBeVisible();
  await page.keyboard.press('KeyM');
  await walk('KeyS',p=>p.z>-324);
  expect((await read()).streaming.resident).toBeLessThanOrEqual(64);
  expect(errors).toEqual([]);
});
