import {test, expect} from '@playwright/test';

test('normal startup shows real pending work and uncovers the scene when the worker finishes', async ({page}) => {
  await page.setViewportSize({width:800,height:600});
  await page.addInitScript(() => {
    const Native = window.Worker;
    let first = true;
    window.Worker = class extends Native {
      postMessage(...args) {
        if (first) {
          first = false;
          window.releaseTerrain = () => super.postMessage(...args);
          return;
        }
        return super.postMessage(...args);
      }
    };
  });
  await page.goto('/?backend=webgl2&quality=low');
  const status=page.locator('#scene-status');
  const splash=page.getByRole('region',{name:'Loading OpenVice'});
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await page.getByRole('button',{name:/Original island/}).click();
  await expect(splash.getByRole('status')).toContainText('0/',{timeout:20_000});
  expect(await status.getAttribute('data-state')).toBe('starting');
  await page.evaluate(()=>window.releaseTerrain());
  await expect(status).toHaveAttribute('data-state','running',{timeout:30_000});
  await expect(splash).toBeHidden();
});

test('exterior worker reuses prepared bytes after a scene restart without raising residency', async ({page}) => {
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.setViewportSize({width:800,height:600});
  await page.goto('/?backend=webgl2&inspect=1&start=downtown-drive&quality=low');
  const status=page.locator('#scene-status');
  const read=()=>page.locator('#scene-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await expect(status).toHaveAttribute('data-state','running',{timeout:30_000});
  const first=(await read()).streaming;
  expect(first.preparation.workerBuilds).toBeGreaterThan(0);
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(status).toHaveAttribute('data-state','stopped');
  await page.getByRole('button',{name:'Start scene'}).click();
  await expect(status).toHaveAttribute('data-state','running',{timeout:30_000});
  const next=(await read()).streaming;
  expect(next.preparation.cacheHits).toBeGreaterThan(first.preparation.cacheHits);
  expect(next.preparation.workerBuilds).toBe(first.preparation.workerBuilds);
  expect(next.preparation.bytes).toBeLessThanOrEqual(8*1024*1024);
  expect(next.peakResident).toBeLessThanOrEqual(16);
  expect(errors).toEqual([]);
});
