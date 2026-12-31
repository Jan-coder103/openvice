import {test,expect} from '@playwright/test';
import {createCity,cityJSON} from '../../src/editor/city.ts';
const B=(page,name)=>page.getByRole('button',{name,exact:true});
const pose=c=>c.getAttribute('data-camera').then(JSON.parse);
function fixture(){
  const doc=createCity(512,'Polish Bay',202,'city-editor-polish-202');
  for(const tx of [2,3,4,5])for(const tz of [2,3,4,5])doc.tiles.push({tx,tz,surfaces:[2,256],heights:Array(289).fill(.25)});
  doc.spawn={x:0,z:0};doc.settings.traffic=false;
  const place=(id,assetId,x,z,role='static')=>doc.placements.push({id,assetId,point:{x,z},yaw:0,scale:1,origin:'manual',parcelId:null,role});
  place('palm-1','palm-tree-a307da',-12,-8);place('palm-2','palm-tree-a307da',14,8);
  place('house-1','legacy:house',20,-15);place('cat-1','arched-black-cat-407cf6',-6,9,'actor-marker');
  for(let i=0;i<140;i++)place('bush-'+i,'bush-8bb596',-70+i%14*10,-40+Math.floor(i/14)*10-(i%14>=5&&i%14<=8?70:0));
  return doc;
}
async function diagnostics(page){return JSON.parse(await page.locator('#city-play-diagnostics').textContent()||'{}');}
test('D-202 stable selection overlay, smooth camera and rotation, collision FPS, dense vegetation in Play',async({page})=>{
  test.setTimeout(240000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setViewportSize({width:1440,height:900});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await B(page,'Exit').click();await B(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'polish.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(fixture()))});
  const c=page.getByLabel('City 3D viewport'),root=page.getByRole('region',{name:'OpenVice 3D city editor'});
  const inspector=page.getByLabel('Selected object tools');
  await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});
  await B(page,'Top down').click();
  let rect=await c.boundingBox();await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);await page.mouse.wheel(0,-1100);
  await expect.poll(async()=> (await pose(c)).distance).toBeLessThan(80);
  async function screen(point){
    const box=await c.boundingBox(),cam=await pose(c),span=cam.distance*2*Math.tan(24*Math.PI/180)/box.height;
    return {x:box.x+box.width/2+(point.x-cam.x)/span,y:box.y+box.height/2+(point.z-cam.z)/span};
  }
  async function click(point){const p=await screen(point);await page.mouse.click(p.x,p.y);}
  rect=await c.boundingBox();const revision=await root.getAttribute('data-revision');
  await expect.poll(async()=>{await click({x:-12,z:-8});return root.getAttribute('data-selected');},{timeout:20000}).toBe('palm-1');
  await expect(inspector).toBeVisible();expect(await c.boundingBox()).toEqual(rect);
  const collision=page.getByRole('checkbox',{name:'Collision boxes'});
  await collision.check();await expect(c).toHaveAttribute('data-collision-boxes','true');
  await expect.poll(async()=>Number(await c.getAttribute('data-collision-shapes'))).toBeGreaterThan(0);
  expect(await c.boundingBox()).toEqual(rect);await expect(root).toHaveAttribute('data-revision',revision);
  if(process.env.POLISH_SHOTS)await page.screenshot({path:process.env.POLISH_SHOTS+'/collision-selection.png',timeout:120000});
  await collision.uncheck();await expect(c).toHaveAttribute('data-collision-shapes','0');
  await B(page,'Cancel / Esc').click();await expect(inspector).not.toBeVisible();expect(await c.boundingBox()).toEqual(rect);
  // One continuous keydown, rather than a stream of repeated presses.
  await c.focus();const start=await pose(c);await page.keyboard.down('w');
  await expect.poll(async()=>start.z-(await pose(c)).z,{timeout:1500}).toBeGreaterThan(.1);
  await page.waitForTimeout(500);const moved=await pose(c);expect(start.z-moved.z).toBeGreaterThan(2);
  await expect.poll(async()=>Number(await c.getAttribute('data-fps')),{timeout:5000}).toBeGreaterThan(0);
  await page.keyboard.up('w');await page.waitForTimeout(600);const settled=await pose(c);await page.waitForTimeout(350);
  expect(Math.abs((await pose(c)).z-settled.z)).toBeLessThan(.2);
  rect=await c.boundingBox();const old=await pose(c);await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down({button:'right'});await page.mouse.move(rect.x+rect.width/2+45,rect.y+rect.height/2,{steps:8});await page.mouse.up({button:'right'});
  const turned=await pose(c);expect(turned.yaw).toBeLessThan(old.yaw);expect(turned.pitch).toBeCloseTo(old.pitch,5);
  await B(page,'Top down').click();await B(page,'Objects').click();await page.getByLabel('Search assets').fill('palm-tree-a307da');await page.locator('[data-asset="palm-tree-a307da"]').click();
  const yaw=()=>root.getAttribute('data-preview-yaw').then(Number);
  const startYaw=await yaw();await page.keyboard.press('e');const tap=await yaw();expect(tap-startYaw).toBeGreaterThan(0);expect(tap-startYaw).toBeLessThan(Math.PI/12);
  await page.keyboard.down('e');await expect.poll(async()=>await yaw()-tap,{timeout:3000}).toBeGreaterThan(Math.PI/12);const held=await yaw();await page.keyboard.up('e');
  await page.keyboard.down('q');await expect.poll(yaw,{timeout:2000}).toBeLessThan(held-.04);await page.keyboard.up('q');
  await expect(root).toHaveAttribute('data-revision',revision);
  await collision.check();await expect(c).toHaveAttribute('data-collision-boxes','true');
  await B(page,'Play').click();await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  await expect.poll(async()=> (await diagnostics(page)).scenery?.placed?.filter(id=>id.startsWith('city-play:bush-')).length??0,{timeout:60000}).toBe(140);
  const state=await diagnostics(page);
  expect(state.objects).toBe(144);expect(state.scenery.placed).toEqual(expect.arrayContaining(['city-play:palm-1','city-play:palm-2','city-play:house-1','city-play:cat-1']));
  expect(state.scenery.models['palm-tree-a307da']).toBe('ready');expect(state.scenery.models['bush-8bb596']).toBe('ready');
  if(process.env.POLISH_SHOTS)await page.screenshot({path:process.env.POLISH_SHOTS+'/play-vegetation.png',timeout:120000});
  await B(page,'Back to editor').click();await expect(c).toBeVisible({timeout:60000});
  await expect(root).toHaveAttribute('data-revision',revision);await expect(collision).toBeChecked();
  await expect(c).toHaveAttribute('data-collision-boxes','true');
  expect(errors).toEqual([]);
});
