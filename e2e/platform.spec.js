import { test, expect } from '@playwright/test';

test('首頁載入、進入遊戲、退出返回', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.logo')).toContainText('Muse Mini Games');
  await expect(page.locator('.card')).toHaveCount(3);
  await page.screenshot({ path: 'docs/phase1-home.png', fullPage: true });
  await page.locator('[data-play="star-collector"]').click();
  await expect(page.locator('#game-view')).toBeVisible();
  await expect(page.locator('#game-container canvas')).toBeVisible({ timeout: 15000 });
  await page.locator('#btn-exit').click();
  await expect(page.locator('#game-view')).toBeHidden();
  await expect(page.locator('.card').first()).toBeVisible();
});
