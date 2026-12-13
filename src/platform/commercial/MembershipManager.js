// MembershipManager：Free / Premium 會員與權益。
// 第一階段只有「測試會員」：本機旗標僅供權益展示與流程測試，
// LocalStorage 不作為正式付款驗證；正式 Premium 必須經 BackendGateway
// 由可信任後端驗證（verifyEntitlement），改瀏覽器資料無法偽造正式權益。
export const TIERS = {
  free: {
    id: 'free', title: '免費會員',
    benefits: ['進入所有免費遊戲', '基本功能與存檔', '解鎖免費內容', '查看遊戲成就'],
    flags: { noAds: false, fishSkins: false, decorations: false, extraCollection: false, memberBadge: false },
  },
  premium: {
    id: 'premium', title: 'Premium 會員',
    benefits: ['無廣告', '特殊魚類外觀', '專屬裝飾', '額外收藏內容', '會員標示'],
    flags: { noAds: true, fishSkins: true, decorations: true, extraCollection: true, memberBadge: true },
  },
};

const defaults = () => ({ testPremium: false, testSource: null, since: null });
function sanitize(raw) {
  const s = defaults();
  if (!raw || typeof raw !== 'object') return s;
  // 只接受測試旗標；任何自稱的正式付款/到期欄位一律不信任、不保存。
  if (raw.testPremium === true) { s.testPremium = true; s.testSource = typeof raw.testSource === 'string' ? raw.testSource : 'test'; s.since = typeof raw.since === 'string' ? raw.since : null; }
  return s;
}

export class MembershipManager {
  constructor({ saves, backend = null } = {}) {
    this.saves = saves;
    this.backend = backend;
    this.listeners = new Set();
    saves.register('membership', { version: 1, defaults, sanitize });
    this.state = saves.load('membership').data;
  }
  // 目前層級（測試模式）：testPremium 為本機測試旗標，非正式付款權益。
  get tier() { return this.state.testPremium ? 'premium' : 'free'; }
  get isPremium() { return this.tier === 'premium'; }
  get isTestMode() { return true; } // 後端未啟用前，會員一律測試模式
  benefits(tier = this.tier) { return [...TIERS[tier].benefits]; }
  hasBenefit(flag) { return !!TIERS[this.tier].flags[flag]; }
  status() {
    return {
      tier: this.tier, title: TIERS[this.tier].title, testMode: true,
      verified: false, // 正式權益未經後端驗證
      expiresAt: null, // 到期時間由後端提供（未啟用）
      benefits: this.benefits(),
    };
  }
  // 測試會員開關（權益展示/流程測試用），明確標示 TEST，不產生真實扣款。
  setTestPremium(on, source = 'test-toggle') {
    this.state = on
      ? { testPremium: true, testSource: source, since: new Date().toISOString() }
      : defaults();
    this.saves.autosave('membership', this.state, 0);
    for (const fn of this.listeners) try { fn(this.status()); } catch {}
    return this.status();
  }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  // 正式權益驗證：必須走後端；後端未啟用時明確回報未驗證。
  async verifyEntitlement() {
    if (!this.backend?.enabled) return { ok: false, verified: false, reason: 'backend-not-available' };
    return this.backend.verifyEntitlement();
  }
}
