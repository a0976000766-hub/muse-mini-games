import { FISH, TANKS, fishById } from './data.js';
import * as L from './logic.js';

export function makeScenes(Phaser, services = null) {
  const state = L.load();
  const persist = () => L.save(state);
  const btn = (scene, x, y, label, cb, w = 104) => {
    const c = scene.add.container(x, y);
    const bg = scene.add.rectangle(0, 0, w, 44, 0x118ab2).setStrokeStyle(2, 0xffffff);
    const t = scene.add.text(0, 0, label, { fontSize: '17px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
    c.add([bg, t]); const zone = scene.add.zone(x, y, w, 44).setInteractive({ useHandCursor: true }); zone.on('pointerdown', cb);
    return c;
  };
  const toast = (scene, msg) => {
    const t = scene.add.text(scene.scale.width / 2, 84, msg, { fontSize: '18px', color: '#ffe066', backgroundColor: '#00000088', padding: { x: 10, y: 5 } }).setOrigin(0.5).setDepth(50);
    scene.tweens.add({ targets: t, alpha: 0, delay: 1400, duration: 500, onComplete: () => t.destroy() });
  };

  class BootScene extends Phaser.Scene {
    constructor() { super('Boot'); }
    create() { this.scene.start('Preload'); }
  }
  class PreloadScene extends Phaser.Scene {
    constructor() { super('Preload'); }
    create() {
      // 程序繪製魚素材（無外部圖片）
      for (const f of FISH) {
        const g = this.make.graphics({ x: 0, y: 0 }, false);
        const s = 26 + f.tier * 3;
        g.fillStyle(f.accent, 1); g.fillTriangle(0, s / 2, s * 0.45, s * 0.15, s * 0.45, s * 0.85);
        g.fillStyle(f.color, 1); g.fillEllipse(s * 0.62, s / 2, s * 0.95, s * 0.62);
        g.fillStyle(f.accent, 0.85); g.fillEllipse(s * 0.55, s * 0.32, s * 0.4, s * 0.22);
        g.fillStyle(0xffffff, 1); g.fillCircle(s * 0.88, s * 0.42, Math.max(3, s * 0.09));
        g.fillStyle(0x111111, 1); g.fillCircle(s * 0.9, s * 0.42, Math.max(1.6, s * 0.045));
        g.generateTexture(`fish-${f.id}`, s * 1.15, s);
        g.destroy();
      }
      this.scene.start('Aquarium');
    }
  }

  class AquariumScene extends Phaser.Scene {
    constructor() { super('Aquarium'); }
    create() {
      this.sprites = new Map(); this.selected = null;
      this.drawTank();
      this.hud = this.add.text(12, 10, '', { fontSize: '18px', color: '#fff', fontStyle: 'bold' }).setDepth(40);
      const W = this.scale.width, H = this.scale.height;
      // 窄螢幕（手機 W≈358）四顆按鈕均分寬度，避免固定座標重疊/超出畫布
      const bw = Math.min(104, W / 4 - 8), bx = i => W * (i + 0.5) / 4;
      btn(this, bx(0), H - 32, '🍤 餵食', () => this.doFeed(), bw);
      btn(this, bx(1), H - 32, '✨ 合併', () => this.autoMerge(), bw);
      btn(this, bx(2), H - 32, '🛒 商店', () => { persist(); this.scene.start('Shop'); }, bw);
      btn(this, bx(3), H - 32, '📖 圖鑑', () => { persist(); this.scene.start('Collection'); }, bw);
      this.syncFish(); this.refreshHud();
      const daily = L.claimDaily(state);
      if (daily.ok) { toast(this, `每日獎勵 +${daily.reward} 金幣（連續 ${daily.streak} 天）`); persist(); this.refreshHud(); }
      this.time.addEvent({ delay: 10000, loop: true, callback: () => { const g = L.tickIncome(state); if (g) { toast(this, `魚群收益 +${g} 金幣`); persist(); this.refreshHud(); } } });
      this.input.on('drag', (p, obj, x, y) => { obj.x = x; obj.y = y; });
      this.input.on('dragend', (p, obj) => this.onDrop(obj));
    }
    drawTank() {
      const W = this.scale.width, H = this.scale.height, tank = L.tankOf(state);
      const g = this.add.graphics().setDepth(-2);
      g.fillGradientStyle(tank.bg, tank.bg, 0x48cae4, 0x48cae4, 1); g.fillRect(0, 0, W, H);
      g.fillStyle(0xf4e1c1, 1); g.fillRect(0, H - 92, W, 34);
      for (let i = 0; i < 7; i++) { // 珊瑚/海草裝飾
        const x = (i + 0.5) * W / 7;
        g.fillStyle(i % 2 ? 0xff8fa3 : 0x2ec4b6, 0.9);
        g.fillEllipse(x, H - 96, 26, 44 + (i % 3) * 16);
      }
      this.add.text(W - 12, 10, tank.name, { fontSize: '16px', color: '#caf0f8' }).setOrigin(1, 0).setDepth(40);
    }
    refreshHud() {
      this.hud.setText(`🪙 ${state.coins}   🍤 ${state.food}   🐠 ${state.fishes.length}/${L.capacityOf(state)}`);
    }
    syncFish() {
      const W = this.scale.width, H = this.scale.height;
      const alive = new Set(state.fishes.map(f => f.uid));
      for (const [uid, sp] of this.sprites) if (!alive.has(uid)) { sp.destroy(); this.sprites.delete(uid); }
      for (const fish of state.fishes) {
        if (this.sprites.has(fish.uid)) continue;
        const spec = fishById(fish.speciesId);
        const sp = this.add.image(fish.x * W, fish.y * H, `fish-${fish.speciesId}`)
          .setInteractive({ draggable: true, useHandCursor: true });
        sp.setData({ uid: fish.uid, vx: (Math.random() < 0.5 ? -1 : 1) * spec.speed, vy: Phaser.Math.Between(-18, 18), turnAt: 0 });
        sp.on('pointerdown', () => { this.selected = fish.uid; toast(this, `${spec.name} Lv.${fish.level} 成長 ${fish.growth}/${spec.growthNeed}`); });
        this.sprites.set(fish.uid, sp);
      }
    }
    doFeed() {
      const uid = this.selected && state.fishes.some(f => f.uid === this.selected)
        ? this.selected : state.fishes[0]?.uid;
      if (!uid) return toast(this, '水族箱裡沒有魚');
      const r = L.feed(state, uid);
      if (r.ok) services?.emitGameEvent('fish-world', 'feed');
      if (!r.ok) return toast(this, r.reason === 'too-fast' ? '餵太快啦' : '飼料和金幣都不夠，去商店補給');
      const sp = this.sprites.get(uid);
      for (let i = 0; i < 6; i++) {
        const crumb = this.add.circle(sp.x + Phaser.Math.Between(-30, 30), sp.y - 46, 4, 0xffd166).setDepth(30);
        this.tweens.add({ targets: crumb, y: sp.y, alpha: 0.2, duration: 650, onComplete: () => crumb.destroy() });
      }
      this.tweens.add({ targets: sp, scale: 1.18, duration: 160, yoyo: true });
      if (r.bonus) toast(this, `成長完成！獎勵 +${r.bonus} 金幣`);
      persist(); this.refreshHud();
    }
    tryMerge(uidA, uidB) {
      const r = L.merge(state, uidA, uidB);
      if (!r.ok) { toast(this, r.reason === 'max-tier' ? '已是最高階龍魚！' : '要同種同級才能合併'); return false; }
      const W = this.scale.width, H = this.scale.height;
      for (let i = 0; i < 14; i++) {
        const star = this.add.star(r.baby.x * W, r.baby.y * H, 5, 4, 10, 0xffe066).setDepth(35);
        this.tweens.add({ targets: star, x: r.baby.x * W + Phaser.Math.Between(-70, 70), y: r.baby.y * H + Phaser.Math.Between(-70, 70), alpha: 0, duration: 700, onComplete: () => star.destroy() });
      }
      services?.emitGameEvent('fish-world', 'merge', { speciesUnlocked: state.unlocked.length });
      toast(this, `進化成 ${fishById(r.baby.speciesId).name}！+${r.reward} 金幣`);
      persist(); this.syncFish(); this.refreshHud();
      const sp = this.sprites.get(r.baby.uid);
      if (sp) this.tweens.add({ targets: sp, scale: 1.5, duration: 220, yoyo: true });
      return true;
    }
    autoMerge() {
      const seen = new Map();
      for (const f of state.fishes) {
        const k = `${f.speciesId}:${f.level}`;
        if (seen.has(k)) return this.tryMerge(seen.get(k), f.uid);
        seen.set(k, f.uid);
      }
      toast(this, '沒有兩條同種同級的魚');
    }
    onDrop(obj) {
      const uid = obj.getData('uid');
      let target = null;
      for (const [otherUid, sp] of this.sprites) {
        if (otherUid !== uid && Phaser.Math.Distance.Between(obj.x, obj.y, sp.x, sp.y) < 56) target = otherUid;
      }
      if (target && this.tryMerge(uid, target)) return;
      const fish = state.fishes.find(f => f.uid === uid);
      if (fish) { fish.x = obj.x / this.scale.width; fish.y = obj.y / this.scale.height; persist(); }
    }
    update(time, delta) {
      const W = this.scale.width, H = this.scale.height, dt = delta / 1000;
      for (const [uid, sp] of this.sprites) {
        if (sp.input?.dragState > 0) continue;
        let vx = sp.getData('vx'), vy = sp.getData('vy');
        if (time > sp.getData('turnAt')) { // 隨機轉向
          vy = Phaser.Math.Between(-26, 26);
          if (Math.random() < 0.25) vx = -vx;
          sp.setData({ vx, vy, turnAt: time + Phaser.Math.Between(1800, 4200) });
        }
        sp.x += vx * dt; sp.y += vy * dt + Math.sin(time / 380 + sp.x) * 0.25;
        if (sp.x < 46) { sp.x = 46; sp.setData('vx', Math.abs(vx)); }
        if (sp.x > W - 46) { sp.x = W - 46; sp.setData('vx', -Math.abs(vx)); }
        sp.y = Phaser.Math.Clamp(sp.y, 64, H - 118);
        sp.setFlipX(sp.getData('vx') < 0);
        const fish = state.fishes.find(f => f.uid === uid);
        if (fish) { fish.x = sp.x / W; fish.y = sp.y / H; }
      }
    }
  }

  class CollectionScene extends Phaser.Scene {
    constructor() { super('Collection'); }
    create() {
      const W = this.scale.width;
      this.add.rectangle(0, 0, W, this.scale.height, 0x073b4c).setOrigin(0);
      this.add.text(W / 2, 30, '📖 魚類圖鑑', { fontSize: '26px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
      FISH.forEach((f, i) => {
        const col = i % 3, row = Math.floor(i / 3);
        const x = W * (0.2 + col * 0.3), y = 110 + row * 108;
        const owned = state.unlocked.includes(f.id);
        this.add.image(x, y, `fish-${f.id}`).setAlpha(owned ? 1 : 0.25).setScale(0.9);
        this.add.text(x, y + 34, owned ? `${f.name} Lv.${f.tier}\n${f.rarity}・收益${f.baseIncome}` : '？？？ 未解鎖',
          { fontSize: '14px', color: '#caf0f8', align: 'center' }).setOrigin(0.5, 0);
      });
      btn(this, W / 2, this.scale.height - 34, '← 返回水族箱', () => this.scene.start('Aquarium'), 160);
    }
  }

  class ShopScene extends Phaser.Scene {
    constructor() { super('Shop'); }
    create() {
      const W = this.scale.width;
      this.add.rectangle(0, 0, W, this.scale.height, 0x073b4c).setOrigin(0);
      this.add.text(W / 2, 28, '🛒 商店', { fontSize: '26px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5);
      this.hud = this.add.text(W / 2, 58, '', { fontSize: '17px', color: '#ffe066' }).setOrigin(0.5);
      const refresh = () => this.hud.setText(`🪙 ${state.coins}   🍤 ${state.food}   🐠 ${state.fishes.length}/${L.capacityOf(state)}   水族箱 Lv.${state.tankLevel}`);
      refresh();
      FISH.filter(f => state.unlocked.includes(f.id)).slice(0, 6).forEach((f, i) => {
        const y = 108 + i * 62;
        this.add.image(52, y, `fish-${f.id}`).setScale(0.75);
        this.add.text(104, y - 12, `${f.name} Lv.${f.tier}（${f.rarity}）`, { fontSize: '17px', color: '#fff' });
        btn(this, W - 76, y, `🪙 ${f.price}`, () => {
          const r = L.buyFish(state, f.id);
          toast(this, r.ok ? `買到 ${f.name}！` : r.reason === 'full' ? '水族箱滿了，先升級' : '金幣不夠');
          persist(); refresh();
        }, 118);
      });
      const y = 108 + 6 * 62 + 8;
      btn(this, W * 0.28, y, '🍤 飼料x10 🪙40', () => { const r = L.buyFood(state); toast(this, r.ok ? '飼料 +10' : '金幣不夠'); persist(); refresh(); }, 170);
      const nextTank = TANKS.find(t => t.level === state.tankLevel + 1);
      btn(this, W * 0.74, y, nextTank ? `升級水族箱 🪙${nextTank.cost}` : '水族箱已最高級', () => {
        const r = L.upgradeTank(state);
        toast(this, r.ok ? `升級為 ${r.tank.name}！` : r.reason === 'max' ? '已是最高級' : '金幣不夠');
        persist(); refresh();
      }, 190);
      btn(this, W / 2, this.scale.height - 34, '← 返回水族箱', () => this.scene.start('Aquarium'), 160);
    }
  }
  return [BootScene, PreloadScene, AquariumScene, CollectionScene, ShopScene];
}

export async function startFishWorld(mount, services = null) {
  const Phaser = (await import('phaser')).default;
  return new Phaser.Game({
    type: Phaser.AUTO, parent: mount,
    width: Math.min(mount.clientWidth || 480, 640), height: 560,
    backgroundColor: '#0f4c81',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    scene: makeScenes(Phaser, services),
  });
}
