import { test, expect } from '@playwright/test';

for (const start of ['beach', 'wind-farm']) {
  test('F130 walking on ' + (start === 'beach' ? 'sand' : 'grass') + ' leaves actual imprints', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 800, height: 600 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let time = 0, id = 0;
      const pending = new Map();
      window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.stepTrackScene = (count, codes) => {
        for (const code of codes) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
        for (let i = 0; i < count; i++) {
          time += 95;
          const batch = [...pending.values()];
          pending.clear();
          for (const callback of batch) callback(time);
        }
        for (const code of codes) window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
        return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      };
    });
    await page.goto('/?inspect=1&camera=calibrated&backend=webgl2&quality=balanced&time=day&start=' + start);
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 50_000 });
    if (await status.getAttribute('data-state') === 'failed') {
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No WebGL 2.');
    }
    await expect(status).toHaveAttribute('data-state', 'running');
    const step = (count, codes = []) => page.evaluate(([n, c]) => window.stepTrackScene(n, c), [count, codes]);
    await expect.poll(async () => !(await step(3)).streaming.waitingForCollision, { timeout: 35_000 }).toBe(true);
    const before = await step(1);
    let after = before;
    for (let i = 0; i < 4; i++) after = await step(4, ['KeyD']);
    const distance = Math.hypot(after.player.pose.position.x - before.player.pose.position.x,
      after.player.pose.position.z - before.player.pose.position.z);
    expect(distance).toBeGreaterThan(3);
    expect(after.groundTrackCounts.feetSpawned - before.groundTrackCounts.feetSpawned).toBeGreaterThanOrEqual(3);
    expect(after.groundTrackCounts.tyresSpawned).toBe(before.groundTrackCounts.tyresSpawned);
    expect(errors).toEqual([]);
  });
}
