// GameRegistry: 遊戲註冊表。每款遊戲必須符合規格欄位。
const REQUIRED = ['id', 'title', 'description', 'category', 'thumbnail', 'entry', 'version', 'status'];
export class GameRegistry {
  constructor() { this.games = new Map(); }
  register(game) {
    for (const f of REQUIRED) {
      if (game[f] === undefined || game[f] === null || game[f] === '') {
        throw new Error(`遊戲註冊缺少欄位: ${f} (${game.id || 'unknown'})`);
      }
    }
    if (this.games.has(game.id)) throw new Error(`遊戲 id 重複: ${game.id}`);
    if (!['playable', 'coming-soon'].includes(game.status)) throw new Error(`status 不合法: ${game.status}`);
    if (game.status === 'playable' && typeof game.entry !== 'function') {
      throw new Error(`playable 遊戲 entry 必須是函式: ${game.id}`);
    }
    this.games.set(game.id, Object.freeze({ ...game }));
    return game;
  }
  get(id) { return this.games.get(id) || null; }
  list() { return [...this.games.values()]; }
  byCategory(cat) { return this.list().filter(g => g.category === cat); }
  categories() { return [...new Set(this.list().map(g => g.category))]; }
}
export const registry = new GameRegistry();
