import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { createIslandDraft, applyBrush } from '../../src/editor/map.ts';

const B=(page,name)=>page.getByRole('button',{name,exact:true});

test('City Editor replaces old title links and retains legacy JSON import, export and city-library actions',async({page})=>{
  test.setTimeout(180000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  const map=createIslandDraft(123);map.name='Legacy Backup';
  for(const x of [-36,0,36])applyBrush(map,{x,z:0},32,'land');
  map.props.push({kind:'minivan',point:{x:12,z:12},yaw:0});
  map.spawn={x:0,z:0};map.regions.push({density:3,points:[{x:-30,z:-24},{x:30,z:-24},{x:30,z:-12},{x:-30,z:-12}]});
  const raw=JSON.stringify(map);
  await page.setViewportSize({width:1440,height:900});
  await page.addInitScript(saved=>{localStorage.setItem('openvice.custom-map.v1',saved);localStorage.setItem('openvice.progress','sentinel');},raw);
  await page.goto('/?inspect=1&backend=webgl2&quality=balanced');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await B(page,'Exit').click();
  await expect(B(page,'Map editor')).toHaveCount(0);await expect(B(page,'Play custom map')).toHaveCount(0);
  await B(page,'City editor (3D)').click();
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const ready=async()=>expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:60000});
  // Import actual v1 JSON bytes into a new v2 copy, not the old save slot.
  await page.getByLabel('City JSON file').setInputFiles({name:'legacy.json',mimeType:'application/json',buffer:Buffer.from(raw)});await ready();
  await expect(root).toHaveAttribute('data-placements','1');
  const download=page.waitForEvent('download');await B(page,'Export').click();
  const file=await download,exported=JSON.parse(await readFile(await file.path(),'utf8'));
  expect(exported.version).toBe(2);expect(exported.extent).toBe(192);expect(exported.migratedFrom).toBe(1);
  expect(exported.placements[0].assetId).toBe('legacy:minivan');expect(exported.zones[0].kind).toBe('vegetation');
  await B(page,'Cities').click();
  await B(page,'Compile check Legacy Backup').click();
  await expect(page.locator('.city-editor__status')).toContainText(/Compiled \d+ chunks/);
  page.once('dialog',d=>d.accept('Backed up island'));await B(page,'Rename Legacy Backup').click();
  await expect(page.locator('.city-editor__status')).toContainText('City renamed');
  await expect(page.getByLabel('City name',{exact:true})).toHaveValue('Backed up island');await expect(B(page,'Undo')).toBeEnabled();
  await B(page,'Undo').click();await expect(page.getByLabel('City name',{exact:true})).toHaveValue('Legacy Backup');
  await B(page,'Redo').click();await expect(page.getByLabel('City name',{exact:true})).toHaveValue('Backed up island');
  // Library reload refreshes its current row labels after metadata edits.
  await B(page,'Cities').click();await B(page,'Cities').click();
  await B(page,'Copy Backed up island').click();await ready();
  await expect(page.getByLabel('City name',{exact:true})).toHaveValue('Backed up island copy');await expect(root).toHaveAttribute('data-placements','1');
  await B(page,'Cities').click();
  page.once('dialog',d=>d.dismiss());await B(page,'Delete Backed up island').click();
  await expect(B(page,'Backed up island · 192 m')).toBeVisible();
  page.once('dialog',d=>d.accept());await B(page,'Delete Backed up island').click();
  await expect(B(page,'Backed up island · 192 m')).toHaveCount(0);
  page.once('dialog',d=>d.accept());await B(page,'Delete Backed up island copy').click();
  await expect(c).toHaveCount(0,{timeout:30000});await expect(B(page,'Backed up island copy · 192 m')).toHaveCount(0);
  await B(page,'Main menu').click();await B(page,'City editor (3D)').click();
  await expect(page.getByText('No cities yet.')).toBeVisible();
  expect(await page.evaluate(()=>localStorage.getItem('openvice.custom-map.v1'))).toBe(raw);
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel');
  expect(errors).toEqual([]);
});
