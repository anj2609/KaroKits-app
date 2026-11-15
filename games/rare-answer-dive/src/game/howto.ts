// How to play (scene 'howto', kit flow KIT.md 11): the brief's three steps, one line each with a
// picture from the game's own sprites, and ONE big button named 'play' calling closeHowto(this).
// No onBack (Back returns to the title through the kit).
import * as Phaser from 'phaser';
import { H, W, closeHowto } from '../kit';
import { BTN, C, EASE, EDGE, LifeRing, UI_MS, gemGlow, glowAt, label, mainButton, panel, porthole } from './style';
import { fitImage, seaBackdrop } from './title';

const STEPS = [
  { key: 'balloon', text: 'Tap bubbles with right answers' },
  { key: 'gem', text: 'Rare answers dive deepest' },
  { key: 'mascot', text: '3 wrong taps end the dive' },
] as const;

export class Howto extends Phaser.Scene {
  constructor() { super('howto'); }

  create(): void {
    seaBackdrop(this);
    const next = (this.scene.settings.data as { next?: string } | undefined)?.next;

    label(this, W / 2, Math.max(EDGE + 50, H * 0.12), 'How to play', { size: 64, color: 'yellow' })
      .setShadow(0, 5, '#040b1f', 0, false, true);

    const step = Math.min(190, H * 0.17);
    const rowH = step - 24;
    const y0 = H * 0.3;
    const picX = EDGE + 24 + rowH / 2;
    const textX = picX + rowH / 2 + 28;
    const pic = rowH - 30;
    STEPS.forEach((s, i) => {
      const y = y0 + i * step;
      const row = this.add.container(0, 0);
      row.add(panel(this, W / 2, y, W - 2 * EDGE, rowH, { radius: rowH / 2 }));
      if (s.key === 'balloon') {
        row.add(glowAt(this, picX, y, pic * 0.42, C.cyan, 0.6));
        const b = fitImage(this, picX, y, 'balloon', pic, pic);
        if (b) row.add(b);
      } else if (s.key === 'gem') {
        row.add(gemGlow(this, picX, y, pic * 0.4));
        const g = fitImage(this, picX, y, 'gem', pic * 0.85, pic * 0.85);
        if (g) row.add(g);
      } else {
        row.add(porthole(this, picX, y, pic / 2 + 6));
        const m = fitImage(this, picX, y, 'mascot', pic * 0.8, pic * 0.8);
        if (m) row.add(m);
        row.add(new LifeRing(this, picX + pic / 2 - 4, y + pic / 2 - 8, 18).setBroken(true));
      }
      row.add(label(this, textX, y, `${i + 1}. ${s.text}`, { size: 30, align: 'left', originX: 0, wrap: W - textX - EDGE - 28 }));
      row.setAlpha(0);
      this.tweens.add({ targets: row, alpha: 1, duration: UI_MS * 2, delay: 120 + i * 140, ease: EASE.ui });
    });

    const btnY = Math.min(H * 0.86, H - EDGE - BTN.h / 2 - 16);
    mainButton(this, W / 2, btnY, next === 'title' ? 'Got it' : 'Play', () => closeHowto(this), { name: 'play' });
  }
}
