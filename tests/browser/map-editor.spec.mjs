import { expect,test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('F075 authors, exports, imports and plays a custom island without changing the original game',async({page})=>{
  await page.setViewportSize({width:1150,height:770});
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>{
    let id=0,t=0;const frames=new Map();
    window.requestAnimationFrame=cb=>{frames.set(++id,cb);return id;};
    window.cancelAnimationFrame=key=>frames.delete(key);
    window.testFrame=(count,keys=[])=>{
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keydown',{code,bubbles:true}));
      for(let i=0;i<count;i++){
        const work=[...frames.values()];frames.clear();t+=1000/30;
        for(const cb of work)cb(t);
      }
      for(const code of keys)window.dispatchEvent(new KeyboardEvent('keyup',{code,bubbles:true}));
    };
    localStorage.setItem('openvice.progress','original sentinel');
  });
  const scene=page.locator('#scene-status');
  const advance=(n,keys=[])=>page.evaluate(([n,k])=>window.testFrame(n,k),[n,keys]);
  await page.goto('/?inspect=1&backend=webgl2&quality=low');
  await expect(scene).toHaveAttribute('data-state',/^(running|failed)$/,{timeout:20000});
  if(await scene.getAttribute('data-state')==='failed'){
    test.skip(!await page.evaluate(()=>Boolean(document.createElement('canvas').getContext('webgl2'))),'No usable WebGL 2.');
  }
  await expect(scene).toHaveAttribute('data-state','running');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Exit',exact:true}).click();
  await page.getByRole('button',{name:'Map editor',exact:true}).click();
  const editor=page.getByRole('region',{name:'OpenVice map editor'});
  const canvas=page.getByLabel('Map canvas');
  await expect(editor).toBeVisible();
  await expect(page.getByLabel('Brush radius')).toHaveValue('12');
  const convert=async([x,z])=>{
    const rect=await canvas.boundingBox(),s=Math.min(rect.width,rect.height)/192;
    return [rect.x+rect.width/2+x*s,rect.y+rect.height/2+z*s];
  };
  const dot=async(x,z)=>page.mouse.click(...await convert([x,z]));
  const drag=async(points)=>{
    await page.mouse.move(...await convert(points[0]));await page.mouse.down();
    for(const p of points.slice(1)) await page.mouse.move(...await convert(p),{steps:6});
    await page.mouse.up();
  };
  const tool=(name)=>page.getByRole('button',{name,exact:true}).click();
  const radius=async(value)=>page.getByLabel('Brush radius').fill(String(value));
  await page.mouse.move(...await convert([0,0]));
  await page.keyboard.down('Shift');await page.mouse.wheel(0,-100);await page.keyboard.up('Shift');
  await expect(page.getByLabel('Brush radius')).toHaveValue('14');
  await radius(36);await drag([[-53,0],[-24,0],[0,0],[24,0],[53,0]]);
  await tool('Grass');await radius(9);await dot(0,-20);await dot(78,70);
  await tool('Raise terrain');await radius(6);await drag([[-38,20],[-36,22],[-34,21]]);
  await tool('Undo');await tool('Redo');
  await tool('Main road');for(const [x,z] of [[-45,0],[-18,-1],[19,2],[50,0]])await dot(x,z);
  await tool('Finish shape');
  await tool('Side road');await dot(13,25);await dot(12,13);await dot(11,2);await tool('Finish shape');
  await tool('Place prop');await dot(-30,-20);
  await page.getByLabel('Prop model').selectOption('minivan');
  await dot(2,15);
  await tool('Select / move');await dot(-30,-20);
  await page.keyboard.press('e');
  await tool('Vegetation lasso');await tool('Dense');await drag([[22,-26],[45,-26],[45,-13],[22,-13],[22,-26]]);
  await tool('Start point');await dot(4.4,15);
  await page.getByRole('textbox',{name:'Map name'}).fill('Test Keys');
  await page.getByRole('textbox',{name:'Map name'}).press('Tab');
  await tool('Save locally');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('openvice.custom-map.v1')));
  expect(saved.name).toBe('Test Keys');
  expect(saved.land.at(-1)).toBe(0);
  expect(Math.max(...saved.heights)).toBeGreaterThan(.3);
  expect(saved.roads.map(r=>r.kind)).toEqual(['main','side']);
  expect(saved.props.map(p=>p.kind)).toEqual(['house','minivan']);
  expect(Math.abs(saved.props[0].yaw)).toBeGreaterThan(.2);
  expect(saved.regions[0].density).toBe(3);
  const downloading=page.waitForEvent('download');await tool('Export JSON');
  const download=await downloading;
  const bytes=await readFile(await download.path());
  expect(JSON.parse(bytes.toString())).toEqual(saved);
  // Load the exported bytes through the real file picker.
  await page.getByLabel('Map JSON file').setInputFiles({name:'keys.json',mimeType:'application/json',buffer:bytes});
  await expect(editor.getByRole('status')).toContainText('Map imported');
  await advance(1);
  if(process.env.OPENVICE_EDITOR_SHOTS)await editor.screenshot({path:process.env.OPENVICE_EDITOR_SHOTS+'/editor.png'});
  await tool('Test map');
  await expect(page.getByRole('region',{name:'Custom map sandbox'})).toBeVisible({timeout:20000});
  await expect(page.locator('#custom-map-diagnostics')).toHaveAttribute('data-preparation','worker');
  const stats=()=>page.locator('#custom-map-diagnostics').evaluate(out=>JSON.parse(out.textContent));
  await advance(6);
  const start=await stats();
  // The custom scene starts at the same fixed Low preset as the original island.
  const scale=await page.locator('#world-view > canvas').evaluate(canvas=>canvas.width/canvas.clientWidth);
  expect(scale).toBeCloseTo(.75);
  if(process.env.OPENVICE_EDITOR_SHOTS)await page.getByLabel('Main world view').screenshot({path:process.env.OPENVICE_EDITOR_SHOTS+'/custom-map.png'});
  expect(start.lanes).toBeGreaterThanOrEqual(6);
  expect(start.invalidRoads).toBe(0);
  expect(start.plantCount).toBeGreaterThan(0);
  expect(start.traffic.length).toBeGreaterThan(0);
  await advance(18);
  expect((await stats()).traffic).not.toEqual(start.traffic);
  await advance(2,['KeyE']);
  expect((await stats()).driving).toBeTruthy();
  const mounted=await stats();
  await advance(35,['KeyW']);
  const driven=await stats();
  expect(Math.hypot(driven.position.x-mounted.position.x,driven.position.z-mounted.position.z)).toBeGreaterThan(.65);
  await page.keyboard.press('Escape');
  await expect(editor).toBeVisible({timeout:20000});
  await expect(page.getByRole('textbox',{name:'Map name'})).toHaveValue('Test Keys');
  await tool('Main menu');
  await tool('Play custom map');
  await expect(page.getByRole('region',{name:'Custom map sandbox'})).toBeVisible({timeout:20000});
  await expect(page.locator('#custom-map-diagnostics')).toHaveAttribute('data-preparation','cache');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button',{name:'Start game',exact:true})).toBeVisible();
  await tool('Start game');
  await expect(scene).toHaveAttribute('data-state','running');
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('original sentinel');
  expect(errors).toEqual([]);
});
