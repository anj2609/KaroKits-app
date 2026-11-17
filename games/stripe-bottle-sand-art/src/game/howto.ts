// How to play: three one-line steps, each with a picture from the game's own sprites, and one big Play button.
import * as Phaser from 'phaser';
import { H, W, closeHowto } from '../kit';
import { C, CSS, awning, coinRing, label, mainButton, stallBackdrop } from './style';

export class Howto extends Phaser.Scene {
  constructor() { super('howto'); }

  create(): void {
    stallBackdrop(this);
    awning(this, 0);
    label(this, W / 2, 120, 'How to play', { kind: 'display', size: 56, color: CSS.sea });

    const steps: { text: string; key: string }[] = [
      { text: 'Drag sand over the bottle and let go', key: 'drink_bottle' },
      { text: 'Pour the colours in label order', key: 'sign_plate' },
      { text: 'A wrong colour muddies a stripe and costs a star', key: 'coin' },
    ];
    const top = 200;
    const rowH = Math.min(200, (H - top - 230) / 3);
    steps.forEach((s, i) => {
      const y = top + rowH * i + rowH / 2;
      const g = this.add.graphics();
      g.fillStyle(C.seaDeep, 0.2).fillRoundedRect(44, y - rowH / 2 + 14, W - 80, rowH - 16, 24);
      g.fillStyle(C.white, 1).fillRoundedRect(40, y - rowH / 2 + 8, W - 80, rowH - 16, 24);
      g.lineStyle(4, C.ink, 1).strokeRoundedRect(40, y - rowH / 2 + 8, W - 80, rowH - 16, 24);
      const px = 150;
      if (s.key === 'coin') coinRing(this, px, y, 108);
      if (this.textures.exists(s.key)) {
        const img = this.add.image(px, y, s.key);
        if (s.key === 'sign_plate') img.setDisplaySize(176, 44);
        else img.setDisplaySize(s.key === 'coin' ? 96 : 120, s.key === 'coin' ? 96 : 120);
      }
      label(this, W - 64, y, `${i + 1}. ${s.text}`, { kind: 'body', size: 28, align: 'left', origin: [1, 0.5], wrap: 380 });
    });

    mainButton(this, W / 2, H - 24 - 56 - 30, 'Got it', () => closeHowto(this), { name: 'play', w: 440 });
  }
}
