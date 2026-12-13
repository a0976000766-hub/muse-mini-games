import { registry } from '../platform/GameRegistry.js';
import { startStarCollector } from './star-collector.js';
import { startFishWorld } from './fish-world/scenes.js';
import { startPuzzleWorld } from './puzzle-world/scenes.js';

// thumbnail: CSS 漸層封面（程序繪製，不依賴外部圖片）
export function registerGames() {
  if (registry.list().length) return registry;
  registry.register({
    id: 'star-collector', title: '星星收集', description: '移動籃子接住掉落的星星，30 秒挑戰高分！',
    category: '休閒', thumbnail: 'linear-gradient(135deg,#16213e,#e94560)', entry: startStarCollector,
    version: '1.0.0', status: 'playable'
  });
  registry.register({
    id: 'fish-world', title: '萌魚養成樂園', description: '養魚、餵食、合併進化，12 種魚與圖鑑商店',
    category: '養成', thumbnail: 'linear-gradient(135deg,#0f4c81,#38b2ac)', entry: startFishWorld,
    version: '1.0.0', status: 'playable'
  });
  registry.register({
    id: 'puzzle-world', title: 'Puzzle World 益智消除', description: '8×8 三消、10 關卡、連鎖消除挑戰高分',
    category: '益智', thumbnail: 'linear-gradient(135deg,#2b2d5c,#9b5de5)', entry: startPuzzleWorld,
    version: '1.0.0', status: 'playable'
  });
  registry.register({
    id: 'monster-survival', title: '萌怪大冒險', description: '3D 俯視角生存戰鬥（開發中）',
    category: '動作', thumbnail: 'linear-gradient(135deg,#3b2f63,#9f7aea)', entry: 'coming-soon',
    version: '0.1.0', status: 'coming-soon'
  });
  return registry;
}
