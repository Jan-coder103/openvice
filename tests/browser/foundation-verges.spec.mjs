import { expect, test } from '@playwright/test';

test('F094 foundation borders batch into existing world draws on both islands', async ({page}) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({width:900,height:640});
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const open = async (start, original = false) => {
    await page.goto(`/?inspect=1&start=${start}&backend=webgl2&time=day&quality=high&shadows=original${original?'&foundations=original':''}`);
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, {timeout:30000});
    if (await status.getAttribute('data-state') === 'failed')
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No WebGL 2.');
    await expect(status).toHaveAttribute('data-state','running');
    await expect.poll(async () => {
      const s = await read();
      return s.frames > 12 && s.streaming.pendingLoads === 0;
    }, {timeout:25000}).toBe(true);
    await page.waitForTimeout(1000);
    return read();
  };
  for (const start of ['south-central-9','east-rural-house-1']) {
    const before = await open(start, true), after = await open(start);
    expect(after.player.groundSurface).toBe(before.player.groundSurface);
    expect(after.physics.bodies).toBe(before.physics.bodies);
    expect(after.drawCalls).toBe(before.drawCalls);
    expect(after.triangles).toBeGreaterThan(before.triangles);
    expect(after.triangles - before.triangles).toBeLessThan(2600);
  }
  expect(errors).toEqual([]);
});
