// SettingsManager：音樂/音效開關與音量、畫質、操作、語言、主題；變更自動儲存。
// 相容舊 key muse-mini-games:settings 的 {sound, theme}。
import { defaultStorage, clone } from './storage.js';

export const SETTINGS_KEY = 'muse-mini-games:settings';
export const DEFAULT_SETTINGS = {
  music: true, sfx: true, musicVolume: 0.6, sfxVolume: 0.8, muted: false,
  quality: 'high', controls: 'touch', language: 'zh-TW', theme: 'dark',
};
const ENUMS = { quality: ['low', 'medium', 'high'], controls: ['touch', 'mouse', 'keyboard'], language: ['zh-TW', 'en'], theme: ['dark', 'light'] };

export function sanitizeSettings(raw) {
  const s = { ...DEFAULT_SETTINGS };
  if (!raw || typeof raw !== 'object') return s;
  if (typeof raw.sound === 'boolean' && raw.music === undefined && raw.sfx === undefined) { s.music = raw.sound; s.sfx = raw.sound; }
  for (const k of ['music', 'sfx', 'muted']) if (typeof raw[k] === 'boolean') s[k] = raw[k];
  for (const k of ['musicVolume', 'sfxVolume'])
    if (Number.isFinite(raw[k])) s[k] = Math.min(1, Math.max(0, raw[k]));
  for (const [k, allowed] of Object.entries(ENUMS)) if (allowed.includes(raw[k])) s[k] = raw[k];
  return s;
}

export class SettingsManager {
  constructor({ storage = defaultStorage(), key = SETTINGS_KEY } = {}) {
    this.storage = storage; this.key = key; this.listeners = new Set();
    let raw = null;
    try { raw = JSON.parse(storage.getItem(key) || 'null'); } catch { raw = null; }
    this.settings = sanitizeSettings(raw);
  }
  get() { return clone(this.settings); }
  set(patch) {
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    try { this.storage.setItem(this.key, JSON.stringify(this.settings)); } catch {}
    for (const fn of this.listeners) { try { fn(this.get()); } catch {} }
    return this.get();
  }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  reset() { return this.set({ ...DEFAULT_SETTINGS }); }
}
