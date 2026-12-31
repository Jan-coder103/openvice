import { test,expect } from '@playwright/test';
import { createCity,cityJSON } from '../../src/editor/city.ts';
import { ASSET_PREFERENCES_KEY } from '../../src/editor/city-asset-browser.ts';
const button=(page,name)=>page.getByRole('button',{name,exact:true});

test('F144 real editor: complete paged artwork, favorites, recent, eyedropper and saved pose',async({page},testInfo)=>{
  test.setTimeout(240000);
  const errors=[],models=[],sheets=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.url().endsWith('.glb'))models.push(r.url());if(r.url().includes('/editor-thumbnails/'))sheets.push(r.url());});
  await page.setViewportSize({width:1440,height:900});
  const city=createCity(512,'Catalog Bay',144,'city-asset-browser');
  for(const tx of [3,4])for(const tz of [3,4])city.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await button(page,'Exit').click();await button(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'catalog.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(city))});
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const cards=page.locator('[data-asset]'),search=page.getByLabel('Search assets');
  await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});
  await button(page,'Top down').click();
  await page.mouse.move(650,350);await page.mouse.wheel(0,-1100);await expect.poll(async()=>JSON.parse(await c.getAttribute('data-camera')).distance).toBeLessThan(80);
  const beforeModelCount=models.length;
  const cold=Date.now();await button(page,'Objects').click();
  await expect(root).toHaveAttribute('data-object-results','274');
  await expect(page.locator('[data-asset] .city-editor__thumb[data-loaded=true]').first()).toBeVisible({timeout:20000});
  console.log('Cold catalog first visible thumbnail (software browser, ms):',Date.now()-cold);
  const seen=new Set();
  for(let i=0;i<18;i++){
    const current=await cards.evaluateAll(els=>els.map(e=>e.dataset.asset));
    expect(current.length).toBeLessThanOrEqual(16);for(const id of current)seen.add(id);
    if(i<17)await button(page,'Next ›').click();
  }
  expect(seen.size).toBe(274);
  expect(models.length).toBe(beforeModelCount);
  expect(new Set(sheets).size).toBeLessThanOrEqual(18);
  await search.fill('palm');
  const palm=page.locator('[data-asset="palm-tree-a307da"]');
  await expect(palm).toBeVisible();
  await expect(palm.locator('.city-editor__thumb')).toHaveAttribute('data-loaded','true',{timeout:20000});
  await page.getByRole('button',{name:'Favorite Palm Tree',exact:true}).click();
  await search.fill('');
  await button(page,'Favorites').click();
  await expect(cards).toHaveCount(1);await expect(palm).toBeVisible();
  await palm.click();
  await page.getByLabel('Object scale').selectOption('1.5');
  await c.focus();await page.keyboard.press('e');
  async function screen(point){
    const box=await c.boundingBox(),cam=JSON.parse(await c.getAttribute('data-camera'));
    const span=cam.distance*2*Math.tan(24*Math.PI/180)/box.height;
    return {x:box.x+box.width/2+(point.x-cam.x)/span,y:box.y+box.height/2+(point.z-cam.z)/span};
  }
  async function click(point){const p=await screen(point);await page.mouse.click(p.x,p.y);}
  async function hover(point){const p=await screen(point);await page.mouse.move(p.x,p.y);await page.mouse.move(p.x+1,p.y+1);}
  await expect.poll(async()=>{await hover({x:-10,z:-8});return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await click({x:-10,z:-8});await expect(root).toHaveAttribute('data-placements','1');
  const pose=JSON.parse(await root.getAttribute('data-selected-pose'));expect(pose.yaw).toBeGreaterThan(0);expect(pose.yaw).toBeLessThan(Math.PI/12);
  await expect(c).toHaveAttribute('data-assets','1',{timeout:30000});
  const revision=await root.getAttribute('data-revision');
  await button(page,'Eyedropper').click();await click(pose.point);
  await expect(search).toHaveValue('palm-tree-a307da');await expect(page.getByLabel('Object scale')).toHaveValue('1.5');
  await expect(root).toHaveAttribute('data-revision',revision);
  await expect.poll(async()=>{await hover({x:13,z:8});return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await click({x:13,z:8});await expect(root).toHaveAttribute('data-placements','2');
  expect(JSON.parse(await root.getAttribute('data-selected-pose')).yaw).toBeCloseTo(pose.yaw,6);
  await expect(c).toHaveAttribute('data-assets','2',{timeout:30000});
  await search.fill('');await button(page,'Recent').click();await expect(palm).toBeVisible();
  if(process.env.F144_SHOTS)await page.screenshot({path:process.env.F144_SHOTS+'/recent-placement.png',timeout:120000});
  await button(page,'All assets').click();await page.getByLabel('Asset category').selectOption('buildings');
  await search.fill('zoning');
  await expect(cards).toHaveCount(12);
  await expect(page.locator('[data-asset] .city-editor__thumb[data-loaded=true]').first()).toBeVisible();
  if(process.env.F144_SHOTS)await page.screenshot({path:process.env.F144_SHOTS+'/zoning-models.png',timeout:120000});
  await page.getByLabel('Asset category').selectOption('');await search.fill('courthouse');
  await expect(page.locator('[data-asset="procedural-courthouse"]')).toBeVisible();
  if(process.env.F144_SHOTS)await page.screenshot({path:process.env.F144_SHOTS+'/courthouse.png',timeout:120000});
  // A missing thumbnail must not hide the selectable asset or load its GLB.
  await page.route('**/editor-thumbnails/*.webp',route=>route.abort());
  await search.fill('not-an-asset');await search.fill('courthouse');
  const courthouse=page.locator('[data-asset="procedural-courthouse"]');
  await expect(courthouse.locator('.city-editor__thumb')).toHaveAttribute('data-loaded','error',{timeout:20000});
  await expect(courthouse.getByText('Preview unavailable')).toBeVisible();
  await page.unroute('**/editor-thumbnails/*.webp');
  await search.fill('');await search.fill('courthouse');
  await courthouse.click();
  await expect.poll(async()=>{await hover({x:35,z:-5});return root.getAttribute('data-ghost');},{timeout:20000}).toBe('valid');
  await click({x:35,z:-5});await expect(root).toHaveAttribute('data-placements','3');
  await expect(c).toHaveAttribute('data-assets','3',{timeout:30000});
  if(process.env.F144_SHOTS){
    await button(page,'Select object').click();
    const viewport=await c.boundingBox();
    await page.mouse.move(viewport.x+viewport.width/2,viewport.y+viewport.height/2);
    await page.mouse.down({button:'right'});await page.mouse.move(viewport.x+viewport.width/2+45,viewport.y+viewport.height/2-140,{steps:10});await page.mouse.up({button:'right'});
    await page.mouse.wheel(0,180);await page.waitForTimeout(600);await page.screenshot({path:process.env.F144_SHOTS+'/courthouse-placed.png',timeout:120000});
  }
  await button(page,'Save').click();await button(page,'Main menu').click();
  await expect(c).toHaveCount(0);await button(page,'City editor (3D)').click();await button(page,'Catalog Bay · 512 m').click();
  await expect(c).toHaveAttribute('data-assets','3',{timeout:30000});
  const warm=Date.now();await button(page,'Objects').click();await button(page,'Favorites').click();
  await expect(palm).toBeVisible();await expect(palm.locator('.city-editor__thumb')).toHaveAttribute('data-loaded','true');
  console.log('Warm favorite thumbnail (software browser, ms):',Date.now()-warm);
  const persisted=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),ASSET_PREFERENCES_KEY);
  expect(persisted.favorites).toContain('palm-tree-a307da');expect(persisted.recent[0]).toBe('procedural-courthouse');expect(persisted.recent).toContain('palm-tree-a307da');
  expect(errors).toEqual([]);
});
