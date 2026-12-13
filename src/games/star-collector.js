// 示範遊戲：星星收集。點擊/觸控移動籃子接星星，30 秒計分。
// entry(mount) 回傳 Phaser.Game 實例，由 GameLoader 負責 destroy 清理。
export async function startStarCollector(mount) {
  const Phaser = (await import('phaser')).default;
  let score = 0, timeLeft = 30;
  const config = {
    type: Phaser.AUTO,
    parent: mount,
    width: Math.min(mount.clientWidth || 480, 640),
    height: 480,
    backgroundColor: '#16213e',
    scene: {
      create() {
        const g = this.add.graphics();
        this.basket = this.add.rectangle(this.scale.width / 2, 440, 90, 22, 0xffc93c);
        this.scoreText = this.add.text(16, 12, '分數 0', { fontSize: '24px', color: '#ffffff' });
        this.timeText = this.add.text(this.scale.width - 110, 12, '30 秒', { fontSize: '24px', color: '#ffffff' });
        this.stars = this.add.group();
        this.input.on('pointermove', p => { this.basket.x = Phaser.Math.Clamp(p.x, 45, this.scale.width - 45); });
        this.input.on('pointerdown', p => { this.basket.x = Phaser.Math.Clamp(p.x, 45, this.scale.width - 45); });
        this.time.addEvent({ delay: 700, loop: true, callback: () => {
          if (timeLeft <= 0) return;
          const star = this.add.star(Phaser.Math.Between(30, this.scale.width - 30), -20, 5, 10, 20, 0xffe066);
          star.setData('vy', Phaser.Math.Between(140, 260));
          this.stars.add(star);
        }});
        this.time.addEvent({ delay: 1000, repeat: 29, callback: () => {
          timeLeft--; this.timeText.setText(`${timeLeft} 秒`);
          if (timeLeft <= 0) this.add.text(this.scale.width / 2, 220, `結束！分數 ${score}`, { fontSize: '36px', color: '#ffe066' }).setOrigin(0.5);
        }});
      },
      update(_, delta) {
        this.stars.getChildren().slice().forEach(star => {
          star.y += star.getData('vy') * delta / 1000;
          star.rotation += delta / 300;
          if (Math.abs(star.y - this.basket.y) < 24 && Math.abs(star.x - this.basket.x) < 55) {
            star.destroy(); score += 10; this.scoreText.setText(`分數 ${score}`);
          } else if (star.y > 500) star.destroy();
        });
      }
    }
  };
  return new Phaser.Game(config);
}
