import { test, expect } from '@playwright/test';

async function open(page, query) {
  await page.setViewportSize({width:900,height:620});
  const errors = [];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(() => {
    let next=0, now=0;
    const pending = new Map();
    window.requestAnimationFrame = cb=>{pending.set(++next,cb);return next;};
    window.cancelAnimationFrame = id=>pending.delete(id);
    window.stepIsland = (frames, codes) => {
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for (let frame=0;frame<frames;frame++) {
        now+=1000/15;
        const batch=[...pending.values()];
        pending.clear();
        batch.forEach(cb=>cb(now));
      }
      for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&'+query);
  const status=page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state',/^(running|failed)$/, {timeout:25_000});
  if (await status.getAttribute('data-state')==='failed') {
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2 context');
  }
  await expect(status).toHaveAttribute('data-state','running');
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const step = (frames,codes=[]) => page.evaluate(([n,c])=>window.stepIsland(n,c),[frames,codes]);
  await expect.poll(async()=>{ await step(4); return (await read()).streaming.waitingForCollision; },{timeout:20_000}).toBe(false);
  return {read,step,errors};
}

test('F098 the main-world player can drive over the causeway and reverse to the original island', async ({page}) => {
  test.setTimeout(180_000);
  const {read,step,errors} = await open(page,'start=east-drive');
  await page.keyboard.press('KeyE');
  await step(5);
  expect((await read()).interaction.mounted).toBe('east:preview');
  const drive = async (target, key, predicate) => {
    const samples=[];
    for (let i=0;i<48;i++) {
      await step(14,[key]);
      const state=await read();
      const p=state.player.pose.position;
      samples.push(p.x);
      expect(Math.abs(p.z+142)).toBeLessThan(9);
      expect(p.y).toBeGreaterThan(-.2);
      expect(state.streaming.resident).toBeLessThanOrEqual(64);
      if (predicate(p.x,target)) return samples;
    }
    throw new Error(`Did not drive to ${target}: ${samples}`);
  };
  await drive(566,'KeyW',(x,target)=>x>=target);
  await drive(398,'KeyS',(x,target)=>x<=target);
  await expect(page.getByRole('button',{name:'Open island map (M)'})).toBeVisible();
  expect(errors).toEqual([]);
});

test('F098 old saves and an east-island checkpoint both resume in the same main world', async ({page}) => {
  const checkpoint = {version:1,place:{x:6,z:7,worldRevision:6},balance:27,completedDeliveries:[],vehicleDeliveries:0,garage:null};
  await page.addInitScript(save=>{
    if (!sessionStorage.getItem('expansion-seeded')) {
      localStorage.setItem('openvice.progress.inspection',JSON.stringify(save));
      sessionStorage.setItem('expansion-seeded','1');
    }
  },checkpoint);
  const {read,step,errors}=await open(page,'save=1&missions=1');
  expect((await read()).player.pose.position).toMatchObject({x:6,z:7});
  await page.evaluate(()=>{
    const key='openvice.progress.inspection';
    const old=JSON.parse(localStorage.getItem(key));
    localStorage.setItem(key,JSON.stringify({...old,place:{x:615,z:-139,worldRevision:6}}));
  });
  await page.reload();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:25_000});
  await step(6);
  expect((await read()).player.pose.position).toMatchObject({x:615,z:-139});
  await page.keyboard.press('KeyM');
  const dialog=page.getByRole('dialog',{name:'Island map'});
  await expect(dialog).toBeVisible();
  const marker=await dialog.locator('.game-minimap__player').evaluate(el=>parseFloat(el.style.translate));
  expect(marker).toBeGreaterThan(50);
  expect(errors).toEqual([]);
});

test('F099 rural traffic streams in on the second island within the existing cap', async ({page}) => {
  const {read,step,errors}=await open(page,'start=east-rural&routines=1');
  await expect.poll(async()=>{
    await step(8);
    return (await read()).traffic.live.some(actor=>actor.lane.startsWith('rural-') && actor.pose.position.x>560);
  },{timeout:20_000}).toBe(true);
  const state=await read();
  expect(state.traffic.live.length).toBeLessThanOrEqual(6);
  expect(state.streaming.resident).toBeLessThanOrEqual(64);
  expect(errors).toEqual([]);
});
