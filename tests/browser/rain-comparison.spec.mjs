import { expect,test } from '@playwright/test';
import { readFile,writeFile } from 'node:fs/promises';

test('one rain comparison download contains both styles, controls and full frame traces',async({page})=>{
  test.setTimeout(110_000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  await page.setViewportSize({width:640,height:480});
  const gpu=process.env.OPENVICE_RAIN_WEBGPU;
  await page.goto('/?profile=rain-comparison'+(gpu ? '&reflections=fast' : '&backend=webgl2'));
  const status=page.locator('#profiling-status');
  await expect(status).toHaveAttribute('data-phase','complete',{timeout:95_000});
  const exported=page.waitForEvent('download');
  await page.getByRole('button',{name:'Download benchmark JSON'}).click();
  const file=await exported;
  const result=JSON.parse(await readFile(await file.path(),'utf8'));
  if (process.env.OPENVICE_RAIN_REPORT) await writeFile(process.env.OPENVICE_RAIN_REPORT,JSON.stringify(result));
  expect(file.suggestedFilename()).toBe('openvice-rain-comparison.json');
  expect(result.format).toBe('openvice-rain-comparison-v1');
  expect(result.runs.map(run=>run.style)).toEqual(['original','revised','revised','original']);
  expect(result.backend).toBe(gpu ? 'webgpu' : 'webgl2');
  const first=result.runs[0].scene;
  for(const run of result.runs){
    expect(run.trace.frames.length).toBeGreaterThan(2);
    expect(run.cpuRainMs.samples).toBeGreaterThan(2);
    expect(run.scene.precipitation).toBe(first.precipitation);
    expect(run.scene.camera.target).toEqual(first.camera.target);
    if(gpu) expect(run.scene.reflections).toBe('active');
  }
  expect(result.runs[1].scene.streaks).toBeLessThan(first.streaks);
  expect(result.runs[1].scene.sheltered).toBe(true);
  expect(result.runs[0].scene.sheltered).toBe(false);
  expect(errors).toEqual([]);
});
