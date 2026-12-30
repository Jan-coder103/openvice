import { test, expect } from '@playwright/test';

const button=(page,name)=>page.getByRole('button',{name,exact:true});

test('City notices remain nonblocking while messages and viewport size change',async({page},testInfo)=>{
  test.setTimeout(120000);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  // A deliberately narrow laptop window makes long status text wrap.
  await page.setViewportSize({width:980,height:680});
  await page.goto('/?inspect=1&quality=balanced&backend=webgl2');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:60000});
  await page.keyboard.press('Escape');await button(page,'Exit').click();await button(page,'City editor (3D)').click();
  await page.getByLabel('New city name').fill('Notice Bay');await button(page,'Create city').click();
  const c=page.getByLabel('City 3D viewport'),nav=page.getByRole('navigation',{name:'City tools'}),notice=page.locator('.city-editor__status');
  const footer=page.locator('.city-editor__bottom');
  await expect(c).toHaveAttribute('data-terrain-ready','true',{timeout:30000});
  await button(page,'Terrain').click();await button(page,'Start point').click();
  await expect(notice).toContainText('start point');
  const before=await Promise.all([c.boundingBox(),nav.boundingBox(),footer.boundingBox()]);
  const box=await notice.boundingBox();
  expect(await notice.evaluate(el=>getComputedStyle(el).position)).toBe('absolute');
  expect(await notice.evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');
  // No DOM hit, event listener or focus capture from the overlay: clicking
  // through the text on open water must perform the actual terrain action.
  const x=box.x+box.width/2,y=box.y+box.height/2;
  expect(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.tagName,{x,y})).toBe('CANVAS');
  // At the edge of a water-first city the pointer may be outside the map.
  // Choose the actual center in that case, still checking the overlay hit.
  await page.mouse.click(x,y);
  const center=await c.boundingBox();await page.mouse.click(center.x+center.width/2,center.y+center.height/2);
  await expect(notice).toContainText('Start point requires dry land');
  await expect(notice).toHaveAttribute('data-state','error');
  expect(await Promise.all([c.boundingBox(),nav.boundingBox(),footer.boundingBox()])).toEqual(before);
  expect(await c.evaluate(el=>document.activeElement===el)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('editor-notice.png')});
  await button(page,'Preview').click();await expect(notice).not.toBeVisible();
  await button(page,'Return to editor').click();await expect(notice).toBeVisible();
  await page.setViewportSize({width:1280,height:800});
  await expect(c).toBeVisible();
  expect(await notice.evaluate(el=>getComputedStyle(el).pointerEvents)).toBe('none');
  expect(errors).toEqual([]);
});
