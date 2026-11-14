// Shown when the hub app goes to the background mid-level: the level waits, nothing is lost.
import * as Phaser from 'phaser';
import { W, H } from '../kit';
import { C, block, cafeButton, label } from './style';

export class Pause extends Phaser.Scene {
  constructor() { super('pause'); }
  create(d: { level: number }) {
    this.add.rectangle(W / 2, H / 2, W, H, C.walnutD, 0.55).setInteractive();
    const g = this.add.graphics();
    block(g, W / 2 - 260, H / 2 - 230, 520, 460, C.cream, C.latte, C.cream, 40);
    label(this, W / 2, H / 2 - 130, 'Taking a break', 50, C.walnut);
    label(this, W / 2, H / 2 - 70, `level ${d.level + 1} is waiting`, 28, C.terraD);
    cafeButton(this, W / 2, H / 2 + 40, 'RESUME', () => { this.scene.stop(); this.scene.resume('play'); }, { w: 340, h: 108, size: 44 });
    cafeButton(this, W / 2, H / 2 + 160, 'LEVELS', () => { this.scene.stop('play'); this.scene.start('select'); },
      { w: 260, h: 84, size: 32, face: C.walnut, edge: C.walnutD, shine: 0x7d5a40 });
  }
}
