// Platform: 平台首頁 UI（Logo/遊戲列表/最近遊玩/設定/手機導覽）。
import { GameLoader } from './GameLoader.js';
import { Navigation } from './Navigation.js';
import { watchResponsive } from './Responsive.js';

const RECENT_KEY = 'muse-mini-games:recent';
const SETTINGS_KEY = 'muse-mini-games:settings';

export function loadRecent(storage = localStorage) {
  try { return JSON.parse(storage.getItem(RECENT_KEY) || '[]'); } catch { return []; }
}
export function pushRecent(id, storage = localStorage) {
  const list = [id, ...loadRecent(storage).filter(x => x !== id)].slice(0, 8);
  storage.setItem(RECENT_KEY, JSON.stringify(list));
  return list;
}

export class Platform {
  constructor(root, registry) {
    this.root = root;
    this.registry = registry;
    this.nav = new Navigation({ onNavigate: p => this.render(p) });
    this.settings = { sound: true, theme: 'dark' };
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch {}
    root.innerHTML = `
      <header class="topbar"><div class="logo">🎮 Muse Mini Games</div></header>
      <main id="page"></main>
      <section id="game-view" hidden>
        <div class="game-bar"><button id="btn-exit" class="btn">← 返回首頁</button><span id="game-title"></span></div>
        <div id="game-status" role="status"></div>
        <div id="game-container"></div>
      </section>
      <nav class="bottom-nav">
        <button data-page="home">🏠 首頁</button>
        <button data-page="recent">🕘 最近遊玩</button>
        <button data-page="settings">⚙️ 設定</button>
      </nav>`;
    this.pageEl = root.querySelector('#page');
    this.gameView = root.querySelector('#game-view');
    this.loader = new GameLoader({
      container: root.querySelector('#game-container'),
      onState: (s, extra) => this.onLoaderState(s, extra)
    });
    root.querySelector('#btn-exit').addEventListener('click', () => this.exitGame());
    root.querySelectorAll('.bottom-nav button').forEach(b =>
      b.addEventListener('click', async () => { await this.loader.close(); this.gameView.hidden = true; this.nav.go(b.dataset.page); }));
    watchResponsive(({ type }) => { document.body.dataset.device = type; });
  }
  onLoaderState(s, extra) {
    const el = this.root.querySelector('#game-status');
    if (s === 'loading') el.textContent = '載入中…';
    else if (s === 'playing') el.textContent = '';
    else if (s === 'error') el.textContent = `載入失敗：${extra.message || ''}`;
    else el.textContent = '';
  }
  card(game) {
    const playable = game.status === 'playable';
    return `<article class="card">
      <div class="cover" style="background:${game.thumbnail}"><span>${game.title}</span></div>
      <div class="card-body">
        <h3>${game.title}</h3>
        <p class="cat">${game.category} · v${game.version}</p>
        <p>${game.description}</p>
        <button class="btn primary" data-play="${game.id}" ${playable ? '' : 'disabled'}>${playable ? '開始遊戲' : '即將推出'}</button>
      </div></article>`;
  }
  bindCards() {
    this.pageEl.querySelectorAll('[data-play]').forEach(b =>
      b.addEventListener('click', () => this.play(b.dataset.play)));
  }
  render(page = this.nav.current) {
    this.root.querySelectorAll('.bottom-nav button').forEach(b =>
      b.classList.toggle('active', b.dataset.page === page));
    if (page === 'home') {
      this.pageEl.innerHTML = `<h2>遊戲列表</h2><div class="grid">${this.registry.list().map(g => this.card(g)).join('')}</div>`;
    } else if (page === 'recent') {
      const games = loadRecent().map(id => this.registry.get(id)).filter(Boolean);
      this.pageEl.innerHTML = `<h2>最近遊玩</h2>` + (games.length
        ? `<div class="grid">${games.map(g => this.card(g)).join('')}</div>`
        : '<p class="empty">還沒有遊玩紀錄，去首頁挑一款遊戲吧。</p>');
    } else if (page === 'settings') {
      this.pageEl.innerHTML = `<h2>設定</h2>
        <label class="row">音效 <input type="checkbox" id="set-sound" ${this.settings.sound ? 'checked' : ''}></label>
        <label class="row">主題 <select id="set-theme">
          <option value="dark" ${this.settings.theme === 'dark' ? 'selected' : ''}>深色</option>
          <option value="light" ${this.settings.theme === 'light' ? 'selected' : ''}>淺色</option></select></label>`;
      const save = () => localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.settings));
      this.pageEl.querySelector('#set-sound').addEventListener('change', e => { this.settings.sound = e.target.checked; save(); });
      this.pageEl.querySelector('#set-theme').addEventListener('change', e => { this.settings.theme = e.target.value; document.body.dataset.theme = e.target.value; save(); });
    }
    this.bindCards();
  }
  async play(id) {
    const game = this.registry.get(id);
    if (!game) return;
    this.root.querySelector('#game-title').textContent = game.title;
    this.pageEl.hidden = true;
    this.gameView.hidden = false;
    const ok = await this.loader.open(game);
    if (ok) pushRecent(id);
  }
  async exitGame() {
    await this.loader.close();
    this.gameView.hidden = true;
    this.pageEl.hidden = false;
    this.nav.go('home');
  }
  start() { document.body.dataset.theme = this.settings.theme; this.render('home'); }
}
