import { GEMS, LEVELS, ROWS, COLS, levelById } from './data.js';
import * as L from './logic.js';

export function makeScenes(Phaser, services = null) {
  const save = L.loadSave();
  const btn = (scene, x, y, label, cb, w = 130, color = 0x6a4c93) => {
    const c = scene.add.container(x, y);
    const bg = scene.add.rectangle(0, 0, w, 46, color).setStrokeStyle(2, 0xffffff);
    const t = scene.add.text(0, 0, label, { fontSize: '17px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    c.add([bg, t]); const zone = scene.add.zone(x, y, w, 46).setInteractive({ useHandCursor: true }); zone.on('pointerdown', cb);
    return c;
  };
  const toast = (scene, msg) => {
    const t = scene.add.text(scene.scale.width / 2, 70, msg, { fontSize: '18px', color: '#ffe066', backgroundColor: '#00000099', padding: { x: 10, y: 5 } }).setOrigin(0.5).setDepth(60);
    scene.tweens.add({ targets: t, alpha: 0, delay: 1300, duration: 400, onComplete: () => t.destroy() });
  };

  class BootScene extends Phaser.Scene { constructor() { super('PuzzleBoot'); } create() { this.scene.start('PuzzlePreload'); } }
  class PreloadScene extends Phaser.Scene {
    constructor() { super('PuzzlePreload'); }
    create() {
      for (const gem of GEMS) {
        const g = this.make.graphics({ x: 0, y: 0 }, false), s = 52, c = s / 2;
        g.fillStyle(gem.color, 1); g.lineStyle(3, 0xffffff, 0.9);
        if (gem.shape === 'circle') { g.fillCircle(c, c, 20); g.strokeCircle(c, c, 20); }
        else if (gem.shape === 'diamond') { g.fillPoints([{x:c,y:4},{x:s-4,y:c},{x:c,y:s-4},{x:4,y:c}], true); }
        else if (gem.shape === 'triangle') { g.fillTriangle(c, 6, s - 6, s - 8, 6, s - 8); }
        else if (gem.shape === 'square') { g.fillRoundedRect(8, 8, s - 16, s - 16, 8); }
        else if (gem.shape === 'hexagon') { const pts = []; for (let i = 0; i < 6; i++) { const a = Math.PI / 3 * i; pts.push({ x: c + 21 * Math.cos(a), y: c + 21 * Math.sin(a) }); } g.fillPoints(pts, true); }
        else { const pts = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, rad = i % 2 ? 10 : 22; pts.push({ x: c + rad * Math.cos(a), y: c + rad * Math.sin(a) }); } g.fillPoints(pts, true); }
        g.fillStyle(0xffffff, 0.35); g.fillCircle(c - 7, c - 8, 5);
        g.generateTexture(`gem-${gem.id}`, s, s); g.destroy();
      }
      this.scene.start('PuzzleLevels');
    }
  }

  class LevelScene extends Phaser.Scene {
    constructor() { super('PuzzleLevels'); }
    create() {
      const W = this.scale.width;
      this.add.text(W / 2, 36, '🧩 Puzzle World 益智消除', { fontSize: '26px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
      this.add.text(W / 2, 68, '選關卡開始（點選相鄰寶石交換，三消得分）', { fontSize: '15px', color: '#cdb4db' }).setOrigin(0.5);
      LEVELS.forEach((lv, i) => {
        const x = W / 2 + (i % 2 ? 118 : -118), y = 116 + Math.floor(i / 2) * 82;
        const locked = lv.id > save.unlocked, best = save.best[lv.id];
        const label = locked ? `🔒 第${lv.id}關` : `第${lv.id}關 ${lv.name}\n${lv.difficulty}${best ? ` · 最高 ${best}` : ''}`;
        const b = btn(this, x, y, label, () => { if (!locked) this.scene.start('Puzzle', { levelId: lv.id }); }, 216, locked ? 0x555555 : 0x6a4c93);
        b.list[1].setFontSize(15).setAlign('center');
      });
    }
  }

  class PuzzleScene extends Phaser.Scene {
    constructor() { super('Puzzle'); }
    init(data) { this.levelId = data.levelId || 1; }
    create() {
      this.game2 = L.createGame(this.levelId);
      this.selected = null; this.animating = false; this.dead = false;
      this.events.once('shutdown', () => { this.dead = true; this.tweens.killAll(); });
      const W = this.scale.width;
      this.cell = Math.min(56, (W - 24) / COLS);
      this.ox = (W - this.cell * COLS) / 2; this.oy = 118;
      this.hud = this.add.text(12, 10, '', { fontSize: '17px', color: '#fff', fontStyle: 'bold', lineSpacing: 5 });
      btn(this, W - 70, 30, '關卡', () => this.scene.start('PuzzleLevels'), 104);
      btn(this, W - 70, 82, '重玩', () => this.scene.restart({ levelId: this.levelId }), 104, 0x118ab2);
      this.sprites = [];
      for (let r = 0; r < ROWS; r++) { this.sprites.push([]);
        for (let c = 0; c < COLS; c++) {
          const sp = this.add.image(0, 0, 'gem-0').setInteractive({ useHandCursor: true });
          sp.setData({ r, c });
          sp.on('pointerdown', p => { this.downAt = { x: p.x, y: p.y, r, c }; });
          sp.on('pointerup', p => this.onTap(p, r, c));
          this.sprites[r].push(sp);
        } }
      this.drawBoard(); this.refreshHud();
    }
    pos(r, c) { return { x: this.ox + this.cell * (c + 0.5), y: this.oy + this.cell * (r + 0.5) }; }
    drawBoard(board = this.game2.board) {
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
        const sp = this.sprites[r][c], { x, y } = this.pos(r, c);
        sp.setTexture(`gem-${board[r][c]}`).setPosition(x, y).setDisplaySize(this.cell - 6, this.cell - 6)
          .setAlpha(1).setScale(sp.scaleX).clearTint();
        if (this.selected && this.selected.r === r && this.selected.c === c) sp.setTint(0xffe066);
      }
    }
    goalText() {
      const p = L.goalProgress(this.game2), g = p.goal;
      const what = g.type === 'score' ? '分數' : g.type === 'clear' ? '消除數' : `${GEMS[g.gem].name}收集`;
      return `${what} ${p.current}/${p.amount}`;
    }
    refreshHud() {
      const lv = levelById(this.levelId);
      this.hud.setText(`第${lv.id}關 ${lv.name}（${lv.difficulty}）\n分數 ${this.game2.score}　步數 ${this.game2.movesLeft}　目標 ${this.goalText()}`);
    }
    onTap(p, r, c) {
      if (this.animating || this.game2.status !== 'playing') return;
      // 滑動交換
      if (this.downAt && this.downAt.r === r && this.downAt.c === c) {
        const dx = p.x - this.downAt.x, dy = p.y - this.downAt.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
          const b = Math.abs(dx) > Math.abs(dy) ? { r, c: c + Math.sign(dx) } : { r: r + Math.sign(dy), c };
          this.selected = null; this.doMove({ r, c }, b); return;
        }
      }
      if (!this.selected) { this.selected = { r, c }; this.drawBoard(); return; }
      if (this.selected.r === r && this.selected.c === c) { this.selected = null; this.drawBoard(); return; }
      const a = this.selected; this.selected = null;
      if (L.isAdjacent(a, { r, c })) this.doMove(a, { r, c });
      else { this.selected = { r, c }; this.drawBoard(); }
    }
    doMove(a, b) {
      if (this.animating) return;
      const before = this.game2.board.map(row => [...row]);
      const res = L.applyMove(this.game2, a, b);
      if (res.ok) services?.emitGameEvent('puzzle-world', 'match', { score: this.game2.score });
      this.animating = true;
      const sa = this.sprites[a.r]?.[a.c], sb = this.sprites[b.r]?.[b.c];
      const finish = () => {
        if (this.dead) return;
        this.animating = false; this.drawBoard(); this.refreshHud();
        if (res.shuffled) toast(this, '無有效移動，自動洗牌！');
        if (this.game2.status !== 'playing') {
          L.recordResult(save, this.levelId, this.game2.score, this.game2.status === 'won');
          L.persistSave(save);
          if (this.game2.status === 'won') services?.emitGameEvent('puzzle-world', 'level-complete', { score: this.game2.score, levelId: this.levelId });
          this.time.delayedCall(500, () => { if (!this.dead) this.scene.start('PuzzleResult',
            { levelId: this.levelId, score: this.game2.score, won: this.game2.status === 'won' }); });
        }
      };
      if (!sa || !sb) { finish(); return; }
      // 交換動畫；無消除則換回（邏輯已復原）
      const pa = this.pos(a.r, a.c), pb = this.pos(b.r, b.c);
      this.tweens.add({ targets: sa, x: pb.x, y: pb.y, duration: 140 });
      this.tweens.add({ targets: sb, x: pa.x, y: pa.y, duration: 140, onComplete: () => {
        if (this.dead) return;
        if (!res.ok) { // 復原動畫
          this.tweens.add({ targets: sa, x: pa.x, y: pa.y, duration: 140 });
          this.tweens.add({ targets: sb, x: pb.x, y: pb.y, duration: 140, onComplete: finish });
          return;
        }
        this.drawBoard(before.map((row, r) => row.map((v, c) =>
          r === a.r && c === a.c ? before[b.r][b.c] : r === b.r && c === b.c ? before[a.r][a.c] : v)));
        this.playSteps(res.steps, 0, finish);
      } });
    }
    playSteps(steps, i, done) {
      if (this.dead) return;
      if (i >= steps.length) { done(); return; }
      const step = steps[i];
      if (step.chain > 1) toast(this, `連鎖 x${step.chain}！+${step.score}`);
      let pending = step.matched.length;
      if (!pending) { this.playSteps(steps, i + 1, done); return; }
      for (const m of step.matched) {
        const sp = this.sprites[m.r][m.c];
        this.tweens.add({ targets: sp, alpha: 0, scaleX: 0.1, scaleY: 0.1, duration: 220, onComplete: () => {
          if (this.dead) return;
          if (--pending === 0) { this.drawBoard(step.boardAfter); this.time.delayedCall(120, () => this.playSteps(steps, i + 1, done)); }
        } });
      }
    }
  }

  class ResultScene extends Phaser.Scene {
    constructor() { super('PuzzleResult'); }
    init(data) { this.data2 = data; }
    create() {
      const W = this.scale.width, { levelId, score, won } = this.data2;
      this.add.text(W / 2, 150, won ? '🎉 過關！' : '💔 挑戰失敗', { fontSize: '40px', color: won ? '#ffe066' : '#ff8fa3', fontStyle: 'bold' }).setOrigin(0.5);
      this.add.text(W / 2, 215, `第${levelId}關　分數 ${score}　最高 ${save.best[levelId] || score}`,
        { fontSize: '20px', color: '#fff' }).setOrigin(0.5);
      if (won && levelId < LEVELS.length)
        btn(this, W / 2, 300, '下一關 ▶', () => this.scene.start('Puzzle', { levelId: levelId + 1 }), 180, 0x2a9d8f);
      btn(this, W / 2, 368, '再玩一次', () => this.scene.start('Puzzle', { levelId }), 180);
      btn(this, W / 2, 436, '回關卡列表', () => this.scene.start('PuzzleLevels'), 180, 0x118ab2);
    }
  }
  return [BootScene, PreloadScene, PuzzleScene, ResultScene, LevelScene];
}

export async function startPuzzleWorld(mount, services = null) {
  const Phaser = (await import('phaser')).default;
  return new Phaser.Game({
    type: Phaser.AUTO, parent: mount,
    width: Math.min(mount.clientWidth || 480, 640), height: 600,
    backgroundColor: '#2b2d5c',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: makeScenes(Phaser, services),
  });
}
