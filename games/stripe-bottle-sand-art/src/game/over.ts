// Result card: stars, score, best, Retry (main) and Home (secondary), same size.
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import { CSS, awning, label, mainButton, panel, secondaryButton, stallBackdrop, starRow } from './style';

export class Over extends Phaser.Scene {
  constructor() { super('over'); }

  create(data: { score?: number; best?: number; stars?: number }): void {
    const score = data?.score ?? 0;
    const best = Math.max(data?.best ?? 0, score);
    stallBackdrop(this);
    awning(this, 0);
    const ph = 640;
    const cy = H / 2 + 20;
    panel(this, W / 2, cy, 600, ph, score >= best && score > 0 ? 'New best!' : 'Well poured');
    const top = cy - ph / 2;
    if (data?.stars !== undefined) starRow(this, W / 2, top + 170, data.stars, 40);
    label(this, W / 2, top + 270, String(score), { kind: 'body', size: 84, color: CSS.sea });
    label(this, W / 2, top + 345, `Best ${best}`, { kind: 'body', size: 32 });
    mainButton(this, W / 2, top + 450, 'Retry', () => this.scene.start('play', {}), { w: 360, h: 96, name: 'retry' });
    secondaryButton(this, W / 2, top + 560, 'Home', () => this.scene.start('title'), { w: 360, h: 96, name: 'home' });
    this.input.keyboard?.once('keydown-SPACE', () => this.scene.start('play', {}));
  }
}
