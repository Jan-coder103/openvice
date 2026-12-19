import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

const palm = 'palm-tree-a307da', lamp = 'cobra-head-street-light-3e25b8';
const targets = [palm, lamp];
async function inspect(page, original) {
  let lampGets = 0;
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('request', request => { if (request.url().endsWith(`/${lamp}.glb`)) lampGets++; });
  await page.setViewportSize({ width: 800, height: 580 });
  await page.goto('/?inspect=1&start=quay&backend=webgl2&quality=high&time=day&trace=1'
    + (original ? '&material-preparation=original' : ''));
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 25_000 });
  await expect.poll(async () => {
    const s = await read();
    return s.frames >= 18 && s.vegetation.instances[palm] > 0
      && s.interactiveProps.filter(prop => prop.id.startsWith('lamp:') && prop.art === 'ready').length >= 2;
  }, { timeout: 22_000 }).toBe(true);
  const scene = await read();
  await page.keyboard.press('F3');
  await page.getByRole('button', { name: 'Stop performance recording' }).click();
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export performance trace' }).click();
  const report = JSON.parse(await readFile(await (await exported).path(), 'utf8'));
  expect(errors).toEqual([]);
  return { lampGets, scene, report };
}

test('quay palm and lamp templates prepare outside the main pass without changing live coverage', async ({ context }) => {
  test.setTimeout(110_000);
  const a = await context.newPage();
  const baseline = await inspect(a, true);
  await a.close();
  const b = await context.newPage();
  const prepared = await inspect(b, false);
  const events = (result, kind) => result.report.events.filter(e => targets.includes(e.id) && e.kind === kind);
  const mainBuilds = result => events(result, 'material-build').filter(e => e.pass === 'main');
  expect(mainBuilds(baseline).map(e => e.id).sort()).toEqual([...targets].sort());
  expect(mainBuilds(baseline).every(e => !e.objectSpecific && !e.failed)).toBe(true);
  expect(events(prepared, 'material-prepare').map(e => e.id).sort()).toEqual([...targets].sort());
  expect(mainBuilds(prepared)).toEqual([]);
  expect(baseline.lampGets).toBeGreaterThan(1);
  expect(prepared.lampGets).toBe(1);
  expect(prepared.scene.vegetation.instances).toEqual(baseline.scene.vegetation.instances);
  expect(prepared.scene.physics.colliders).toBe(baseline.scene.physics.colliders);
  expect(prepared.scene.interactiveProps.map(prop => [prop.id, prop.art]).sort())
    .toEqual(baseline.scene.interactiveProps.map(prop => [prop.id, prop.art]).sort());
});

test('one failed shared lamp load preserves all lamp proxies and stop releases the scene', async ({ page }) => {
  test.setTimeout(60_000);
  let release, requests = 0;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route(`**/${lamp}.glb`, async route => {
    requests++;
    await gate;
    await route.fulfill({ status: 404, body: '' });
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
  const props = s => s.interactiveProps.filter(prop => prop.id.startsWith('lamp:'));
  await page.setViewportSize({ width: 800, height: 580 });
  try {
    await page.goto('/?inspect=1&start=quay&backend=webgl2&quality=high&time=day');
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 25_000 });
    await expect.poll(async () => props(await read()).filter(prop => prop.art === 'loading').length,
      { timeout: 10_000 }).toBeGreaterThanOrEqual(2);
    const before = await read();
    release();
    await expect.poll(async () => props(await read()).filter(prop => prop.art === 'unavailable').length,
      { timeout: 10_000 }).toBe(props(before).length);
    const after = await read();
    expect(requests).toBe(1);
    expect(after.physics.colliders).toBe(before.physics.colliders);
    expect(props(after).map(prop => prop.pose)).toEqual(props(before).map(prop => prop.pose));
    await page.getByRole('button', { name: 'Stop scene' }).click();
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'stopped');
    const stopped = await read();
    expect(stopped.physics.bodies).toBe(0);
    expect(stopped.gpuBytes).toBe(0);
    expect(errors).toEqual([]);
  } finally { release(); }
});

async function inspectRats(context, original) {
  const page = await context.newPage();
  const errors = [];
  let downloads = 0;
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => { if (request.url().endsWith('/rat-base.glb')) downloads++; });
  try {
    await page.setViewportSize({ width: 800, height: 580 });
    const backend = process.env.OPENVICE_RAT_WEBGPU ? '' : '&backend=webgl2';
    await page.goto('/?inspect=1&start=civic-square&wildlife=1&quality=high&time=day&trace=1'
      + backend + (original ? '&material-preparation=original' : ''));
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 35_000 });
    const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
    await expect.poll(async () => {
      const scene = await read();
      return scene.frames >= 18 && scene.wildlife.art.rigs.some(rig=>rig.id==='rat-square' && rig.time>0);
    }, { timeout: 25_000 }).toBe(true);
    const scene = await read();
    expect(scene.backend).toBe(process.env.OPENVICE_RAT_WEBGPU ? 'webgpu' : 'webgl2');
    await page.keyboard.press('F3');
    await page.getByRole('button', { name: 'Stop performance recording' }).click();
    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export performance trace' }).click();
    const report = JSON.parse(await readFile(await (await exported).path(), 'utf8'));
    expect(errors).toEqual([]);
    return { downloads, scene, report };
  } finally { await page.close(); }
}

test('Downtown rat prepares its skinned material before the first visible main pass', async ({ context }) => {
  test.setTimeout(140_000);
  const original = await inspectRats(context, true);
  const prepared = await inspectRats(context, false);
  const ratEvents = (result, kind) => result.report.events.filter(e => e.id==='rat-base' && e.kind===kind);
  const mainBuilds = result => ratEvents(result, 'material-build').filter(e => e.pass==='main');
  expect(mainBuilds(original).some(e=>e.subjectId==='rat-square' && !e.failed)).toBe(true);
  const warm = ratEvents(prepared,'material-prepare');
  expect(warm).toHaveLength(1);
  expect(mainBuilds(original)).toHaveLength(1);
  expect(mainBuilds(prepared)).toEqual([]);
  expect(prepared.downloads).toBe(1);
  expect(prepared.scene.wildlife.art.rigs.map(({id,clip})=>[id,clip]))
    .toEqual(original.scene.wildlife.art.rigs.map(({id,clip})=>[id,clip]));
  expect(prepared.scene.physics.bodies).toBe(original.scene.physics.bodies);
});

test('a late optional rat download does not block the Downtown scene from starting', async ({ page }) => {
  let release, requested = false;
  const gate = new Promise(resolve=>{ release=resolve; });
  await page.route('**/rat-base.glb', async route=>{
    requested = true;
    await gate;
    await route.continue();
  });
  const errors = [];
  page.on('pageerror', error=>errors.push(error.message));
  try {
    await page.setViewportSize({ width:800,height:580 });
    await page.goto('/?inspect=1&start=civic-square&wildlife=1&quality=high&time=day&backend=webgl2');
    await expect.poll(()=>requested).toBe(true);
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:25_000});
    const read = () => page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
    await expect.poll(async ()=>(await read()).wildlife.art.models['rat-square']).toBe('loading');
    release();
    await expect.poll(async ()=>(await read()).wildlife.art.models['rat-square'],{timeout:20_000}).toBe('ready');
    expect(errors).toEqual([]);
  } finally { release(); }
});
