# PHASE 4 報告 — 共用平台服務

日期：2026-12-13（Asia/Taipei）

## 新增模組 `src/platform/services/`
- `SaveManager.js`：命名空間隔離、信封格式 `{version, savedAt, data}`、自動儲存（debounce+flush）/手動儲存、載入、版本遷移（migrate）、驗證（validate/sanitize）、損壞存檔備份至 `<key>:corrupt-backup` 後回退預設、匯出/匯入（命名空間與版本檢查）。
- `AudioManager.js`：WebAudio 程序音 BGM（各遊戲琶音）/SFX、音量、靜音、`stopAll`；切換遊戲先停前一款。
- `SettingsManager.js`：音樂/音效開關與音量、靜音、畫質、操作、語言、主題；驗證範圍/列舉、變更自動儲存與訂閱通知；相容舊 `{sound, theme}`。
- `AchievementManager.js`：13 個成就（第一次遊玩/餵魚/合併/消除、餵食20、合併10、收集6/12魚種、1000/3000分、過關/過5關、遊玩10次），計數/max 兩型、一次性解鎖、`onUnlock` 通知接口、進度查詢。
- `CurrencyManager.js`：各遊戲貨幣分開（`gameId:currency`）、交易帳本（保留500筆）、餘額不可負、獎勵必須帶 idempotencyKey 冪等防重複；`source:'payment'` 與 `redeemPaymentProof` 一律拒絕（玩家資料不作付款證明，須伺服器驗證）。
- `PlayerManager.js`：本機玩家 ID 免註冊、顯示名稱；`login/logout/syncToCloud/syncFromCloud` 預留接口，未啟用明確回報不假裝成功。
- `GameHistoryManager.js`：遊戲名/次數/最近時間/最高分/總遊戲時間；首次建立遷移舊 `muse-mini-games:recent`。
- `index.js`：`createServices()` 組裝全部服務；成就解鎖自動發平台獎勵幣（冪等）+音效；`emitGameEvent/onGameStart/onGameEnd` 事件整合。
- `storage.js`：可注入 storage（測試記憶體版）。

## 整合
- Platform：使用 services；設定頁擴充全部設定項 + 成就列表（進度/解鎖）；最近遊玩改讀 GameHistoryManager；開遊戲 `onGameStart`（歷史+BGM+第一次遊玩成就）、退出/切頁 `onGameEnd`（停音訊+flush 存檔+記錄時間）。
- GameLoader：`close()` 先 `audio.stopAll()` 再 destroy Phaser；`entry(mount, services)` 傳入服務。
- Fish World 場景：餵食成功、合併成功（含解鎖魚種數）發事件。
- Puzzle World 場景：消除成功（含分數）、過關發事件。
- 既有存檔相容：fish-world/puzzle-world 以 `format:'raw'` 註冊原 key，讀寫仍為舊裸 JSON 格式，不破壞既有存檔（測試覆蓋）。

## 測試（實際執行）
- `npm run test`：45/45 通過（新增 services 10：存檔隔離/恢復、損壞備份、匯出匯入、舊存檔相容、autosave flush、設定驗證與舊格式相容、音效設定與 BGM 切換、GameLoader 停音訊、成就一次解鎖+獎勵冪等、貨幣分開/不可負/帳本/付款證明拒絕、玩家 ID 持久、歷史遷移/次數/最高分）。
- `npm run build`：成功（僅 Phaser chunk 大小警告）。

## 未驗證/限制
- 瀏覽器實機音訊與設定頁畫面未截圖驗證（Playwright Chromium 先前下載失敗）；邏輯層已單元測試。
- 帳號/雲端/付款為預留接口，需後端服務才啟用。
- 未 push、未部署（由主代理推送）。
