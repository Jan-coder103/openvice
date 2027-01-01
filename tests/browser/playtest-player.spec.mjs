import { test, expect } from '@playwright/test';

async function running(page) {
  const playButton = page.getByRole('button', { name: 'Play', exact: true });
  if (await playButton.isVisible().catch(() => false)) {
    await playButton.click();
    await page.getByRole('button', { name: /Original island/ }).click();
  }
  const status = page.locator('#scene-status');
  await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
  if (await status.getAttribute('data-state') === 'failed') {
    test.skip(!await page.evaluate(() => Boolean(document.createElement('canvas').getContext('webgl2'))),
      'No usable WebGL 2 context on this host.');
  }
  await expect(status).toHaveAttribute('data-state', 'running');
  return status;
}

test('normal game fills the window, hides developer controls and opens the full island map', async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 640 });
  await page.goto('/?backend=webgl2');
  const status = await running(page);
  const scene = page.getByLabel('Main world view');
  expect(await scene.boundingBox()).toEqual({ x: 0, y: 0, width: 900, height: 640 });
  const start = page.locator('#start-scene');
  const stop = page.locator('#stop-scene');
  await expect(stop).toBeHidden();
  await expect(page.getByText('Openvice · Phase 1')).toHaveCount(0);
  const map = page.getByRole('dialog', { name: 'Island map' });
  await page.keyboard.press('m');
  await expect(map).toBeVisible();
  expect((await map.boundingBox()).width).toBeGreaterThan(650);
  await expect(map.getByRole('button', { name: 'Close (M / Esc)' })).toBeFocused();
  await expect(map.getByRole('img')).toHaveAttribute('src',
    await page.locator('.game-minimap img').getAttribute('src'));
  await page.keyboard.press('m');
  await expect(map).toBeHidden();
  await page.getByRole('button', { name: 'Open island map (M)' }).click();
  await expect(map).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open island map (M)' })).toBeFocused();
  await page.getByText('Developer tools', { exact: true }).click();
  await stop.click();
  await expect(status).toHaveAttribute('data-state', 'stopped');
  await expect(page.locator('#island-map')).toHaveCount(0);
  await start.click();
  await expect(status).toHaveAttribute('data-state', 'running');
  await expect(page.locator('#island-map')).toHaveCount(1);
});

for (const missingArt of [false, true]) {
  test(`player ${missingArt ? 'fallback' : 'resident rig'} follows fixed-step walk and held sprint`, async ({ page }) => {
    await page.setViewportSize({ width: 700, height: 560 });
    if (missingArt) await page.route('**/suburban-resident-a9db9c.glb', route => route.abort());
    await page.addInitScript(() => {
      let next = 0;
      const pending = new Map();
      window.requestAnimationFrame = callback => { pending.set(++next, callback); return next; };
      window.cancelAnimationFrame = id => pending.delete(id);
      window.advanceMainFrame = time => {
        const callbacks = [...pending.values()];
        pending.clear();
        for (const callback of callbacks) callback(time);
      };
    });
    await page.goto('/?inspect=1&backend=webgl2');
    await running(page);
    const output = page.locator('#scene-diagnostics');
    const read = () => output.evaluate(el => JSON.parse(el.textContent));
    await expect.poll(async () => {
      await page.evaluate(() => window.advanceMainFrame(0));
      return (await read()).playerArt.state;
    }).toBe(missingArt ? 'unavailable' : 'ready');
    const start = await read();
    expect(start.playerArt).toMatchObject({ motion: 'idle', visible: true });
    expect(start.physics.characters).toBe(1);
    const states = await page.evaluate(() => {
      const read = () => JSON.parse(document.querySelector('#scene-diagnostics').textContent);
      const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
      let time = 0;
      window.advanceMainFrame(time);
      const advance = () => {
        for (let i = 0; i < 10; i++) window.advanceMainFrame(time += 50);
        return read();
      };
      key('keydown', 'KeyW');
      const walk = advance();
      key('keydown', 'ShiftLeft');
      const run = advance();
      key('keyup', 'ShiftLeft');
      const walkAgain = advance();
      key('keydown', 'KeyM');
      const map = advance();
      key('keydown', 'KeyM');
      const idle = advance();
      return { walk, run, walkAgain, map, idle };
    });
    const { walk, run, walkAgain, map, idle } = states;
    expect(walk.playerArt).toMatchObject({ motion: 'walk' });
    expect(Math.abs(walk.playerArt.yaw)).toBeCloseTo(Math.PI);
    expect(run.playerArt).toMatchObject({ motion: 'run' });
    expect(walkAgain.playerArt).toMatchObject({ motion: 'walk' });
    expect(map.playerArt).toMatchObject({ motion: 'idle' });
    expect(idle.playerArt).toMatchObject({ motion: 'idle' });
    const pos = state => state.player.pose.position.z;
    expect(pos(walk) - pos(run)).toBeGreaterThan((pos(start) - pos(walk)) * 1.4);
    expect(pos(walkAgain)).toBeCloseTo(pos(map), 3);
    expect(pos(map)).toBeCloseTo(pos(idle), 3);
    expect(idle.physics.characters).toBe(1);
  });
}
