import { expect,test } from '@playwright/test';

test('F085 visits the real coastal lighthouse, hits its base, and observes its rotating night beam', async({page})=>{
  test.setTimeout(95000);
  await page.setViewportSize({width:1320,height:840});
  const errors=[];
  page.on('pageerror',err=>errors.push(err.message));
  await page.addInitScript(()=>{
    let time=0,id=0;
    const pending=new Map();
    window.requestAnimationFrame=cb=>{pending.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>pending.delete(key);
    window.stepLighthouse=(frames,codes)=>{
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
  const tick=(n,codes=[])=>page.evaluate(([n,codes])=>window.stepLighthouse(n,codes),[n,codes]);
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  async function visit(time) {
    await page.goto('/?inspect=1&start=lighthouse&backend=webgl2&quality=balanced&time='+time);
    const status=page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:25000});
    if(await status.getAttribute('data-state')==='failed')
      test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'WebGL 2 unavailable.');
    await expect(status).toHaveAttribute('data-state','running');
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    for(let i=0;i<6;i++)await tick(1);
  }
  await visit('day');
  const start=await read();
  expect(start.lighthouseBeam.visible).toBe(false);
  await tick(29,['KeyD']);
  const close=await read();
  expect(close.player.pose.position.x).toBeGreaterThan(start.player.pose.position.x+5);
  await tick(45,['KeyD']);
  const stopped=await read();
  expect(stopped.player.pose.position.x,JSON.stringify(stopped.player.pose.position)).toBeLessThan(364.6);
  expect(stopped.player.pose.position.x).toBeGreaterThan(363.7);
  await tick(8,['KeyA']);
  if(process.env.OPENVICE_LIGHTHOUSE_SCREENSHOTS)
    await page.screenshot({path:process.env.OPENVICE_LIGHTHOUSE_SCREENSHOTS+'/Leuchtturm-Tag.png'});
  await visit('night');
  const night=await read();
  expect(night.lighthouseBeam.visible).toBe(true);
  await tick(9);
  const after=await read();
  expect(after.lighthouseBeam.yaw).not.toBe(night.lighthouseBeam.yaw);
  if(process.env.OPENVICE_LIGHTHOUSE_SCREENSHOTS) {
    await page.keyboard.press('F3');
    await page.getByLabel('Camera zoom controls').check();
    await page.keyboard.press('F3');
    await page.getByRole('button',{name:'Zoom out',exact:true}).evaluate(button=>{for(let i=0;i<4;i++)button.click();});
    // Time the still so the working beam sweeps into the frame.
    for(let i=0;i<15 && (await read()).lighthouseBeam.yaw<3.12;i++)await tick(8);
    await page.screenshot({path:process.env.OPENVICE_LIGHTHOUSE_SCREENSHOTS+'/Leuchtturm-Nacht.png'});
  }
  expect(errors).toEqual([]);
});
