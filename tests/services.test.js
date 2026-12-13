import { describe, it, expect } from 'vitest';
import { createServices } from '../src/platform/services/index.js';
import { memoryStorage } from '../src/platform/services/storage.js';
import { GameLoader } from '../src/platform/GameLoader.js';

const fakeAudioCtx = () => ({
  currentTime: 0, state: 'running', destination: {},
  createOscillator: () => ({ type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {}, onended: null }),
  createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
  resume: async () => {},
});
const mk = (storage = memoryStorage()) => createServices({ storage, audioContextFactory: fakeAudioCtx });

describe('SaveManager', () => {
  it('命名空間隔離與恢復', () => {
    const storage = memoryStorage(); const s = mk(storage);
    s.saves.register('a', { defaults: () => ({ v: 0 }) });
    s.saves.register('b', { defaults: () => ({ v: 0 }) });
    s.saves.save('a', { v: 1 }); s.saves.save('b', { v: 2 });
    const s2 = mk(storage);
    s2.saves.register('a', { defaults: () => ({ v: 0 }) });
    s2.saves.register('b', { defaults: () => ({ v: 0 }) });
    expect(s2.saves.load('a').data.v).toBe(1);
    expect(s2.saves.load('b').data.v).toBe(2);
  });
  it('損壞存檔備份並回退、匯出匯入', () => {
    const storage = memoryStorage(); const s = mk(storage);
    s.saves.register('x', { defaults: () => ({ v: 9 }) });
    storage.setItem(s.saves.keyOf('x'), '{broken');
    const r = s.saves.load('x');
    expect(r.status).toBe('corrupt-recovered'); expect(r.data.v).toBe(9);
    expect(storage.getItem(s.saves.keyOf('x') + ':corrupt-backup')).toBe('{broken');
    s.saves.save('x', { v: 5 });
    const text = s.saves.exportSave('x');
    s.saves.save('x', { v: 0 });
    expect(s.saves.importSave('x', text).ok).toBe(true);
    expect(s.saves.load('x').data.v).toBe(5);
    expect(s.saves.importSave('x', '{"namespace":"y","data":{}}').ok).toBe(false);
  });
  it('既有遊戲裸 JSON 存檔相容（raw 不改格式）', () => {
    const storage = memoryStorage();
    storage.setItem('muse-mini-games:fish-world', JSON.stringify({ version: 1, coins: 777, fishes: [] }));
    const s = mk(storage);
    expect(s.saves.load('fish-world').data.coins).toBe(777);
    s.saves.save('fish-world', { version: 1, coins: 800, fishes: [] });
    expect(JSON.parse(storage.getItem('muse-mini-games:fish-world')).coins).toBe(800); // 仍是裸格式
  });
  it('autosave debounce 與 flush', () => {
    const s = mk(); s.saves.register('auto', { defaults: () => ({}) });
    s.saves.autosave('auto', { v: 1 }, 60000);
    s.saves.autosave('auto', { v: 2 }, 60000);
    expect(s.saves.flush('auto').flushed).toBe(true);
    expect(s.saves.load('auto').data.v).toBe(2);
  });
});

describe('Settings / Audio', () => {
  it('設定驗證、自動儲存、舊 sound 相容', () => {
    const storage = memoryStorage();
    storage.setItem('muse-mini-games:settings', JSON.stringify({ sound: false, theme: 'light' }));
    const s = mk(storage);
    expect(s.settings.get()).toMatchObject({ music: false, sfx: false, theme: 'light' });
    s.settings.set({ quality: 'ultra', musicVolume: 5, language: 'en' });
    expect(s.settings.get()).toMatchObject({ quality: 'high', musicVolume: 1, language: 'en' });
    expect(mk(storage).settings.get().language).toBe('en');
  });
  it('音效設定與遊戲切換停止前一款 BGM', () => {
    const s = mk();
    expect(s.audio.startBgm('fish-world')).toBe(true);
    expect(s.audio.state.bgmOwner).toBe('fish-world');
    s.audio.startBgm('puzzle-world');
    expect(s.audio.state.bgmOwner).toBe('puzzle-world');
    s.audio.stopAll();
    expect(s.audio.state.bgmPlaying).toBe(false);
    s.settings.set({ sfx: false });
    expect(s.audio.playSfx('click')).toBe(false);
    s.settings.set({ sfx: true, muted: true });
    expect(s.audio.playSfx('click')).toBe(false);
    expect(s.audio.startBgm('fish-world')).toBe(false);
  });
  it('GameLoader close 停音訊並傳 services 給遊戲', async () => {
    globalThis.document = globalThis.document || { createElement: () => ({ className: '', dataset: {}, remove() {} }) };
    const s = mk(); let gotCtx = null;
    const loader = new GameLoader({ container: { replaceChildren() {} }, audio: s.audio, context: s });
    s.audio.startBgm('fish-world');
    await loader.open({ id: 'g', status: 'playable', entry: async (m, ctx) => { gotCtx = ctx; return { destroy() {} }; } });
    expect(gotCtx).toBe(s);
    await loader.close();
    expect(s.audio.state.bgmPlaying).toBe(false);
  });
});

describe('Achievement / Currency / Player / History', () => {
  it('成就解鎖一次、獎勵冪等發放', () => {
    const s = mk(); const seen = [];
    s.achievements.onUnlock(a => seen.push(a.id));
    expect(s.emitGameEvent('fish-world', 'feed').map(a => a.id)).toEqual(['first-feed']);
    expect(s.emitGameEvent('fish-world', 'feed')).toEqual([]);
    expect(seen).toEqual(['first-feed']);
    expect(s.currency.balance('platform')).toBe(10);
    const dup = s.currency.grant('platform', 'coins', 10, { idempotencyKey: 'achievement:first-feed' });
    expect(dup.duplicate).toBe(true);
    expect(s.currency.balance('platform')).toBe(10);
    expect(s.achievements.list().length).toBeGreaterThanOrEqual(10);
  });
  it('貨幣分開、不可負、帳本、付款證明不信任', () => {
    const s = mk();
    s.currency.grant('fish-world', 'coins', 100, { idempotencyKey: 'k1' });
    s.currency.grant('puzzle-world', 'coins', 5, { idempotencyKey: 'k2' });
    expect(s.currency.spend('fish-world', 'coins', 150).ok).toBe(false);
    expect(s.currency.balance('fish-world')).toBe(100);
    expect(s.currency.spend('fish-world', 'coins', 40).balance).toBe(60);
    expect(s.currency.balance('puzzle-world')).toBe(5);
    expect(s.currency.ledger('fish-world')).toHaveLength(2);
    expect(s.currency.grant('fish-world', 'coins', 999, { idempotencyKey: 'pay1', source: 'payment' }).ok).toBe(false);
    expect(s.currency.redeemPaymentProof({ receipt: 'x' }).ok).toBe(false);
    expect(s.currency.balance('fish-world')).toBe(60);
  });
  it('玩家 ID 持久、歷史次數/最高分/時間/最近', () => {
    const storage = memoryStorage();
    storage.setItem('muse-mini-games:recent', JSON.stringify(['fish-world']));
    const s = mk(storage);
    expect(s.player.profile.id).toBeTruthy();
    expect(mk(storage).player.profile.id).toBe(s.player.profile.id);
    expect(s.history.recent().map(h => h.gameId)).toContain('fish-world'); // 舊 recent 遷移
    s.onGameStart({ id: 'puzzle-world', title: 'Puzzle' });
    s.emitGameEvent('puzzle-world', 'level-complete', { score: 1500 });
    const h = s.onGameEnd('puzzle-world', { score: 1500 });
    expect(h.plays).toBe(1); expect(h.bestScore).toBe(1500);
    expect(s.achievements.list().find(a => a.id === 'complete-level').unlocked).toBe(true);
    expect(s.achievements.list().find(a => a.id === 'score-1000').unlocked).toBe(true);
    expect(s.history.recent()[0].gameId).toBe('puzzle-world');
  });
});
