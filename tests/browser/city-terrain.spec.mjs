import { test, expect } from '@playwright/test';
import { createIslandDraft, applyBrush } from '../../src/editor/map.ts';
const button=(page,name)=>page.getByRole('button',{name,exact:true});
async function enter(page){
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await button(page,'Exit').click();await button(page,'City editor (3D)').click();
}
const ready=async c=>expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});
async function center(c){const b=await c.boundingBox();return {x:b.x+b.width/2,y:b.y+b.height/2};}
async function drag(page,c,dx=0,dy=0,xoff=0,yoff=0){
  const at=await center(c);await page.mouse.move(at.x+xoff,at.y+yoff);await page.mouse.down();
  if(dx||dy)await page.mouse.move(at.x+xoff+dx,at.y+yoff+dy,{steps:10});
  await page.mouse.up();
}
async function saved(page){
  await button(page,'Save').click();await expect(page.locator('.city-editor__status')).toContainText('City saved');
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const req=indexedDB.open('openvice-cities',1);
    req.onerror=()=>reject(req.error);req.onsuccess=()=>{
      const db=req.result,q=db.transaction('cities','readonly').objectStore('cities').getAll();
      q.onsuccess=()=>{db.close();resolve(JSON.parse(q.result.sort((a,b)=>b.summary.updatedAt-a.summary.updatedAt)[0].json));};q.onerror=()=>reject(q.error);
    };
  }));
}
test('F135 actual terrain toolbar, drag transaction, cancel, undo/redo, paint, grade and saved parity',async({page})=>{
  test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await enter(page);await page.getByLabel('New city name').fill('Terraform Bay');await button(page,'Create city').click();
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  await ready(c);await button(page,'Top down').click();
  const toolbar=page.getByRole('navigation',{name:'City tools'});
  const checkIcons=async()=>{
    // F137 distinguishes actual tool buttons from asset-catalog entry
    // buttons with footprint thumbnails. Both must retain accessible labels.
    const buttons=toolbar.locator('button.city-editor__tool');const count=await buttons.count();expect(count).toBeGreaterThan(0);
    const entries=toolbar.locator('button.city-editor__object'),entryCount=await entries.count();
    expect(await toolbar.getByRole('button').count()).toBe(count+entryCount);
    await expect(entries.locator('canvas.city-editor__thumb[aria-hidden="true"]')).toHaveCount(entryCount);
    expect(await entries.evaluateAll(nodes=>nodes.every(node=>node.querySelector('span')?.textContent?.trim()))).toBe(true);
    for(let i=0;i<count;i++){await expect(buttons.nth(i).locator('svg[aria-hidden="true"]')).toHaveCount(1);await expect(buttons.nth(i).locator('span')).not.toBeEmpty();}
  };
  await checkIcons();await button(page,'Objects').click();await checkIcons();await button(page,'← Tools').click();
  await button(page,'Demolish').click();await checkIcons();await button(page,'← Tools').click();
  await button(page,'Terrain').click();await checkIcons();await button(page,'Add land').click();
  await page.getByLabel('Brush radius').fill('56');await drag(page,c,120,0,-60);await ready(c);
  await expect(root).toHaveAttribute('data-revision','2');
  const land=await saved(page);expect(land.tiles.length).toBeGreaterThan(0);
  await button(page,'Raise').click();await page.getByLabel('Brush radius').fill('24');await page.getByLabel('Strength').fill('100');
  await drag(page,c,35,0,-15);await ready(c);await expect(root).toHaveAttribute('data-revision','3');
  const raised=await saved(page);expect(Math.max(...raised.tiles.flatMap(t=>t.heights))).toBeGreaterThan(.25);
  await button(page,'Undo').click();await ready(c);expect((await saved(page)).tiles).toEqual(land.tiles);
  await button(page,'Redo').click();await ready(c);expect((await saved(page)).tiles).toEqual(raised.tiles);
  await button(page,'Lower').click();const r=await center(c);await page.mouse.move(r.x,r.y);await page.mouse.down();await page.mouse.move(r.x+25,r.y,{steps:5});
  await expect(root).toHaveAttribute('data-brush','active');await page.keyboard.press('Escape');await page.mouse.up();expect((await saved(page)).tiles).toEqual(raised.tiles);
  await button(page,'Terrain').click();await button(page,'Level').click();await button(page,'Sample height').click();await drag(page,c);
  await expect(page.locator('.city-editor__status')).toContainText('Sampled');
  await page.getByLabel('Target height (m)').fill('5');await page.getByLabel('Target height (m)').press('Tab');
  await page.getByLabel('Brush falloff').selectOption('hard');await drag(page,c);await ready(c);
  const leveled=await saved(page);expect(leveled.tiles.some(t=>t.heights.includes(5))).toBeTruthy();
  await button(page,'Slope').click();await page.getByLabel('Grade (%)').fill('15');await page.getByLabel('Grade (%)').press('Tab');await drag(page,c);await ready(c);
  await button(page,'Smooth').click();await drag(page,c);await ready(c);
  await button(page,'Paint').click();await page.getByLabel('Terrain material').selectOption('grass');await page.getByLabel('Brush radius').fill('40');await drag(page,c);await ready(c);
  const painted=await saved(page);expect(painted.tiles.some(t=>t.surfaces.some((n,i)=>i%2===0&&n===2))).toBeTruthy();
  await button(page,'Remove land').click();await page.getByLabel('Brush radius').fill('12');await drag(page,c);await ready(c);
  const lake=await saved(page);expect(lake.tiles).not.toEqual(painted.tiles);
  await button(page,'Undo').click();await ready(c);expect((await saved(page)).tiles).toEqual(painted.tiles);await button(page,'Redo').click();await ready(c);
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);await button(page,'City editor (3D)').click();await button(page,'Terraform Bay · 512 m').click();await ready(c);
  expect((await saved(page)).tiles).toEqual(lake.tiles);expect(errors).toEqual([]);
});
test('F135 protected legacy road blocks full stroke; safe terrain edited and actual sandbox runs',async({page})=>{
  test.setTimeout(180000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const map=createIslandDraft(934);map.name='Protected Bay';
  for(const x of [-36,0,36])applyBrush(map,{x,z:0},40,'land');
  map.roads.push({kind:'main',points:[{x:-45,z:0},{x:45,z:0}]});map.props.push({kind:'house',point:{x:14,z:18},yaw:0});map.spawn={x:-25,z:5};
  await page.addInitScript(m=>{localStorage.setItem('openvice.custom-map.v1',JSON.stringify(m));localStorage.setItem('openvice.progress','sentinel');},map);
  await enter(page);await button(page,'Migrate saved island').click();
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  await ready(c);await expect(c).toHaveAttribute('data-assets','1',{timeout:60000});
  await button(page,'Top down').click();await button(page,'Terrain').click();await button(page,'Remove land').click();await drag(page,c);
  await expect(page.locator('.city-editor__status')).toContainText('Protected road');await expect(root).toHaveAttribute('data-revision','1');
  await button(page,'Level').click();await page.getByLabel('Brush radius').fill('12');
  await page.getByLabel('Strength').fill('100');await page.getByLabel('Brush falloff').selectOption('hard');
  await page.getByLabel('Target height (m)').fill('2.5');await page.getByLabel('Target height (m)').press('Tab');
  await drag(page,c,0,0,0,-110);await ready(c);
  await expect(root).toHaveAttribute('data-revision','2');
  await button(page,'Start point').click();await drag(page,c,0,0,0,-110);
  await expect(root).toHaveAttribute('data-revision','3');
  await button(page,'Test map').click();await expect(page.getByRole('region',{name:'Custom map sandbox'})).toBeVisible({timeout:60000});
  await expect(page.locator('#custom-map-diagnostics')).toContainText('"invalidRoads":0');
  await expect.poll(async()=>JSON.parse(await page.locator('#custom-map-diagnostics').textContent()).position.y).toBeGreaterThan(2.5);
  await page.keyboard.down('w');await page.waitForTimeout(600);await page.keyboard.up('w');
  await expect.poll(async()=>JSON.parse(await page.locator('#custom-map-diagnostics').textContent()).position.y).toBeGreaterThan(2.5);
  await button(page,'Leave custom map').click();await ready(c);
  await button(page,'Main menu').click();await expect(c).toHaveCount(0);
  expect(await page.evaluate(()=>localStorage.getItem('openvice.custom-map.v1'))).toBe(JSON.stringify(map));
  expect(await page.evaluate(()=>localStorage.getItem('openvice.progress'))).toBe('sentinel');expect(errors).toEqual([]);
});
