import { describe, it, expect } from 'vitest';
import * as L from '../src/games/fish-world/logic.js';
import { FISH, SAVE_KEY } from '../src/games/fish-world/data.js';

describe('Fish World 資料', () => {
  it('至少 10 種魚且欄位齊全', () => {
    expect(FISH.length).toBeGreaterThanOrEqual(10);
    for (const f of FISH) for (const k of ['id','name','rarity','tier','growthNeed','feedNeed','baseIncome','speed','color'])
      expect(f[k], `${f.id}.${k}`).toBeDefined();
  });
});

describe('餵食', () => {
  it('扣飼料並增加成長', () => {
    const s = L.defaultState(); const uid = s.fishes[0].uid;
    const r = L.feed(s, uid, 100000);
    expect(r.ok).toBe(true); expect(s.food).toBe(19); expect(s.fishes[0].growth).toBeGreaterThan(0);
  });
  it('飼料不足改扣金幣', () => {
    const s = L.defaultState(); s.food = 0;
    expect(L.feed(s, s.fishes[0].uid, 100000).ok).toBe(true);
    expect(s.coins).toBe(295);
  });
  it('快速連點不重複扣款/獎勵', () => {
    const s = L.defaultState(); const uid = s.fishes[0].uid;
    L.feed(s, uid, 100000);
    const snap = JSON.stringify([s.coins, s.food, s.fishes[0].growth]);
    expect(L.feed(s, uid, 100050).ok).toBe(false);
    expect(L.feed(s, uid, 100200).ok).toBe(false);
    expect(JSON.stringify([s.coins, s.food, s.fishes[0].growth])).toBe(snap);
  });
  it('成長滿發獎勵且重置', () => {
    const s = L.defaultState(); s.fishes[0].growth = 29;
    const before = s.coins;
    const r = L.feed(s, s.fishes[0].uid, 100000);
    expect(r.bonus).toBeGreaterThan(0); expect(s.coins).toBe(before + r.bonus); expect(s.fishes[0].growth).toBe(0);
  });
});

describe('合併進化', () => {
  it('同種同級合併成高一階、數量-1、發獎勵', () => {
    const s = L.defaultState(); const coins = s.coins;
    const r = L.merge(s, s.fishes[0].uid, s.fishes[1].uid);
    expect(r.ok).toBe(true); expect(s.fishes).toHaveLength(1);
    expect(s.fishes[0].speciesId).toBe('neon'); expect(s.fishes[0].level).toBe(2);
    expect(s.coins).toBe(coins + r.reward);
  });
  it('不同種/同條失敗且不扣魚', () => {
    const s = L.defaultState();
    s.fishes[1] = { ...s.fishes[1], speciesId: 'neon', level: 2 };
    expect(L.merge(s, s.fishes[0].uid, s.fishes[1].uid).ok).toBe(false);
    expect(L.merge(s, s.fishes[0].uid, s.fishes[0].uid).ok).toBe(false);
    expect(s.fishes).toHaveLength(2);
  });
  it('最高階不可合併', () => {
    const s = L.defaultState();
    s.fishes = [1, 2].map(i => ({ uid: `d${i}`, speciesId: 'dragon', level: 12, growth: 0, x: 0.5, y: 0.5 }));
    expect(L.merge(s, 'd1', 'd2').ok).toBe(false); expect(s.fishes).toHaveLength(2);
  });
});

describe('經濟', () => {
  it('買魚扣款、未解鎖與滿箱拒絕', () => {
    const s = L.defaultState();
    expect(L.buyFish(s, 'guppy').ok).toBe(true); expect(s.coins).toBe(250); expect(s.fishes).toHaveLength(3);
    expect(L.buyFish(s, 'dragon').reason).toBe('locked');
    s.coins = 99999; while (s.fishes.length < L.capacityOf(s)) L.buyFish(s, 'guppy');
    expect(L.buyFish(s, 'guppy').reason).toBe('full');
  });
  it('每日獎勵同日不重複、連續加成', () => {
    const s = L.defaultState();
    expect(L.claimDaily(s, '2026-12-13').reward).toBe(100);
    expect(L.claimDaily(s, '2026-12-13').ok).toBe(false);
    expect(L.claimDaily(s, '2026-12-14').reward).toBe(130);
  });
  it('收益與水族箱升級', () => {
    const s = L.defaultState();
    expect(L.tickIncome(s)).toBe(2);
    s.coins = 1000; expect(L.upgradeTank(s).ok).toBe(true);
    expect(s.tankLevel).toBe(2); expect(L.capacityOf(s)).toBe(14);
  });
});

describe('存檔', () => {
  const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), _m: m }; };
  it('存檔還原（命名空間正確）', () => {
    const st = mem(); const s = L.defaultState(); s.coins = 777;
    L.save(s, st);
    expect(st._m.has(SAVE_KEY)).toBe(true);
    expect(SAVE_KEY).toBe('muse-mini-games:fish-world');
    const back = L.load(st);
    expect(back.coins).toBe(777); expect(back.fishes).toHaveLength(2);
  });
  it('異常存檔回退不崩潰', () => {
    const st = mem(); st.setItem(SAVE_KEY, '{壞掉的JSON');
    expect(L.load(st).fishes.length).toBeGreaterThan(0);
    st.setItem(SAVE_KEY, JSON.stringify({ coins: -50, fishes: [{ speciesId: '不存在' }, null], tankLevel: 99 }));
    const s = L.load(st);
    expect(s.coins).toBeGreaterThanOrEqual(0); expect(s.tankLevel).toBe(1); expect(s.fishes.length).toBeGreaterThan(0);
  });
});
