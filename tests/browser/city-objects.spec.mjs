import { test, expect } from '@playwright/test';
import { createCity, cityJSON } from '../../src/editor/city.ts';

const button = (page, name) => page.getByRole('button', { name, exact: true });

test('F137 catalog search, place, select, duplicate, line and seeded scatter', async ({ page }) => {
  test.setTimeout(120000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state', 'running', { timeout: 60000 });
  await page.keyboard.press('Escape');
  await button(page, 'Exit').click();
  await button(page, 'City editor (3D)').click();
  await page.getByLabel('New city name').fill('F137 Bay');
  await button(page, 'Create city').click();
  const root = page.getByRole('region', { name: 'OpenVice 3D city editor' });
  const canvas = page.getByLabel('City 3D viewport');
  await expect(canvas).toBeVisible({ timeout: 60000 });
  const box = await canvas.boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await button(page, 'Terrain').click();
  await button(page, 'Add land').click();
  await page.mouse.click(cx, cy);
  await expect(canvas).toHaveAttribute('data-tiles', '4', { timeout: 30000 });
  await page.mouse.move(cx, cy);
  await page.mouse.wheel(0, -1100);
  await button(page, '← Tools').click();
  await button(page, 'Objects').click();
  // Full catalog is searchable; no starter-only list any more.
  await expect(root).toHaveAttribute('data-object-results', '274');
  await page.getByLabel('Search assets').fill('palm');
  await page.locator('[data-asset="palm-tree-a307da"]').click();
  const placeBox = await canvas.boundingBox();
  const px = placeBox.x + placeBox.width / 2, py = placeBox.y + placeBox.height / 2;
  await expect.poll(async () => {
    await page.mouse.move(px, py);
    await page.mouse.move(px + 1, py + 1);
    return root.getAttribute('data-ghost');
  }, { timeout: 20000 }).toBe('valid');
  await page.mouse.click(px + 1, py + 1);
  await expect(root).toHaveAttribute('data-placements', '1');
  await expect(root).toHaveAttribute('data-selected-origin', 'manual');
  await button(page, 'Duplicate').click();
  await expect(root).toHaveAttribute('data-placements', '2');
  await button(page, 'Rotate +15°').click();
  await button(page, 'Undo').click();
  await button(page, 'Redo').click();
  // Line brush: two clicks, one transaction.
  await button(page, 'Line').click();
  await page.mouse.click(px - 120, py + 90);
  await page.mouse.click(px + 120, py + 90);
  await expect.poll(async () => Number(await root.getAttribute('data-placements'))).toBeGreaterThan(2);
  const afterLine = Number(await root.getAttribute('data-placements'));
  await button(page, 'Undo').click();
  await expect(root).toHaveAttribute('data-placements', '2');
  await button(page, 'Redo').click();
  await expect(root).toHaveAttribute('data-placements', String(afterLine));
  // Seeded area scatter with the same vegetation asset.
  await button(page, 'Area scatter').click();
  await page.mouse.click(px, py - 110);
  await expect.poll(async () => Number(await root.getAttribute('data-placements')))
    .toBeGreaterThan(afterLine);
  // Role filter finds vehicle spawns; actor markers are inert metadata.
  await page.getByLabel('Asset role filter').selectOption('vehicle-spawn');
  await page.getByLabel('Search assets').fill('minivan');
  await expect(page.locator('[data-asset="family-minivan-924de0"]')).toBeVisible();
  await page.getByLabel('Asset role filter').selectOption('actor-marker');
  await page.getByLabel('Search assets').fill('cat');
  await expect(page.locator('[data-asset="arched-black-cat-407cf6"]')).toBeVisible();
  await button(page, 'Save').click();
  await button(page, 'Main menu').click();
  await expect(canvas).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Editor shortcuts, main Select move, exact undo and zoom-independent start marker',async({page},testInfo)=>{
  test.setTimeout(180000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const city=createCity(512,'Move Bay',142,'city-editor-polish');
  for(const tx of [3,4])for(const tz of [3,4])city.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await button(page,'Exit').click();await button(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'move.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(city))});
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const marker=page.getByRole('img',{name:'Player start point'});
  await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});
  await expect(marker).not.toBeVisible();
  await button(page,'Top down').click();
  async function screen(point){
    const box=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));
    const span=cam.distance*2*Math.tan(24*Math.PI/180)/box.height;
    return {x:box.x+box.width/2+(point.x-cam.x)/span,y:box.y+box.height/2+(point.z-cam.z)/span};
  }
  async function click(point){const p=await screen(point);await page.mouse.click(p.x,p.y);}
  async function hover(point){const p=await screen(point);await page.mouse.move(p.x,p.y);await page.mouse.move(p.x+1,p.y+1);}
  await button(page,'Terrain').click();await button(page,'Start point').click();
  await click({x:-16,z:-14});await expect(marker).toBeVisible();
  const spawn=JSON.parse(await c.getAttribute('data-spawn'));
  expect(Math.hypot(spawn.x+16,spawn.z+14)).toBeLessThan(2);
  const markerBox=await marker.boundingBox();
  await hover({x:0,z:0});await page.mouse.wheel(0,-1100);await expect.poll(async()=>JSON.parse(await c.getAttribute('data-camera')).distance).toBeLessThan(80);
  await expect(marker).toBeVisible();expect((await marker.boundingBox()).width).toBeCloseTo(markerBox.width,0);
  await button(page,'Undo').click();await expect(marker).not.toBeVisible();
  await button(page,'Redo').click();await expect(marker).toBeVisible();expect(JSON.parse(await c.getAttribute('data-spawn'))).toEqual(spawn);
  await button(page,'← Tools').click();await button(page,'Objects').click();await button(page,'Minivan (legacy)').click();
  const initial={x:-12,z:6};await expect.poll(async()=>{await hover(initial);return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await page.keyboard.press('q');const leftYaw=Number(await root.getAttribute('data-preview-yaw'));
  await page.keyboard.press('e');expect(Number(await root.getAttribute('data-preview-yaw'))).toBeGreaterThan(leftYaw);
  await page.keyboard.press('q');const placedYaw=Number(await root.getAttribute('data-preview-yaw'));
  await click(initial);await expect(root).toHaveAttribute('data-placements','1');
  const id=await root.getAttribute('data-selected');const before=JSON.parse(await root.getAttribute('data-selected-pose'));
  expect(before.yaw).toBeCloseTo(placedYaw,8);
  await expect(c).toHaveAttribute('data-assets','1',{timeout:30000});
  await button(page,'Cancel / Esc').click();
  await expect.poll(async()=>{await click(before.point);return root.getAttribute('data-selected');}).toBe(id);
  await expect(button(page,'Move')).toBeVisible();
  await page.keyboard.press('e');expect(JSON.parse(await root.getAttribute('data-selected-pose')).yaw).toBeCloseTo(before.yaw+Math.PI/12,6);
  await page.keyboard.press('q');expect(JSON.parse(await root.getAttribute('data-selected-pose')).yaw).toBeCloseTo(before.yaw,6);
  const beforeMove=JSON.parse(await root.getAttribute('data-selected-pose'));
  await button(page,'Move').click();const dest={x:13,z:8};
  await expect.poll(async()=>{await hover(dest);return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await click(dest);await expect(page.locator('.city-editor__status')).toContainText('Object moved');
  const moved=JSON.parse(await root.getAttribute('data-selected-pose'));
  expect(Math.hypot(moved.point.x-dest.x,moved.point.z-dest.z)).toBeLessThan(2);
  expect(moved.yaw).toBeCloseTo(before.yaw,6);await expect(root).toHaveAttribute('data-selected',id);
  await expect(root).toHaveAttribute('data-placements','1');await expect(c).toHaveAttribute('data-assets','1');
  await button(page,'Undo').click();await expect(c).toHaveAttribute('data-terrain-ready','true');await expect.poll(async()=>{await click(before.point);return root.getAttribute('data-selected');}).toBe(id);
  expect(JSON.parse(await root.getAttribute('data-selected-pose'))).toEqual(beforeMove);
  await button(page,'Redo').click();await expect(c).toHaveAttribute('data-terrain-ready','true');await expect.poll(async()=>{await click(moved.point);return root.getAttribute('data-selected');}).toBe(id);
  expect(JSON.parse(await root.getAttribute('data-selected-pose'))).toEqual(moved);
  await page.keyboard.press('m');await hover({x:0,z:16});await page.keyboard.press('Escape');
  await expect.poll(async()=>{await click(moved.point);return root.getAttribute('data-selected');}).toBe(id);
  expect(JSON.parse(await root.getAttribute('data-selected-pose'))).toEqual(moved);
  await button(page,'Preview').click();await expect(marker).not.toBeVisible();
  await button(page,'Return to editor').click();await expect(marker).toBeVisible();
  await button(page,'Save').click();await button(page,'Main menu').click();await expect(c).toHaveCount(0);await expect(marker).toHaveCount(0);
  await button(page,'City editor (3D)').click();await button(page,'Move Bay · 512 m').click();
  await expect(marker).toBeVisible({timeout:30000});expect(JSON.parse(await c.getAttribute('data-spawn'))).toEqual(spawn);
  await button(page,'Top down').click();await hover({x:0,z:0});await page.mouse.wheel(0,-1100);
  await expect.poll(async()=>JSON.parse(await c.getAttribute('data-camera')).distance).toBeLessThan(80);
  await expect(c).toHaveAttribute('data-assets','1');await expect.poll(async()=>{await click(moved.point);return root.getAttribute('data-selected');}).toBe(id);
  expect(JSON.parse(await root.getAttribute('data-selected-pose'))).toEqual(moved);
  await page.screenshot({path:testInfo.outputPath('editor-start-moved.png')});
  expect(errors).toEqual([]);
});
