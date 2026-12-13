import { test, expect } from '@playwright/test';

async function running(page, path) {
  await page.goto(path);
  const scene = page.locator('#scene-status');
  await expect(scene).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await scene.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No usable WebGL 2.');
  }
  await expect(scene).toHaveAttribute('data-state', 'running');
  return scene;
}

test('F3 camera controls change real projection and restore the standard view', async ({page}) => {
  await page.setViewportSize({width:900,height:600});
  const status = await running(page, '/?inspect=1&start=parking&backend=webgl2&quality=low');
  const panel = page.getByLabel('Game diagnostics');
  const hud = page.getByRole('group', {name:'Camera zoom'});
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const zoom = async () => (await read()).camera.zoomPercent;
  await expect.poll(zoom).toBe(100);
  await expect(hud).toBeHidden();
  await page.keyboard.press('F3');
  await panel.getByLabel('Camera zoom controls').check();
  await expect(hud).toBeHidden();
  await panel.getByRole('button',{name:'Close diagnostics'}).click();
  await hud.getByRole('button',{name:'Zoom in'}).click();
  await expect.poll(zoom).toBe(105);
  await expect(hud.getByLabel('Zoom level')).toHaveText('105%');
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await read()).interaction.mounted).toBe('parked:6');
  await hud.getByRole('button',{name:'Zoom out'}).click();
  await hud.getByRole('button',{name:'Zoom out'}).click();
  await expect.poll(zoom).toBe(95);
  for (let i=0;i<5;i++) await hud.getByRole('button',{name:'Zoom out'}).click();
  await expect(status).toHaveAttribute('data-state', 'running');
  expect((await read()).streaming.peakResident).toBeLessThanOrEqual(64);
  await page.keyboard.press('F3');
  await panel.getByLabel('Camera zoom controls').uncheck();
  await page.keyboard.press('F3');
  await expect.poll(zoom).toBe(100);
  await expect(hud).toBeHidden();
});

test('Phone can open and close F3 and change zoom without a keyboard', async ({browser}) => {
  const context = await browser.newContext({hasTouch:true,viewport:{width:393,height:740}});
  const page = await context.newPage();
  try {
    await running(page, '/?debug=1&backend=webgl2&quality=low');
    const launcher = page.getByRole('button',{name:'Diagnostics (F3)'});
    const panel = page.getByLabel('Game diagnostics');
    await launcher.tap();
    await panel.getByLabel('Camera zoom controls').tap();
    await panel.getByRole('button',{name:'Close diagnostics'}).tap();
    const hud = page.getByRole('group',{name:'Camera zoom'});
    await hud.getByRole('button',{name:'Zoom in'}).tap();
    await expect(hud.getByLabel('Zoom level')).toHaveText('105%');
    const box = await hud.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(393);
    expect(box.y + box.height).toBeLessThan(280);
  } finally { await context.close(); }
});

test('Calibrated desktop camera zooms on hold and adapts to actual driving', async ({page}) => {
  await page.setViewportSize({width:900,height:600});
  await running(page, '/?inspect=1&camera=calibrated&start=parking&backend=webgl2&quality=low');
  await page.locator('#developer-menu').evaluate(menu=>{menu.open=false;});
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const zoom = async () => (await read()).camera.zoomPercent;
  await expect.poll(zoom).toBe(150);
  await page.keyboard.down('KeyZ');
  await expect.poll(zoom).toBe(275);
  await page.keyboard.up('KeyZ');
  await expect.poll(zoom).toBe(150);
  await page.keyboard.press('KeyE');
  await expect.poll(async () => (await read()).interaction.mounted).toBe('parked:6');
  await expect.poll(zoom).toBe(140);
  await page.keyboard.down('KeyW');
  try { await expect.poll(zoom, {timeout:14000}).toBeLessThan(137); }
  finally { await page.keyboard.up('KeyW'); }
});
