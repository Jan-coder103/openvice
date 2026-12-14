import { expect,test } from '@playwright/test';

for (const event of ['dodge','phone']) {
  test('F081 renders the ' + event + ' reaction in the actual street',async ({page})=>{
    await page.setViewportSize({width:980,height:660});
    await page.addInitScript(()=>{
      let id=0,time=0;
      const queue=new Map();
      window.requestAnimationFrame=cb=>{queue.set(++id,cb);return id;};
      window.cancelAnimationFrame=key=>queue.delete(key);
      window.streetFrames=count=>{
        for(let i=0;i<count;i++){
          time+=50;
          const ready=[...queue.values()];
          queue.clear();
          for(const cb of ready)cb(time);
        }
      };
    });
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('/?inspect=1&start=pedestrian-reactions&quality=balanced&backend=webgl2&camera=calibrated&street-reaction='+event);
    const status=page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
    if (await status.getAttribute('data-state')==='failed') {
      test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No usable WebGL 2 context on this host.');
    }
    await expect(status).toHaveAttribute('data-state','running');
    await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
    // Warm the already-registered rig before advancing to the incident.
    const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
    const tick=n=>page.evaluate(n=>window.streetFrames(n),n);
    await expect.poll(async()=>{await tick(1);return (await read()).residents.art.rigs;},{timeout:12000}).toBe(1);
    await page.keyboard.down('z');
    const active=state=>state.residents.live[0]?.[event==='phone'?'phone':'scolding'];
    await expect.poll(async()=>{await tick(2);return active(await read());},{timeout:14000}).toBe(true);
    await tick(6);
    expect(active(await read())).toBe(true);
    if(process.env.OPENVICE_STREET_SCREENSHOTS)
      await page.screenshot({path:process.env.OPENVICE_STREET_SCREENSHOTS+'/'+event+'.png'});
    await page.keyboard.up('z');
    await tick(90);
    expect(active(await read())).toBe(false);
    expect(errors).toEqual([]);
  });
}
