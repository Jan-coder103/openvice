import { openQualitySettings } from './quality-settings.mjs';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('the beach flight records both ocean styles in one trace', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  const gpu = Boolean(process.env.OPENVICE_OCEAN_WEBGPU);
  await page.setViewportSize({ width: 720, height: 480 });
  await page.addInitScript(() => {
    window.oceanPhases = [];
    new MutationObserver(() => {
      const current = document.querySelector('#profiling-status')?.textContent;
      if (current && !window.oceanPhases.includes(current)) window.oceanPhases.push(current);
    }).observe(document, { subtree: true, childList: true });
  });
  await page.goto('/?profile=ocean-comparison' + (gpu ? '' : '&backend=webgl2'));
  const status = page.locator('#profiling-status');
  if (process.env.OPENVICE_OCEAN_SCREENSHOTS) for (const style of ['original', 'revised']) {
    await expect(status).toHaveText(`Measuring ${style}…`, { timeout: 25_000 });
    await page.waitForTimeout(2400);
    await page.locator('#world-view canvas').screenshot({ path: `${process.env.OPENVICE_OCEAN_SCREENSHOTS}/ocean-${style}.png`,
      style: '#scene-profiling,#developer-menu,.game-minimap-shell{visibility:hidden}' });
  }
  await expect(status).toHaveAttribute('data-phase', 'complete', { timeout: 90_000 });
  const phases = await page.evaluate(() => window.oceanPhases);
  for (const style of ['original', 'revised']) {
    expect(phases).toContain(`Warming up ${style}…`);
    expect(phases.indexOf(`Measuring ${style}…`)).toBeGreaterThan(phases.indexOf(`Warming up ${style}…`));
  }
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download benchmark JSON' }).click();
  const file = await downloaded;
  const report = JSON.parse(await readFile(await file.path(), 'utf8'));
  expect(file.suggestedFilename()).toBe('openvice-ocean-comparison.json');
  expect(report.format).toBe('openvice-ocean-comparison-v1');
  expect(report.backend).toBe(gpu ? 'webgpu' : 'webgl2');
  expect(report.warmupMs).toBeGreaterThan(0);
  expect(report.route[2].x - report.route[0].x).toBe(36);
  expect(report.runs.map(run => run.style)).toEqual(['original', 'revised']);
  expect(report.runs.map(run => run.scene.water.revised)).toEqual([false, true]);
  expect(report.runs[0].scene.camera.target).toEqual(report.runs[1].scene.camera.target);
  for (const run of report.runs) {
    expect(run.trace.frames.length).toBeGreaterThan(2);
    expect(run.scene.shadows).toBe(true);
    expect(run.metrics.fps).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});

test('puddle SSR runs by default only on wet High WebGPU with sky fallback', async ({ page }) => {
  test.setTimeout(120_000);
  const gpu = Boolean(process.env.OPENVICE_OCEAN_WEBGPU);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setViewportSize({ width: 720, height: 480 });
  async function check(query, reflectionState) {
    await page.goto(`/?inspect=1&start=crossing&time=day${gpu ? '' : '&backend=webgl2'}&${query}`);
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', 'running', { timeout: 30_000 });
    await expect.poll(() => page.locator('#scene-diagnostics').evaluate(out => {
      try { return JSON.parse(out.textContent).rainReflections ?? 'off'; } catch { return null; }
    }), { timeout: 25_000 }).toBe(reflectionState);
  }
  await check('weather=drying&quality=high', gpu ? 'active' : 'fallback');
  await check('weather=drying&quality=balanced', gpu ? 'idle' : 'fallback');
  await check('weather=fog&quality=high', gpu ? 'idle' : 'fallback');
  await check('weather=drying&quality=high&reflections=off', 'off');
  expect(errors).toEqual([]);
});


test('the pause menu toggles SSR immediately and keeps the choice on reload', async ({ page }) => {
  test.setTimeout(120_000);
  const gpu = Boolean(process.env.OPENVICE_OCEAN_WEBGPU);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 720, height: 480 });
  const url = '/?inspect=1&start=crossing&time=day&quality=high&weather=rain'
    + (gpu ? '' : '&backend=webgl2');
  const status = page.locator('#scene-status');
  const diagnostics = page.locator('#scene-diagnostics');
  const read = () => diagnostics.evaluate(out => {
    try { return JSON.parse(out.textContent); } catch { return {}; }
  });
  const check = (expected) => expect.poll(async () => {
    const s = await read();
    return [s.rainReflections ?? 'off', s.rainPuddles?.opacity];
  }, { timeout: 25_000 }).toEqual([expected, 1]);
  const checkbox = page.getByRole('checkbox', { name: 'Puddle reflections', exact: true });
  const closeMenu = async () => {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  };
  const enabled = gpu ? 'active' : 'fallback';

  await page.goto(url);
  await expect(status).toHaveAttribute('data-state', 'running', { timeout: 30_000 });
  await check(enabled);
  await openQualitySettings(page);
  await expect(checkbox).toBeChecked();
  await checkbox.uncheck();
  await closeMenu();
  await check('off');

  await page.reload();
  await expect(status).toHaveAttribute('data-state', 'running', { timeout: 30_000 });
  await check('off');
  const quality = await openQualitySettings(page);
  await expect(quality).toHaveValue('high');
  await expect(checkbox).not.toBeChecked();
  await checkbox.check();
  await closeMenu();
  await check(enabled);
  expect(errors).toEqual([]);
});
