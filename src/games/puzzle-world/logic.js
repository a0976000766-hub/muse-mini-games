import { ROWS, COLS, GEMS, LEVELS, SAVE_KEY, MAX_CHAIN, levelById } from './data.js';

// 可注入的種子 RNG（測試可重現）
export function mulberry32(seed = 1) {
  let a = seed >>> 0;
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const key = (r, c) => `${r},${c}`;
export const inBounds = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
export const isAdjacent = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.c - b.c) === 1;

// 找出所有三消以上群組（橫/縱），cells 以 Set 去重避免重複計分
export function findMatches(board) {
  const groups = [], cells = new Set();
  const scan = (get, n, horiz) => {
    for (let i = 0; i < (horiz ? ROWS : COLS); i++) {
      let run = [0];
      for (let j = 1; j <= n; j++) {
        const cur = j < n ? get(i, j) : null, prev = get(i, j - 1);
        if (cur !== null && cur === prev) run.push(j);
        else {
          if (run.length >= 3 && prev !== null) {
            const gc = run.map(j2 => horiz ? { r: i, c: j2 } : { r: j2, c: i });
            groups.push({ type: prev, length: run.length, cells: gc });
            gc.forEach(({ r, c }) => cells.add(key(r, c)));
          }
          run = [j];
        }
      }
    }
  };
  scan((r, c) => board[r][c], COLS, true);
  scan((c, r) => board[r][c], ROWS, false);
  return { groups, cells };
}

export function findValidMove(board) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++)
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      const r2 = r + dr, c2 = c + dc;
      if (!inBounds(r2, c2) || board[r][c] === board[r2][c2]) continue;
      [board[r][c], board[r2][c2]] = [board[r2][c2], board[r][c]];
      const ok = findMatches(board).cells.size > 0;
      [board[r][c], board[r2][c2]] = [board[r2][c2], board[r][c]];
      if (ok) return [{ r, c }, { r: r2, c: c2 }];
    }
  return null;
}
export const hasValidMove = board => !!findValidMove(board);

// 開局：無三消且至少一組有效移動
export function createBoard(rng = Math.random, types = 6) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let v;
      do { v = Math.floor(rng() * types); }
      while ((c >= 2 && board[r][c - 1] === v && board[r][c - 2] === v) ||
             (r >= 2 && board[r - 1][c] === v && board[r - 2][c] === v));
      board[r][c] = v;
    }
    if (hasValidMove(board)) return board;
  }
  throw new Error('createBoard failed');
}

// 交換：相鄰才行；無消除復原且不扣步數
export function trySwap(board, a, b) {
  if (!inBounds(a.r, a.c) || !inBounds(b.r, b.c)) return { ok: false, reason: 'out-of-bounds' };
  if (!isAdjacent(a, b)) return { ok: false, reason: 'not-adjacent' };
  [board[a.r][a.c], board[b.r][b.c]] = [board[b.r][b.c], board[a.r][a.c]];
  if (findMatches(board).cells.size === 0) {
    [board[a.r][a.c], board[b.r][b.c]] = [board[b.r][b.c], board[a.r][a.c]];
    return { ok: false, reason: 'no-match' };
  }
  return { ok: true };
}

function applyGravity(board, rng, types) {
  for (let c = 0; c < COLS; c++) {
    const stack = [];
    for (let r = ROWS - 1; r >= 0; r--) if (board[r][c] !== null) stack.push(board[r][c]);
    for (let r = ROWS - 1; r >= 0; r--)
      board[r][c] = stack.length ? stack.shift() : Math.floor(rng() * types);
  }
}

// 連鎖消除：每格每輪只計一次分；四連/五連額外獎勵；MAX_CHAIN 防無限
export function resolveBoard(board, rng = Math.random, types = 6) {
  let totalScore = 0, cleared = 0, chains = 0;
  const collected = {}, steps = [];
  while (chains < MAX_CHAIN) {
    const { groups, cells } = findMatches(board);
    if (!cells.size) break;
    chains++;
    let score = cells.size * 10 * chains;
    for (const g of groups) { if (g.length === 4) score += 40; else if (g.length >= 5) score += 100 + (g.length - 5) * 50; }
    const matched = [...cells].map(k => { const [r, c] = k.split(',').map(Number); return { r, c, type: board[r][c] }; });
    for (const m of matched) { collected[m.type] = (collected[m.type] || 0) + 1; board[m.r][m.c] = null; }
    totalScore += score; cleared += cells.size;
    applyGravity(board, rng, types);
    steps.push({ chain: chains, matched, score, boardAfter: board.map(row => [...row]) });
  }
  return { totalScore, cleared, collected, chains, steps, capped: chains >= MAX_CHAIN && findMatches(board).cells.size > 0 };
}

// 無有效移動自動洗牌：重排至無三消且有有效移動，失敗則重建
export function shuffleBoard(board, rng = Math.random, types = 6) {
  const flat = board.flat();
  for (let attempt = 0; attempt < 200; attempt++) {
    for (let i = flat.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [flat[i], flat[j]] = [flat[j], flat[i]]; }
    const b = Array.from({ length: ROWS }, (_, r) => flat.slice(r * COLS, (r + 1) * COLS));
    if (findMatches(b).cells.size === 0 && hasValidMove(b)) {
      for (let r = 0; r < ROWS; r++) board[r] = b[r];
      return { ok: true, rebuilt: false };
    }
  }
  const fresh = createBoard(rng, types);
  for (let r = 0; r < ROWS; r++) board[r] = fresh[r];
  return { ok: true, rebuilt: true };
}

export function createGame(levelId, rng = Math.random) {
  const level = levelById(levelId);
  if (!level) throw new Error(`unknown level ${levelId}`);
  return { levelId, board: createBoard(rng, level.types), score: 0, movesLeft: level.moves,
    cleared: 0, collected: {}, busy: false, status: 'playing', shuffles: 0 };
}
export function goalProgress(game) {
  const g = levelById(game.levelId).goal;
  const current = g.type === 'score' ? game.score : g.type === 'clear' ? game.cleared : (game.collected[g.gem] || 0);
  return { current, amount: g.amount, met: current >= g.amount, goal: g };
}

// 一次移動：busy 鎖定防同時交換；成功才扣步；勝負判定；死局洗牌
export function applyMove(game, a, b, rng = Math.random) {
  if (game.status !== 'playing') return { ok: false, reason: 'finished' };
  if (game.busy) return { ok: false, reason: 'busy' };
  game.busy = true;
  try {
    const swap = trySwap(game.board, a, b);
    if (!swap.ok) return swap;
    game.movesLeft--;
    const res = resolveBoard(game.board, rng, levelById(game.levelId).types);
    game.score += res.totalScore; game.cleared += res.cleared;
    for (const [t, n] of Object.entries(res.collected)) game.collected[t] = (game.collected[t] || 0) + n;
    let shuffled = false;
    if (goalProgress(game).met) game.status = 'won';
    else if (game.movesLeft <= 0) game.status = 'lost';
    else if (!hasValidMove(game.board)) { shuffleBoard(game.board, rng, levelById(game.levelId).types); game.shuffles++; shuffled = true; }
    return { ok: true, ...res, shuffled, status: game.status };
  } finally { game.busy = false; }
}

// 存檔：解鎖關卡 + 每關最高分；異常回退
export function defaultSave() { return { version: 1, unlocked: 1, best: {} }; }
export function sanitizeSave(raw) {
  const s = defaultSave();
  if (!raw || typeof raw !== 'object') return s;
  if (Number.isInteger(raw.unlocked)) s.unlocked = Math.min(LEVELS.length, Math.max(1, raw.unlocked));
  if (raw.best && typeof raw.best === 'object')
    for (const [k, v] of Object.entries(raw.best))
      if (levelById(Number(k)) && Number.isFinite(v) && v >= 0) s.best[k] = Math.floor(v);
  return s;
}
export function loadSave(storage = globalThis.localStorage) {
  try { const raw = storage.getItem(SAVE_KEY); return raw ? sanitizeSave(JSON.parse(raw)) : defaultSave(); }
  catch { return defaultSave(); }
}
export function persistSave(save, storage = globalThis.localStorage) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(save)); return true; } catch { return false; }
}
export function recordResult(save, levelId, score, won) {
  if (!levelById(levelId)) return save;
  if (score > (save.best[levelId] || 0)) save.best[levelId] = Math.floor(score);
  if (won) save.unlocked = Math.min(LEVELS.length, Math.max(save.unlocked, levelId + 1));
  return save;
}
export { GEMS, LEVELS, SAVE_KEY, levelById };
