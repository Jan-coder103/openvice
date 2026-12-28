import { test, expect } from '@playwright/test';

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
  await expect(root).toHaveAttribute('data-object-results', '212');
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
