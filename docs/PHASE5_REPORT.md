# PHASE 5 報告 — 商業化系統（測試模式）

日期：2026-12-13（Asia/Taipei）

## 交付
- `src/platform/commercial/AdManager.js`：廣告抽象接口 `showRewardedAd()` / `showInterstitialAd()` / `isAdAvailable()` / `onRewardCompleted()`；`MockAdProvider` 明確標示測試模式（testMode）。獎勵廣告由玩家主動觸發、完成才經 CurrencyManager 冪等發獎勵；插播僅限白名單時機（between-levels / game-over），不假設任意插播被允許。正式整合位置預留註解（Google AdSense / 符合遊戲情境的廣告服務，需遵守其政策）。廣告失敗回傳原因、不發獎勵、不寫遊戲存檔、不卡遊戲（showing 旗標 finally 釋放）。
- `src/platform/commercial/MembershipManager.js`：Free / Premium 層級與權益（Premium：無廣告、特殊魚外觀、專屬裝飾、額外收藏、會員標示）。免費玩家可進所有免費遊戲、用基本功能、存檔、解鎖免費內容、看成就（既有功能不受影響）。第一階段僅測試會員（`setTestPremium`）與權益展示；LocalStorage 只存測試旗標，sanitize 丟棄任何自稱正式付款/到期欄位，不作正式付款驗證；`status().verified=false`、`expiresAt=null`。
- `src/platform/commercial/StoreManager.js`：商品列表/介紹/測試價格/購買確認（未確認不購買）/測試購買流程/結果與訂單留痕。測試商品不真實扣款、不收集付款資訊；付款失敗模擬不發獎勵、不改權益；Premium 專屬商品有權益門檻；`purchaseReal()` 後端未啟用前明確拒絕。
- `src/platform/commercial/BackendGateway.js`：未來後端接口 stub（會員認證、付款通知、交易紀錄、會員到期、雲端存檔、權益驗證），全部回報 `backend-not-available` 未啟用，不假裝成功。
- 整合：`createServices` 組裝 backend/membership/ads/store；首頁測試模式橫幅 + 會員/金幣狀態 + 商城入口；底部導覽新增「🛒 商城」頁（會員權益、測試 Premium 切換、測試獎勵廣告、商品卡、購買確認與結果）。

## 安全
- 付款資訊不放前端；repo 無秘密金鑰（已 grep 檢查 commercial 模組與測試）。
- 會員權益正式驗證預留可信任後端（`verifyEntitlement`）；改瀏覽器資料寫入偽造付款欄位會被 sanitize 丟棄，無法偽造正式 Premium（有測試）。
- 測試購買與獎勵廣告獎勵皆經 CurrencyManager 冪等入帳，同一訂單/播放不重複發放；CurrencyManager 既有付款來源拒絕規則不變。

## 測試（實際執行）
- `npm run test`：54/54 通過（新增 commercial 9 項：免費會員權益、測試會員切換與持久化、偽造付款欄位不信任、後端 stub、獎勵廣告完成回調與冪等、廣告載入失敗不發獎勵可再播、Premium 無廣告/provider 不可用、插播白名單、商城確認流程與測試購買、付款失敗留痕、專屬商品門檻與正式購買拒絕）。
- `npm run build`：成功（僅 Phaser chunk 大小警告）。

## 未驗證 / 待辦
- 商城頁與廣告 overlay 呈現未經瀏覽器截圖實測（Playwright Chromium 先前下載失敗）；邏輯層已單元測試覆蓋，待部署後手機確認。
- 正式廣告（AdSense 等）、正式付款與會員權益需後端服務與帳號核准後再整合；屆時 AdManager 換 Provider、StoreManager 走後端訂單、MembershipManager 以後端驗證為準。
