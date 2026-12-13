// 共用儲存工具：可注入 storage（測試用記憶體版），瀏覽器預設 localStorage。
export function memoryStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(k, String(v)); },
    removeItem: k => { m.delete(k); },
    _map: m,
  };
}
export function defaultStorage() {
  try { return globalThis.localStorage || memoryStorage(); } catch { return memoryStorage(); }
}
export const nowIso = (t = Date.now()) => new Date(t).toISOString();
export const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
