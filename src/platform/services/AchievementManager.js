// AchievementManager：12 個成就，事件計數 + 一次性解鎖 + 通知接口，經 SaveManager 持久化。
import { nowIso } from './storage.js';

export const ACHIEVEMENTS = [
  { id: 'first-play', title: '第一次遊玩', desc: '開啟任一款遊戲', event: 'play', target: 1, reward: 10 },
  { id: 'play-10', title: '常客', desc: '累計遊玩 10 次', event: 'play', target: 10, reward: 50 },
  { id: 'first-feed', title: '第一次餵魚', desc: '在萌魚樂園餵食一次', event: 'feed', target: 1, reward: 10 },
  { id: 'feed-20', title: '飼養員', desc: '累計餵食 20 次', event: 'feed', target: 20, reward: 50 },
  { id: 'first-merge', title: '第一次合併', desc: '合併進化一條魚', event: 'merge', target: 1, reward: 20 },
  { id: 'merge-10', title: '進化大師', desc: '累計合併 10 次', event: 'merge', target: 10, reward: 100 },
  { id: 'collect-6-species', title: '魚種收藏家', desc: '解鎖 6 種魚', event: 'species-unlocked', target: 6, mode: 'max', reward: 80 },
  { id: 'collect-12-species', title: '圖鑑完成', desc: '解鎖全部 12 種魚', event: 'species-unlocked', target: 12, mode: 'max', reward: 200 },
  { id: 'first-match', title: '第一次消除', desc: '在 Puzzle World 完成一次消除', event: 'match', target: 1, reward: 10 },
  { id: 'score-1000', title: '千分高手', desc: 'Puzzle 單局達到 1000 分', event: 'puzzle-score', target: 1000, mode: 'max', reward: 50 },
  { id: 'score-3000', title: '三分大師', desc: 'Puzzle 單局達到 3000 分', event: 'puzzle-score', target: 3000, mode: 'max', reward: 150 },
  { id: 'complete-level', title: '第一次過關', desc: '完成任一 Puzzle 關卡', event: 'level-complete', target: 1, reward: 30 },
  { id: 'complete-5-levels', title: '闖關達人', desc: '累計完成 5 個關卡', event: 'level-complete', target: 5, reward: 100 },
];
const defaults = () => ({ counters: {}, unlocked: {} });
function sanitize(raw) {
  const s = defaults();
  if (!raw || typeof raw !== 'object') return s;
  if (raw.counters && typeof raw.counters === 'object')
    for (const [k, v] of Object.entries(raw.counters)) if (Number.isFinite(v) && v >= 0) s.counters[k] = v;
  if (raw.unlocked && typeof raw.unlocked === 'object')
    for (const a of ACHIEVEMENTS) if (typeof raw.unlocked[a.id] === 'string') s.unlocked[a.id] = raw.unlocked[a.id];
  return s;
}

export class AchievementManager {
  constructor({ saves }) {
    this.saves = saves;
    saves.register('achievements', { version: 1, defaults, sanitize });
    this.state = saves.load('achievements').data;
    this.listeners = new Set();
  }
  onUnlock(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  list() {
    return ACHIEVEMENTS.map(a => ({
      ...a, progress: Math.min(this.state.counters[a.event] || 0, a.target),
      unlocked: !!this.state.unlocked[a.id], unlockedAt: this.state.unlocked[a.id] || null,
    }));
  }
  // record(event, amount)：計數型累加、max 型取最大值；回傳本次新解鎖成就陣列（不重複解鎖）。
  record(event, amount = 1) {
    const defs = ACHIEVEMENTS.filter(a => a.event === event);
    if (!defs.length || !Number.isFinite(amount) || amount <= 0) return [];
    const mode = defs[0].mode || 'count';
    const cur = this.state.counters[event] || 0;
    this.state.counters[event] = mode === 'max' ? Math.max(cur, amount) : cur + amount;
    const newly = [];
    for (const a of defs) {
      if (!this.state.unlocked[a.id] && this.state.counters[event] >= a.target) {
        this.state.unlocked[a.id] = nowIso();
        newly.push(a);
      }
    }
    this.saves.autosave('achievements', this.state, 0);
    for (const a of newly) for (const fn of this.listeners) { try { fn(a); } catch {} }
    return newly;
  }
}
