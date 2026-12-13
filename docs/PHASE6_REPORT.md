# PHASE 6 完整品質測試報告

日期：2026-12-13（Asia/Taipei）
專案：`~/workspace/projects/muse-mini-games/`

## 結論

單元/異常測試與建置全部通過，修復 5 項探測發現的阻斷問題。
**瀏覽器 e2e 因本 VM 環境限制未能實際執行（見下），因此不宣告正式驗收完成**；
e2e 測試已寫好擴充版，環境恢復後 `npx playwright install chromium && npm run test:e2e` 即可執行。

## 測試總數

| 類別 | 總數 | 通過 | 失敗 | 未執行 |
|---|---|---|---|---|
| 單元測試（vitest） | 73 | 73 | 0 | 0 |
| 瀏覽器 e2e（Playwright） | 8 | 0 | 0 | 8（環境限制） |
| 建置 `npm run build` | 1 | 1 | 0 | 0 |

單元測試明細：platform 9、fish-world 13、puzzle-world 13、services 10、
commercial 12、phase6-abnormal 16（本階段新增）。

覆蓋指定項目：SaveManager、CurrencyManager、AchievementManager、GameRegistry、
Fish World 核心邏輯、Puzzle World 核心邏輯、AdManager、MembershipManager
皆有既有測試且全過；本階段補異常測試（下節）。

## 異常測試（新增 tests/phase6-abnormal.test.js，16 項全過）

- 存檔損壞：全命名空間（fish/puzzle/currency/achievements/history/player/
  membership/store/ads/settings/recent）塞垃圾 JSON，服務建立與載入皆回退、
  損壞後可再寫入；型別錯誤/負數餘額被 sanitize，不被信任。
- LocalStorage 不可用（get/set/remove 全拋錯，模擬隱私模式/配額滿）：
  createServices 不崩潰、save 回 `ok:false`、貨幣記憶體內仍入帳、事件不拋錯；
  fish/puzzle load/save 安全回退。
- 快速連續點擊：同 idempotencyKey 連發 100 次只入帳一次；成就事件連發
  50 次只解鎖/發獎一次；獎勵廣告同時連點 5 次只播一支、只發一次（修復後）。
- 遊戲中斷：載入中退出、連點開啟兩款遊戲、destroy 拋錯，皆不洩漏實例、
  狀態正確回到 idle/後者勝出（修復後）。
- 網頁重新整理：重建 services 後餘額/成就/歷史/設定還原；各遊戲存檔互不覆蓋。
- 網路中斷/圖片缺失/音效缺失：靜態掃描確認 `src/` 與 `index.html` 無外部
  URL、無 `fetch(`、無 `load.image/audio/spritesheet`——全程序素材，
  斷網不影響遊戲；AudioContext 不可用/已關閉時音效安全 no-op（修復後）。

## 修復項目（本階段探測發現，皆有回歸測試）

1. **SaveManager.save 驗證失敗拋錯**：`_prepare` 在 try 外，validate 失敗會
   往上拋可能弄壞遊戲。改為回 `{ok:false, reason}`，且不覆寫原存檔。
2. **獎勵廣告並發重複發獎**：`showRewardedAd` 先 `await isAdAvailable`
   才設 `showing=true`，同時連點 5 次全數成功發獎（違反「不得重複發放獎勵」）。
   改為同步佔位 `showing` 後再檢查（`isAdAvailable` 新增 `ignoreShowing`
   內部參數，Premium/冷卻/每日上限檢查不被繞過）；插播同樣處理。
3. **GameLoader 載入中退出洩漏**：entry 未 resolve 時按返回，之後實例仍被
   設為 current 且狀態跳回 playing。加入世代令牌，過期實例立即銷毀。
4. **GameLoader 連點開兩款遊戲**：慢的先開者反而最後勝出、快者實例洩漏。
   世代令牌使後者勝出，舊者不建立或建立後銷毀。
5. **AudioManager 在 AudioContext 已關閉時拋錯**：`createOscillator` 拋
   InvalidStateError 往上傳。`_tone` 全段 try/catch 回 false，resume 同步拋錯亦處理。

另外更新過時的 e2e（遊戲卡片 3→4）並擴充覆蓋（下節）；
`playwright.config.js` 支援 `PLAYWRIGHT_CHROMIUM_PATH` 指定系統 Chromium。

## 瀏覽器測試結果

e2e 已擴充為 8 項（`e2e/platform.spec.js`），覆蓋指定清單：
首頁載入、遊戲列表（4 卡、coming-soon 停用）、Fish World 進入/餵食
（斷言存檔 tasks.feeds 與飼料扣減）/合併（魚數 2→1）/返回首頁、
Puzzle World 進入/選關/逐格滑動交換嘗試消除、遊戲重新載入、
存檔還原（reload 後金幣/魚數不變）、損壞存檔不阻斷、
手機 390×844/平板 820×1180/桌面 1280×800（無橫向溢出、canvas 不出界、截圖）、
效能取樣（navigation timing、rAF FPS、performance.memory），
每項皆斷言無 pageerror。

**實際執行結果：未能執行，原因為環境限制，非測試失敗：**

- `npx playwright install chromium`：多次嘗試下載逾時（socket timeout，
  含 `--only-shell` 較小版本 240 秒仍失敗），快取目錄為空。
- 系統 Chromium `/opt/meta-chromium/chrome`（Muse Browser 158）：
  headless 啟動即退出，錯誤 `Hatch WebGL domain policy is required for
  browser startup`（exitCode 13），8 項 e2e 全部卡在 browser launch。
- 系統無其他 chromium/firefox。

因此 FPS、瀏覽器記憶體、真實畫面截圖本階段**未測**，不假裝驗過。
手機實機畫面仍待部署後由使用者確認（與前幾階段相同）。

## 效能測試結果（可量測部分）

建置產物（`npm run build` 成功，僅 Phaser chunk 大小警告）：

| 檔案 | 大小 | gzip |
|---|---|---|
| dist/index.html | 398 B | — |
| assets/index-*.js（平台+遊戲邏輯） | 72,471 B | 24,511 B |
| assets/index-*.css | 2,799 B | — |
| assets/phaser-*.js | 1,208,486 B | 330,168 B |
| dist 總計 | 1,284,154 B | 約 355 KB |

本地 preview 載入（curl，localhost）：index.html TTFB 約 1.4–9.3 ms、
總時間約 1.4–9.3 ms；index.js 與 phaser.js 下載各約 3.2 ms。
（localhost 數字僅供相對參考，不代表手機網路實際載入。）
GitHub Pages 會 gzip 傳輸，首載約 355 KB。

遊戲切換資源釋放：以單元測試驗證（GameLoader close/切換銷毀 Phaser 實例、
AudioManager stopAll、載入中退出與連點開啟不洩漏），全過。
FPS 與記憶體：需瀏覽器，未測（e2e 效能取樣已寫好）。

## 剩餘問題

1. e2e 8 項未實際執行（Chromium 下載失敗 + 系統 Chromium WebGL policy 阻擋）。
   解法見下節「e2e 環境解法（補充）」：優先 GitHub Actions CI 執行。
2. FPS/記憶體/截圖未測，同上；手機實機畫面與觸控待部署確認。
3. Phaser chunk 1.2 MB（gzip 330 KB）觸發 Vite 大小警告；可考慮日後
   dynamic import 拆分，現階段不阻斷。
4. Puzzle e2e 消除為逐格滑動嘗試（棋盤隨機、保證有解），斷言無錯誤與
   畫面正常；消除邏輯正確性由單元測試覆蓋（13 項）。

## e2e 環境解法（補充，2026-12-13 晚）

三條路依序實測：

1. **系統 Chromium（失敗，確認死路）**：`/opt/meta-chromium/chrome`
   （Muse Browser 158）以 `--headless=new --no-sandbox --disable-gpu
   --use-angle=swiftshader --dump-dom about:blank` 啟動即退出，錯誤
   `Hatch WebGL domain policy is required for browser startup`；
   Playwright `executablePath` + 同組 args 啟動同樣錯誤（Target page,
   context or browser has been closed）。這是 VM 瀏覽器的啟動政策，
   與 WebGL/args 無關，無法繞過，勿再試。
2. **鏡像下載（部分可行、未完成）**：官方 CDN
   `cdn.playwright.dev` 連線逾時；npmmirror 鏡像
   `PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright`
   測速約 1.08 MB/s（headless shell zip 前 5MB），檔案存在（200）。
   實際 `npx playwright install --only-shell chromium` 跑約 5 分鐘
   未完成（使用者指示不久等，已中止）。日後本機要跑可重試並給足時間：
   `PLAYWRIGHT_DOWNLOAD_HOST=https://cdn.npmmirror.com/binaries/playwright npx playwright install --only-shell chromium && npm run test:e2e`
3. **GitHub Actions CI（採用，優先）**：`docs/e2e-workflow.yml` 已備好，
   貼到 repo `.github/workflows/e2e.yml` 後，push main 或手動
   workflow_dispatch 觸發：setup-node 24 → npm ci → 快取/安裝
   `npx playwright install --with-deps chromium` → npm test → build →
   test:e2e（playwright.config.js webServer 自動啟動 preview :4173，
   baseURL 已確認；CI 模式 retries=2、workers=1、html reporter、
   trace retain-on-failure）→ 上傳 playwright-report 與
   截圖/trace artifact（保留 14 天）。
   貼上連結：https://github.com/a0976000766-hub/muse-mini-games/new/main?filename=.github%2Fworkflows%2Fe2e.yml
   （GitHub App 無 Workflows 權限，必須使用者手動貼上。）
   CI 跑完後以 Actions 結果與 artifact 報告為 e2e 驗收依據。

## CI e2e 補跑結果（2026-12-13）
GitHub Actions E2E (Playwright) 已實際執行並通過（8/8）。過程中修復：e2e 飼料斷言（每日獎勵）、Phaser 按鈕 Zone 點擊區、game-mount 寬度導致座標偏移（合併點擊誤入商店）、窄螢幕底部按鈕均分。
