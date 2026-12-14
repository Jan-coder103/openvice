import { expect,test } from '@playwright/test';

async function openFishingPier(page, touch=false) {
  await page.setViewportSize(touch ? {width:880,height:430} : {width:1320,height:840});
  const errors=[];page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepFishing=(frames,code)=>{
      if(code)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let f=0;f<frames;f++){
        time+=95;
        const batch=[...pending.values()];pending.clear();
        for(const cb of batch)cb(time);
      }
      if(code)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
  });
  const tick=(n,code)=>page.evaluate(([n,code])=>window.stepFishing(n,code),[n,code]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  const ready=async()=>{
    const status=page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
    if(await status.getAttribute('data-state')==='failed')
      test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
    await expect(status).toHaveAttribute('data-state','running');
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    await expect.poll(async()=>{await tick(3);return (await read()).physics.steps;}).toBeGreaterThan(8);
  };
  await page.goto('/?inspect=1&start=fishing&save=1&backend=webgl2&quality=balanced&time=day');
  await ready();
  return { tick, read, ready, errors };
}

test('F088 casts, catches once, cancels and restores catch count on the real pier',async({page})=>{
  test.setTimeout(110000);
  const { tick, read, ready, errors } = await openFishingPier(page);
  await expect(page.locator('#vehicle-hint')).toContainText('Cast line');
  await tick(1,'KeyE');
  expect((await read()).playerFishing.stage).toBe('cast');
  await tick(13);
  expect((await read()).playerFishing.stage).toBe('waiting');
  for(let i=0;i<24 && (await read()).playerFishing.stage!=='bite';i++) await tick(2);
  await expect(page.locator('#vehicle-hint')).toContainText('Reel in!');
  if(process.env.OPENVICE_FISHING_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_FISHING_SCREENSHOTS+'/Angeln-Biss.png'});
  await tick(1,'KeyE');
  expect((await read()).playerFishing).toEqual({stage:'caught',caught:1});
  await tick(9);
  if(process.env.OPENVICE_FISHING_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_FISHING_SCREENSHOTS+'/Angeln-Fang.png'});
  await tick(20);
  await tick(1,'KeyE');
  await tick(6,'KeyS');
  expect((await read()).playerFishing).toEqual({stage:null,caught:1});
  await page.reload();await ready();
  expect((await read()).playerFishing).toEqual({stage:null,caught:1});
  expect(errors).toEqual([]);
});

test.describe('touch fishing', () => {
  test.use({hasTouch:true});
  test('F088 touch casts, responds to a bite and records one catch',async({page})=>{
    const { tick, read, ready, errors } = await openFishingPier(page,true);
    await page.getByRole('button',{name:'Cast line',exact:true}).tap();
    await tick(1);
    expect((await read()).playerFishing.stage).toBe('cast');
    await tick(13);
    for(let i=0;i<24 && (await read()).playerFishing.stage!=='bite';i++) await tick(2);
    await page.getByRole('button',{name:'Reel in',exact:true}).tap();
    await tick(1);
    expect((await read()).playerFishing).toEqual({stage:'caught',caught:1});
    await page.reload();await ready();
    expect((await read()).playerFishing).toEqual({stage:null,caught:1});
    expect(errors).toEqual([]);
  });
});
