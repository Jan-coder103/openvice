import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

async function requireGraphics(page, testInfo, forcedWebGL2 = false) {
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    const capability = await page.evaluate(async force => {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl2');
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      if (gl) return true;
      if (force) return false;
      try { return Boolean(await navigator.gpu?.requestAdapter({ featureLevel: 'compatibility' })); }
      catch { return false; }
    }, forcedWebGL2);
    if (!capability) await testInfo.attach('profiling-blocker', {
      body: 'No usable requested graphics capability on this host.', contentType: 'text/plain',
    });
    test.skip(!capability, 'No usable requested graphics capability on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
}

async function downloadReport(page, testInfo, name) {
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download benchmark JSON' }).click();
  const download = await pending;
  const path = await download.path();
  const body = await readFile(path);
  const report = JSON.parse(body);
  await testInfo.attach(name, { body, contentType: 'application/json' });
  return report;
}

test('scene profiler is absent by default, records when enabled, and tears down on stop', async ({ page }, testInfo) => {
  await page.goto('/');
  await requireGraphics(page, testInfo);
  await expect(page.locator('#scene-profiling')).toHaveCount(0);

  await page.goto('/?profile=1');
  await requireGraphics(page, testInfo);
  const status = page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', 'idle');
  await page.getByRole('button', { name: 'Start profiling' }).click();
  await expect(status).toHaveAttribute('data-phase', 'recording');
  await page.evaluate(() => new Promise(resolve => {
    let count = 0;
    const frame = () => { if (++count < 6) requestAnimationFrame(frame); else resolve(); };
    requestAnimationFrame(frame);
  }));
  await page.getByRole('button', { name: 'Stop profiling' }).click();
  await expect(status).toHaveAttribute('data-phase', 'complete');
  const profile = await downloadReport(page, testInfo, 'manual-profile');
  expect(profile.mode).toBe('manual');
  expect(profile.routeSteps).toBe(0);
  expect(profile.intervalsMs.samples).toBeGreaterThan(0);
  await page.getByText('Developer tools', { exact: true }).click();
  await page.getByRole('button', { name: 'Stop scene' }).click();
  await expect(page.locator('#scene-profiling')).toHaveCount(0);
});

for (const backend of ['auto', 'webgl2']) {
  test(`main-world benchmark exports real frame intervals: ${backend}`, async ({ page }, testInfo) => {
    await page.goto(`/?profile=benchmark${backend === 'webgl2' ? '&backend=webgl2' : ''}`);
    await requireGraphics(page, testInfo, backend === 'webgl2');
    const status = page.locator('#profiling-status');
    await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, { timeout: 36_000 });
    await expect(status).toHaveAttribute('data-phase', 'complete');
    await page.getByRole('textbox', { name: /Hardware \/ OS notes/ }).fill('Browser fixture: not owner hardware');
    const profile = await downloadReport(page, testInfo, `benchmark-${backend}`);
    expect(profile.format).toBe('openvice-scene-profile-v1');
    expect(profile.mode).toBe('main-foundation-route-v1');
    expect(profile.routeSteps).toBe(360);
    expect(profile.qualityTier).toBe('high');
    expect(profile.requestedBackend).toBe(backend);
    expect(profile.backend).toMatch(backend === 'webgl2' ? /^webgl2$/ : /^(webgl2|webgpu)$/);
    expect(profile.elapsedMs).toBeGreaterThanOrEqual(5000);
    expect(profile.intervalsMs.samples).toBeGreaterThan(0);
    expect(profile.cpuSystemsMs.simulation.samples).toBeGreaterThan(0);
    expect(profile.resolution.cssWidth).toBeGreaterThan(0);
    expect(profile.resolution.drawingBuffer.height).toBeGreaterThan(0);
    expect(profile.nativeWebGPU).toMatch(/^(api-unavailable|checking|adapter-available|adapter-unavailable|probe-failed|rendered)$/);
    expect(profile.hardwareNote).toBe('Browser fixture: not owner hardware');
  });
}

test('foreground loss cancels a warm-up without exporting partial evidence', async ({ page }, testInfo) => {
  await page.goto('/?profile=benchmark');
  await requireGraphics(page, testInfo);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#profiling-status')).toHaveAttribute('data-phase', 'cancelled');
  await expect(page.getByRole('button', { name: 'Download benchmark JSON' })).toBeHidden();
});

test('tile-size benchmark last run measures 80 m tiles and exports the combined JSON', async ({ page }, testInfo) => {
  await page.goto('/?profile=tilebench&tileRun=5');
  await requireGraphics(page, testInfo);
  await expect(page.getByRole('heading', { name: /Tile-size benchmark, run 6 \(80 m\) of 6/ })).toBeVisible();
  const status = page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, { timeout: 36_000 });
  await expect(status).toHaveAttribute('data-phase', 'complete');
  await expect(page.locator('#profiling-result')).toContainText('run 6 (80 m):');
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download tile-size JSON' }).click();
  const download = await pending;
  const body = await readFile(await download.path());
  const report = JSON.parse(body);
  await testInfo.attach('tilebench-80m', { body, contentType: 'application/json' });
  expect(report.format).toBe('openvice-tile-size-benchmark-v1');
  expect(report.runs).toHaveLength(1);
  expect(report.runs[0].mode).toBe('tile-size-route-v1');
  expect(report.runs[0].tileSize).toBe(80);
  expect(report.runs[0].tileBenchRun).toBe(5);
  expect(report.runs[0].tileBenchLabel).toBe('run 6 (80 m)');
  expect(report.runs[0].tileBenchControl).toBe(false);
  expect(report.runs[0].routeSteps).toBe(600);
  expect(report.runs[0].tileLoads).toBeGreaterThanOrEqual(0);
  expect(report.runs[0].residentTilesMax).toBeLessThanOrEqual(12);
});
