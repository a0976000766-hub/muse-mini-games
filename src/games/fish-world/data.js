// Fish World 魚類資料：12 種，階級即等級，合併同種同級進化為下一階。
export const FISH = [
  { id:'guppy',    name:'孔雀魚',   rarity:'普通', tier:1,  growthNeed:30,  feedNeed:1, baseIncome:1,  speed:55, color:0xffb84d, accent:0xff7b54, price:50 },
  { id:'neon',     name:'霓虹燈魚', rarity:'普通', tier:2,  growthNeed:45,  feedNeed:1, baseIncome:2,  speed:70, color:0x4dc9ff, accent:0xff4d6d, price:120 },
  { id:'goldfish', name:'金魚',     rarity:'普通', tier:3,  growthNeed:60,  feedNeed:1, baseIncome:3,  speed:45, color:0xff8c42, accent:0xffe066, price:260 },
  { id:'angel',    name:'神仙魚',   rarity:'稀有', tier:4,  growthNeed:80,  feedNeed:2, baseIncome:5,  speed:50, color:0xf1fa8c, accent:0x6272a4, price:520 },
  { id:'betta',    name:'鬥魚',     rarity:'稀有', tier:5,  growthNeed:100, feedNeed:2, baseIncome:8,  speed:65, color:0xc77dff, accent:0xff5d8f, price:1000 },
  { id:'koi',      name:'錦鯉',     rarity:'稀有', tier:6,  growthNeed:130, feedNeed:2, baseIncome:12, speed:48, color:0xffffff, accent:0xe63946, price:1900 },
  { id:'puffer',   name:'河豚',     rarity:'史詩', tier:7,  growthNeed:160, feedNeed:3, baseIncome:18, speed:40, color:0x95d5b2, accent:0x40916c, price:3400 },
  { id:'seahorse', name:'海馬',     rarity:'史詩', tier:8,  growthNeed:200, feedNeed:3, baseIncome:26, speed:35, color:0xffd166, accent:0xef476f, price:6000 },
  { id:'turtle',   name:'海龜',     rarity:'史詩', tier:9,  growthNeed:250, feedNeed:3, baseIncome:38, speed:30, color:0x52b788, accent:0x1b4332, price:10500 },
  { id:'shark',    name:'小鯊魚',   rarity:'傳說', tier:10, growthNeed:320, feedNeed:4, baseIncome:55, speed:80, color:0x8ecae6, accent:0x023047, price:18000 },
  { id:'whale',    name:'藍鯨寶寶', rarity:'傳說', tier:11, growthNeed:420, feedNeed:4, baseIncome:80, speed:38, color:0x4361ee, accent:0xcaf0f8, price:30000 },
  { id:'dragon',   name:'龍魚',     rarity:'神話', tier:12, growthNeed:999, feedNeed:5, baseIncome:130,speed:60, color:0xffd700, accent:0xd90429, price:50000 },
];
export const fishById = id => FISH.find(f => f.id === id) || null;
export const fishByTier = t => FISH.find(f => f.tier === t) || null;
export const TANKS = [
  { level:1, name:'珊瑚小屋', capacity:8,  cost:0,    bg:0x0f4c81 },
  { level:2, name:'櫻花夢境', capacity:14, cost:800,  bg:0x5e548e },
  { level:3, name:'深海龍宮', capacity:22, cost:3000, bg:0x03045e },
];
export const SAVE_KEY = 'muse-mini-games:fish-world';
