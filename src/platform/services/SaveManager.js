// SaveManager：命名空間隔離存檔。信封格式 {version, savedAt, data}；
// 相容舊版裸 JSON（無信封）自動視為 version 0 並經 migrate/sanitize 升級，
// 因此既有 fish-world / puzzle-world 存檔 key 可直接註冊使用、不被破壞。
import { defaultStorage, nowIso, clone } from './storage.js';

export class SaveManager {
  constructor({ storage = defaultStorage(), prefix = 'muse-mini-games:save:' } = {}) {
    this.storage = storage;
    this.prefix = prefix;
    this.slots = new Map(); // ns -> {key, version, defaults, validate, sanitize, migrate}
    this.pending = new Map(); // ns -> {data, timer}
  }
  register(namespace, { key, version = 1, defaults = () => ({}), validate = null, sanitize = null, migrate = null, format = 'envelope' } = {}) {
    if (!namespace || typeof namespace !== 'string') throw new Error('namespace required');
    this.slots.set(namespace, { key: key || this.prefix + namespace, version, defaults, validate, sanitize, migrate, format });
    return this;
  }
  slot(ns) {
    const s = this.slots.get(ns);
    if (!s) throw new Error(`unregistered save namespace: ${ns}`);
    return s;
  }
  keyOf(ns) { return this.slot(ns).key; }

  _prepare(ns, rawData, fromVersion) {
    const s = this.slot(ns);
    let data = rawData;
    if (fromVersion < s.version && s.migrate) data = s.migrate(clone(data), fromVersion, s.version);
    if (s.sanitize) data = s.sanitize(clone(data));
    if (s.validate && !s.validate(data)) throw new Error('validation failed');
    return data;
  }
  // 載入：不存在回 defaults；損壞（JSON 壞/驗證失敗/版本過新）備份原文後回 defaults，絕不拋錯弄壞遊戲。
  load(ns) {
    const s = this.slot(ns);
    let raw = null;
    try { raw = this.storage.getItem(s.key); } catch { /* storage 不可用 */ }
    if (raw == null) return { data: clone(s.defaults()), status: 'empty', version: s.version };
    try {
      const parsed = JSON.parse(raw);
      const isEnvelope = parsed && typeof parsed === 'object' && 'data' in parsed && Number.isInteger(parsed.version);
      const fromVersion = isEnvelope ? parsed.version : 0; // 舊版裸資料
      if (fromVersion > s.version) throw new Error('save version newer than supported');
      const data = this._prepare(ns, isEnvelope ? parsed.data : parsed, fromVersion);
      return { data, status: isEnvelope ? 'ok' : 'legacy-migrated', version: s.version, savedAt: isEnvelope ? parsed.savedAt : null };
    } catch (err) {
      try { this.storage.setItem(`${s.key}:corrupt-backup`, raw); } catch {}
      return { data: clone(s.defaults()), status: 'corrupt-recovered', version: s.version, error: String(err.message || err) };
    }
  }
  save(ns, data) { // 手動儲存（同步）；驗證/寫入失敗回 ok:false，絕不拋錯弄壞遊戲
    const s = this.slot(ns);
    let prepared;
    try { prepared = this._prepare(ns, data, s.version); }
    catch (err) { return { ok: false, reason: String(err.message || err) }; }
    try {
      this.storage.setItem(s.key, JSON.stringify(s.format === 'raw' ? prepared : { version: s.version, savedAt: nowIso(), data: prepared })); // raw：相容既有遊戲裸 JSON 存檔
      return { ok: true, data: prepared };
    } catch (err) { return { ok: false, reason: String(err.message || err) }; }
  }
  autosave(ns, data, delayMs = 800) { // 自動儲存（debounce，flush 可立即寫入）
    const prev = this.pending.get(ns);
    if (prev?.timer) clearTimeout(prev.timer);
    const timer = delayMs > 0 ? setTimeout(() => this.flush(ns), delayMs) : null;
    if (timer?.unref) timer.unref();
    this.pending.set(ns, { data: clone(data), timer });
    if (delayMs <= 0) return this.flush(ns);
    return { ok: true, scheduled: true };
  }
  flush(ns) {
    const p = this.pending.get(ns);
    if (!p) return { ok: true, flushed: false };
    if (p.timer) clearTimeout(p.timer);
    this.pending.delete(ns);
    return { ...this.save(ns, p.data), flushed: true };
  }
  flushAll() { return [...this.pending.keys()].map(ns => this.flush(ns)); }
  exportSave(ns) {
    const { data } = this.load(ns);
    return JSON.stringify({ app: 'muse-mini-games', namespace: ns, version: this.slot(ns).version, exportedAt: nowIso(), data }, null, 2);
  }
  importSave(ns, text) {
    const s = this.slot(ns);
    let parsed;
    try { parsed = JSON.parse(text); } catch { return { ok: false, reason: 'invalid-json' }; }
    if (!parsed || parsed.namespace !== ns || !('data' in parsed)) return { ok: false, reason: 'namespace-mismatch' };
    if (Number.isInteger(parsed.version) && parsed.version > s.version) return { ok: false, reason: 'version-too-new' };
    try {
      const data = this._prepare(ns, parsed.data, Number.isInteger(parsed.version) ? parsed.version : 0);
      return this.save(ns, data);
    } catch (err) { return { ok: false, reason: String(err.message || err) }; }
  }
  clear(ns) { try { this.storage.removeItem(this.slot(ns).key); return true; } catch { return false; } }
}
