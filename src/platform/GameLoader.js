// GameLoader: 開啟/關閉遊戲，管理載入狀態、錯誤、Phaser 實例與音訊清理。
// 遊戲模組只能掛載到專用容器，不得直接修改平台首頁 DOM。
export class GameLoader {
  constructor({ container, onState, audio = null, context = null } = {}) {
    this.audio = audio; this.context = context;
    this.container = container;
    this.onState = onState || (() => {});
    this.current = null; // { game, instance }
    this.state = 'idle'; // idle | loading | playing | error
  }
  setState(s, extra = {}) { this.state = s; this.onState(s, extra); }
  async open(game) {
    if (!game) { this.setState('error', { message: '找不到遊戲' }); return false; }
    if (game.status !== 'playable') { this.setState('error', { message: '遊戲尚未開放' }); return false; }
    await this.close();
    this.setState('loading', { game });
    try {
      const mount = document.createElement('div');
      mount.className = 'game-mount';
      mount.dataset.gameId = game.id;
      this.container.replaceChildren(mount);
      const instance = await game.entry(mount, this.context);
      this.current = { game, instance, mount };
      this.setState('playing', { game });
      return true;
    } catch (err) {
      this.container.replaceChildren();
      this.current = null;
      this.setState('error', { game, message: String(err && err.message || err) });
      return false;
    }
  }
  async close() {
    this.audio?.stopAll(); // 切換/退出遊戲先停前一款音訊
    if (!this.current) { this.setState('idle'); return; }
    const { instance, mount } = this.current;
    try {
      if (instance && typeof instance.destroy === 'function') instance.destroy(true);
      else if (instance && instance.sound && typeof instance.sound.stopAll === 'function') instance.sound.stopAll();
    } catch (e) { /* 清理錯誤不阻擋返回首頁 */ }
    if (mount) mount.remove();
    this.container.replaceChildren();
    this.current = null;
    this.setState('idle');
  }
  get isPlaying() { return this.state === 'playing'; }
}
