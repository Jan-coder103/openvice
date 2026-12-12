import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('F056 groups real waterfront scenery without moving visible surfaces or collision', async ({ browser }, testInfo) => {
  test.setTimeout(120_000);
  const results = [];
  for (const original of process.env.OPENVICE_REVERSE_AB === '1' ? [false, true] : [true, false]) {
    const page = await browser.newPage({ viewport: { width: 900, height: 640 } });
    try {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.addInitScript(() => {
        let id = 0, time = 0;
        const pending = new Map();
        const nativeRaf = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
        window.cancelAnimationFrame = key => pending.delete(key);
        window.advanceScenery = (frames, code) => {
          const key = type => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
          if (code) key('keydown');
          for (let i = 0; i < frames; i++) {
            time += 1000 / 15;
            const callbacks = [...pending.values()];
            pending.clear();
            for (const callback of callbacks) callback(time);
          }
          if (code) key('keyup');
          return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
        };
        // Fixed game timestamps give identical input/physics. The outer
        // native RAF timestamps describe this browser's actual cadence.
        window.replayScenery = async () => {
          const wall = [], poses = [];
          for (const code of ['KeyD', 'KeyA']) {
            for (let frame = 0; frame < 22; frame++) {
              const time = await new Promise(nativeRaf);
              wall.push(time);
              const snapshot = window.advanceScenery(1, code);
              if (frame === 21) poses.push(snapshot);
            }
          }
          return { poses, intervals: wall.slice(1).map((time, i) => time - wall[i]) };
        };
      });
      const base = testInfo.project.use.baseURL;
      await page.goto(base + '/?inspect=1&start=quay&backend=webgl2&quality=high' + (original ? '&scenery-batches=original' : ''));
      const status = page.locator('#scene-status');
      await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20_000 });
      if (await status.getAttribute('data-state') === 'failed') {
        test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
          'No usable WebGL 2 context on this host.');
      }
      await expect(status).toHaveAttribute('data-state', 'running');
      const step = (count, code) => page.evaluate(([n, key]) => window.advanceScenery(n, key), [count, code]);
      await expect.poll(async () => {
        const s = await step(1);
        return s.scenery.placed.filter(id => id.startsWith('dock:boardwalk-')).length === 4
          && s.streaming.pendingLoads === 0 && !s.streaming.waitingForCollision
          && ![...Object.values(s.vegetation.models), ...Object.values(s.scenery.models)].includes('loading');
      }, { timeout: 25_000 }).toBe(true);
      await page.evaluate(() => { document.querySelector('#developer-menu').open = false; });
      const canvas = page.getByLabel('Main world view');
      const start = await step(10);
      const png = await canvas.screenshot();
      await testInfo.attach(original ? 'original-harbor' : 'batched-harbor', { body: png, contentType: 'image/png' });
      const pixels = png.toString('base64');
      await page.keyboard.press('F3');
      await page.getByRole('button', { name: 'Record performance (30 s)' }).click();
      await page.keyboard.press('F3');
      const standing = await step(1);
      const { poses, intervals } = await page.evaluate(() => window.replayScenery());
      const checkpoints = [standing, ...poses];
      await page.keyboard.press('F3');
      await page.getByRole('button', { name: 'Stop performance recording' }).click();
      const pending = page.waitForEvent('download');
      await page.getByRole('button', { name: 'Export performance trace' }).click();
      const report = JSON.parse(await readFile(await (await pending).path(), 'utf8'));
      await page.keyboard.press('F3');
      await page.evaluate(() => { document.querySelector('#developer-menu').open = true; });
      await page.locator('#stop-scene').click();
      await expect(status).toHaveAttribute('data-state', 'stopped');
      await expect.poll(() => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent).gpuBytes)).toBe(0);
      expect(errors).toEqual([]);
      const render = report.frames.map(f => f.passDrawCalls).filter(f => f?.main && f?.shadow);
      expect(render.length).toBeGreaterThan(10);
      results.push({ original, start, pixels, checkpoints, render, intervals });
    } finally { await page.close(); }
  }
  const before = results.find(result => result.original), after = results.find(result => !result.original);
  expect(after.start.camera).toEqual(before.start.camera);
  expect(after.start.scenery.placed).toEqual(before.start.scenery.placed);
  expect(after.start.physics.colliders).toBe(before.start.physics.colliders);
  expect(after.checkpoints.map(s => s.player.pose)).toEqual(before.checkpoints.map(s => s.player.pose));
  expect(after.checkpoints.map(s => s.physics.colliders)).toEqual(before.checkpoints.map(s => s.physics.colliders));
  expect(after.checkpoints[1].player.pose.position.x - after.checkpoints[0].player.pose.position.x).toBeGreaterThan(3);
  console.log('Matched harbor triangles (baseline → batched):', [before, after].map(({ checkpoints }) => checkpoints.map(s => s.triangles)));
  const mean = (frames, key) => frames.reduce((sum, f) => sum + f[key], 0) / frames.length;
  const passes = Object.fromEntries(['main','shadow'].map(key => [key, [mean(before.render, key), mean(after.render, key)]]));
  await testInfo.attach('pass-draw-counts-before-after', { body: JSON.stringify(passes), contentType: 'application/json' });
  console.log('Matched harbor draws (baseline → batched):', passes);
  const cadence = [before, after].map(({ intervals }) => ({
    sampled: intervals.length,
    over33_3ms: intervals.filter(ms => ms > 1000 / 30).length,
  }));
  await testInfo.attach('software-browser-cadence-not-target-FPS', { body: JSON.stringify(cadence), contentType: 'application/json' });
  console.log('Software browser cadence (baseline → batched; not target hardware):', cadence);
  expect(passes.main[1]).toBeLessThan(passes.main[0]);
  expect(passes.shadow[1]).toBeLessThan(passes.shadow[0]);
  const page = await browser.newPage();
  try {
    const changed = await page.evaluate(async frames => {
      const data = await Promise.all(frames.map(async pixels => {
        const img = new Image();
        img.src = 'data:image/png;base64,' + pixels;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        return ctx.getImageData(0, 0, img.width, img.height).data;
      }));
      let count = 0, max = 0;
      for (let i = 0; i < data[0].length; i += 4) {
        const delta = Math.max(...[0, 1, 2].map(c => Math.abs(data[0][i + c] - data[1][i + c])));
        if (delta > 4) count++;
        max = Math.max(max, delta);
      }
      return { count, max, total: data[0].length / 4 };
    }, [before.pixels, after.pixels]);
    console.log('Matched harbor pixels differing by more than four levels:', changed);
    // Per-instance matrix multiplication can shift subpixel texture samples.
    expect(changed.count / changed.total).toBeLessThan(0.001);
    expect(changed.max).toBeLessThan(48);
  } finally { await page.close(); }
});
