// Level select: 20 latte tiles with their stars; locked ones are walnut with a lock; the next level
// to play breathes gently.
import * as Phaser from 'phaser';
import { W, H } from '../kit';
import { backdrop } from './backdrop';
import { LEVELS, progress } from './progress';
import { C, block, iconButton, label, sfx, star } from './style';

export class Select extends Phaser.Scene {
  constructor() { super('select'); }
  create() {
    backdrop(this, 0.75);
    label(this, W / 2, H * 0.08, 'Choose a level', 56, C.walnut, C.cream);
    iconButton(this, 70, H * 0.08, 'back', () => this.go('title'), { face: C.walnut, edge: C.walnutD, r: 38 });
    const sg = this.add.graphics(); star(sg, W - 150, H * 0.08, 16, true);
    label(this, W - 95, H * 0.08, `${progress.totalStars()}`, 34, C.walnut);

    const cols = 4, size = 132, gap = 24, step = size + gap;
    const left = (W - (cols * size + (cols - 1) * gap)) / 2 + size / 2;
    const top = H * 0.17 + size / 2;
    const next = progress.next();
    LEVELS.forEach((_, i) => {
      const x = left + (i % cols) * step, y = top + Math.floor(i / cols) * (step + 14);
      const open = progress.unlocked(i), got = progress.stars(i);
      const ct = this.add.container(x, y);
      const g = this.add.graphics();
      if (open) block(g, -size / 2, -size / 2, size, size, C.latte, 0xd9c19c, C.cream, 28);
      else block(g, -size / 2, -size / 2, size, size, C.walnut, C.walnutD, 0x7d5a40, 28);
      ct.add(g);
      if (open) {
        ct.add(label(this, 0, -16, String(i + 1), 46, C.walnut));
        const sg2 = this.add.graphics();
        for (let k = 0; k < 3; k++) star(sg2, -32 + k * 32, 34, 13, k < got);
        ct.add(sg2);
      } else {
        const lock = this.add.graphics();
        lock.lineStyle(7, C.cream, 0.9); lock.beginPath(); lock.arc(0, -12, 14, Math.PI, 0); lock.strokePath();
        lock.fillStyle(C.cream, 0.9); lock.fillRoundedRect(-20, -12, 40, 32, 6);
        ct.add(lock);
      }
      if (i === next) this.tweens.add({ targets: ct, scale: 1.07, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      if (open) {
        ct.setSize(size, size).setInteractive({ useHandCursor: true });
        ct.on('pointerdown', () => { sfx.tap(); ct.setScale(0.94); });
        ct.on('pointerout', () => ct.setScale(1));
        ct.on('pointerup', () => this.go('play', { level: i }));
      }
    });
    this.cameras.main.fadeIn(180, 0xfb, 0xf3, 0xe6);
  }
  private go(scene: string, data?: object) {
    this.cameras.main.fadeOut(160, 0xfb, 0xf3, 0xe6);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(scene, data));
  }
}
