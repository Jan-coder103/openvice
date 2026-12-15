import { test, expect } from '@playwright/test';

for (const start of ['parking', 'motorcycle', 'boat', 'plane', 'helicopter']) {
  test(`F095 supplied engine plays in the main-world ${start} and releases on stop`, async ({ page }) => {
    test.setTimeout(180_000);
    const errors = [];
    const samples = new Set();
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => {
      if (request.url().includes('/audio/effects/engine/')) samples.add(new URL(request.url()).pathname);
    });
    await page.addInitScript(() => {
      let time = 0, index = 0;
      const queued = new Map();
      window.requestAnimationFrame = callback => { queued.set(++index, callback); return index; };
      window.cancelAnimationFrame = id => queued.delete(id);
      window.audioFrames = n => {
        for (let frame = 0; frame < n; frame++) {
          time += 1000 / 30;
          const callbacks = [...queued.values()]; queued.clear();
          for (const callback of callbacks) callback(time);
        }
      };
      window.audioContexts = [];
      window.sampleLoops = [];
      window.engineDecodes = 0;
      const create = AudioContext.prototype.createBufferSource;
      const decode = AudioContext.prototype.decodeAudioData;
      const decoded = new WeakSet();
      AudioContext.prototype.decodeAudioData = async function (...args) {
        const buffer = await decode.apply(this, args);
        decoded.add(buffer); window.engineDecodes++;
        return buffer;
      };
      AudioContext.prototype.createBufferSource = function (...args) {
        if (!window.audioContexts.includes(this)) window.audioContexts.push(this);
        const source = create.apply(this, args);
        const start = source.start.bind(source);
        const stop = source.stop.bind(source);
        source.start = (...params) => {
          if (source.loop && decoded.has(source.buffer)) window.sampleLoops.push({ source, stopped: false });
          return start(...params);
        };
        source.stop = (...params) => {
          const entry = window.sampleLoops.find(entry => entry.source === source);
          if (entry) entry.stopped = true;
          return stop(...params);
        };
        return source;
      };
    });
    const frames = n => page.evaluate(n => window.audioFrames(n), n);
    const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
    await page.goto(`/?inspect=1&start=${start}&backend=webgl2&quality=balanced`);
    const status = page.locator('#scene-status');
    await expect(status).toHaveAttribute('data-state', /^(running|failed)$/);
    await expect(status).toHaveAttribute('data-state', 'running');
    await frames(6);
    expect(samples.size).toBe(0);
    await page.keyboard.press('e');
    await frames(8);
    await expect.poll(async () => { await frames(1); return (await read()).audio?.engineVoices; }, { timeout: 30_000 }).toBe(1);
    expect((await read()).audio).toMatchObject({ playerEngine: 'samples', engineError: null });
    expect(samples.size).toBe(16);
    expect(await page.evaluate(() => window.engineDecodes)).toBe(16);
    expect(await page.evaluate(() => window.sampleLoops.length)).toBe(10);
    await page.keyboard.down('w'); await frames(8); await page.keyboard.up('w');
    await page.getByRole('button', { name: 'Mute game sounds' }).click();
    await frames(1);
    expect((await read()).audio.muted).toBe(true);
    await page.getByRole('button', { name: 'Unmute game sounds' }).click();
    if (start === 'parking' || start === 'motorcycle') {
      await page.keyboard.down('s'); await frames(12); await page.keyboard.up('s');
      await page.keyboard.press('e'); await frames(8);
      expect((await read()).interaction.mounted).toBe(null);
      expect(await page.evaluate(() => window.sampleLoops.every(entry => entry.stopped))).toBe(true);
    }
    await page.locator('#stop-scene').click();
    await expect(status).toHaveAttribute('data-state', 'stopped');
    expect(await page.evaluate(() => window.sampleLoops.every(entry => entry.stopped))).toBe(true);
    await expect.poll(() => page.evaluate(() => window.audioContexts.every(context => context.state === 'closed'))).toBe(true);
    expect(errors).toEqual([]);
  });
}
