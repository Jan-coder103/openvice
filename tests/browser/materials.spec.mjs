import { test, expect } from '@playwright/test';

test('F040 renders shared finishes without changing the harbor geometry or collision', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 900, height: 640 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && /shader/i.test(message.text())) errors.push(message.text()); });
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const status = page.locator('#scene-status');
  const results = [];
  const captures = [];
  for (const original of [true, false]) {
    // Pinned to the unshadowed reference: this spec compares exact draw/triangle counts between runs.
    await page.goto('/?inspect=1&start=quay&backend=webgl2&quality=high&shadows=original' + (original ? '&materials=original' : ''));
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No usable WebGL 2 context on this host.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
    await expect.poll(async () => {
      const s = await read();
      return s.scenery.placed.includes('dock:pier-head') && s.scenery.placed.includes('harbor-east-7')
        && s.streaming.pendingLoads === 0 && !s.streaming.waitingForCollision && s.physics.steps > 20;
    }, { timeout: 12_000 }).toBe(true);
    let s = await read();
    // Finish map plus the two default packed ground maps (base level bytes).
    expect(s.materialTextureBytes).toBe(original ? 0 : 65536 + 1310720);
    expect(s.finishedModels.includes('boardwalk-deck-run-c1f678')).toBe(!original);
    expect(s.finishedModels.includes('pier-head-platform-63662b')).toBe(!original);
    expect(s.finishedModels.includes('one-storey-shop-row-83c958')).toBe(!original);
    await page.locator('#developer-menu summary').click();
    const capture = await page.locator('#world-view').screenshot();
    captures.push(capture.toString('base64'));
    await testInfo.attach(original ? 'original-harbor' : 'material-harbor', { body: capture, contentType: 'image/png' });
    s = await read();
    results.push(s);
    await page.locator('#developer-menu summary').click();
    await page.locator('#stop-scene').click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    const stopped = await read();
    expect(stopped.materialTextureBytes).toBe(0);
    expect(stopped.finishedModels).toEqual([]);
    expect(stopped.gpuBytes).toBe(0);
  }
  const [before, after] = results;
  expect(after.camera).toEqual(before.camera);
  expect(after.lighting).toEqual(before.lighting);
  expect(after.scenery.placed).toEqual(before.scenery.placed);
  expect(after.drawCalls).toBe(before.drawCalls);
  expect(after.triangles).toBe(before.triangles);
  expect(after.physics.colliders).toBe(before.physics.colliders);
  const difference = await page.evaluate(async images => {
    const data = await Promise.all(images.map(async bytes => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + bytes;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    }));
    let changed = 0;
    for (let i = 0; i < data[0].length; i += 4) if (Math.abs(data[0][i] - data[1][i]) > 4) changed++;
    return changed;
  }, captures);
  expect(difference).toBeGreaterThan(3000);
  expect(errors).toEqual([]);
});
