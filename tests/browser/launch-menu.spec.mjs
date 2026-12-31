import { test, expect } from '@playwright/test';

const menu = page => page.getByRole('dialog',{name:'Test modes'});
const ready = async page => {
  const play = page.getByRole('button',{name:'Play',exact:true});
  if (await play.isVisible().catch(() => false)) { await play.click(); await page.getByRole('button',{name:/Original island/}).click(); }
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running',{timeout:30_000});
};

test('F013 desktop launcher preserves current link, combines options and launches a real inspection', async ({page})=>{
  test.setTimeout(75_000);
  await page.setViewportSize({width:1150,height:770});
  await page.goto('/?backend=webgl2&quality=low&note=keep');
  await ready(page);
  await page.keyboard.press('Escape');
  const pause = page.getByRole('dialog',{name:'Paused'});
  await pause.getByRole('button',{name:'Test modes'}).click();
  const panel=menu(page);
  await expect(panel).toBeVisible();
  const link=panel.getByRole('textbox',{name:'Launch link'});
  await expect(link).toHaveValue(/backend=webgl2&quality=low&note=keep/);
  const search=panel.getByRole('searchbox',{name:'Find an option'});
  await search.fill('starting location');
  await panel.getByLabel('Starting location',{exact:true}).selectOption('delivery');
  await expect(link).toHaveValue(/start=delivery&inspect=1&missions=1/);
  await search.fill('time of day');
  await panel.getByLabel('Time of day',{exact:true}).selectOption(':custom');
  await panel.getByRole('spinbutton',{name:'Time offset in seconds'}).fill('117.5');
  await expect(link).toHaveValue(/time=117.5/);
  await page.keyboard.press('Escape');
  await expect(panel).not.toBeVisible();
  await expect(pause).toBeVisible();
  await expect(page).toHaveURL(/backend=webgl2&quality=low&note=keep$/);
  await pause.getByRole('button',{name:'Test modes'}).click();
  await expect(link).not.toHaveValue(/start=delivery/);
  await panel.getByRole('button',{name:'WebGL 2 real-load benchmark'}).click();
  await expect(link).toHaveValue(/note=keep&profile=benchmark&backend=webgl2/);
  await panel.getByRole('button',{name:'Normal game'}).click();
  await expect(link).toHaveValue(/\?note=keep$/);
  await search.fill('starting location');
  await panel.getByLabel('Starting location',{exact:true}).selectOption('quay');
  await search.fill('graphics backend');
  await panel.getByLabel('Graphics backend',{exact:true}).selectOption('webgl2');
  await panel.getByRole('button',{name:'Launch',exact:true}).click();
  await expect(page).toHaveURL(/note=keep&start=quay&inspect=1&backend=webgl2/);
  await ready(page);
  const scene=await page.locator('#scene-diagnostics').evaluate(n=>JSON.parse(n.textContent));
  expect(scene.player.pose.position.x).toBeCloseTo(319,0);
  // Title menu has the same launcher.
  await page.keyboard.press('Escape');
  await page.getByRole('dialog',{name:'Paused'}).getByRole('button',{name:'Exit'}).click();
  await page.getByRole('region',{name:'OpenVice'}).getByRole('button',{name:'Test modes'}).click();
  await expect(panel).toBeVisible();
  if (process.env.OPENVICE_LAUNCH_SHOTS) {
    await panel.getByRole('searchbox').fill('graphics');
    await panel.screenshot({path:process.env.OPENVICE_LAUNCH_SHOTS + '/Testmodi-Desktop.png'});
  }
});

test('F013 touch can launch, search and return from the same menu without horizontal overflow', async ({browser})=>{
  test.setTimeout(75_000);
  const page=await browser.newPage({viewport:{width:393,height:740},hasTouch:true,isMobile:true});
  try {
    await page.goto('/?backend=webgl2&quality=low');
    await ready(page);
    const touchPause=page.getByRole('button',{name:'Pause game',exact:true});
    await touchPause.tap();
    await page.getByRole('dialog',{name:'Paused'}).getByRole('button',{name:'Test modes'}).tap();
    const panel=menu(page);
    await expect(panel).toBeVisible();
    if (process.env.OPENVICE_LAUNCH_SHOTS) {
      await page.waitForTimeout(250); // Let the mobile tap highlight clear before the review image.
      await panel.screenshot({path:process.env.OPENVICE_LAUNCH_SHOTS + '/Testmodi-Handy.png'});
    }
    await panel.getByRole('searchbox').fill('actor visibility');
    await expect(panel.getByLabel('Actor visibility reference')).toBeVisible();
    await panel.getByLabel('Actor visibility reference').selectOption('original');
    await expect(panel.getByRole('textbox',{name:'Launch link'})).toHaveValue(/actor-visibility=original/);
    const fits=await panel.evaluate(el=>el.scrollWidth===el.clientWidth && el.getBoundingClientRect().width <= window.innerWidth);
    expect(fits).toBe(true);
    await panel.getByRole('button',{name:'Back',exact:true}).tap();
    await expect(page.getByRole('dialog',{name:'Paused'})).toBeVisible();
  } finally { await page.close(); }
});

test('F013 overview still offers a way back to normal play through Developer tools', async ({page})=>{
  test.setTimeout(75_000);
  await page.goto('/?inspect=1&overview=1&start=skyline&backend=webgl2');
  await ready(page);
  await page.locator('#developer-menu').getByRole('button',{name:'Test modes'}).click();
  const panel=menu(page);
  await panel.getByRole('button',{name:'Normal game'}).click();
  await expect(panel.getByRole('textbox',{name:'Launch link'})).not.toHaveValue(/\?/);
});

test('F013 quick launch opens the stationary render resolution benchmark', async ({page}) => {
  await page.goto('/?backend=webgl2');
  await ready(page);
  await page.keyboard.press('Escape');
  await page.getByRole('dialog',{name:'Paused'}).getByRole('button',{name:'Test modes'}).click();
  const panel = menu(page);
  await panel.getByRole('button',{name:'Render resolution comparison'}).click();
  await panel.getByRole('button',{name:'Launch',exact:true}).click();
  await expect(page).toHaveURL(/[?&]profile=resolution/);
  await ready(page);
  await expect(page.getByRole('region',{name:'Render resolution benchmark'})).toBeVisible();
  expect(await page.locator('#profiling-status').getAttribute('data-phase')).not.toBe('cancelled');
});
