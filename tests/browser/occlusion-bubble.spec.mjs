import { expect, test } from '@playwright/test';

for (const backend of ['webgl2', 'webgpu']) {
  test('F131 High exterior builds the bubble and shadow shaders on ' + backend, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 800, height: 600 });
    await page.goto('/models/manifest.json');
    const supported = await page.evaluate(async ({ backend, allowSoftware }) => {
      if (backend === 'webgl2') return Boolean(document.createElement('canvas').getContext('webgl2'));
      const adapter = await navigator.gpu?.requestAdapter();
      return Boolean(adapter && (allowSoftware || !adapter.info?.isFallbackAdapter));
    }, { backend, allowSoftware: process.env.OPENVICE_TEST_SOFTWARE_WEBGPU === '1' });
    test.skip(!supported, 'No usable ' + backend + ' adapter on this host.');

    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {
      if (message.type() === 'error' && !/404|Failed to load resource/.test(message.text())) errors.push(message.text());
      if (message.type() === 'warning' && /THREE\.|GL_INVALID|feedback loop/i.test(message.text())) errors.push(message.text());
    });
    const read = () => page.locator('#scene-diagnostics').evaluate(out => JSON.parse(out.textContent));
    const query = '/?inspect=1&start=props&time=day&quality=high' + (backend === 'webgl2' ? '&backend=webgl2' : '');
    await page.goto(query);
    await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 60_000 });
    await expect.poll(async () => {
      const s = await read();
      return s.frames >= 10 && s.physics.steps > 20 && !s.streaming.waitingForCollision && s.shadows.refreshes > 0;
    }, { timeout: 45_000 }).toBe(true);
    const s = await read();
    expect(s.backend).toBe(backend);
    expect(s.qualityTier).toBe('high');
    expect(s.shadows.enabled).toBe(true);
    expect(s.occlusionBubble.enabled).toBe(true);
    expect(errors).toEqual([]);
  });
}
