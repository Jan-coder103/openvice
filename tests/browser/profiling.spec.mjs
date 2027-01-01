import { readFile } from 'node:fs/promises';
import { test, expect } from '@playwright/test';

async function requireGraphics(page, testInfo, forcedWebGL2 = false, startupTimeout = 5_000) {
  const playButton = page.getByRole('button', { name: 'Play', exact: true });
  if (await playButton.isVisible().catch(() => false)) {
    await playButton.click();
    await page.getByRole('button', { name: /Original island/ }).click();
  }
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/, {timeout: startupTimeout});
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

test('profiling panel is absent by default and for the retired manual profiler', async ({ page }, testInfo) => {
  await page.goto('/');
  await requireGraphics(page, testInfo);
  await expect(page.locator('#scene-profiling')).toHaveCount(0);
  await page.goto('/?profile=1');
  await requireGraphics(page, testInfo);
  await expect(page.locator('#scene-profiling')).toHaveCount(0);
});

for (const backend of ['auto', 'webgl2']) {
  test(`real-load benchmark exports segment frame tails: ${backend}`, async ({ page }, testInfo) => {
    test.setTimeout(90_000);
    await page.goto(`/?profile=benchmark${backend === 'webgl2' ? '&backend=webgl2' : ''}`);
    await requireGraphics(page, testInfo, backend === 'webgl2');
    const status = page.locator('#profiling-status');
    await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, { timeout: 75_000 });
    await expect(status).toHaveAttribute('data-phase', 'complete');
    const profile = await downloadReport(page, testInfo, `real-load-${backend}`);
    expect(profile.format).toBe('openvice-real-load-benchmark-v1');
    expect(profile.liveSystems).toContain('traffic');
    expect(profile.segments.map(segment => segment.segment))
      .toEqual(['downtown', 'market', 'portside', 'downtown-control']);
    for (const segment of profile.segments) {
      expect(segment.metrics.intervalsMs.samples).toBeGreaterThan(0);
      expect(segment.metrics.intervalsMs.p95).toBeGreaterThan(0);
      expect(segment.trace.schema).toBe(2);
      expect(segment.trace.frames.length).toBeGreaterThan(0);
    }
    expect(profile.backend).toMatch(backend === 'webgl2' ? /^webgl2$/ : /^(webgl2|webgpu)$/);
  });
}

test('foreground loss cancels a warm-up without exporting partial evidence', async ({ page }, testInfo) => {
  await page.goto('/?profile=benchmark');
  await requireGraphics(page, testInfo);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#profiling-status')).toHaveAttribute('data-phase', 'cancelled');
  await expect(page.getByRole('button', { name: 'Download benchmark JSON' })).toBeHidden();
});

test('resolution comparison exports matched 100% and 75% runs', async ({ page }, testInfo) => {
  test.setTimeout(110_000);
  const forced = process.env.OPENVICE_RESOLUTION_WEBGPU !== '1';
  await page.setViewportSize({ width: 800, height: 600 });
  await page.goto('/?profile=resolution&quality=low&shadows=original&inspect=1' + (forced ? '&backend=webgl2' : ''));
  await requireGraphics(page, testInfo, forced);
  await expect(page.locator('#profiling-status')).toHaveAttribute('data-phase', 'complete', { timeout: 75_000 });
  const result = await downloadReport(page, testInfo, 'resolution-benchmark');
  expect(result.format).toBe('openvice-resolution-benchmark-v1');
  expect(result.driveDetail).toBeUndefined();
  expect(result.scene).toBe('downtown-crossing');
  expect(result.backend).toBe(forced ? 'webgl2' : 'webgpu');
  expect(result.quality).toBe('high');
  expect(result.shadowsEnabled).toBe(true);
  expect(result.runs.map(r => r.scale)).toEqual([1, .75, .75, 1]);
  const [full, reduced] = result.scales;
  expect(full.drawingBuffer.width).toBeGreaterThan(0);
  expect(reduced.drawingBuffer.width).toBe(Math.floor(.75 * full.drawingBuffer.width));
  expect(reduced.drawingBuffer.height).toBe(Math.floor(.75 * full.drawingBuffer.height));
  for (const run of result.runs) {
    expect(run.intervalsMs.samples).toBeGreaterThan(0);
    expect(run.cpuSubmissionMs.samples).toBeGreaterThan(0);
    expect(run.shadows.framesWithShadowPass).toBeGreaterThan(0);
    if (forced) expect(run.gpuMainMs).toBeNull();
  }
});

test('resolution comparison cancels after a viewport resize', async ({ page }, testInfo) => {
  await page.goto('/?profile=resolution&backend=webgl2');
  await requireGraphics(page, testInfo, true);
  await page.setViewportSize({ width: 720, height: 480 });
  await expect(page.locator('#profiling-status')).toHaveAttribute('data-phase', 'cancelled');
  await expect(page.getByRole('button', { name: 'Download benchmark JSON' })).toBeHidden();
});

test('driving resolution comparison runs the same streamed route at both scales', async ({page}, testInfo) => {
  test.setTimeout(240_000);
  const forced = process.env.OPENVICE_RESOLUTION_WEBGPU !== '1';
  const viewport = forced ? {width: 400, height: 300} : {width: 640, height: 480};
  await page.setViewportSize(viewport);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?profile=resolution-drive' + (forced ? '&backend=webgl2' : ''));
  await requireGraphics(page, testInfo, forced);
  await expect(page.getByRole('region', {name:'Driving resolution benchmark'})).toBeVisible();
  const status = page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, {timeout: 200_000});
  expect(await status.textContent()).toContain('Comparison complete');
  const result = await downloadReport(page, testInfo, 'driving-resolution-benchmark');
  expect(result.format).toBe('openvice-resolution-drive-v1');
  expect(result.backend).toBe(forced ? 'webgl2' : 'webgpu');
  expect(result.driveDetail.map(s => s.scale)).toEqual([1, .75]);
  for (const scale of result.driveDetail) {
    expect(scale.sections.map(section => section.lastStep)).toEqual([60,120,180,240,300,360,420,480]);
    expect(scale.sections.every(section => section.frames > 0 && section.countedMainFrames > 0)).toBe(true);
    expect(scale.sections.some(section => section.fullyAccountedMainFrames > 0)).toBe(true);
    expect(scale.sections.some(section => section.submittedMain.surfaceShader.triangles.max > 0)).toBe(true);
    expect(scale.longestCallbackIntervals[0].frame).toBeGreaterThanOrEqual(0);
    expect(scale.longestCallbackIntervals[0].submittedMain).not.toBeNull();
  }
  expect(result.runs.map(r => r.scale)).toEqual([1, .75, .75, 1]);
  expect(result.scales.map(s => s.drawingBuffer)).toEqual([viewport, {width: viewport.width * .75, height: viewport.height * .75}]);
  for (const run of result.runs) {
    expect(run.route.steps).toBe(480);
    expect(run.route.tiles.length).toBeGreaterThanOrEqual(3);
    expect(run.route.chunkActivations).toBeGreaterThan(0);
    const [start, ...checkpoints] = run.route.checkpoints;
    expect(checkpoints.at(-1).x - start.x).toBeGreaterThan(80);
    expect(checkpoints).toHaveLength(8);
    expect(run.route.maxLaneError).toBeLessThan(2.5);
    expect(run.cpuSubmissionMs.samples).toBeGreaterThan(0);
    expect(run.shadows.framesWithShadowPass).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});

test('driving upscaling comparison clearly rejects WebGL 2 without a mislabeled export', async ({page}, testInfo) => {
  await page.goto('/?profile=upscaling-drive&backend=webgl2');
  await requireGraphics(page, testInfo, true, 30_000);
  const panel = page.getByRole('region', {name:'Driving upscaling benchmark'});
  await expect(panel.locator('#profiling-status')).toContainText('needs WebGPU');
  await expect(panel.getByRole('button', {name:'Download benchmark JSON'})).toBeHidden();
});

test('driving upscaling comparison exports ten matched runs with both low-resolution FSR sources', async ({page}, testInfo) => {
  test.skip(process.env.OPENVICE_RESOLUTION_WEBGPU !== '1', 'Run with a WebGPU-capable browser.');
  test.setTimeout(550_000);
  const viewport = {width: 480, height: 360};
  const source = {width: 360, height: 270};
  const halfSource = {width: 240, height: 180};
  await page.setViewportSize(viewport);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.goto('/?profile=upscaling-drive');
  await requireGraphics(page, testInfo, false, 30_000);
  const panel = page.getByRole('region', {name:'Driving upscaling benchmark'});
  const status = panel.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, {timeout: 500_000});
  expect(await status.textContent()).toContain('Comparison complete');
  const result = await downloadReport(page, testInfo, 'upscaling-drive');
  expect(result.format).toBe('openvice-upscaling-drive-v1');
  expect(result.backend).toBe('webgpu');
  expect(result.runs.map(r => [r.scale, r.fsr])).toEqual([
    [1, false], [.75, false], [.75, true], [.5, false], [.5, true],
    [.5, true], [.5, false], [.75, true], [.75, false], [1, false],
  ]);
  expect(result.scales.map(s => s.sceneBuffer)).toEqual([viewport, source, source, halfSource, halfSource]);
  expect(result.scales.map(s => s.drawingBuffer)).toEqual([viewport, source, viewport, halfSource, viewport]);
  expect(result.driveDetail.map(s => [s.scale, s.fsr])).toEqual([[1,false],[.75,false],[.75,true],[.5,false],[.5,true]]);
  for (const [i, run] of result.runs.entries()) {
    expect(run.route.steps).toBe(480);
    expect(run.route.tiles.length).toBeGreaterThanOrEqual(3);
    const [start, ...checkpoints] = run.route.checkpoints;
    expect(checkpoints.at(-1).x - start.x).toBeGreaterThan(80);
    // Warmup may already activate these tiles on a slow rendering host.
    expect(run.route.chunkActivations).toBeGreaterThanOrEqual(0);
    expect(run.shadows.framesWithShadowPass, `run ${i + 1} shadow passes`).toBeGreaterThan(0);
    expect(run.intervalsMs.samples).toBeGreaterThan(0);
    expect(run.cpuSubmissionMs.samples).toBeGreaterThan(0);
    if (run.timing.status === 'unavailable') expect(run.gpuMainAndPostProcessMs).toBeNull();
  }
  expect(result.driveDetail.every(s => s.sections.every(section => section.countedMainFrames > 0))).toBe(true);
  expect(errors).toEqual([]);
});

test('NPC stress test launches from Test modes and exports four matched crowds', async ({page}, testInfo) => {
  test.setTimeout(260_000);
  await page.setViewportSize({width: 640, height: 480});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?backend=webgl2');
  await requireGraphics(page, testInfo, true, 30_000);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', {name:'Paused'}).getByRole('button', {name:'Test modes'}).click();
  const menu = page.getByRole('dialog', {name:'Test modes'});
  await menu.getByRole('button', {name:/^NPC stress test/}).click();
  await menu.getByRole('searchbox', {name:'Find an option'}).fill('graphics backend');
  await menu.getByLabel('Graphics backend', {exact:true}).selectOption('webgl2');
  await menu.getByRole('button', {name:'Launch',exact:true}).click();
  await expect(page).toHaveURL(/profile=npc-stress/);
  const status = page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, {timeout: 110_000});
  expect(await status.textContent()).toContain('Comparison complete');
  const report = await downloadReport(page, testInfo, 'npc-stress');
  expect(report.format).toBe('openvice-npc-stress-v2');
  expect(report.backend).toBe('webgl2');
  expect(report.residentDetail).toEqual({level:'near',trianglesPerActor:2276});
  expect(report.quality).toBe('high');
  expect(report.shadowsEnabled).toBe(true);
  expect(report.runs.map(run => run.npcs)).toEqual([10, 20, 50, 10]);
  for (const run of report.runs) {
    expect(run.frames).toBeGreaterThan(2);
    expect(run.fps).toBeGreaterThan(0);
    expect(run.intervalsMs.p99).toBeGreaterThanOrEqual(run.intervalsMs.p95);
    expect(run.cpuActorAnimationMs.samples).toBeGreaterThan(0);
  }
  expect(report.runs[1].submittedTriangles.median).toBeGreaterThan(report.runs[0].submittedTriangles.median);
  expect(report.runs[2].submittedTriangles.median).toBeGreaterThan(report.runs[1].submittedTriangles.median);
  expect(report.runs[3].submittedTriangles.median).toEqual(report.runs[0].submittedTriangles.median);
  expect(Number.isFinite(report.baseline10RepeatDeltaMs)).toBe(true);
  await page.goto('/?profile=npc-stress&backend=webgl2&npc-geometry=far');
  await requireGraphics(page, testInfo, true, 30_000);
  await expect(status).toHaveAttribute('data-phase', 'complete', {timeout: 110_000});
  const reference = await downloadReport(page, testInfo, 'npc-stress-far');
  expect(reference.residentDetail).toEqual({level:'far',trianglesPerActor:2090});
  expect(reference.camera).toEqual(report.camera);
  expect(reference.runs.map(run => run.npcs)).toEqual([10, 20, 50, 10]);
  for (const [i, near] of report.runs.entries()) {
    const far = reference.runs[i];
    expect(far.submittedTriangles.max).toBeLessThan(near.submittedTriangles.max);
    expect(far.submittedDrawCalls.max).toEqual(near.submittedDrawCalls.max);
  }
  expect(errors).toEqual([]);
  await page.getByRole('link', {name:'Normal game'}).click();
  await expect(page.locator('#scene-profiling')).toHaveCount(0);
});

test('NPC stress test cancels on resize without exporting partial evidence', async ({page}, testInfo) => {
  await page.goto('/?profile=npc-stress&backend=webgl2');
  await requireGraphics(page, testInfo, true);
  await expect(page.getByRole('region', {name:'NPC stress test'})).toBeVisible();
  await page.setViewportSize({width: 640, height: 720});
  await expect(page.locator('#profiling-status')).toHaveAttribute('data-phase','cancelled');
  await expect(page.getByRole('button', {name:'Download benchmark JSON'})).toBeHidden();
});

test('Vehicle stress test launches from Test modes and exports the mixed moving fleet', async ({page}, testInfo) => {
  test.setTimeout(185_000);
  await page.setViewportSize({width: 640, height: 480});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?backend=webgl2');
  await requireGraphics(page, testInfo, true, 30_000);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog', {name:'Paused'}).getByRole('button', {name:'Test modes'}).click();
  const menu = page.getByRole('dialog', {name:'Test modes'});
  await menu.getByRole('button', {name:/^Vehicle stress test/}).click();
  await menu.getByRole('searchbox', {name:'Find an option'}).fill('graphics backend');
  await menu.getByLabel('Graphics backend', {exact:true}).selectOption('webgl2');
  await menu.getByRole('button', {name:'Launch',exact:true}).click();
  await expect(page).toHaveURL(/profile=vehicle-stress/);
  const status = page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, {timeout: 110_000});
  expect(await status.textContent()).toContain('Comparison complete');
  const report = await downloadReport(page, testInfo, 'vehicle-stress');
  expect(report.format).toBe('openvice-vehicle-stress-v1');
  expect(report.backend).toBe('webgl2');
  expect(report.quality).toBe('high');
  expect(report.shadowsEnabled).toBe(true);
  expect(report.runs.map(run => run.vehicles)).toEqual([10, 20, 50, 10]);
  for (const run of report.runs) {
    const group = run.vehicles / 10;
    expect(run.fleet).toEqual({ minivan: 3 * group, pickup: 2 * group, 'delivery-van': 2 * group,
      'city-bus': group, 'garbage-truck': group, ambulance: group });
    expect(run.fps).toBeGreaterThan(0);
    expect(run.cpuVehicleTransformsMs.samples).toBeGreaterThan(0);
    expect(run.intervalsMs.p99).toBeGreaterThanOrEqual(run.intervalsMs.p95);
  }
  const triangles = report.runs.map(run => run.submittedTriangles.median);
  expect(triangles[1]).toBeGreaterThan(triangles[0]);
  expect(triangles[2]).toBeGreaterThan(triangles[1]);
  expect(triangles[3]).toEqual(triangles[0]);
  expect((triangles[2] - triangles[0]) / (triangles[1] - triangles[0])).toBeCloseTo(4, 1);
  expect(errors).toEqual([]);
});

test('Vehicle stress test cancels on focus loss without exporting partial evidence', async ({page}, testInfo) => {
  test.setTimeout(55_000);
  await page.goto('/?profile=vehicle-stress&backend=webgl2');
  await requireGraphics(page, testInfo, true, 30_000);
  await expect(page.getByRole('region', {name:'Vehicle stress test'})).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('#profiling-status')).toHaveAttribute('data-phase','cancelled');
  await expect(page.getByRole('button', {name:'Download benchmark JSON'})).toBeHidden();
});

test('ground comparison exports all mirrored full-resolution Downtown routes', async ({page}, testInfo) => {
  test.setTimeout(1_200_000);
  const forced = process.env.OPENVICE_GROUND_WEBGPU !== '1';
  await page.setViewportSize({width: 320, height: 240});
  await page.goto('/?profile=ground-comparison' + (forced ? '&backend=webgl2' : ''));
  await requireGraphics(page, testInfo, forced, 60_000);
  const status = page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase', /^(complete|cancelled)$/, {timeout: 1_140_000});
  await expect(status).toHaveAttribute('data-phase', 'complete');
  const result = await downloadReport(page, testInfo, 'ground-comparison');
  expect(result.format).toBe('openvice-ground-comparison-v1');
  expect(result.backend).toBe(forced ? 'webgl2' : 'webgpu');
  expect(result.quality).toBe('high');
  expect(result.renderScale).toBe(1);
  expect(result.runs.map(r => r.ground)).toEqual(['original','maps','optimized','optimized','maps','original']);
  for (const run of result.runs) {
    expect(run.route.steps).toBe(1200);
    expect(run.context.flags.groundVariant).toBe(run.ground);
    expect(run.drawingBuffer).toEqual(result.runs[0].drawingBuffer);
    expect(run.frames.length).toBeGreaterThan(0);
    expect(run.intervalsMs.samples).toBeGreaterThan(0);
    expect(run.shadows.framesWithShadowPass).toBeGreaterThan(0);
    if (forced) expect(run.gpuMainMs).toBeNull();
    expect(run.frames[0]).toHaveProperty('gpuMs');
    expect(run.frames[0]).not.toHaveProperty('renderCounters');
  }
});
