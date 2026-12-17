import { expect } from '@playwright/test';

export async function openQualitySettings(page, { touch = false } = {}) {
  if (touch) await page.getByRole('button', { name: 'Pause game' }).tap();
  else await page.keyboard.press('Escape');
  const menu = page.getByRole('dialog', { name: 'Paused', exact: true });
  const button = menu.getByRole('button', { name: 'Settings', exact: true });
  await expect(button).toBeVisible();
  // Some gameplay tests intentionally replace requestAnimationFrame.
  if (touch) await button.tap();
  else await button.evaluate(element => element.click());
  const control = page.getByRole('dialog', { name: 'Settings', exact: true })
    .getByRole('combobox', { name: 'Graphics quality', exact: true });
  await expect(control).toBeVisible();
  return control;
}

export async function selectGraphicsQuality(page, tier) {
  const control = await openQualitySettings(page);
  await control.selectOption(tier);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.locator('.pause-menu')).not.toBeVisible();
}
