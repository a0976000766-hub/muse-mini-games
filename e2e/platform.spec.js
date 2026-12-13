// Phase 6 瀏覽器 e2e：首頁/列表/Fish 進入餵食合併返回/Puzzle 進入消除嘗試/
// 重新載入/存檔還原/手機平板桌面尺寸/效能取樣。核心邏輯由單元測試覆蓋，
// 這裡驗證真實瀏覽器整合與無阻斷性 pageerror。
import { test, expect } from '@playwright/test';

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  return errors;
}
async function canvasBox(page) {
  const canvas = page.locator('#game-container canvas');
  await expect(canvas).toBeVisible({ timeout: 20000 });
  await page.waitForTimeout(1200); // Phaser Boot/Preload
  return canvas.boundingBox();
}
async function gameWidth(page) {
  // 用 canvas 內部解析度（=Phaser 遊戲寬度），不要用容器寬度：
  // mount 為空 div 時 clientWidth 為 0，遊戲以 480 啟動，與容器 358 不一致，
  // 座標換算會偏移（合併點擊曾因此落到商店按鈕、跳進商店場景）。
  return page.evaluate(() => document.querySelector('#game-container canvas').width);
}
async function tapGame(page, gx, gy, gameH) {
  const box = await canvasBox(page);
  const W = await gameWidth(page);
  await page.mouse.click(box.x + (gx / W) * box.width, box.y + (gy / gameH) * box.height);
}
const fishSave = page => page.evaluate(() => {
  const raw = localStorage.getItem('muse-mini-games:fish-world');
  return raw ? JSON.parse(raw) : null;
});

test('首頁載入與遊戲列表', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.locator('.logo')).toContainText('Muse Mini Games');
  await expect(page.locator('[data-play]')).toHaveCount(4); // 3 可玩 + 1 即將推出
  await expect(page.locator('[data-play="monster-survival"]')).toBeDisabled();
  await page.screenshot({ path: 'docs/phase6-home.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('Fish World 進入、餵食、合併、返回首頁、存檔還原', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('[data-play="fish-world"]').click();
  await expect(page.locator('#game-view')).toBeVisible();
  await canvasBox(page);
  const W = await gameWidth(page);
  // 底部四顆按鈕均分：餵食中心 W/8、合併中心 3W/8，H=560
  await tapGame(page, W / 8, 528, 560);
  await page.waitForTimeout(600);
  let save = await fishSave(page);
  expect(save).not.toBeNull();
  expect(save.tasks.feeds).toBeGreaterThanOrEqual(1);
  expect(save.food).toBeLessThan(25); // 初始20+每日獎勵5-餵食消耗
  // 合併按鈕中心 3W/8：開局兩條同種同級孔雀魚
  await tapGame(page, W * 3 / 8, 528, 560);
  await page.waitForTimeout(800);
  save = await fishSave(page);
  expect(save.tasks.merges).toBeGreaterThanOrEqual(1);
  expect(save.fishes.length).toBe(1);
  const coinsAfter = save.coins;
  // 返回首頁
  await page.locator('#btn-exit').click();
  await expect(page.locator('#game-view')).toBeHidden();
  await expect(page.locator('[data-play="fish-world"]')).toBeVisible();
  // 重新載入後存檔還原
  await page.reload();
  await expect(page.locator('.logo')).toBeVisible();
  save = await fishSave(page);
  expect(save.coins).toBe(coinsAfter);
  expect(save.fishes.length).toBe(1);
  expect(errors).toEqual([]);
});

test('Puzzle World 進入、選關、滑動交換嘗試消除、返回', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.locator('[data-play="puzzle-world"]').click();
  await canvasBox(page);
  const W = await gameWidth(page);
  // 第 1 關按鈕 (W/2-118, 116)，H=600
  await tapGame(page, W / 2 - 118, 116, 600);
  await page.waitForTimeout(800);
  // 棋盤 oy=118，cell=min(56,(W-24)/8)；逐格向右滑動嘗試有效交換（保證有解）
  const cell = Math.min(56, (W - 24) / 8);
  const ox = (W - cell * 8) / 2;
  const box = await canvasBox(page);
  const toPx = (gx, gy) => [box.x + (gx / W) * box.width, box.y + (gy / 600) * box.height];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 7; c++) {
      const [x, y] = toPx(ox + cell * (c + 0.5), 118 + cell * (r + 0.5));
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + cell * 0.8, y, { steps: 5 });
      await page.mouse.up();
      await page.waitForTimeout(120);
    }
  }
  await page.waitForTimeout(1000);
  await expect(page.locator('#game-container canvas')).toBeVisible();
  await page.locator('#btn-exit').click();
  await expect(page.locator('#game-view')).toBeHidden();
  expect(errors).toEqual([]);
});

test('遊戲重新載入與損壞存檔不阻斷', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.setItem('muse-mini-games:fish-world', '{{{broken');
    localStorage.setItem('muse-mini-games:puzzle-world', 'not-json');
  });
  await page.reload();
  await expect(page.locator('.logo')).toBeVisible();
  await page.locator('[data-play="fish-world"]').click();
  await canvasBox(page);
  await page.locator('#btn-exit').click();
  await expect(page.locator('#game-view')).toBeHidden();
  expect(errors).toEqual([]);
});

for (const [name, viewport] of [['手機', { width: 390, height: 844 }],
  ['平板', { width: 820, height: 1180 }], ['桌面', { width: 1280, height: 800 }]]) {
  test(`${name}尺寸 ${viewport.width}x${viewport.height} 首頁與遊戲畫面`, async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(page.locator('.logo')).toBeVisible();
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1); // 無橫向溢出
    await page.locator('[data-play="fish-world"]').click();
    const box = await canvasBox(page);
    expect(box.width).toBeGreaterThan(200);
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
    await page.screenshot({ path: `docs/phase6-${name}.png` });
    expect(errors).toEqual([]);
  });
}

test('效能取樣：載入時間、FPS、記憶體（可得時）', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.logo')).toBeVisible();
  const nav = await page.evaluate(() => {
    const n = performance.getEntriesByType('navigation')[0];
    return n ? { domContentLoaded: Math.round(n.domContentLoadedEventEnd),
      load: Math.round(n.loadEventEnd), transfer: n.transferSize } : null;
  });
  await page.locator('[data-play="fish-world"]').click();
  await canvasBox(page);
  const fps = await page.evaluate(() => new Promise(resolve => {
    let frames = 0; const t0 = performance.now();
    const loop = () => { frames++;
      if (performance.now() - t0 < 2000) requestAnimationFrame(loop);
      else resolve(Math.round(frames / ((performance.now() - t0) / 1000))); };
    requestAnimationFrame(loop);
  }));
  const mem = await page.evaluate(() =>
    performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null);
  console.log(`PERF nav=${JSON.stringify(nav)} fps=${fps} heapMB=${mem}`);
  expect(fps).toBeGreaterThan(10);
});
