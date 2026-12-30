import { test, expect } from '@playwright/test';
import { createCity, cityJSON } from '../../src/editor/city.ts';

const button=(page,name)=>page.getByRole('button',{name,exact:true});
function beach(){
  const doc=createCity(512,'Coast shader bay',192,'city-coast-browser');
  for(let tz=2;tz<=5;tz++)for(let tx=2;tx<=5;tx++){
    const surfaces=[];
    for(let z=0;z<16;z++)for(let x=0;x<16;x++){
      const wx=(tx*16+x+.5)*4-256,wz=(tz*16+z+.5)*4-256;
      const d=Math.hypot(wx/1.2,wz),v=d<48?2:d<60?1:0;
      if(surfaces.at(-2)===v)surfaces[surfaces.length-1]++;else surfaces.push(v,1);
    }
    if(surfaces.some((n,i)=>i%2===0&&n!==0))doc.tiles.push({tx,tz,surfaces,heights:Array(289).fill(.25)});
  }
  doc.spawn={x:0,z:49};doc.settings.traffic=false;
  return doc;
}
test('Custom beach uses actual revised coastal shaders, paint updates one raster, Play and Return',async({page},info)=>{
  test.setTimeout(180000);const errors=[],shaderErrors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/shader|GL_INVALID|validation error|wgsl|glsl|nodebuilder|device lost/i.test(m.text()))shaderErrors.push(m.text());});
  await page.setViewportSize({width:1440,height:900});
  const backend=process.env.COAST_WEBGPU==='1'?'':'&backend=webgl2';
  await page.goto('/?inspect=1&quality=high'+backend);
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await button(page,'Exit').click();await button(page,'City editor (3D)').click();
  await page.getByLabel('City JSON file').setInputFiles({name:'coast.city.json',mimeType:'application/json',buffer:Buffer.from(cityJSON(beach()))});
  const c=page.getByLabel('City 3D viewport');
  await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:60000});await expect(c).toHaveAttribute('data-coastal-ocean','true');
  await expect(page.locator('.city-editor__stats')).toContainText(process.env.COAST_WEBGPU==='1'?'WEBGPU':'WEBGL2');
  await expect(c).toHaveAttribute('data-coast-updates','1');
  const box=await c.boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.wheel(0,-500);await page.waitForTimeout(800);
  await page.screenshot({path:info.outputPath('editor-coast.png')});
  await button(page,'Top down').click();await button(page,'Terrain').click();await button(page,'Paint').click();
  await page.getByLabel('Terrain material').selectOption('sand');await page.getByLabel('Brush radius').fill('12');
  const b=await c.boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});await expect(c).toHaveAttribute('data-coast-updates','2');
  await button(page,'Undo').click();await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});await expect(c).toHaveAttribute('data-coast-updates','3');
  await expect(button(page,'Play')).toBeEnabled();await button(page,'Play').click();
  await expect(page.getByRole('region',{name:'Custom map play'})).toBeVisible({timeout:60000});
  await expect.poll(async()=>JSON.parse(await page.locator('#city-play-diagnostics').textContent()).position.y,{timeout:30000}).toBeGreaterThan(0);
  await page.waitForTimeout(1600);await page.screenshot({path:info.outputPath('play-coast.png')});
  await button(page,'Back to editor').click();await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:60000});await expect(c).toHaveAttribute('data-coastal-ocean','true');
  expect(shaderErrors).toEqual([]);expect(errors).toEqual([]);
});
