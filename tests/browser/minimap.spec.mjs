import { test, expect } from '@playwright/test';

test('Local minimap follows and orbits with the player while the island dialog remains north-up', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 580 });
  await page.addInitScript(() => {
    let next = 0;
    const pending = new Map();
    window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
    window.cancelAnimationFrame = id => pending.delete(id);
    window.advanceMainFrame = time => {
      const callbacks = [...pending.values()];
      pending.clear();
      for (const callback of callbacks) callback(time);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&time=dusk&quality=low&missions=1&workshop=1');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  const map = page.locator('.game-minimap');
  await expect(map).toHaveAttribute('aria-label', /north-up island minimap/i);
  await expect(map).toBeVisible();
  await expect(map.getByText('▲ N')).toBeVisible();
  const mapBox = await map.boundingBox();
  const viewBox = await page.locator('#world-view').boundingBox();
  expect(mapBox.x - viewBox.x).toBeLessThan(12);
  const footer = page.getByRole('meter',{name:'Health'});
  await expect(footer).toHaveAttribute('aria-valuenow','100');
  const footerBox = await footer.boundingBox();
  expect(Math.abs(footerBox.y - mapBox.y - mapBox.height)).toBeLessThan(2);
  expect(Math.abs(footerBox.x - mapBox.x)).toBeLessThan(2);
  expect(footerBox.width).toBeCloseTo(mapBox.width);
  const hudBox = await page.locator('.game-minimap-shell').boundingBox();
  expect(viewBox.y + viewBox.height - hudBox.y - hudBox.height).toBeLessThan(12);
  const trigger = await page.getByRole('button',{name:'Open island map (M)'}).boundingBox();
  expect(trigger.y+trigger.height).toBeLessThanOrEqual(footerBox.y+1);
  const image = map.locator('img');
  const src = await image.getAttribute('src');
  expect(decodeURIComponent(src)).toMatch(/>W<\/text>/);
  await expect(image).toHaveJSProperty('complete', true);
  expect(await image.evaluate(i => i.naturalWidth / i.naturalHeight)).toBeCloseTo(1898 / 825);
  const imageBox = await image.boundingBox();
  expect(imageBox.width / mapBox.width).toBeGreaterThan(7);
  const localMarker = await map.locator('.game-minimap__player').evaluate(el => {
    const rect = el.getBoundingClientRect(), mapRect = el.parentElement.getBoundingClientRect();
    return [rect.x - mapRect.x - mapRect.width / 2, rect.y - mapRect.y - mapRect.height / 2];
  });
  expect(Math.hypot(...localMarker)).toBeLessThan(.1);
  const states = await page.evaluate(() => {
    const read = () => {
      const { player, camera } = JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      const marker = document.querySelector('.game-map-dialog .game-minimap__player').style;
      const [x, z] = marker.translate.split(' ').map(parseFloat);
      return { position: player.renderedPose.position, yaw: camera.yaw, x, z };
    };
    window.advanceMainFrame(0);
    const start = read();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    for (let frame = 1; frame <= 20; frame++) window.advanceMainFrame(frame * 1000 / 15);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    const moved = read();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowRight', bubbles: true }));
    for (let frame = 21; frame <= 32; frame++) window.advanceMainFrame(frame * 1000 / 15);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'ArrowRight', bubbles: true }));
    const orbited = read();
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true }));
    for (let frame = 33; frame <= 44; frame++) window.advanceMainFrame(frame * 1000 / 15);
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true }));
    return [start, moved, orbited, read()];
  });
  for (const { position, x, z } of states) {
    expect(x).toBeCloseTo((position.x + 468) / 1898 * 100);
    expect(z).toBeCloseTo((position.z + 590) / 825 * 100);
  }
  expect(states[1].position.z).toBeLessThan(states[0].position.z - 1);
  expect(states[1].z).toBeLessThan(states[0].z);
  expect(states[1].x).toBeCloseTo(states[0].x);
  expect(states[2].yaw).toBeGreaterThan(.6);
  expect(states[2].x).toBeCloseTo(states[1].x);
  expect(states[3].position.x).toBeLessThan(states[2].position.x - 1);
  expect(Number(await map.getAttribute('data-yaw'))).toBeCloseTo(states[3].yaw);
  await expect(map.locator('.game-minimap__phase')).toHaveAttribute('data-phase', 'dusk');
  await expect(map.locator('.game-minimap__phase')).toHaveAttribute('title', 'Sunset');
  await page.keyboard.press('KeyM');
  const dialog = page.getByRole('dialog', { name: 'Island map' });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img')).toHaveCSS('rotate', 'none');
  await page.keyboard.press('Escape');
  await page.locator('#stop-scene').click();
  await expect(map).toHaveCount(0);
  await expect(status).toHaveAttribute('data-state', 'stopped');
  await page.locator('#start-scene').click();
  await expect(status).toHaveAttribute('data-state', 'running');
  await expect(map).toHaveCount(1);
  await expect(image).toHaveAttribute('src', src);
  expect(await page.locator('.game-map-dialog .game-minimap__player').evaluate(el => parseFloat(el.style.translate.split(' ')[1]))).toBeCloseTo(states[0].z);
});
