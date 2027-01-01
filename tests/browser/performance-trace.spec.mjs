import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

async function openGame(page, params) {
  await page.goto('/?' + params);
  const playButton = page.getByRole('button', { name: 'Play', exact: true });
  if (await playButton.isVisible().catch(() => false)) {
    await playButton.click();
    await page.getByRole('button', { name: /Original island/ }).click();
  }
  const scene = page.locator('#scene-status');
  await expect(scene).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await scene.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(scene).toHaveAttribute('data-state', 'running');
}

async function stopAndExport(page) {
  await page.getByRole('button', { name: 'Stop performance recording' }).click();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export performance trace' }).click();
  const download = await pending;
  return JSON.parse(await readFile(await download.path(), 'utf8'));
}

test('F3 records real frame intervals and subsystem CPU times while the menu is closed', async ({ page }) => {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype, getExtension = proto.getExtension;
    window.profileTimerProbes = 0;
    proto.getExtension = function (name) {
      if (name === 'EXT_disjoint_timer_query_webgl2') {
        window.profileTimerProbes++;
        return null;
      }
      return getExtension.call(this, name);
    };
  });
  await openGame(page, 'backend=webgl2&quality=low');
  const probesBeforeRecording = await page.evaluate(() => window.profileTimerProbes);
  const panel = page.getByRole('complementary', { name: 'Game diagnostics' });
  await page.keyboard.press('F3');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText(/P95.*P99.*max/);
  await page.getByRole('button', { name: 'Record performance (30 s)' }).click();
  await page.keyboard.press('F3');
  await expect(panel).toBeHidden();
  await page.evaluate(() => new Promise(resolve => {
    let count = 0;
    const frame = () => ++count < 12 ? requestAnimationFrame(frame) : resolve();
    requestAnimationFrame(frame);
  }));
  await page.keyboard.press('F3');
  const report = await stopAndExport(page);
  expect(report.backend).toBe('webgl2');
  expect(report.initialRenderSettings.cssWidth).toBeGreaterThan(0);
  expect(report.initialRenderSettings.pixelRatio).toBeGreaterThan(0);
  expect(report.initialRenderSettings.zoomPercent).toBe(100);
  expect(report.gpuTiming.status).toBe('unavailable');
  expect(await page.evaluate(() => window.profileTimerProbes)).toBe(probesBeforeRecording + 1);
  expect(report.frames.length).toBeGreaterThan(10);
  expect(report.intervalsMs.p99).toBeGreaterThan(0);
  expect(report.frames.some(frame => frame.cpuMs.physics >= 0)).toBe(true);
  for (const name of ['simulation', 'light-update', 'streaming', 'render-submission', 'main-pass-submission', 'scene-matrices', 'actor-animation'])
    expect(report.frames.some(frame => frame.cpuMs[name] >= 0)).toBe(true);
  expect(report.frames.some(frame => frame.triangles > 0 && frame.drawCalls > 0)).toBe(true);
  expect(report.frames.every(frame => Number.isInteger(frame.fixedSteps) && frame.stepBacklogMs >= 0)).toBe(true);
  expect(report.simulation.totalFixedSteps).toBeGreaterThan(0);
  expect(report.frames.some(frame => frame.renderCounters.programs > 0
    && frame.renderCounterDeltas !== null && frame.otherSubmissionMs >= 0)).toBe(true);
  expect(report.frames.every(frame => frame.gpuMs === null && frame.cpuMs['shadow-pass-submission'] === undefined)).toBe(true);
  await expect(panel.getByRole('list', { name: 'Slowest frame intervals' })).toContainText('ms at');
});

test('startup trace records actual chunk activation and model fetch, decode and install', async ({ page }) => {
  const built = page.waitForResponse(response => response.ok() && response.url().includes('/models/buildings/') && response.url().endsWith('.glb'));
  const grown = page.waitForResponse(response => response.ok() && response.url().includes('/models/vegetation/') && response.url().endsWith('.glb'));
  await openGame(page, 'backend=webgl2&inspect=1&start=quay&trace=1&quality=balanced&tile-prep=sync');
  await Promise.all([built, grown]);
  await expect.poll(() => page.locator('#scene-diagnostics').evaluate(element => {
    const data = JSON.parse(element.textContent);
    return Object.values(data.vegetation.models).includes('ready') && Object.values(data.scenery.models).includes('ready');
  })).toBe(true);
  await page.keyboard.press('F3');
  const report = await stopAndExport(page);
  for (const kind of ['chunk-mesh', 'chunk-activate', 'building-download', 'building-decode', 'building-install',
    'vegetation-download', 'vegetation-decode', 'vegetation-install']) {
    expect(report.events.some(event => event.kind === kind && event.durationMs >= 0), kind).toBe(true);
  }
  const mesh = report.events.find(event => event.kind === 'chunk-mesh');
  const stages = report.events.filter(event => event.id === mesh.id && event.kind.startsWith('chunk-mesh-')
    && event.startMs >= mesh.startMs && event.startMs + event.durationMs <= mesh.startMs + mesh.durationMs + .002);
  expect(stages.map(event => event.kind)).toEqual([
    'chunk-mesh-ground', 'chunk-mesh-structures', 'chunk-mesh-foundations', 'chunk-mesh-parking', 'chunk-mesh-pack',
  ]);
  expect(report.events.find(event => event.kind === 'chunk-activate').startMs)
    .toBeLessThan(report.frames[0].startMs);
});

test('main-world view stays unchanged with recording enabled; High measures real shadow passes', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 540 });
  await page.addInitScript(() => {
    const original = window.requestAnimationFrame.bind(window);
    window.holdProfileClock = false;
    window.requestAnimationFrame = callback => original(ms => {
      if (!window.holdProfileClock || window.profileClock === undefined) window.profileClock = ms;
      callback(window.profileClock);
    });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await openGame(page, 'backend=webgl2&quality=high');
  const canvas = page.getByLabel('Main world view');
  await expect(canvas).toBeVisible();
  const afterFrames = count => page.evaluate(n => new Promise(resolve => {
    const next = () => --n ? requestAnimationFrame(next) : resolve();
    requestAnimationFrame(next);
  }), count);
  await afterFrames(18);
  await page.keyboard.press('F3');
  await page.getByRole('button', { name: 'Record performance (30 s)' }).click();
  await page.keyboard.press('F3');
  await afterFrames(18);
  await page.evaluate(() => { window.holdProfileClock = true; });
  await afterFrames(4);
  const withTrace = await canvas.screenshot();
  await page.keyboard.press('F3');
  const report = await stopAndExport(page);
  await page.keyboard.press('F3');
  const withoutTrace = await canvas.screenshot();
  expect(withTrace.equals(withoutTrace)).toBe(true);
  const { framesWithShadowPass, invalidatedOrRefit, intervalOnly, noTimedRequest } = report.shadowRefreshes;
  expect(framesWithShadowPass).toBe(report.frames.filter(f => f.cpuMs['shadow-pass-submission'] >= 0).length);
  expect(framesWithShadowPass).toBe(invalidatedOrRefit + intervalOnly + noTimedRequest);
  expect(intervalOnly).toBeGreaterThan(0);
  expect(report.frames.some(f => f.cpuMs['main-pass-submission'] >= 0)).toBe(true);
  expect(errors).toEqual([]);
});

test('ordinary world attributes late resident material builds without logging warmed draws', async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 540 });
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/suburban-resident-a9db9c.glb', async route => { await gate; await route.continue(); });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const recordButton = page.getByRole('button', { name: 'Record performance (30 s)' });
  const asset = 'suburban-resident-a9db9c';
  const afterFrames = () => page.evaluate(() => new Promise(resolve => {
    let count = 6;
    const frame = () => --count ? requestAnimationFrame(frame) : resolve();
    requestAnimationFrame(frame);
  }));
  try {
    await openGame(page, 'backend=webgl2&quality=high');
    await page.keyboard.press('F3');
    await recordButton.click();
    await page.keyboard.press('F3');
    await afterFrames();
    const resident = page.waitForResponse(response => response.ok() && response.url().endsWith(`/${asset}.glb`));
    release();
    await (await resident).finished();
    await afterFrames();
    await page.keyboard.press('F3');
    const report = await stopAndExport(page);
    const build = report.events.find(e => e.kind === 'material-build' && e.assetId === asset && e.pass === 'main');
    expect(report.backend).toBe('webgl2');
    expect(build).toMatchObject({ occurrence: 'first-in-capture', objectType: 'SkinnedMesh', failed: false });
    expect(build.subjectId).toBeTruthy();
    expect(build.cacheKey).toEqual(expect.any(Number));
    expect(build.objectId).toEqual(expect.any(Number));
    expect(build.materialType).toBeTruthy();
    expect(build.durationMs).toBeGreaterThanOrEqual(0);
    expect(build.startMs).toBeGreaterThanOrEqual(report.frames[build.frameIndex].startMs);
    await page.keyboard.press('F3');
    await afterFrames();
    await page.keyboard.press('F3');
    await recordButton.click();
    await page.keyboard.press('F3');
    await afterFrames();
    await page.keyboard.press('F3');
    const warm = await stopAndExport(page);
    expect(warm.frames.length).toBeGreaterThan(1);
    expect(warm.events.filter(e => e.kind === 'material-build' && e.assetId === asset && e.objectId === build.objectId)).toEqual([]);
    expect(errors).toEqual([]);
  } finally { release(); }
});
