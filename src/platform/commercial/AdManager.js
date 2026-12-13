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
export const REWARDED_COOLDOWN_MS = 60_000; // 獎勵廣告冷卻 60 秒，防連點刷金幣
export const REWARDED_DAILY_LIMIT = 5;      // 每日上限 5 次（Asia/Taipei 日期）
const adDefaults = () => ({ day: '', usedToday: 0, lastRewardedAt: 0 });
function sanitizeAdState(raw) {
  const s = adDefaults();
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.day === 'string') s.day = raw.day;
  if (Number.isFinite(raw.usedToday)) s.usedToday = Math.max(0, Math.floor(raw.usedToday));
  if (Number.isFinite(raw.lastRewardedAt)) s.lastRewardedAt = Math.max(0, raw.lastRewardedAt);
  return s;
}
export class AdManager {
  constructor({ membership = null, currency = null, provider = new MockAdProvider(), presenter = null,
    saves = null, now = () => Date.now(), cooldownMs = REWARDED_COOLDOWN_MS, dailyLimit = REWARDED_DAILY_LIMIT } = {}) {
    this.membership = membership;
    this.currency = currency;
    this.provider = provider;
    this.presenter = presenter; // UI 呈現層（平台注入 overlay），邏輯層可獨立測試
    this.rewardCallbacks = new Set();
    this.showing = false;
    this.now = now; this.cooldownMs = cooldownMs; this.dailyLimit = dailyLimit;
    this.saves = saves;
    if (saves) { saves.register('ads', { version: 1, defaults: adDefaults, sanitize: sanitizeAdState }); this.state = saves.load('ads').data; }
    else this.state = adDefaults();
  }
  _today() {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date(this.now()));
  }
  _rollDay() {
    const today = this._today();
    if (this.state.day !== today) { this.state.day = today; this.state.usedToday = 0; }
  }
  _persist() { this.saves?.autosave('ads', this.state, 0); }
  // 獎勵廣告狀態（供 UI 顯示剩餘次數/冷卻秒數）。
  rewardedStatus() {
    this._rollDay();
    const cooldownRemainingMs = Math.max(0, this.cooldownMs - (this.now() - this.state.lastRewardedAt));
    const remainingToday = Math.max(0, this.dailyLimit - this.state.usedToday);
    return { usedToday: this.state.usedToday, dailyLimit: this.dailyLimit, remainingToday,
      cooldownMs: this.cooldownMs, cooldownRemainingMs,
      available: remainingToday > 0 && cooldownRemainingMs === 0 && !this.showing };
  }
  get testMode() { return !!this.provider.testMode; }
  onRewardCompleted(fn) { this.rewardCallbacks.add(fn); return () => this.rewardCallbacks.delete(fn); }

  async isAdAvailable(type = 'rewarded', { ignoreShowing = false } = {}) {
    if (this.membership?.hasBenefit('noAds')) return { available: false, reason: 'premium-no-ads' };
    if (this.showing && !ignoreShowing) return { available: false, reason: 'ad-already-showing' };
    if (type === 'rewarded') {
      const st = this.rewardedStatus();
      if (st.remainingToday <= 0) return { available: false, reason: 'daily-limit-reached', ...st, testMode: this.testMode };
      if (st.cooldownRemainingMs > 0) return { available: false, reason: 'cooldown', ...st, testMode: this.testMode };
    }
    const ok = await this.provider.isAvailable(type);
    return { available: !!ok, reason: ok ? null : 'ad-not-available', testMode: this.testMode };
  }

  // 獎勵廣告：玩家主動觸發；完成才發獎勵（冪等，同一次播放只發一次）。
  async showRewardedAd({ placement = 'rewarded-button', reward = { gameId: 'platform', currency: 'coins', amount: 20 } } = {}) {
    if (this.showing) return { ok: false, reason: 'ad-already-showing', testMode: this.testMode };
    this.showing = true; // 同步佔位：連點/並發只播一支，防重複發獎勵
    try { return await this._showRewardedAdInner({ placement, reward }); }
    finally { this.showing = false; }
  }
  async _showRewardedAdInner({ placement, reward }) {
    const avail = await this.isAdAvailable('rewarded', { ignoreShowing: true });
    if (!avail.available)
      return { ok: false, ...avail, testMode: this.testMode };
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
      this._rollDay();
      this.state.usedToday += 1;
      this.state.lastRewardedAt = this.now();
      this._persist();
      const payload = { showingId, placement, reward, grant, testMode: this.testMode, rewarded: this.rewardedStatus() };
      for (const fn of this.rewardCallbacks) try { fn(payload); } catch {}
      return { ok: true, ...payload };
    } catch (err) {
      return { ok: false, reason: String(err.message || err), testMode: this.testMode };
    }
  }

  // 插播廣告：僅白名單時機；Premium 無廣告；失敗直接放行不卡遊戲。
  async showInterstitialAd({ placement } = {}) {
    if (!INTERSTITIAL_PLACEMENTS.includes(placement))
      return { ok: false, reason: 'placement-not-allowed', testMode: this.testMode };
    if (this.showing) return { ok: false, reason: 'ad-already-showing', testMode: this.testMode };
    this.showing = true; // 同步佔位防並發
    const avail = await this.isAdAvailable('interstitial', { ignoreShowing: true });
    if (!avail.available) {
      this.showing = false;
      return { ok: false, reason: avail.reason, testMode: this.testMode };
    }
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
