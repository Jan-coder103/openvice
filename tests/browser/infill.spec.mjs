import { test, expect } from '@playwright/test';

// F067 infill smoke: the richer island starts, streams, renders and tears down
// at the new frontages. Pinned to the unshadowed reference because SwiftShader
// cannot sustain the shadow pass on this host (see PROBLEMS.md).
for (const start of ['ocean-back-1', 'north-west-1']) {
  test(`F067 renders the ${start} frontage with clean streaming and teardown`, async ({ page }, testInfo) => {
    // Software WebGL 2 on the container is slow around the harbor tiles;
    // a longer local timeout keeps the predicate honest without weakening it.
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 900, height: 640 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error' && /shader/i.test(message.text())) errors.push(message.text()); });
    const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
    const status = page.locator('#scene-status');
    await page.goto(`/?inspect=1&start=${start}&backend=webgl2&quality=high&shadows=original`);
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'No usable WebGL 2 context on this host.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
    await expect.poll(async () => {
      const s = await read();
      return s.streaming.pendingLoads === 0 && !s.streaming.waitingForCollision && s.physics.steps > 20;
    }, { timeout: 45_000 }).toBe(true);
    const s = await read();
    expect(s.backend).toBe('webgl2');
    expect(s.triangles).toBeGreaterThan(3000);
    expect(s.drawCalls).toBeGreaterThan(10);
    expect(Object.keys(s.vegetation.instances).length).toBeGreaterThan(0);
    await page.locator('#developer-menu summary').click();
    const capture = await page.locator('#world-view').screenshot();
    await testInfo.attach(`${start}-frontage`, { body: capture, contentType: 'image/png' });
    await page.locator('#developer-menu summary').click();
    await page.locator('#stop-scene').click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    const stopped = await read();
    expect(stopped.gpuBytes).toBe(0);
    expect(stopped.vegetation.batches).toBe(0);
    expect(errors).toEqual([]);
  });
}
