import { FISH, TANKS, SAVE_KEY, fishById, fishByTier } from './data.js';

let uidSeq = 1;
const nextUid = () => `f${Date.now().toString(36)}-${uidSeq++}`;

export function defaultState() {
  return {
    version: 1, coins: 300, food: 20, tankLevel: 1,
    fishes: [
      { uid: nextUid(), speciesId: 'guppy', level: 1, growth: 0, x: 0.35, y: 0.5 },
      { uid: nextUid(), speciesId: 'guppy', level: 1, growth: 0, x: 0.65, y: 0.45 },
    ],
    unlocked: ['guppy', 'neon', 'goldfish'],
    tasks: { feeds: 0, merges: 0, buys: 0 },
    lastDaily: null, dailyStreak: 0, lastFeedAt: 0,
  };
}
export const tankOf = s => TANKS.find(t => t.level === s.tankLevel) || TANKS[0];
export const capacityOf = s => tankOf(s).capacity;

// 餵食：扣飼料（不足改扣金幣 feedNeed*5），快速連點 250ms 內拒絕，避免重複計算。
export function feed(state, uid, now = Date.now()) {
  const fish = state.fishes.find(f => f.uid === uid);
  if (!fish) return { ok: false, reason: 'no-fish' };
  if (now - (state.lastFeedAt || 0) < 250) return { ok: false, reason: 'too-fast' };
  const spec = fishById(fish.speciesId);
  if (state.food >= spec.feedNeed) state.food -= spec.feedNeed;
  else {
    const cost = spec.feedNeed * 5;
    if (state.coins < cost) return { ok: false, reason: 'no-resource' };
    state.coins -= cost;
  }
  state.lastFeedAt = now;
  fish.growth = Math.min(spec.growthNeed, fish.growth + 10 + spec.tier * 2);
  state.tasks.feeds++;
  let bonus = 0;
  if (fish.growth >= spec.growthNeed) { bonus = spec.baseIncome * 5; state.coins += bonus; fish.growth = 0; }
  return { ok: true, growth: fish.growth, bonus };
}

// 合併：同種同級才行；失敗不扣魚。成功產生高一階、發獎勵、解鎖新種。
export function merge(state, uidA, uidB) {
  if (uidA === uidB) return { ok: false, reason: 'same-fish' };
  const a = state.fishes.find(f => f.uid === uidA);
  const b = state.fishes.find(f => f.uid === uidB);
  if (!a || !b) return { ok: false, reason: 'no-fish' };
  if (a.speciesId !== b.speciesId || a.level !== b.level) return { ok: false, reason: 'mismatch' };
  const next = fishByTier(a.level + 1);
  if (!next) return { ok: false, reason: 'max-tier' };
  state.fishes = state.fishes.filter(f => f.uid !== uidA && f.uid !== uidB);
  const baby = { uid: nextUid(), speciesId: next.id, level: next.tier, growth: 0, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  state.fishes.push(baby);
  const reward = next.baseIncome * 10;
  state.coins += reward;
  state.tasks.merges++;
  let unlockedNew = null;
  if (!state.unlocked.includes(next.id)) { state.unlocked.push(next.id); unlockedNew = next; }
  const after = fishByTier(next.tier + 1);
  if (after && !state.unlocked.includes(after.id) && next.tier >= 3) state.unlocked.push(after.id);
  return { ok: true, baby, reward, unlockedNew };
}

export function buyFish(state, speciesId) {
  const spec = fishById(speciesId);
  if (!spec) return { ok: false, reason: 'no-species' };
  if (!state.unlocked.includes(speciesId)) return { ok: false, reason: 'locked' };
  if (state.fishes.length >= capacityOf(state)) return { ok: false, reason: 'full' };
  if (state.coins < spec.price) return { ok: false, reason: 'no-coins' };
  state.coins -= spec.price;
  const fish = { uid: nextUid(), speciesId, level: spec.tier, growth: 0, x: 0.2 + Math.random() * 0.6, y: 0.3 + Math.random() * 0.4 };
  state.fishes.push(fish);
  state.tasks.buys++;
  return { ok: true, fish };
}

export function buyFood(state, packs = 1) {
  const cost = 40 * packs;
  if (state.coins < cost) return { ok: false, reason: 'no-coins' };
  state.coins -= cost; state.food += 10 * packs;
  return { ok: true };
}

export function upgradeTank(state) {
  const next = TANKS.find(t => t.level === state.tankLevel + 1);
  if (!next) return { ok: false, reason: 'max' };
  if (state.coins < next.cost) return { ok: false, reason: 'no-coins' };
  state.coins -= next.cost; state.tankLevel = next.level;
  return { ok: true, tank: next };
}

export function claimDaily(state, today = new Date().toISOString().slice(0, 10)) {
  if (state.lastDaily === today) return { ok: false, reason: 'claimed' };
  const yesterday = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  state.dailyStreak = state.lastDaily === yesterday ? state.dailyStreak + 1 : 1;
  state.lastDaily = today;
  const reward = 100 + Math.min(state.dailyStreak - 1, 6) * 30;
  state.coins += reward; state.food += 5;
  return { ok: true, reward, streak: state.dailyStreak };
}

export function tickIncome(state) {
  const gain = state.fishes.reduce((sum, f) => sum + (fishById(f.speciesId)?.baseIncome || 0), 0);
  state.coins += gain;
  return gain;
}

// 存檔：異常資料一律回退/清洗，絕不讓壞存檔弄壞遊戲。
export function sanitize(raw) {
  const s = defaultState();
  if (!raw || typeof raw !== 'object') return s;
  const num = (v, d, min = 0) => (Number.isFinite(v) && v >= min ? Math.floor(v) : d);
  s.coins = num(raw.coins, s.coins); s.food = num(raw.food, s.food);
  s.tankLevel = TANKS.some(t => t.level === raw.tankLevel) ? raw.tankLevel : 1;
  if (Array.isArray(raw.fishes)) {
    const clean = raw.fishes.filter(f => f && fishById(f.speciesId)).map(f => {
      const spec = fishById(f.speciesId);
      return { uid: String(f.uid || nextUid()), speciesId: f.speciesId, level: spec.tier,
        growth: Math.min(spec.growthNeed, num(f.growth, 0)),
        x: Number.isFinite(f.x) ? Math.min(0.95, Math.max(0.05, f.x)) : 0.5,
        y: Number.isFinite(f.y) ? Math.min(0.9, Math.max(0.15, f.y)) : 0.5 };
    }).slice(0, capacityOf(s));
    if (clean.length) s.fishes = clean;
  }
  if (Array.isArray(raw.unlocked)) {
    const u = raw.unlocked.filter(id => fishById(id));
    if (u.length) s.unlocked = [...new Set([...u, 'guppy'])];
  }
  if (raw.tasks && typeof raw.tasks === 'object') {
    s.tasks = { feeds: num(raw.tasks.feeds, 0), merges: num(raw.tasks.merges, 0), buys: num(raw.tasks.buys, 0) };
  }
  s.lastDaily = typeof raw.lastDaily === 'string' ? raw.lastDaily : null;
  s.dailyStreak = num(raw.dailyStreak, 0);
  return s;
}
export function save(state, storage = globalThis.localStorage) {
  try { storage.setItem(SAVE_KEY, JSON.stringify(state)); return true; } catch { return false; }
}
export function load(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(SAVE_KEY);
    if (!raw) return defaultState();
    return sanitize(JSON.parse(raw));
  } catch { return defaultState(); }
}
export { FISH, TANKS, SAVE_KEY };
