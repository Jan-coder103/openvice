import { selectGraphicsQuality } from './quality-settings.mjs';
import { test, expect } from '@playwright/test';

const route = '/?inspect=1&start=quay&backend=webgl2&quality=high';
const read = page => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
const status = page => page.locator('#scene-status');
const monitorErrors = page => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && !/404|Failed to load resource/.test(message.text())) errors.push(message.text());
    if (message.type() === 'warning' && /THREE\.|GL_INVALID|feedback loop/i.test(message.text())) errors.push(message.text());
  });
  return errors;
};

async function load(page, suffix) {
  await page.goto(route + suffix);
  await expect(status(page)).toHaveAttribute('data-state', /^(running|failed)$/, { timeout: 20_000 });
  if (await status(page).getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(status(page)).toHaveAttribute('data-state', 'running');
}

async function settle(page, advance = async () => {}) {
  await expect.poll(async () => {
    await advance();
    const s = await read(page);
    return s.physics.steps >= 20 && s.streaming.pendingLoads === 0 && !s.streaming.waitingForCollision
      && ![...Object.values(s.scenery.models), ...Object.values(s.vegetation.models),
        ...Object.values(s.ambient.models)].includes('loading');
  }, { timeout: 40_000 }).toBe(true);
}

test('F049 renders four distinct harbor grades with moving solar shadows and weaker moon shadows', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 800, height: 600 });
  const errors = monitorErrors(page), snapshots = [], pixels = [];
  for (const [phase, shadow] of [['dawn', true], ['day', true], ['dusk', true], ['night', true], ['day', false], ['night', false]]) {
    await load(page, '&time=' + phase + (shadow ? '' : '&shadows=original'));
    await settle(page);
    const s = await read(page);
    expect(s.lighting.phase).toBe(phase);
    expect(s.lighting.transition).toBe(0);
    expect(s.shadows.enabled).toBe(shadow);
    expect(s.streaming.peakResident).toBeLessThanOrEqual(64);
    if (shadow) expect(s.shadows.refreshes).toBeGreaterThan(0);
    const menu = page.locator('#developer-menu summary');
    await menu.click();
    const capture = await page.getByLabel('Main world view').screenshot();
    await menu.click();
    await testInfo.attach(phase + (shadow ? '' : '-without-shadows'), { body: capture, contentType: 'image/png' });
    pixels.push(capture.toString('base64'));
    snapshots.push(s);
    await page.getByRole('button', { name: 'Stop scene' }).click();
    await expect(status(page)).toHaveAttribute('data-state', 'stopped');
    expect((await read(page)).gpuBytes).toBe(0);
  }
  const [dawn, day, dusk, night] = snapshots;
  for (const s of [day,dusk,night]) expect(s.camera).toEqual(dawn.camera);
  expect(dawn.lighting.elevationDegrees).toBeLessThan(20);
  expect(dusk.lighting.elevationDegrees).toBeLessThan(20);
  expect(day.lighting.elevationDegrees).toBeGreaterThan(50);
  expect(night.lighting.shadowStrength).toBeLessThan(day.lighting.shadowStrength);
  expect(day.lighting.shadowStrength).toBeLessThan(dawn.lighting.shadowStrength * .6);
  expect(day.lighting.shadowStrength).toBeLessThan(dusk.lighting.shadowStrength * .6);
  const measured = await page.evaluate(async captures => {
    const images = await Promise.all(captures.map(async capture => {
      const img = new Image();
      img.src = 'data:image/png;base64,' + capture;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return ctx.getImageData(0, 0, img.width, img.height).data;
    }));
    const comparing = (a, b) => {
      let changed = 0, darkened = 0, sum = 0, absolute = 0;
      for (let i = 0; i < a.length; i += 4) {
        const d = (b[i] - a[i]) + (b[i + 1] - a[i + 1]) + (b[i + 2] - a[i + 2]);
        changed += Number(Math.abs(d) > 10);
        darkened += Number(d < -10);
        absolute += Math.abs(d);
        sum += a[i] * .2126 + a[i + 1] * .7152 + a[i + 2] * .0722;
      }
      return { changed, darkened, absolute, luma: sum / (a.length / 4) };
    };
    return { warmDifference: comparing(images[0], images[2]), dayToNight: comparing(images[1],images[3]),
      sunShadows: comparing(images[4], images[1]), moonShadows: comparing(images[5], images[3]),
      nightLuma: comparing(images[3], images[3]).luma };
  }, pixels);
  expect(measured.warmDifference.changed).toBeGreaterThan(20_000);
  expect(measured.dayToNight.darkened).toBeGreaterThan(50_000);
  expect(measured.nightLuma).toBeGreaterThan(32);
  expect(measured.nightLuma).toBeLessThan(measured.dayToNight.luma * .9);
  expect(measured.sunShadows.darkened).toBeGreaterThan(200);
  expect(measured.moonShadows.darkened).toBeGreaterThan(200);
  expect(measured.moonShadows.absolute).toBeLessThan(measured.sunShadows.absolute);
  expect(errors).toEqual([]);
});

test('F049 keeps a cached hold, updates during a two-second transition and preserves quality switching', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 720, height: 540 });
  const errors = monitorErrors(page);
  await page.addInitScript(() => {
    const pending = new Map();
    let time = 0, id = 0;
    window.requestAnimationFrame = callback => { pending.set(++id, callback); return id; };
    window.cancelAnimationFrame = key => pending.delete(key);
    window.stepDayNight = (n, delta) => {
      for (let f = 0; f < n; f++) {
        const callbacks = [...pending.values()];
        pending.clear();
        time += delta;
        for (const cb of callbacks) cb(time);
      }
      return time;
    };
  });
  const step = (count, delta = 16) => page.evaluate(([n, ms]) => window.stepDayNight(n, ms), [count, delta]);
  await load(page, '&time=116&clock=run');
  await settle(page, () => step(4));
  const held = await read(page);
  expect(held.lighting.phase).toBe('dawn');
  expect(held.lighting.transition).toBe(0);
  const settledFrames = [];
  let milliseconds = 0;
  for (let frame = 0; frame < 8; frame++) {
    milliseconds = await step(1);
    settledFrames.push(await read(page));
  }
  const later = settledFrames.at(-1);
  expect(later.lighting.direction).toEqual(held.lighting.direction);
  expect(later.shadows.window).toEqual(held.shadows.window);
  const cached = [], redrawn = [];
  for (const [i, frame] of settledFrames.entries()) {
    const previous = i === 0 ? held : settledFrames[i - 1];
    (frame.shadows.refreshes === previous.shadows.refreshes ? cached : redrawn).push(frame.drawCalls);
  }
  expect(cached.length).toBeGreaterThan(0);
  expect(redrawn.length).toBeGreaterThan(0);
  expect(Math.max(...redrawn)).toBeGreaterThan(Math.min(...cached));
  await step(1, 3016 - milliseconds);
  const middle = await read(page);
  expect(middle.lighting.phase).toBe('dawn');
  expect(middle.lighting.transition).toBeGreaterThan(.3);
  expect(middle.lighting.transition).toBeLessThan(.7);
  expect(middle.lighting.direction).not.toEqual(held.lighting.direction);
  expect(middle.shadows.refreshes).toBeGreaterThan(later.shadows.refreshes);
  await step(1, 1200);
  const day = await read(page);
  expect(day.lighting.phase).toBe('day');
  expect(day.lighting.transition).toBe(0);
  await selectGraphicsQuality(page, 'balanced');
  await step(4);
  const balanced = await read(page);
  expect(balanced.lighting.direction).toEqual(day.lighting.direction);
  expect(balanced.shadows.enabled).toBe(false);
  await selectGraphicsQuality(page, 'high');
  await step(4);
  expect((await read(page)).shadows.enabled).toBe(true);
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(status(page)).toHaveAttribute('data-state', 'stopped');
  expect((await read(page)).gpuBytes).toBe(0);
  expect(errors).toEqual([]);
});
