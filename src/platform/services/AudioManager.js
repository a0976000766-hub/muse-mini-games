// AudioManager：WebAudio 程序音（無外部音檔）。BGM 為輕柔琶音循環、SFX 為短音效。
// 遊戲切換時 stopAll 停止前一款音訊；無 AudioContext 環境（測試）安全 no-op 但狀態可查。
const SFX_NOTES = { click: 660, feed: 520, merge: 880, match: 740, win: 1046, lose: 220, unlock: 1318, coin: 1568 };
const BGM_SCALES = {
  'fish-world': [261.6, 329.6, 392, 523.3],
  'puzzle-world': [293.7, 369.9, 440, 587.3],
  'star-collector': [329.6, 415.3, 493.9, 659.3],
  default: [261.6, 329.6, 392, 493.9],
};

export class AudioManager {
  constructor({ settings = null, contextFactory = null } = {}) {
    this.settings = settings; // SettingsManager（可空）
    this.contextFactory = contextFactory || (() => {
      const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
      return AC ? new AC() : null;
    });
    this.ctx = null; this.bgmTimer = null; this.bgmOwner = null; this.activeNodes = new Set();
  }
  _cfg() { return this.settings?.get() || { music: true, sfx: true, musicVolume: 0.6, sfxVolume: 0.8, muted: false }; }
  _ensureCtx() {
    if (!this.ctx) { try { this.ctx = this.contextFactory(); } catch { this.ctx = null; } }
    if (this.ctx?.state === 'suspended' && this.ctx.resume) { try { this.ctx.resume()?.catch?.(() => {}); } catch {} }
    return this.ctx;
  }
  _tone(freq, { dur = 0.18, volume = 0.2, type = 'sine', when = 0 } = {}) {
    const ctx = this._ensureCtx();
    if (!ctx) return false;
    try { return this._toneInner(ctx, freq, { dur, volume, type, when }); }
    catch { return false; } // AudioContext 已關閉等異常：音效缺失不崩潰
  }
  _toneInner(ctx, freq, { dur, volume, type, when }) {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(ctx.destination);
    this.activeNodes.add(osc);
    osc.onended = () => this.activeNodes.delete(osc);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
    return true;
  }
  playSfx(name) {
    const c = this._cfg();
    if (c.muted || !c.sfx) return false;
    return this._tone(SFX_NOTES[name] || 440, { volume: 0.25 * c.sfxVolume });
  }
  startBgm(owner = 'default') {
    this.stopBgm(); // 切換遊戲：先停前一款
    const c = this._cfg();
    this.bgmOwner = owner;
    if (c.muted || !c.music) return false;
    const notes = BGM_SCALES[owner] || BGM_SCALES.default;
    let i = 0;
    const step = () => {
      const cfg = this._cfg();
      if (cfg.muted || !cfg.music) return;
      this._tone(notes[i++ % notes.length], { dur: 0.9, volume: 0.08 * cfg.musicVolume, type: 'triangle' });
    };
    step();
    this.bgmTimer = setInterval(step, 700);
    if (this.bgmTimer?.unref) this.bgmTimer.unref();
    return true;
  }
  stopBgm() {
    if (this.bgmTimer) clearInterval(this.bgmTimer);
    this.bgmTimer = null; this.bgmOwner = null;
  }
  stopAll() { // GameLoader.close 呼叫：停 BGM 與所有進行中音效
    this.stopBgm();
    for (const n of [...this.activeNodes]) { try { n.stop(); } catch {} }
    this.activeNodes.clear();
  }
  setMuted(muted) { this.settings?.set({ muted: !!muted }); if (muted) this.stopBgm(); }
  setVolume(kind, v) { this.settings?.set({ [kind === 'music' ? 'musicVolume' : 'sfxVolume']: v }); }
  get state() { return { bgmOwner: this.bgmOwner, bgmPlaying: !!this.bgmTimer, activeSfx: this.activeNodes.size, muted: this._cfg().muted }; }
}
