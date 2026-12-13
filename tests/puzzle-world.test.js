import { describe, it, expect } from 'vitest';
import * as L from '../src/games/puzzle-world/logic.js';
import { GEMS, LEVELS, SAVE_KEY } from '../src/games/puzzle-world/data.js';

const memStorage = () => { const m = new Map(); return {
  getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

describe('資料', () => {
  it('5+ 圖案、10 關、3 難度、每關目標不同', () => {
    expect(GEMS.length).toBeGreaterThanOrEqual(5);
    expect(LEVELS.length).toBe(10);
    expect(new Set(LEVELS.map(l => l.difficulty)).size).toBe(3);
    expect(new Set(LEVELS.map(l => JSON.stringify(l.goal))).size).toBeGreaterThanOrEqual(8);
  });
});

describe('棋盤生成', () => {
  it('8x8、開局無三消且有有效移動（多種子）', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const b = L.createBoard(L.mulberry32(seed), 5);
      expect(b.length).toBe(8); expect(b[0].length).toBe(8);
      expect(L.findMatches(b).cells.size).toBe(0);
      expect(L.hasValidMove(b)).toBe(true);
    }
  });
});

describe('三消判定', () => {
  const blank = () => Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r + c) % 5));
  it('橫向三消/四連/五連', () => {
    const b = blank(); b[0][0] = b[0][1] = b[0][2] = 1;
    expect(L.findMatches(b).groups.some(g => g.length === 3)).toBe(true);
    b[0][3] = 1; expect(L.findMatches(b).groups.some(g => g.length === 4)).toBe(true);
    b[0][4] = 1; expect(L.findMatches(b).groups.some(g => g.length === 5)).toBe(true);
  });
  it('縱向三消與交叉不重複計格', () => {
    const b = blank();
    b[0][0] = b[1][0] = b[2][0] = 2; b[2][1] = b[2][2] = 2;
    const { cells } = L.findMatches(b);
    expect(cells.size).toBe(5); // 交叉格只算一次
  });
});

describe('交換', () => {
  it('非相鄰拒絕；無消除復原不變', () => {
    const b = L.createBoard(L.mulberry32(7), 6);
    expect(L.trySwap(b, { r: 0, c: 0 }, { r: 2, c: 0 }).ok).toBe(false);
    const snap = JSON.stringify(b);
    // 找一組無效相鄰交換
    let done = false;
    for (let r = 0; r < 8 && !done; r++) for (let c = 0; c < 7 && !done; c++) {
      const copy = b.map(row => [...row]);
      if (!L.trySwap(copy, { r, c }, { r, c: c + 1 }).ok) {
        expect(JSON.stringify(copy)).toBe(snap); done = true;
      }
    }
    expect(done).toBe(true);
  });
  it('有效交換成功', () => {
    const b = L.createBoard(L.mulberry32(11), 6);
    const [a, c] = L.findValidMove(b);
    expect(L.trySwap(b, a, c).ok).toBe(true);
    expect(L.findMatches(b).cells.size).toBeGreaterThan(0);
  });
});

describe('消除/補位/連鎖/分數', () => {
  it('resolve 後棋盤完整、無殘留三消、分數正確', () => {
    const b = L.createBoard(L.mulberry32(3), 5);
    const [a, c] = L.findValidMove(b); L.trySwap(b, a, c);
    const res = L.resolveBoard(b, L.mulberry32(99), 5);
    expect(res.cleared).toBeGreaterThanOrEqual(3);
    expect(res.totalScore).toBeGreaterThanOrEqual(res.cleared * 10);
    expect(b.flat().every(v => Number.isInteger(v) && v >= 0 && v < 5)).toBe(true);
    expect(L.findMatches(b).cells.size).toBe(0);
    const collectedTotal = Object.values(res.collected).reduce((s, n) => s + n, 0);
    expect(collectedTotal).toBe(res.cleared);
  });
  it('四連有額外獎勵', () => {
    const b = Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r * 2 + c) % 5));
    b[0][0] = b[0][1] = b[0][2] = b[0][3] = 4;
    // 清掉其他可能三消不影響下限驗證：分數 >= 4*10+40
    const res = L.resolveBoard(b, L.mulberry32(5), 5);
    expect(res.steps[0].score).toBeGreaterThanOrEqual(80);
  });
});

describe('關卡流程', () => {
  it('成功移動扣步、累計分數；busy 鎖定', () => {
    const g = L.createGame(1, L.mulberry32(21));
    const [a, c] = L.findValidMove(g.board);
    g.busy = true; expect(L.applyMove(g, a, c).reason).toBe('busy'); g.busy = false;
    const moves = g.movesLeft;
    const res = L.applyMove(g, a, c, L.mulberry32(22));
    expect(res.ok).toBe(true); expect(g.movesLeft).toBe(moves - 1); expect(g.score).toBeGreaterThan(0);
  });
  it('無效移動不扣步', () => {
    const g = L.createGame(1, L.mulberry32(31));
    const moves = g.movesLeft;
    expect(L.applyMove(g, { r: 0, c: 0 }, { r: 3, c: 3 }).ok).toBe(false);
    expect(g.movesLeft).toBe(moves);
  });
  it('達標勝利、步數耗盡失敗', () => {
    const g = L.createGame(1, L.mulberry32(41));
    g.score = 100000; const [a, c] = L.findValidMove(g.board);
    L.applyMove(g, a, c, L.mulberry32(42)); expect(g.status).toBe('won');
    const g2 = L.createGame(1, L.mulberry32(43)); g2.movesLeft = 1;
    const [a2, c2] = L.findValidMove(g2.board);
    L.applyMove(g2, a2, c2, L.mulberry32(44));
    expect(['lost', 'won']).toContain(g2.status);
    if (g2.score < 600) expect(g2.status).toBe('lost');
  });
  it('洗牌後無三消且有有效移動', () => {
    const b = L.createBoard(L.mulberry32(51), 6);
    L.shuffleBoard(b, L.mulberry32(52), 6);
    expect(L.findMatches(b).cells.size).toBe(0);
    expect(L.hasValidMove(b)).toBe(true);
  });
});

describe('存檔', () => {
  it('命名空間、最高分、解鎖、異常回退', () => {
    expect(SAVE_KEY).toBe('muse-mini-games:puzzle-world');
    const st = memStorage(); const s = L.defaultSave();
    L.recordResult(s, 1, 800, true);
    expect(s.unlocked).toBe(2); expect(s.best[1]).toBe(800);
    L.recordResult(s, 1, 500, true); expect(s.best[1]).toBe(800);
    L.persistSave(s, st);
    expect(L.loadSave(st)).toEqual(s);
    st.setItem(SAVE_KEY, '{壞掉');
    expect(L.loadSave(st)).toEqual(L.defaultSave());
    expect(L.sanitizeSave({ unlocked: 999, best: { 1: -5, 99: 100 } })).toEqual({ version: 1, unlocked: 10, best: {} });
  });
});
