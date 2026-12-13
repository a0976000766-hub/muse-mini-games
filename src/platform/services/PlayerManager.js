// PlayerManager：本機玩家 ID 免註冊；預留會員登入/雲端存檔/跨裝置同步接口（未啟用）。
import { nowIso } from './storage.js';

const defaults = () => ({ id: null, displayName: '玩家', createdAt: null, account: null });
function sanitize(raw) {
  const s = defaults();
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.id === 'string' && raw.id) s.id = raw.id;
  if (typeof raw.displayName === 'string' && raw.displayName) s.displayName = raw.displayName.slice(0, 24);
  if (typeof raw.createdAt === 'string') s.createdAt = raw.createdAt;
  return s; // account 一律不信任本機資料，登入後由伺服器填
}
const newId = () => 'p-' + (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export class PlayerManager {
  constructor({ saves }) {
    this.saves = saves;
    saves.register('player', { version: 1, defaults, sanitize });
    this.state = saves.load('player').data;
    if (!this.state.id) {
      this.state.id = newId();
      this.state.createdAt = nowIso();
      saves.autosave('player', this.state, 0);
    }
  }
  get profile() { return { ...this.state, isGuest: !this.state.account }; }
  setDisplayName(name) {
    if (typeof name === 'string' && name.trim()) {
      this.state.displayName = name.trim().slice(0, 24);
      this.saves.autosave('player', this.state, 0);
    }
    return this.profile;
  }
  // 以下為未來接口：需要後端帳號服務，未啟用前明確回報，不假裝成功。
  async login() { return { ok: false, reason: 'account-service-not-available' }; }
  async logout() { return { ok: false, reason: 'account-service-not-available' }; }
  async syncToCloud() { return { ok: false, reason: 'cloud-save-not-available' }; }
  async syncFromCloud() { return { ok: false, reason: 'cloud-save-not-available' }; }
}
