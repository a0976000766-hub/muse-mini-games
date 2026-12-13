// GameLoader: 開啟/關閉遊戲，管理載入狀態、錯誤、Phaser 實例與音訊清理。
// 遊戲模組只能掛載到專用容器，不得直接修改平台首頁 DOM。
// 世代令牌（generation）：載入中退出或連點開啟另一款時，過期的 entry
// resolve 後其 instance 立即銷毀，不洩漏、不覆蓋目前遊戲（Phase 6 異常測試）。
export class GameLoader {
  constructor({ container, onState, audio = null, context = null } = {}) {
    this.audio = audio; this.context = context;
    this.container = container;
    this.onState = onState || (() => {});
    this.current = null; // { game, instance }
    this.state = 'idle'; // idle | loading | playing | error
    this.generation = 0;
  }
  setState(s, extra = {}) { this.state = s; this.onState(s, extra); }
  _destroy(instance) {
    try {
      if (instance && typeof instance.destroy === 'function') instance.destroy(true);
      else if (instance && instance.sound && typeof instance.sound.stopAll === 'function') instance.sound.stopAll();
    } catch (e) { /* 清理錯誤不阻擋返回首頁 */ }
  }
  async open(game) {
    if (!game) { this.setState('error', { message: '找不到遊戲' }); return false; }
    if (game.status !== 'playable') { this.setState('error', { message: '遊戲尚未開放' }); return false; }
    const gen = ++this.generation; // 本次開啟的世代；之後的 open/close 會使它過期
    await this._closeCurrent();
    if (gen !== this.generation) return false; // 已被更新的 open/close 取代
    this.setState('loading', { game });
    try {
      const mount = document.createElement('div');
      mount.className = 'game-mount';
      mount.dataset.gameId = game.id;
      this.container.replaceChildren(mount);
      const instance = await game.entry(mount, this.context);
      if (gen !== this.generation) { // 載入中退出/切換：銷毀過期實例，不動目前狀態
        this._destroy(instance);
        mount.remove();
        return false;
      }
      this.current = { game, instance, mount };
      this.setState('playing', { game });
      return true;
    } catch (err) {
      if (gen !== this.generation) return false;
      this.container.replaceChildren();
      this.current = null;
      this.setState('error', { game, message: String(err && err.message || err) });
      return false;
    }
  }
  async _closeCurrent() {
    this.audio?.stopAll(); // 切換/退出遊戲先停前一款音訊
    if (!this.current) return;
    const { instance, mount } = this.current;
    this.current = null;
    this._destroy(instance);
    if (mount) mount.remove();
    this.container.replaceChildren();
  }
  async close() {
    this.generation++; // 使任何載入中的 open 過期
    await this._closeCurrent();
    this.setState('idle');
  }
  get isPlaying() { return this.state === 'playing'; }
}
