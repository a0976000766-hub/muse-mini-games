// CurrencyManager：各遊戲貨幣分開、交易帳本可追蹤、餘額不可負、
// 獎勵以 idempotencyKey 冪等防重複發放。玩家提供的付款證明一律不信任：
// 付款入帳必須經伺服器驗證（本機版無伺服器，故 redeemPaymentProof 永遠拒絕）。
import { nowIso } from './storage.js';

const defaults = () => ({ balances: {}, ledger: [], grantedKeys: {} });
function sanitize(raw) {
  const s = defaults();
  if (!raw || typeof raw !== 'object') return s;
  if (raw.balances && typeof raw.balances === 'object')
    for (const [k, v] of Object.entries(raw.balances)) if (Number.isFinite(v) && v >= 0) s.balances[k] = Math.floor(v);
  if (Array.isArray(raw.ledger)) s.ledger = raw.ledger.filter(e => e && typeof e === 'object' && typeof e.id === 'string').slice(-500);
  if (raw.grantedKeys && typeof raw.grantedKeys === 'object')
    for (const [k, v] of Object.entries(raw.grantedKeys)) if (typeof v === 'string') s.grantedKeys[k] = v;
  return s;
}
const accountKey = (gameId, currency) => `${gameId}:${currency}`;
const validAmount = a => Number.isInteger(a) && a > 0;

export class CurrencyManager {
  constructor({ saves }) {
    this.saves = saves;
    saves.register('currency', { version: 1, defaults, sanitize });
    this.state = saves.load('currency').data;
    this.seq = this.state.ledger.length;
  }
  balance(gameId, currency = 'coins') { return this.state.balances[accountKey(gameId, currency)] || 0; }
  ledger(gameId = null) { return this.state.ledger.filter(e => !gameId || e.gameId === gameId).map(e => ({ ...e })); }
  _commit(entry) {
    this.state.ledger.push(entry);
    if (this.state.ledger.length > 500) this.state.ledger = this.state.ledger.slice(-500);
    this.saves.autosave('currency', this.state, 0);
  }
  // grant：獎勵發放必須帶 idempotencyKey，同 key 只入帳一次。
  grant(gameId, currency, amount, { idempotencyKey, source = 'reward' } = {}) {
    if (!validAmount(amount)) return { ok: false, reason: 'invalid-amount' };
    if (!idempotencyKey) return { ok: false, reason: 'idempotency-key-required' };
    if (source === 'payment' || source === 'purchase') return { ok: false, reason: 'payment-requires-server-verification' };
    if (this.state.grantedKeys[idempotencyKey]) return { ok: false, reason: 'duplicate', duplicate: true, balance: this.balance(gameId, currency) };
    const k = accountKey(gameId, currency);
    this.state.balances[k] = (this.state.balances[k] || 0) + amount;
    const entry = { id: `tx${++this.seq}`, at: nowIso(), gameId, currency, type: 'grant', amount, balanceAfter: this.state.balances[k], source, idempotencyKey };
    this.state.grantedKeys[idempotencyKey] = entry.id;
    this._commit(entry);
    return { ok: true, balance: this.state.balances[k], entry };
  }
  spend(gameId, currency, amount, { source = 'spend' } = {}) {
    if (!validAmount(amount)) return { ok: false, reason: 'invalid-amount' };
    const k = accountKey(gameId, currency);
    const bal = this.state.balances[k] || 0;
    if (bal < amount) return { ok: false, reason: 'insufficient', balance: bal };
    this.state.balances[k] = bal - amount; // 永遠 >= 0
    const entry = { id: `tx${++this.seq}`, at: nowIso(), gameId, currency, type: 'spend', amount: -amount, balanceAfter: this.state.balances[k], source };
    this._commit(entry);
    return { ok: true, balance: this.state.balances[k], entry };
  }
  // 玩家自稱的付款證明（截圖/收據號/前端旗標）不可信任，本機版一律拒絕入帳。
  redeemPaymentProof() { return { ok: false, reason: 'payment-requires-server-verification' }; }
}
