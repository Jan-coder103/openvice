import { test, expect } from '@playwright/test';
import { build } from 'vite';
import { resolve, join } from 'node:path';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';

let script, directory;
test.beforeAll(async () => {
  directory = await mkdtemp(join(tmpdir(), 'openvice-fog-'));
  const entry = join(directory, 'fixture.ts');
  const source = `
    import { Scene, Color, OrthographicCamera, Mesh, InstancedMesh, BoxGeometry,
      MeshBasicMaterial, Matrix4, RenderTarget, WebGPURenderer } from 'three/webgpu';
    import { createAtmosphereLayer } from ${JSON.stringify(resolve('src/rendering/atmosphere.ts'))};
    window.fogCheck = (async () => {
      const renderer = new WebGPURenderer({ forceWebGL: true, antialias: false });
      await renderer.init(); renderer.setSize(128, 64);
      document.body.append(renderer.domElement);
      const scene = new Scene(); scene.background = new Color('black');
      const camera = new OrthographicCamera(-24, 24, 12, -12, .1, 100);
      camera.position.set(212, 40, 100); camera.up.set(0, 0, -1); camera.lookAt(212, 0, 100);
      const geometry = new BoxGeometry(6, 2, 6);
      const material = new MeshBasicMaterial({ color: '#b02020' });
      const instances = new InstancedMesh(geometry, material, 2);
      instances.setMatrixAt(0, new Matrix4().makeTranslation(200, 0, 100));
      instances.setMatrixAt(1, new Matrix4().makeTranslation(224, 0, 100));
      scene.add(instances);
      const ordinary = new Mesh(geometry, material); ordinary.position.set(200, 0, 108); scene.add(ordinary);
      const atmosphere = createAtmosphereLayer(scene);
      const target = new RenderTarget(128, 64);
      const render = async (fog, focusX = 200, lightning = 0, reduced = false) => {
        atmosphere.update({ fog, lightning, thunder: 0 }, { x: focusX, z: 100 }, 'high', 0, reduced);
        await new Promise(resolve => requestAnimationFrame(resolve));
        renderer.setRenderTarget(target); renderer.render(scene, camera);
        const pixels = await renderer.readRenderTargetPixelsAsync(target, 0, 0, 128, 64);
        const pixel = (x, y) => Array.from(pixels.slice((y * 128 + x) * 4, (y * 128 + x) * 4 + 3));
        return { near: pixel(32, 32), far: pixel(96, 32), ordinary: pixel(32, 11) };
      };
      const clear = await render(0), foggy = await render(1);
      const moved = await render(1, 224), ended = await render(0, 224);
      const flashed = await render(0, 200, 1), reduced = await render(0, 200, 1, true);
      const result = { clear, foggy, moved, ended, flashed, reduced };
      atmosphere.dispose(); target.dispose(); geometry.dispose(); material.dispose(); instances.dispose(); renderer.dispose();
      return result;
    })();
  `;
  await writeFile(entry, source);
  const result = await build({ configFile: false, publicDir: false, logLevel: 'silent',
    resolve: { alias: { 'three/webgpu': resolve('node_modules/three/build/three.webgpu.js') } },
    build: { write: false, minify: false, lib: { entry, formats: ['es'], fileName: () => 'fixture.js' } },
  });
  script = (Array.isArray(result) ? result[0] : result).output.find(chunk => chunk.type === 'chunk' && chunk.isEntry).code;
});

test.afterAll(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });

test('F089 fog uses each instance position and preserves the player clear radius', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/__fog-position.html', route => route.fulfill({ contentType: 'text/html',
    body: '<!doctype html><script type="module" src="/__fog-position.js"></script>' }));
  await page.route('**/__fog-position.js', route => route.fulfill({ contentType: 'text/javascript', body: script }));
  await page.goto('/__fog-position.html');
  const result = await page.evaluate(() => window.fogCheck);
  await testInfo.attach('fog-pixels', { body: JSON.stringify(result, null, 2), contentType: 'text/plain' });
  expect(errors).toEqual([]);
  expect(result.clear.near[0]).toBeGreaterThan(50);
  expect(result.foggy.near).toEqual(result.clear.near);
  expect(result.foggy.ordinary).toEqual(result.clear.ordinary);
  expect(result.foggy.far).not.toEqual(result.clear.far);
  expect(result.moved.far).toEqual(result.clear.far);
  expect(result.moved.near).not.toEqual(result.clear.near);
  expect(result.ended).toEqual(result.clear);
  expect(result.flashed.near).not.toEqual(result.clear.near);
  expect(result.reduced).toEqual(result.clear);
});
