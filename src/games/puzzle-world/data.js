// Puzzle World 資料：6 種寶石圖案、10 關卡（3 難度）、存檔命名空間。
export const ROWS = 8, COLS = 8;
export const GEMS = [
  { id: 0, name: '紅寶石', color: 0xe63946, shape: 'diamond' },
  { id: 1, name: '藍寶石', color: 0x4361ee, shape: 'circle' },
  { id: 2, name: '翡翠',   color: 0x2a9d8f, shape: 'hexagon' },
  { id: 3, name: '黃水晶', color: 0xffc300, shape: 'star' },
  { id: 4, name: '紫水晶', color: 0x9b5de5, shape: 'triangle' },
  { id: 5, name: '珍珠',   color: 0xf1faee, shape: 'square' },
];
// goal: {type:'score'|'collect'|'clear', amount, gem?}
export const LEVELS = [
  { id: 1,  name: '初試身手', difficulty: '簡單', moves: 20, types: 5, goal: { type: 'score', amount: 600 } },
  { id: 2,  name: '紅寶石熱', difficulty: '簡單', moves: 20, types: 5, goal: { type: 'collect', gem: 0, amount: 15 } },
  { id: 3,  name: '消除新手', difficulty: '簡單', moves: 18, types: 5, goal: { type: 'clear', amount: 45 } },
  { id: 4,  name: '藍色海洋', difficulty: '普通', moves: 20, types: 6, goal: { type: 'collect', gem: 1, amount: 20 } },
  { id: 5,  name: '分數衝刺', difficulty: '普通', moves: 18, types: 6, goal: { type: 'score', amount: 1500 } },
  { id: 6,  name: '翡翠森林', difficulty: '普通', moves: 18, types: 6, goal: { type: 'collect', gem: 2, amount: 22 } },
  { id: 7,  name: '大量消除', difficulty: '普通', moves: 16, types: 6, goal: { type: 'clear', amount: 70 } },
  { id: 8,  name: '黃金挑戰', difficulty: '困難', moves: 16, types: 6, goal: { type: 'collect', gem: 3, amount: 28 } },
  { id: 9,  name: '高分大師', difficulty: '困難', moves: 15, types: 6, goal: { type: 'score', amount: 3000 } },
  { id: 10, name: '終極消除', difficulty: '困難', moves: 14, types: 6, goal: { type: 'clear', amount: 90 } },
];
export const levelById = id => LEVELS.find(l => l.id === id) || null;
export const SAVE_KEY = 'muse-mini-games:puzzle-world';
export const MAX_CHAIN = 20; // 防無限消除上限
