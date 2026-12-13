// Platform: 平台首頁 UI（Logo/遊戲列表/最近遊玩/設定/手機導覽）。
import { GameLoader } from './GameLoader.js';
import { Navigation } from './Navigation.js';
import { watchResponsive } from './Responsive.js';
import { createServices } from './services/index.js';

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
  constructor(root, registry, services = createServices()) {
    this.services = services;
    this.root = root;
    this.registry = registry;
    this.nav = new Navigation({ onNavigate: p => this.render(p) });
    this.settings = services.settings.get();
    services.settings.subscribe(v => { this.settings = v; document.body.dataset.theme = v.theme; });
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
        <button data-page="store">🛒 商城</button>
        <button data-page="settings">⚙️ 設定</button>
      </nav>`;
    this.pageEl = root.querySelector('#page');
    this.gameView = root.querySelector('#game-view');
    this.loader = new GameLoader({
      container: root.querySelector('#game-container'),
      onState: (s, extra) => this.onLoaderState(s, extra),
      audio: services.audio, context: services,
    });
    root.querySelector('#btn-exit').addEventListener('click', () => this.exitGame());
    root.querySelectorAll('.bottom-nav button').forEach(b =>
      b.addEventListener('click', async () => { if (this.currentGameId) this.services.onGameEnd(this.currentGameId); this.currentGameId = null; await this.loader.close(); this.gameView.hidden = true; this.pageEl.hidden = false; this.nav.go(b.dataset.page); }));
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
      const m = this.services.membership.status();
      this.pageEl.innerHTML = `<p class="test-banner">🧪 商業化測試模式：廣告/會員/商城皆為 TEST，不產生真實扣款</p>
        <p class="row"><span>${m.tier === 'premium' ? '👑' : '🆓'} ${m.title}（測試）· 平台金幣 ${this.services.currency.balance('platform')}</span>
        <button class="btn" id="btn-go-store">商城 / 會員</button></p>
        <h2>遊戲列表</h2><div class="grid">${this.registry.list().map(g => this.card(g)).join('')}</div>`;
      this.pageEl.querySelector('#btn-go-store').addEventListener('click', () => this.nav.go('store'));
    } else if (page === 'store') {
      this.renderStore();
    } else if (page === 'recent') {
      const games = this.services.history.recent().map(h => this.registry.get(h.gameId)).filter(Boolean);
      this.pageEl.innerHTML = `<h2>最近遊玩</h2>` + (games.length
        ? `<div class="grid">${games.map(g => this.card(g)).join('')}</div>`
        : '<p class="empty">還沒有遊玩紀錄，去首頁挑一款遊戲吧。</p>');
    } else if (page === 'settings') {
      const st = this.settings;
      const ach = this.services.achievements.list();
      this.pageEl.innerHTML = `<h2>設定</h2>
        <label class="row">背景音樂 <input type="checkbox" id="set-music" ${st.music ? 'checked' : ''}></label>
        <label class="row">音效 <input type="checkbox" id="set-sfx" ${st.sfx ? 'checked' : ''}></label>
        <label class="row">靜音 <input type="checkbox" id="set-muted" ${st.muted ? 'checked' : ''}></label>
        <label class="row">音樂音量 <input type="range" id="set-music-vol" min="0" max="100" value="${Math.round(st.musicVolume * 100)}"></label>
        <label class="row">音效音量 <input type="range" id="set-sfx-vol" min="0" max="100" value="${Math.round(st.sfxVolume * 100)}"></label>
        <label class="row">畫質 <select id="set-quality">${['low','medium','high'].map(q => `<option value="${q}" ${st.quality===q?'selected':''}>${q}</option>`).join('')}</select></label>
        <label class="row">操作 <select id="set-controls">${['touch','mouse','keyboard'].map(q => `<option value="${q}" ${st.controls===q?'selected':''}>${q}</option>`).join('')}</select></label>
        <label class="row">語言 <select id="set-language"><option value="zh-TW" ${st.language==='zh-TW'?'selected':''}>繁體中文</option><option value="en" ${st.language==='en'?'selected':''}>English</option></select></label>
        <label class="row">主題 <select id="set-theme">
          <option value="dark" ${st.theme === 'dark' ? 'selected' : ''}>深色</option>
          <option value="light" ${st.theme === 'light' ? 'selected' : ''}>淺色</option></select></label>
        <h2>成就（${ach.filter(a=>a.unlocked).length}/${ach.length}）</h2>
        <div class="grid">${ach.map(a => `<article class="card"><div class="card-body"><h3>${a.unlocked?'🏆':'🔒'} ${a.title}</h3><p>${a.desc}</p><p class="cat">進度 ${a.progress}/${a.target}</p></div></article>`).join('')}</div>`;
      const bind = (id, key, parse = e => e.target.checked) =>
        this.pageEl.querySelector(id).addEventListener('change', e => this.services.settings.set({ [key]: parse(e) }));
      bind('#set-music', 'music'); bind('#set-sfx', 'sfx'); bind('#set-muted', 'muted');
      bind('#set-music-vol', 'musicVolume', e => e.target.value / 100);
      bind('#set-sfx-vol', 'sfxVolume', e => e.target.value / 100);
      bind('#set-quality', 'quality', e => e.target.value);
      bind('#set-controls', 'controls', e => e.target.value);
      bind('#set-language', 'language', e => e.target.value);
      bind('#set-theme', 'theme', e => e.target.value);
    }
    this.bindCards();
  }
  renderStore(message = '') {
    const { membership, store, ads, currency } = this.services;
    const m = membership.status();
    const products = store.listProducts();
    this.pageEl.innerHTML = `<h2>🛒 商城 / 會員</h2>
      <p class="test-banner">🧪 測試模式（TEST）：不產生真實扣款、不收集付款資訊；正式權益需後端驗證</p>
      ${message ? `<p class="store-msg" role="status">${message}</p>` : ''}
      <article class="card"><div class="card-body">
        <h3>${m.tier === 'premium' ? '👑' : '🆓'} 目前：${m.title}（測試）</h3>
        <p>免費權益：${membership.benefits('free').join('、')}</p>
        <p>Premium 權益：${membership.benefits('premium').join('、')}</p>
        <p class="cat">平台金幣：${currency.balance('platform')}</p>
        <button class="btn" id="btn-test-premium">${m.tier === 'premium' ? '切換回免費會員（測試）' : '啟用測試 Premium'}</button>
        <button class="btn" id="btn-rewarded-ad" ${m.tier === 'premium' ? 'disabled' : ''}>${m.tier === 'premium' ? 'Premium 無廣告' : '看測試獎勵廣告 +20 金幣'}</button>
      </div></article>
      <h2 style="margin-top:20px">測試商品</h2>
      <div class="grid">${products.map(p => `<article class="card"><div class="card-body">
        <h3>${p.title}</h3><p>${p.desc}</p>
        <p class="cat">NT$ ${p.priceTwd}（測試價格）${p.owned ? ' · 已擁有' : ''}${p.locked ? ' · 需 Premium' : ''}</p>
        <button class="btn primary" data-buy="${p.id}" ${p.locked ? 'disabled' : ''}>購買（測試）</button>
      </div></article>`).join('')}</div>
      <div id="store-confirm"></div>`;
    this.pageEl.querySelector('#btn-test-premium').addEventListener('click', () => {
      membership.setTestPremium(m.tier !== 'premium');
      this.renderStore(m.tier === 'premium' ? '已切換回免費會員（測試）' : '已啟用測試 Premium（TEST）');
    });
    this.pageEl.querySelector('#btn-rewarded-ad').addEventListener('click', async () => {
      const r = await ads.showRewardedAd();
      this.renderStore(r.ok ? `測試廣告完成，+${r.reward.amount} 平台金幣` : `廣告未完成（${r.reason}），未發獎勵`);
    });
    this.pageEl.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', () => {
      const p = products.find(x => x.id === b.dataset.buy);
      const box = this.pageEl.querySelector('#store-confirm');
      box.innerHTML = `<article class="card"><div class="card-body">
        <h3>購買確認（測試）</h3><p>${p.title} · NT$ ${p.priceTwd}</p>
        <p class="cat">測試購買不產生真實扣款。</p>
        <button class="btn primary" id="btn-confirm-buy">確認測試購買</button>
        <button class="btn" id="btn-cancel-buy">取消</button></div></article>`;
      box.querySelector('#btn-cancel-buy').addEventListener('click', () => { box.innerHTML = ''; });
      box.querySelector('#btn-confirm-buy').addEventListener('click', async () => {
        const r = await store.purchase(p.id, { confirmed: true });
        this.renderStore(r.ok ? `✅ ${r.message}：${p.title}` : `購買失敗（${r.reason}），未扣款、未發獎勵`);
      });
      box.scrollIntoView({ behavior: 'smooth' });
    }));
  }
  async play(id) {
    const game = this.registry.get(id);
    if (!game) return;
    this.root.querySelector('#game-title').textContent = game.title;
    this.pageEl.hidden = true;
    this.gameView.hidden = false;
    const ok = await this.loader.open(game);
    if (ok) { pushRecent(id); this.currentGameId = id; this.services.onGameStart(game); }
  }
  async exitGame() {
    if (this.currentGameId) this.services.onGameEnd(this.currentGameId);
    this.currentGameId = null;
    await this.loader.close();
    this.gameView.hidden = true;
    this.pageEl.hidden = false;
    this.nav.go('home');
  }
  start() { document.body.dataset.theme = this.settings.theme; this.render('home'); }
}
