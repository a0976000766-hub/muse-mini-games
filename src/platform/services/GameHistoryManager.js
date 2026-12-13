// GameHistoryManager：遊戲名/次數/最近時間/最高分/總遊戲時間；接首頁最近遊玩。
// 首次建立時遷移舊 muse-mini-games:recent 清單（不刪除舊 key）。
import { nowIso } from './storage.js';

export const LEGACY_RECENT_KEY = 'muse-mini-games:recent';
const defaults = () => ({ games: {} });
function sanitize(raw) {
  const s = defaults();
  if (!raw || typeof raw !== 'object' || !raw.games || typeof raw.games !== 'object') return s;
  for (const [id, g] of Object.entries(raw.games)) {
    if (!g || typeof g !== 'object') continue;
    s.games[id] = {
      title: typeof g.title === 'string' ? g.title : id,
      plays: Number.isFinite(g.plays) ? Math.max(0, Math.floor(g.plays)) : 0,
      lastPlayedAt: typeof g.lastPlayedAt === 'string' ? g.lastPlayedAt : null,
      bestScore: Number.isFinite(g.bestScore) ? Math.max(0, Math.floor(g.bestScore)) : 0,
      totalSeconds: Number.isFinite(g.totalSeconds) ? Math.max(0, Math.floor(g.totalSeconds)) : 0,
    };
  }
  return s;
}

export class GameHistoryManager {
  constructor({ saves, storage = saves.storage }) {
    this.saves = saves;
    saves.register('history', { version: 1, defaults, sanitize });
    const loaded = saves.load('history');
    this.state = loaded.data;
    this.session = null; // {gameId, startedAt}
    if (loaded.status === 'empty') this._migrateLegacy(storage);
  }
  _migrateLegacy(storage) {
    try {
      const list = JSON.parse(storage.getItem(LEGACY_RECENT_KEY) || '[]');
      if (Array.isArray(list)) {
        list.filter(id => typeof id === 'string').forEach((id, i) => {
          this.state.games[id] = { title: id, plays: 1, lastPlayedAt: nowIso(Date.now() - i * 1000), bestScore: 0, totalSeconds: 0 };
        });
        if (list.length) this.saves.autosave('history', this.state, 0);
      }
    } catch {}
  }
  _entry(gameId, title) {
    if (!this.state.games[gameId])
      this.state.games[gameId] = { title: title || gameId, plays: 0, lastPlayedAt: null, bestScore: 0, totalSeconds: 0 };
    if (title) this.state.games[gameId].title = title;
    return this.state.games[gameId];
  }
  recordStart(gameId, title, at = Date.now()) {
    const g = this._entry(gameId, title);
    g.plays++; g.lastPlayedAt = nowIso(at);
    this.session = { gameId, startedAt: at };
    this.saves.autosave('history', this.state, 0);
    return { ...g };
  }
  recordEnd(gameId, { score = null, at = Date.now() } = {}) {
    const g = this._entry(gameId);
    if (this.session?.gameId === gameId) {
      g.totalSeconds += Math.max(0, Math.round((at - this.session.startedAt) / 1000));
      this.session = null;
    }
    if (Number.isFinite(score)) g.bestScore = Math.max(g.bestScore, Math.floor(score));
    g.lastPlayedAt = nowIso(at);
    this.saves.autosave('history', this.state, 0);
    return { ...g };
  }
  recordScore(gameId, score, title) {
    const g = this._entry(gameId, title);
    if (Number.isFinite(score)) g.bestScore = Math.max(g.bestScore, Math.floor(score));
    this.saves.autosave('history', this.state, 0);
    return { ...g };
  }
  get(gameId) { const g = this.state.games[gameId]; return g ? { gameId, ...g } : null; }
  recent(limit = 8) {
    return Object.entries(this.state.games)
      .map(([gameId, g]) => ({ gameId, ...g }))
      .filter(g => g.lastPlayedAt)
      .sort((a, b) => b.lastPlayedAt.localeCompare(a.lastPlayedAt))
      .slice(0, limit);
  }
}
