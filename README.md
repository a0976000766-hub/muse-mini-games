# Muse Mini Games

Phaser 3 + Vite Vanilla JS 小遊戲平台。

## 開發
- `npm install`
- `npm run dev` 開發伺服器
- `npm run build` 建置（dist/）
- `npm run preview` 預覽建置
- `npm run test` Vitest 單元測試
- `npm run test:e2e` Playwright e2e（需先 `npx playwright install chromium`）

## 結構
- `src/platform/` Platform / GameRegistry / GameLoader / Navigation / Responsive
- `src/games/` 遊戲模組與註冊表（每款：id/title/description/category/thumbnail/entry/version/status）
- `tests/` Vitest、`e2e/` Playwright

遊戲模組只能掛載到 GameLoader 提供的專用容器，不得直接修改平台首頁 DOM；離開時 Loader 會 destroy Phaser 實例並清理音訊。
