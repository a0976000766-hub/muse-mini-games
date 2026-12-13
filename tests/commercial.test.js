import { describe, it, expect } from 'vitest';
import { createServices } from '../src/platform/services/index.js';
import { memoryStorage } from '../src/platform/services/storage.js';
import { MockAdProvider } from '../src/platform/commercial/AdManager.js';

const fakeAudioCtx = () => ({
  currentTime: 0, state: 'running', destination: {},
  createOscillator: () => ({ type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {}, onended: null }),
  createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
  resume: async () => {},
});
const mk = (opts = {}) => createServices({ storage: memoryStorage(), audioContextFactory: fakeAudioCtx, ...opts });

describe('Membership（免費/測試會員/權益切換）', () => {
  it('免費會員權益完整、測試 Premium 切換與持久化', () => {
    const storage = memoryStorage();
    const s = createServices({ storage, audioContextFactory: fakeAudioCtx });
    expect(s.membership.tier).toBe('free');
    expect(s.membership.benefits()).toContain('進入所有免費遊戲');
    expect(s.membership.hasBenefit('noAds')).toBe(false);
    s.membership.setTestPremium(true);
    expect(s.membership.tier).toBe('premium');
    expect(s.membership.hasBenefit('noAds')).toBe(true);
    expect(s.membership.hasBenefit('fishSkins')).toBe(true);
    expect(s.membership.status()).toMatchObject({ testMode: true, verified: false, expiresAt: null });
    // 重新建立服務：測試旗標持久，但仍非正式驗證權益
    const s2 = createServices({ storage, audioContextFactory: fakeAudioCtx });
    expect(s2.membership.tier).toBe('premium');
    s2.membership.setTestPremium(false);
    expect(s2.membership.tier).toBe('free');
  });
  it('改瀏覽器資料偽造正式付款欄位不被信任；後端驗證未啟用', async () => {
    const storage = memoryStorage();
    storage.setItem('muse-mini-games:save:membership', JSON.stringify({
      version: 1, savedAt: 'x',
      data: { paid: true, premiumUntil: '2099-01-01', receipt: 'fake' },
    }));
    const s = createServices({ storage, audioContextFactory: fakeAudioCtx });
    expect(s.membership.tier).toBe('free'); // 偽造欄位被 sanitize 丟棄
    expect(await s.membership.verifyEntitlement()).toMatchObject({ ok: false, verified: false });
    expect(await s.backend.authenticate()).toMatchObject({ ok: false, enabled: false });
    expect(await s.backend.paymentNotification()).toMatchObject({ ok: false });
    expect(await s.backend.cloudSave()).toMatchObject({ ok: false });
  });
});

describe('AdManager（Mock 測試模式）', () => {
  it('獎勵廣告完成回調 + 冪等發獎勵', async () => {
    const s = mk();
    const seen = [];
    s.ads.onRewardCompleted(p => seen.push(p));
    expect((await s.ads.isAdAvailable()).available).toBe(true);
    const r = await s.ads.showRewardedAd();
    expect(r.ok).toBe(true); expect(r.testMode).toBe(true);
    expect(seen).toHaveLength(1);
    expect(s.currency.balance('platform')).toBe(20);
  });
  it('廣告載入失敗：不發獎勵、不卡住、之後可再播', async () => {
    const s = mk({ adProvider: new MockAdProvider({ failNext: 1 }) });
    const r = await s.ads.showRewardedAd();
    expect(r).toMatchObject({ ok: false, reason: 'ad-load-failed' });
    expect(s.currency.balance('platform')).toBe(0);
    const r2 = await s.ads.showRewardedAd();
    expect(r2.ok).toBe(true);
    expect(s.currency.balance('platform')).toBe(20);
  });
  it('無廣告狀態：Premium 無廣告、provider 不可用', async () => {
    const s = mk();
    s.membership.setTestPremium(true);
    expect(await s.ads.isAdAvailable()).toMatchObject({ available: false, reason: 'premium-no-ads' });
    expect((await s.ads.showRewardedAd()).ok).toBe(false);
    expect((await s.ads.showInterstitialAd({ placement: 'game-over' })).reason).toBe('premium-no-ads');
    const s2 = mk({ adProvider: new MockAdProvider({ available: false }) });
    expect((await s2.ads.showRewardedAd()).reason).toBe('ad-not-available');
    expect(s2.currency.balance('platform')).toBe(0);
  });
  it('插播僅限白名單時機，不任意插播', async () => {
    const s = mk();
    expect((await s.ads.showInterstitialAd({ placement: 'during-gameplay' })).reason).toBe('placement-not-allowed');
    expect((await s.ads.showInterstitialAd({ placement: 'between-levels' })).ok).toBe(true);
  });
});

describe('StoreManager（測試商城）', () => {
  it('商品列表/確認流程/測試購買成功不真實扣款', async () => {
    const s = mk();
    const list = s.store.listProducts();
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list.every(p => p.test && p.priceTwd > 0)).toBe(true);
    // 未確認不購買
    expect((await s.store.purchase('coins-test-500')).reason).toBe('confirmation-required');
    expect(s.currency.balance('platform')).toBe(0);
    const r = await s.store.purchase('coins-test-500', { confirmed: true });
    expect(r.ok).toBe(true); expect(r.testMode).toBe(true);
    expect(r.order.status).toBe('test-completed');
    expect(s.currency.balance('platform')).toBe(500);
    expect(s.store.listProducts().find(p => p.id === 'coins-test-500').owned).toBe(true);
  });
  it('付款失敗：不發獎勵、不改權益、訂單留痕', async () => {
    const s = mk();
    const r = await s.store.purchase('premium-test-monthly', { confirmed: true, simulateFailure: true });
    expect(r).toMatchObject({ ok: false, reason: 'payment-failed' });
    expect(s.membership.tier).toBe('free');
    expect(s.store.orders().at(-1).status).toBe('payment-failed');
  });
  it('測試 Premium 商品與專屬商品權益門檻；正式購買拒絕', async () => {
    const s = mk();
    expect((await s.store.purchase('fish-skin-test', { confirmed: true })).reason).toBe('premium-required');
    const r = await s.store.purchase('premium-test-monthly', { confirmed: true });
    expect(r.ok).toBe(true);
    expect(s.membership.tier).toBe('premium');
    expect(s.membership.status().verified).toBe(false); // 仍為測試權益
    expect((await s.store.purchase('fish-skin-test', { confirmed: true })).ok).toBe(true);
    expect((await s.store.purchaseReal('premium-test-monthly')).ok).toBe(false);
    expect((await s.store.purchase('nope', { confirmed: true })).reason).toBe('product-not-found');
  });
});

describe('商城修正：已擁有停用 + 廣告冷卻/每日上限', () => {
  it('非消耗品已擁有不可重複購買；金幣包可重購', async () => {
    const s = mk();
    await s.store.purchase('premium-test-monthly', { confirmed: true });
    let premium = s.store.listProducts().find(p => p.id === 'premium-test-monthly');
    expect(premium).toMatchObject({ owned: true, purchasable: false, consumable: false });
    expect((await s.store.purchase('premium-test-monthly', { confirmed: true })).reason).toBe('already-owned');
    await s.store.purchase('fish-skin-test', { confirmed: true });
    const skin = s.store.listProducts().find(p => p.id === 'fish-skin-test');
    expect(skin).toMatchObject({ owned: true, purchasable: false });
    expect((await s.store.purchase('fish-skin-test', { confirmed: true })).reason).toBe('already-owned');
    // 消耗品金幣包：可重複購買且明確標示
    await s.store.purchase('coins-test-500', { confirmed: true });
    const coins = s.store.listProducts().find(p => p.id === 'coins-test-500');
    expect(coins).toMatchObject({ owned: true, purchasable: true, consumable: true });
    expect((await s.store.purchase('coins-test-500', { confirmed: true })).ok).toBe(true);
    expect(s.currency.balance('platform')).toBe(1000);
    // 切回免費後 Premium 可再買（會員以 tier 判定）
    s.membership.setTestPremium(false);
    premium = s.store.listProducts().find(p => p.id === 'premium-test-monthly');
    expect(premium.purchasable).toBe(true);
  });
  it('獎勵廣告冷卻與每日上限，狀態可顯示且持久化', async () => {
    let now = new Date('2026-12-13T12:00:00+08:00').getTime();
    const storage = memoryStorage();
    const s = createServices({ storage, audioContextFactory: fakeAudioCtx, adNow: () => now, adCooldownMs: 60_000, adDailyLimit: 2 });
    expect(s.ads.rewardedStatus()).toMatchObject({ remainingToday: 2, dailyLimit: 2, cooldownRemainingMs: 0, available: true });
    expect((await s.ads.showRewardedAd()).ok).toBe(true);
    // 連點：冷卻中不發獎勵
    const r2 = await s.ads.showRewardedAd();
    expect(r2).toMatchObject({ ok: false, reason: 'cooldown' });
    expect(r2.cooldownRemainingMs).toBeGreaterThan(0);
    expect(s.currency.balance('platform')).toBe(20);
    expect((await s.ads.isAdAvailable()).reason).toBe('cooldown');
    // 冷卻結束可再看，達每日上限後擋下
    now += 61_000;
    expect((await s.ads.showRewardedAd()).ok).toBe(true);
    now += 61_000;
    const r3 = await s.ads.showRewardedAd();
    expect(r3).toMatchObject({ ok: false, reason: 'daily-limit-reached', remainingToday: 0 });
    expect(s.currency.balance('platform')).toBe(40);
    // 持久化：重建服務仍記得今日已用次數；隔日重置
    const s2 = createServices({ storage, audioContextFactory: fakeAudioCtx, adNow: () => now, adCooldownMs: 60_000, adDailyLimit: 2 });
    expect(s2.ads.rewardedStatus()).toMatchObject({ usedToday: 2, remainingToday: 0 });
    now += 24 * 3600_000;
    expect(s2.ads.rewardedStatus()).toMatchObject({ usedToday: 0, remainingToday: 2, available: true });
  });
  it('廣告失敗不進冷卻、不計次數', async () => {
    const s = mk({ adProvider: new MockAdProvider({ failNext: 1 }) });
    expect((await s.ads.showRewardedAd()).ok).toBe(false);
    expect(s.ads.rewardedStatus()).toMatchObject({ usedToday: 0, cooldownRemainingMs: 0, available: true });
    expect((await s.ads.showRewardedAd()).ok).toBe(true);
  });
});
