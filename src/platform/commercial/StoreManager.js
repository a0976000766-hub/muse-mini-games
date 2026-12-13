// StoreManager：商城（商品列表/介紹/價格/購買確認/測試購買/結果）。
// 第一階段全部為測試商品：不產生真實扣款、不收集付款資訊、無秘密金鑰。
// 正式購買必須經後端付款與權益驗證（BackendGateway 未啟用前不開放正式購買）；
// 測試獎勵經 CurrencyManager 冪等發放，同一訂單不重複入帳。
import { nowIso } from '../services/storage.js';

export const PRODUCTS = [
  { id: 'premium-test-monthly', title: 'Premium 會員（測試）', desc: '無廣告、特殊魚外觀、專屬裝飾、額外收藏、會員標示。測試商品，不真實扣款。', priceTwd: 90, kind: 'membership', test: true },
  { id: 'coins-test-500', title: '平台金幣 ×500（測試）', desc: '測試金幣包，購買流程示範，不真實扣款。', priceTwd: 30, kind: 'currency', consumable: true, grant: { gameId: 'platform', currency: 'coins', amount: 500 }, test: true },
  { id: 'fish-skin-test', title: '特殊魚類外觀（測試）', desc: 'Premium 專屬外觀展示商品（測試）。', priceTwd: 60, kind: 'cosmetic', requiresBenefit: 'fishSkins', test: true },
  { id: 'decoration-test', title: '專屬水族裝飾（測試）', desc: 'Premium 專屬裝飾展示商品（測試）。', priceTwd: 60, kind: 'cosmetic', requiresBenefit: 'decorations', test: true },
];

const defaults = () => ({ orders: [], owned: [] });
function sanitize(raw) {
  const s = defaults();
  if (!raw || typeof raw !== 'object') return s;
  if (Array.isArray(raw.orders)) s.orders = raw.orders.filter(o => o && typeof o.id === 'string' && typeof o.productId === 'string').slice(-100);
  if (Array.isArray(raw.owned)) s.owned = [...new Set(raw.owned.filter(x => typeof x === 'string'))];
  return s;
}
let seq = 0;

export class StoreManager {
  constructor({ saves, membership = null, currency = null, backend = null } = {}) {
    this.saves = saves; this.membership = membership; this.currency = currency; this.backend = backend;
    saves.register('store', { version: 1, defaults, sanitize });
    this.state = saves.load('store').data;
  }
  get testMode() { return true; } // 後端付款未啟用前，商城一律測試模式
  listProducts() {
    return PRODUCTS.map(p => {
      // 會員以目前 tier 判定（切回免費後可再買）；其餘非消耗品以 owned 判定。
      const owned = p.kind === 'membership'
        ? this.membership?.tier === 'premium'
        : this.state.owned.includes(p.id);
      const locked = !!(p.requiresBenefit && this.membership && !this.membership.hasBenefit(p.requiresBenefit));
      // 非消耗品已擁有不可重複購買；消耗品（金幣包）可重購並明確標示。
      const purchasable = !locked && (p.consumable || !owned);
      return { ...p, consumable: !!p.consumable, owned, locked, purchasable };
    });
  }
  orders() { return this.state.orders.map(o => ({ ...o })); }
  _record(order) {
    this.state.orders.push(order);
    if (this.state.orders.length > 100) this.state.orders = this.state.orders.slice(-100);
    this.saves.autosave('store', this.state, 0);
  }
  // 測試購買流程：必須先經購買確認（confirmed=true）；simulateFailure 模擬付款失敗。
  // 失敗不發獎勵、不改權益；成功獎勵冪等（order id 為 key）。
  async purchase(productId, { confirmed = false, simulateFailure = false } = {}) {
    const product = PRODUCTS.find(p => p.id === productId);
    if (!product) return { ok: false, reason: 'product-not-found', testMode: true };
    if (!confirmed) return { ok: false, reason: 'confirmation-required', product, testMode: true };
    if (product.requiresBenefit && this.membership && !this.membership.hasBenefit(product.requiresBenefit))
      return { ok: false, reason: 'premium-required', product, testMode: true };
    const alreadyOwned = product.kind === 'membership'
      ? this.membership?.tier === 'premium'
      : this.state.owned.includes(product.id);
    if (alreadyOwned && !product.consumable)
      return { ok: false, reason: 'already-owned', product, testMode: true };
    const order = { id: `test-order-${Date.now().toString(36)}-${++seq}`, productId, priceTwd: product.priceTwd, test: true, at: nowIso(), status: 'pending' };
    // 模擬付款：測試模式不接觸任何付款資訊；失敗直接結束，不影響存檔與權益。
    if (simulateFailure) {
      order.status = 'payment-failed';
      this._record(order);
      return { ok: false, reason: 'payment-failed', order, testMode: true };
    }
    order.status = 'test-completed';
    let grant = null;
    if (product.kind === 'membership') this.membership?.setTestPremium(true, 'store-test-purchase');
    if (product.kind === 'currency' && this.currency) {
      grant = this.currency.grant(product.grant.gameId, product.grant.currency, product.grant.amount,
        { idempotencyKey: `store:${order.id}`, source: 'store-test' });
    }
    if (!this.state.owned.includes(product.id)) this.state.owned.push(product.id);
    this._record(order);
    return { ok: true, order, product, grant, testMode: true, message: '測試購買完成，未產生真實扣款' };
  }
  // 正式購買：後端未啟用前明確拒絕，不以本機資料偽造付款成功。
  async purchaseReal() { return { ok: false, reason: 'backend-not-available' }; }
}
