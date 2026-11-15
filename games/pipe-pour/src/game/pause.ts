// Shown when the hub app goes to the background mid-level, or on Back: the level waits, nothing is lost.
// Back here resumes. Resume and Levels are the same size (hub-rules: equal pause buttons).
import * as Phaser from 'phaser';
import { W, H } from '../kit';
import { C, block, cafeButton, label } from './style';

export class Pause extends Phaser.Scene {
  constructor() { super('pause'); }
  create(d: { level: number }) {
    this.add.rectangle(W / 2, H / 2, W, H, C.walnutD, 0.55).setInteractive();
    const g = this.add.graphics();
    block(g, W / 2 - 260, H / 2 - 230, 520, 460, C.cream, C.latte, C.cream, 40);
    label(this, W / 2, H / 2 - 140, 'Taking a break', 50, C.walnut);
    label(this, W / 2, H / 2 - 82, `level ${d.level + 1} is waiting`, 28, C.terraD);
    cafeButton(this, W / 2, H / 2 + 22, 'RESUME', () => this.resume(), { w: 340, h: 108, size: 44 });
    cafeButton(this, W / 2, H / 2 + 148, 'LEVELS', () => { this.scene.stop('play'); this.scene.start('select'); },
      { w: 340, h: 108, size: 44, face: C.walnut, edge: C.walnutD, shine: 0x7d5a40 });
  }

  private resume(): void { this.scene.stop(); this.scene.resume('play'); }

  /** Back while paused resumes the level (kit). */
  onBack(): boolean {
    this.resume();
    return true;
  }
}
