// Game over: depth reached, best, "New best!" ribbon (words drawn by the game), a gem when the
// player collected one, Retry (main) and Home (secondary) at the same PAIR_BTN size. No onBack (kit).
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import { C, EASE, EDGE, PAIR_BTN, SIZE, UI_MS, gemGlow, label, mainButton, newBestRibbon, panel, records, secondaryButton, sfx } from './style';
import { fitImage, seaBackdrop } from './title';

/** What play passes: score = depth in metres; gems (optional) = gems collected this dive. */
export interface OverData {
  score?: number; best?: number; gems?: number;
  newBest?: boolean; prevBest?: number; rares?: number; reason?: string;
}

export class Over extends Phaser.Scene {
  constructor() { super('over'); }

  create(data: OverData = {}): void {
    seaBackdrop(this);
    this.add.rectangle(W / 2, H / 2, W, H, C.abyss, 0.45);

    const score = Math.max(0, Math.round(data.score ?? 0));
    const stored = records.load().best;
    const best = Math.max(stored, data.best ?? 0, score);
    if (best > stored) records.update({ best });
    const newBest = data.newBest ?? (score > 0 && score > (data.prevBest ?? 0));

    label(this, W / 2, Math.max(EDGE + 40, H * 0.13), 'Dive over', { size: 64, color: 'yellow' })
      .setShadow(0, 5, '#040b1f', 0, false, true);

    const cw = W - 2 * EDGE - 24;
    const ph = Math.min(560, H * 0.5);
    const pc = H * 0.46;
    const card = this.add.container(0, 0);
    card.add(panel(this, W / 2, pc, cw, ph));
    card.add(label(this, W / 2, pc - ph * 0.34, 'Depth reached', { size: SIZE.body, color: 'mist' }));
    card.add(label(this, W / 2, pc - ph * 0.13, `${score} m`, { size: 96, font: 'mono', color: 'cyan' }));
    card.add(label(this, W / 2, pc + ph * 0.1, `Best ${best} m`, { size: 36, font: 'mono', color: 'foam' }));
    if (newBest) card.add(newBestRibbon(this, W / 2, pc + ph * 0.3));

    const gems = data.gems ?? 0;
    if (gems > 0) {
      const gx = W / 2 + cw / 2 - 80;
      const gy = pc - ph * 0.34;
      card.add(gemGlow(this, gx, gy, 34));
      const gem = fitImage(this, gx, gy, 'gem', 72, 72);
      if (gem) card.add(gem);
      if (gems > 1) card.add(label(this, gx + 40, gy + 30, `x${gems}`, { size: SIZE.small, font: 'mono' }));
    }

    card.setAlpha(0).setY(30);
    this.tweens.add({ targets: card, alpha: 1, y: 0, duration: UI_MS * 2, ease: EASE.ui });
    if (newBest) this.time.delayedCall(300, () => sfx.gem());

    let gone = false;
    const retry = () => { if (gone) return; gone = true; this.scene.start('play', {}); };
    const home = () => { if (gone) return; gone = true; this.scene.start('title'); };
    const gap = 24;
    const by = Math.min(H * 0.84, H - EDGE - PAIR_BTN.h / 2 - 24);
    const dx = (PAIR_BTN.w + gap) / 2;
    mainButton(this, W / 2 - dx, by, 'Retry', retry, { ...PAIR_BTN, name: 'retry' });
    secondaryButton(this, W / 2 + dx, by, 'Home', home, { ...PAIR_BTN, name: 'home' });
    this.input.keyboard?.once('keydown-SPACE', retry);
  }
}
