// 共用平台服務入口：建立全部 Manager 並提供遊戲事件整合。
// 既有遊戲存檔以 raw 格式註冊原 key，格式與舊版完全相同，不破壞存檔。
import { SaveManager } from './SaveManager.js';
import { SettingsManager } from './SettingsManager.js';
import { AudioManager } from './AudioManager.js';
import { AchievementManager } from './AchievementManager.js';
import { CurrencyManager } from './CurrencyManager.js';
import { PlayerManager } from './PlayerManager.js';
import { GameHistoryManager } from './GameHistoryManager.js';
import { defaultStorage } from './storage.js';
import { BackendGateway } from '../commercial/BackendGateway.js';
import { MembershipManager } from '../commercial/MembershipManager.js';
import { AdManager, MockAdProvider } from '../commercial/AdManager.js';
import { StoreManager } from '../commercial/StoreManager.js';

export { SaveManager, SettingsManager, AudioManager, AchievementManager, CurrencyManager, PlayerManager, GameHistoryManager };
export { BackendGateway, MembershipManager, AdManager, MockAdProvider, StoreManager };

export function createServices({ storage = defaultStorage(), audioContextFactory = null, adProvider = null, adPresenter = null, adNow = null, adCooldownMs = null, adDailyLimit = null } = {}) {
  const saves = new SaveManager({ storage });
  // 既有遊戲存檔命名空間（raw 相容）
  saves.register('fish-world', { key: 'muse-mini-games:fish-world', version: 1, format: 'raw', defaults: () => ({ version: 1 }) });
  saves.register('puzzle-world', { key: 'muse-mini-games:puzzle-world', version: 1, format: 'raw', defaults: () => ({ version: 1, unlocked: 1, best: {} }) });

  const settings = new SettingsManager({ storage });
  const audio = new AudioManager({ settings, contextFactory: audioContextFactory || undefined });
  const achievements = new AchievementManager({ saves });
  const currency = new CurrencyManager({ saves });
  const player = new PlayerManager({ saves });
  const history = new GameHistoryManager({ saves, storage });
  // Phase 5 商業化（測試模式）：後端未啟用，廣告 Mock、會員/商城皆 TEST。
  const backend = new BackendGateway();
  const membership = new MembershipManager({ saves, backend });
  const ads = new AdManager({ membership, currency, saves, provider: adProvider || new MockAdProvider(), presenter: adPresenter,
    ...(adNow ? { now: adNow } : {}), ...(adCooldownMs != null ? { cooldownMs: adCooldownMs } : {}),
    ...(adDailyLimit != null ? { dailyLimit: adDailyLimit } : {}) });
  const store = new StoreManager({ saves, membership, currency, backend });

  const services = { saves, settings, audio, achievements, currency, player, history, backend, membership, ads, store };

  // 成就解鎖 → 平台獎勵幣（冪等，同成就只發一次）+ 音效
  achievements.onUnlock(a => {
    currency.grant('platform', 'coins', a.reward, { idempotencyKey: `achievement:${a.id}`, source: 'achievement' });
    audio.playSfx('unlock');
  });

  // 遊戲事件整合：場景在事件點呼叫，邏輯層可測。
  services.emitGameEvent = (gameId, type, payload = {}) => {
    let unlocked = [];
    switch (type) {
      case 'play': unlocked = achievements.record('play'); break;
      case 'feed': unlocked = achievements.record('feed'); audio.playSfx('feed'); break;
      case 'merge':
        unlocked = achievements.record('merge');
        if (Number.isFinite(payload.speciesUnlocked)) unlocked.push(...achievements.record('species-unlocked', payload.speciesUnlocked));
        audio.playSfx('merge'); break;
      case 'species-unlocked': unlocked = achievements.record('species-unlocked', payload.count); break;
      case 'match':
        unlocked = achievements.record('match');
        if (Number.isFinite(payload.score)) unlocked.push(...achievements.record('puzzle-score', payload.score));
        audio.playSfx('match'); break;
      case 'level-complete':
        unlocked = achievements.record('level-complete');
        if (Number.isFinite(payload.score)) unlocked.push(...achievements.record('puzzle-score', payload.score));
        history.recordScore(gameId, payload.score);
        audio.playSfx('win'); break;
      case 'score': history.recordScore(gameId, payload.score); break;
    }
    return unlocked;
  };
  services.onGameStart = (game) => {
    history.recordStart(game.id, game.title);
    audio.startBgm(game.id);
    return services.emitGameEvent(game.id, 'play');
  };
  services.onGameEnd = (gameId, opts = {}) => {
    audio.stopAll();
    saves.flushAll();
    return history.recordEnd(gameId, opts);
  };
  return services;
}
