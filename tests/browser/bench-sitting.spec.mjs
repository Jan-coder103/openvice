import { test, expect } from '@playwright/test';

// Bench sitting at the civic fountain bench inspection start: the player
// spawns in front of the bench, inside the sit prompt range.
async function open(page) {
  await page.setViewportSize({ width: 950, height: 650 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    let time = 0, id = 0;
    const queue = new Map();
    window.requestAnimationFrame = cb => { queue.set(++id, cb); return id; };
    window.cancelAnimationFrame = key => queue.delete(key);
    window.stepBench = (frames, codes = []) => {
      for (const code of codes)
        window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
      for (let f = 0; f < frames; f++) {
        time += 95;
        const batch = [...queue.values()]; queue.clear();
        for (const cb of batch) cb(time);
      }
      for (const code of codes)
        window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
      return JSON.parse(document.querySelector('#scene-diagnostics').textContent);
    };
  });
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced&start=bench&time=day');
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 35000 });
  if (await status.getAttribute('data-state') === 'failed')
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'WebGL 2 unavailable');
  await expect(status).toHaveAttribute('data-state', 'running');
  const step = (n = 1, codes = []) => page.evaluate(([n, c]) => window.stepBench(n, c), [n, codes]);
  await expect.poll(async () => (await step(4)).streaming.waitingForCollision,
    { timeout: 30000 }).toBe(false);
  return { step, errors };
}

test('bench prompt, E sits with the sitting pose, movement stands', async ({ page }) => {
  test.setTimeout(155_000);
  const { step, errors } = await open(page);
  let s = await step(6);
  expect(s.interaction.bench.nearby).toBe('civic:fountain-bench-0');
  expect(s.interaction.bench.seated).toBeNull();
  await expect(page.locator('#vehicle-hint')).toHaveText('E · Sit on bench');
  const standing = s.player.pose.position;

  // E sits: transition settles into the seated phase on the bench.
  s = await step(2, ['KeyE']);
  for (let i = 0; i < 30 && s.interaction.bench.phase !== 'seated'; i++) s = await step(2);
  expect(s.interaction.bench.phase).toBe('seated');
  expect(s.interaction.bench.seated).toBe('civic:fountain-bench-0');
  expect(s.player.locomotion).toBe('seated');
  expect(s.playerArt.benchPose).toBe(1);
  expect(s.playerArt.visible).toBe(true);
  // The seated pose is on the bench, behind and below the approach spot.
  const seated = s.player.pose.position;
  expect(Math.hypot(seated.x - standing.x, seated.z - standing.z)).toBeGreaterThan(.5);
  expect(seated.y).toBeLessThan(standing.y);
  await expect(page.locator('#vehicle-hint')).toHaveText('E · Stand up · WASD · Stand up');

  // Fresh movement stands and walks on; no soft-lock.
  s = await step(4);
  s = await step(3, ['KeyW']);
  for (let i = 0; i < 30 && s.interaction.bench.phase !== 'idle'; i++) s = await step(2, ['KeyW']);
  expect(s.interaction.bench.phase).toBe('idle');
  expect(s.interaction.bench.seated).toBeNull();
  expect(s.player.locomotion).toBe('walking');
  expect(s.playerArt.benchPose).toBe(0);
  const walked = s.player.pose.position;
  expect(Math.hypot(walked.x - seated.x, walked.z - seated.z)).toBeGreaterThan(.5);

  // Sit again from the new spot if still in range, then E stands.
  s = await step(4);
  if (s.interaction.bench.nearby) {
    s = await step(2, ['KeyE']);
    for (let i = 0; i < 30 && s.interaction.bench.phase !== 'seated'; i++) s = await step(2);
    expect(s.interaction.bench.phase).toBe('seated');
    s = await step(2, ['KeyE']);
    for (let i = 0; i < 30 && s.interaction.bench.phase !== 'idle'; i++) s = await step(2);
    expect(s.interaction.bench.phase).toBe('idle');
    expect(s.player.locomotion).toBe('walking');
  }
  expect(errors).toEqual([]);
});

test.describe('touch bench sitting', () => {
  test.use({ viewport: { width: 844, height: 390 }, hasTouch: true, deviceScaleFactor: 1 });
  test.skip(({ browserName }) => browserName !== 'chromium',
    'Native phone viewport and touch injection use Chromium.');

  test('touch button sits and stands', async ({ page }) => {
    test.setTimeout(155_000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      let time = 0, id = 0;
      const pending = new Map();
      window.requestAnimationFrame = cb => { pending.set(++id, cb); return id; };
      window.cancelAnimationFrame = key => pending.delete(key);
      window.stepBenchTouch = (count, ms = 125) => {
        for (let f = 0; f < count; f++) {
          time += ms;
          const batch = [...pending.values()]; pending.clear();
          for (const cb of batch) cb(time);
        }
      };
    });
    const emulation = await page.context().newCDPSession(page);
    const viewport = page.viewportSize();
    await emulation.send('Emulation.setDeviceMetricsOverride',
      { ...viewport, deviceScaleFactor: 1, mobile: true });
    await emulation.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const advance = (n = 1, ms = 125) => page.evaluate(([n, ms]) => window.stepBenchTouch(n, ms), [n, ms]);
    const read = () => page.locator('#scene-diagnostics')
      .evaluate(out => JSON.parse(out.textContent));
    await page.goto('/?inspect=1&quality=low&backend=webgl2&start=bench&time=day');
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 35000 });
    if (await status.getAttribute('data-state') === 'failed')
      test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
        'WebGL 2 unavailable.');
    await expect(status).toHaveAttribute('data-state', 'running');
    await page.locator('#developer-menu').evaluate(menu => { menu.open = false; });
    await expect.poll(async () => { await advance(4); return (await read()).streaming.waitingForCollision; },
      { timeout: 30000 }).toBe(false);
    await advance(4);
    expect((await read()).interaction.bench.nearby).toBe('civic:fountain-bench-0');
    const controls = page.getByRole('region', { name: 'Touch controls' });
    await controls.getByRole('button', { name: 'Sit on bench' }).tap();
    await advance(6);
    let s = await read();
    for (let i = 0; i < 20 && s.interaction.bench.phase !== 'seated'; i++) {
      await advance(2); s = await read();
    }
    expect(s.interaction.bench.phase).toBe('seated');
    expect(s.playerArt.benchPose).toBe(1);
    await controls.getByRole('button', { name: 'Stand up' }).tap();
    await advance(6);
    s = await read();
    for (let i = 0; i < 20 && s.interaction.bench.phase !== 'idle'; i++) {
      await advance(2); s = await read();
    }
    expect(s.interaction.bench.phase).toBe('idle');
    expect(s.player.locomotion).toBe('walking');
    expect(errors).toEqual([]);
  });
});
