import { test, expect } from '@playwright/test';
test('F032 main startup validates the prop catalog across restart', async ({page}) => {
  await page.goto('/?inspect=1&backend=webgl2');
  await expect(page.locator('#world-view')).toHaveAttribute('data-prop-definitions','7');
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running');
  await page.getByRole('button',{name:'Stop scene'}).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','stopped');
  await page.getByRole('button',{name:'Start scene'}).click();
  await expect(page.locator('#scene-status')).toHaveAttribute('data-state','running');
  await expect(page.locator('#world-view')).toHaveAttribute('data-prop-definitions','7');
});
