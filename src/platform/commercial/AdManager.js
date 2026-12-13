// AdManager：廣告抽象接口 + Mock Ad Provider（測試模式，明確標示）。
// 正式整合位置預留：Google AdSense / 遊戲情境廣告服務（如 AdMob/H5 Games Ads）
// 需符合各服務政策與遊戲情境規範，不得假設任意遊戲內插播都被允許；
// 插播僅限白名單時機（關卡之間/遊戲結束），獎勵廣告必須由玩家主動觸發。
// 廣告失敗：不卡遊戲、不發獎勵、不影響存檔（本模組不寫遊戲存檔）。

export const INTERSTITIAL_PLACEMENTS = ['between-levels', 'game-over'];

// Mock Provider：模擬載入/播放/完成，可注入失敗供測試。永遠標示 TEST。
export class MockAdProvider {
  constructor({ available = true, failNext = 0, delayMs = 0 } = {}) {
    this.name = 'MockAdProvider';
    this.testMode = true;
    this.available = available;
    this.failNext = failNext;
    this.delayMs = delayMs;
    this.shown = [];
  }
  async isAvailable() { return this.available; }
  async show(type, placement) {
    if (this.delayMs) await new Promise(r => setTimeout(r, this.delayMs));
    if (!this.available) return { completed: false, reason: 'ad-not-available' };
    if (this.failNext > 0) { this.failNext--; return { completed: false, reason: 'ad-load-failed' }; }
    this.shown.push({ type, placement, testMode: true });
    return { completed: true, testMode: true };
  }
}

let seq = 0;
export class AdManager {
  constructor({ membership = null, currency = null, provider = new MockAdProvider(), presenter = null } = {}) {
    this.membership = membership;
    this.currency = currency;
    this.provider = provider;
    this.presenter = presenter; // UI 呈現層（平台注入 overlay），邏輯層可獨立測試
    this.rewardCallbacks = new Set();
    this.showing = false;
  }
  get testMode() { return !!this.provider.testMode; }
  onRewardCompleted(fn) { this.rewardCallbacks.add(fn); return () => this.rewardCallbacks.delete(fn); }

  async isAdAvailable(type = 'rewarded') {
    if (this.membership?.hasBenefit('noAds')) return { available: false, reason: 'premium-no-ads' };
    if (this.showing) return { available: false, reason: 'ad-already-showing' };
    const ok = await this.provider.isAvailable(type);
    return { available: !!ok, reason: ok ? null : 'ad-not-available', testMode: this.testMode };
  }

  // 獎勵廣告：玩家主動觸發；完成才發獎勵（冪等，同一次播放只發一次）。
  async showRewardedAd({ placement = 'rewarded-button', reward = { gameId: 'platform', currency: 'coins', amount: 20 } } = {}) {
    const avail = await this.isAdAvailable('rewarded');
    if (!avail.available) return { ok: false, reason: avail.reason, testMode: this.testMode };
    this.showing = true;
    const showingId = `ad-${Date.now().toString(36)}-${++seq}`;
    try {
      if (this.presenter) await this.presenter({ type: 'rewarded', placement, testMode: this.testMode });
      const result = await this.provider.show('rewarded', placement);
      if (!result.completed) return { ok: false, reason: result.reason || 'ad-not-completed', testMode: this.testMode };
      let grant = null;
      if (this.currency && reward?.amount > 0) {
        grant = this.currency.grant(reward.gameId, reward.currency, reward.amount,
          { idempotencyKey: `rewarded-ad:${showingId}`, source: 'rewarded-ad-test' });
        if (!grant.ok && !grant.duplicate) return { ok: false, reason: grant.reason, testMode: this.testMode };
      }
      const payload = { showingId, placement, reward, grant, testMode: this.testMode };
      for (const fn of this.rewardCallbacks) try { fn(payload); } catch {}
      return { ok: true, ...payload };
    } catch (err) {
      return { ok: false, reason: String(err.message || err), testMode: this.testMode };
    } finally { this.showing = false; }
  }

  // 插播廣告：僅白名單時機；Premium 無廣告；失敗直接放行不卡遊戲。
  async showInterstitialAd({ placement } = {}) {
    if (!INTERSTITIAL_PLACEMENTS.includes(placement))
      return { ok: false, reason: 'placement-not-allowed', testMode: this.testMode };
    const avail = await this.isAdAvailable('interstitial');
    if (!avail.available) return { ok: false, reason: avail.reason, testMode: this.testMode };
    this.showing = true;
    try {
      if (this.presenter) await this.presenter({ type: 'interstitial', placement, testMode: this.testMode });
      const result = await this.provider.show('interstitial', placement);
      return result.completed
        ? { ok: true, placement, testMode: this.testMode }
        : { ok: false, reason: result.reason || 'ad-not-completed', testMode: this.testMode };
    } catch (err) {
      return { ok: false, reason: String(err.message || err), testMode: this.testMode };
    } finally { this.showing = false; }
  }
}
