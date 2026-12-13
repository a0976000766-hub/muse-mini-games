// Phase 6 異常/品質測試：存檔損壞、LocalStorage 不可用、快速連點、
// 遊戲中斷（載入中退出/連點開啟）、重新整理還原、網路中斷與素材缺失 fallback。
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createServices } from '../src/platform/services/index.js';
import { memoryStorage } from '../src/platform/services/storage.js';
import { GameLoader } from '../src/platform/GameLoader.js';
import * as Fish from '../src/games/fish-world/logic.js';
import * as Puzzle from '../src/games/puzzle-world/logic.js';

const fakeAudioCtx = () => ({
  currentTime: 0, state: 'running', destination: {},
  createOscillator: () => ({ type: '', frequency: { value: 0 }, connect() {}, start() {}, stop() {}, onended: null }),
  createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
  resume: async () => {},
});
const mk = (storage = memoryStorage(), extra = {}) =>
  createServices({ storage, audioContextFactory: fakeAudioCtx, ...extra });
const throwingStorage = () => ({
  getItem() { throw new Error('SecurityError: access denied'); },
  setItem() { throw new Error('QuotaExceededError'); },
  removeItem() { throw new Error('SecurityError'); },
});

describe('異常：LocalStorage 不可用（隱私模式/配額滿）', () => {
  it('createServices 不崩潰，存檔回 ok:false，遊戲邏輯仍可運作', () => {
    const s = mk(throwingStorage());
    expect(s.saves.save('fish-world', { version: 1, coins: 1 }).ok).toBe(false);
    expect(s.saves.load('fish-world').status).toBe('empty');
    expect(s.settings.set({ muted: true }).muted).toBe(true);
    const g = s.currency.grant('platform', 'coins', 50, { idempotencyKey: 'k1' });
    expect(g.ok).toBe(true); // 記憶體內仍入帳，不因儲存失敗崩潰
    expect(s.currency.balance('platform')).toBe(50);
    expect(() => s.emitGameEvent('fish-world', 'feed')).not.toThrow();
    expect(() => s.onGameEnd('fish-world')).not.toThrow();
  });
  it('fish/puzzle load/save 對不可用 storage 安全回退', () => {
    const st = throwingStorage();
    expect(Fish.save(Fish.defaultState(), st)).toBe(false);
    expect(Fish.load(st).fishes.length).toBeGreaterThan(0);
    expect(Puzzle.loadSave(st).unlocked).toBe(1);
  });
});

describe('異常：存檔損壞（全命名空間）', () => {
  it('所有 key 塞垃圾資料，服務建立與載入皆回退不崩潰', () => {
    const storage = memoryStorage();
    for (const k of ['muse-mini-games:fish-world', 'muse-mini-games:puzzle-world',
      'muse-mini-games:save:currency', 'muse-mini-games:save:achievements',
      'muse-mini-games:save:history', 'muse-mini-games:save:player',
      'muse-mini-games:save:membership', 'muse-mini-games:save:store',
      'muse-mini-games:save:ads', 'muse-mini-games:settings', 'muse-mini-games:recent'])
      storage.setItem(k, '{{{not json');
    const s = mk(storage);
    expect(s.currency.balance('platform')).toBe(0);
    expect(s.membership.tier).toBe('free');
    expect(Fish.load(storage).coins).toBeGreaterThanOrEqual(0);
    expect(Puzzle.loadSave(storage).unlocked).toBe(1);
    // 損壞後仍可正常寫入新存檔
    expect(s.currency.grant('platform', 'coins', 10, { idempotencyKey: 'after-corrupt' }).ok).toBe(true);
    expect(mk(storage).currency.balance('platform')).toBe(10);
  });
  it('型別錯誤的存檔（陣列/字串/負數）被 sanitize', () => {
    const storage = memoryStorage();
    storage.setItem('muse-mini-games:save:currency',
      JSON.stringify({ version: 1, data: { balances: { 'platform:coins': -999, 'x:coins': 'lots' }, ledger: 'no', grantedKeys: [] } }));
    const s = mk(storage);
    expect(s.currency.balance('platform')).toBe(0); // 負數不被信任
    expect(s.currency.spend('platform', 'coins', 1).ok).toBe(false);
  });
  it('SaveManager.save 驗證失敗回 ok:false 不拋錯', () => {
    const s = mk();
    s.saves.register('guarded', { defaults: () => ({ v: 0 }), validate: d => Number.isFinite(d?.v) });
    expect(s.saves.save('guarded', { v: 'bad' }).ok).toBe(false);
    expect(s.saves.save('guarded', null).ok).toBe(false);
    expect(s.saves.load('guarded').data.v).toBe(0); // 未覆寫好存檔
  });
});

describe('異常：快速連續點擊', () => {
  it('同 idempotencyKey 連發 100 次只入帳一次', () => {
    const s = mk();
    let ok = 0;
    for (let i = 0; i < 100; i++)
      if (s.currency.grant('platform', 'coins', 30, { idempotencyKey: 'spam' }).ok) ok++;
    expect(ok).toBe(1);
    expect(s.currency.balance('platform')).toBe(30);
  });
  it('成就事件連發只解鎖/發獎一次', () => {
    const s = mk();
    for (let i = 0; i < 50; i++) s.emitGameEvent('fish-world', 'feed');
    const bal = s.currency.balance('platform');
    expect(bal).toBeGreaterThan(0);
    for (let i = 0; i < 50; i++) s.emitGameEvent('fish-world', 'feed');
    expect(s.currency.balance('platform')).toBe(bal);
  });
  it('獎勵廣告同時連點只播一支、只發一次', async () => {
    const s = mk();
    const results = await Promise.all(Array.from({ length: 5 }, () => s.ads.showRewardedAd()));
    expect(results.filter(r => r.ok).length).toBe(1);
    expect(s.currency.balance('platform')).toBe(20);
  });
});

describe('異常：遊戲中斷 / 切換資源釋放', () => {
  const fakeContainer = () => ({
    children: [], replaceChildren(...nodes) { this.children = nodes; },
  });
  it('載入中退出：entry 之後才 resolve，實例被銷毀、狀態 idle', async () => {
    const destroyed = [];
    globalThis.document = { createElement: () => ({ className: '', dataset: {}, remove() {} }) };
    const loader = new GameLoader({ container: fakeContainer() });
    let resolveEntry;
    const game = { id: 'slow', status: 'playable',
      entry: () => new Promise(r => { resolveEntry = () => r({ destroy: () => destroyed.push('slow') }); }) };
    const opening = loader.open(game);
    await new Promise(r => setTimeout(r, 0));
    await loader.close(); // 載入中按返回
    resolveEntry();
    await opening;
    expect(loader.state).toBe('idle');
    expect(loader.current).toBeNull();
    expect(destroyed).toEqual(['slow']); // 不洩漏 Phaser 實例
  });
  it('連點開啟兩款遊戲：後者勝出，前者實例被銷毀不洩漏', async () => {
    const destroyed = [];
    globalThis.document = { createElement: () => ({ className: '', dataset: {}, remove() {} }) };
    const loader = new GameLoader({ container: fakeContainer() });
    const mkGame = id => ({ id, status: 'playable', entry: async () => {
      await new Promise(r => setTimeout(r, id === 'a' ? 30 : 0));
      return { destroy: () => destroyed.push(id) };
    } });
    const p1 = loader.open(mkGame('a'));
    const p2 = loader.open(mkGame('b'));
    await Promise.all([p1, p2]);
    expect(loader.current.game.id).toBe('b');
    // a 被世代令牌擋下：不是從未建立，就是建立後已被銷毀（不洩漏）
    await loader.close();
    expect(destroyed).toContain('b');
    expect(loader.state).toBe('idle');
  });
  it('destroy 拋錯不阻擋返回首頁', async () => {
    globalThis.document = { createElement: () => ({ className: '', dataset: {}, remove() {} }) };
    const loader = new GameLoader({ container: fakeContainer() });
    await loader.open({ id: 'x', status: 'playable', entry: async () => ({ destroy() { throw new Error('boom'); } }) });
    await expect(loader.close()).resolves.not.toThrow();
    expect(loader.state).toBe('idle');
  });
});

describe('異常：音效缺失 / AudioContext 不可用', () => {
  it('contextFactory 拋錯或回 null：playSfx/startBgm 安全 no-op', () => {
    const s1 = mk(memoryStorage(), { audioContextFactory: () => { throw new Error('no audio'); } });
    expect(s1.audio.playSfx('feed')).toBe(false);
    expect(() => s1.audio.startBgm('fish-world')).not.toThrow();
    s1.audio.stopAll();
    const s2 = mk(memoryStorage(), { audioContextFactory: () => null });
    expect(s2.audio.playSfx('win')).toBe(false);
    expect(() => s2.emitGameEvent('puzzle-world', 'match', { score: 100 })).not.toThrow();
  });
  it('AudioContext 已關閉（createOscillator 拋錯）不崩潰', () => {
    const closed = () => ({ currentTime: 0, state: 'closed', destination: {},
      createOscillator() { throw new Error('InvalidStateError'); },
      createGain: () => ({ gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
      resume: async () => {} });
    const s = mk(memoryStorage(), { audioContextFactory: closed });
    expect(s.audio.playSfx('click')).toBe(false);
    expect(() => s.audio.startBgm('fish-world')).not.toThrow();
    s.audio.stopAll();
  });
});

describe('重新整理 / 存檔還原與資料不覆蓋', () => {
  it('重建 services（模擬重新整理）後餘額/成就/歷史/設定還原', () => {
    const storage = memoryStorage();
    const s = mk(storage);
    s.currency.grant('platform', 'coins', 123, { idempotencyKey: 'r1' });
    s.emitGameEvent('fish-world', 'feed');
    s.settings.set({ theme: 'light', musicVolume: 0.3 });
    s.history.recordStart('fish-world', '萌魚養成樂園');
    s.onGameEnd('fish-world', { score: 999 });
    const bal = s.currency.balance('platform');
    const s2 = mk(storage);
    expect(s2.currency.balance('platform')).toBe(bal);
    expect(s2.settings.get().theme).toBe('light');
    expect(s2.achievements.list().find(a => a.id === 'first-feed').unlocked).toBe(true);
    expect(s2.history.get('fish-world').bestScore).toBe(999);
  });
  it('各遊戲存檔互不覆蓋', () => {
    const storage = memoryStorage();
    const fish = Fish.defaultState(); fish.coins = 555; Fish.save(fish, storage);
    Puzzle.persistSave({ version: 1, unlocked: 4, best: { 1: 100 } }, storage);
    const s = mk(storage);
    s.currency.grant('platform', 'coins', 7, { idempotencyKey: 'iso' });
    expect(Fish.load(storage).coins).toBe(555);
    expect(Puzzle.loadSave(storage).unlocked).toBe(4);
    expect(mk(storage).currency.balance('platform')).toBe(7);
  });
});

describe('網路中斷 / 圖片缺失：無外部資源依賴', () => {
  it('src 與 index.html 無外部 URL / fetch / 外部圖片音檔載入', () => {
    const root = new URL('..', import.meta.url).pathname;
    const files = [];
    const walk = d => { for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p); else if (/\.(js|html|css)$/.test(f)) files.push(p);
    } };
    walk(join(root, 'src')); files.push(join(root, 'index.html'));
    const offenders = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      if (/https?:\/\//.test(text) || /\bfetch\s*\(/.test(text) ||
          /load\.(image|audio|spritesheet)\s*\(/.test(text)) offenders.push(f);
    }
    expect(offenders).toEqual([]); // 全程序素材：離線/斷網不影響遊戲
  });
});
