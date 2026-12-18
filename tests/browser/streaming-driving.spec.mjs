import { test, expect } from '@playwright/test';

for (const fixedZoom of [false, true]) {
  test(`wide desktop driving keeps collision live with ${fixedZoom ? 'locked 160% zoom' : 'automatic zoom'}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1920, height: 720 });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let time = 0, id = 0;
      const pending = new Map();
      window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.driveFrames = async count => {
        const samples = [];
        for (let frame = 0; frame < count; frame++) {
          // A slow frame allows up to eight 60 Hz simulation steps.
          time += 8000 / 60;
          const batch = [...pending.values()];
          pending.clear();
          for (const cb of batch) cb(time);
          const s = JSON.parse(document.querySelector('#scene-diagnostics').textContent);
          const car = s.driving.find(car => car.id === s.interaction.mounted);
          samples.push({ steps: s.physics.steps, zoom: s.camera.zoomPercent, peak: s.streaming.peakResident,
            tile: s.world.playerTile.id, waiting: s.streaming.waitingForCollision,
            speed: car ? Math.hypot(car.vx, car.vz) : 0 });
          // Frames use a synthetic clock, but worker replies are real browser
          // tasks. Give pending deliveries the event-loop turn a real frame has.
          if (s.streaming.pendingLoads || s.streaming.preparation.busy)
            await new Promise(resolve => setTimeout(resolve, 0));
        }
        return samples;
      };
    });
    await page.goto('/?inspect=1&camera=calibrated&routines=1&time=day&police=1&backend=webgl2&quality=low&start=parking');
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 25000 });
    if (await status.getAttribute('data-state') === 'failed')
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))), 'No WebGL 2.');
    await expect(status).toHaveAttribute('data-state', 'running');
    const advance = count => page.evaluate(count => window.driveFrames(count), count);
    await advance(8);
    if (fixedZoom) {
      await page.keyboard.press('F3');
      const toggle = page.getByLabel('Game diagnostics').getByLabel('Camera zoom controls');
      await expect(toggle).toBeVisible();
      await toggle.evaluate(input => input.click());
      await expect(toggle).toBeChecked();
      await page.keyboard.press('F3');
      const zoom = page.getByRole('group', {name:'Camera zoom'});
      await zoom.getByRole('button', {name:'Zoom in'}).evaluate(button => {
        for (let i = 0; i < 12; i++) button.click();
      });
      await expect(zoom.getByLabel('Zoom level')).toHaveText('160%');
    }
    await page.keyboard.press('KeyE');
    await advance(18);
    const mounted = await page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent).interaction.mounted);
    expect(mounted).toBe('parked:6');
    const samples = [];
    await page.keyboard.down('KeyW');
    try {
      for (let i = 0; i < 13; i++) samples.push(...await advance(12));
    } finally { await page.keyboard.up('KeyW'); }
    await expect(status).toHaveAttribute('data-state', 'running');
    expect(Math.max(...samples.map(s => s.speed))).toBeGreaterThan(13);
    expect(new Set(samples.map(s => s.tile)).size).toBeGreaterThanOrEqual(3);
    expect(Math.max(...samples.map(s => s.peak))).toBeLessThanOrEqual(16);
    if (fixedZoom) expect(samples.every(s => s.zoom === 160)).toBe(true);
    else expect(Math.min(...samples.map(s => s.zoom))).toBeLessThan(110);
    // A real stall leaves the step counter unchanged even though frames and
    // motor audio continue. Brief backpressure must clear when the load lands.
    for (let i = 16; i < samples.length; i++)
      expect(samples[i].steps, `simulation stalled at frame ${i} in ${samples[i].tile}`).toBeGreaterThan(samples[i-16].steps);
    const preparation = await page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent).streaming.preparation);
    expect(preparation.workerBuilds).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}
