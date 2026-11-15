// Popcorn Panic game over: a ticket panel with the "Show time!" ribbon, score counting up,
// a 1-to-3 star rating (HUD), best (a "New best!" ribbon drawn as text), the bucket stub,
// then Retry and Home. No onBack: the kit returns to the title.
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import { EDGE, HEX, TOUCH, fmt, label, mainButton, progressStore, resultStars, ribbon, secondaryButton, sfx, ticketPanel } from './style';
import { lobbyBackdrop } from './title';

export interface OverData { score?: number; best?: number; buckets?: number; pieces?: number }

/** Star rating for a round's score (display only). */
export function starsFor(score: number): number {
  return score >= 4000 ? 3 : score >= 2000 ? 2 : score >= 600 ? 1 : 0;
}

export class Over extends Phaser.Scene {
  constructor() { super('over'); }

  create(data: OverData = {}): void {
    const score = Math.max(0, Math.round(data.score ?? 0));
    const saved = progressStore.load();
    const prevBest = saved.best;
    const best = Math.max(data.best ?? 0, prevBest, score);
    if (best > prevBest) progressStore.update({ best });
    const newBest = score > 0 && score >= best && (data.best !== undefined ? score >= data.best : score > prevBest);

    lobbyBackdrop(this);

    // panel
    const ph = Math.min(620, Math.round(H * 0.6));
    const pw = 600;
    const py = Math.max(EDGE + 40 + ph / 2, H * 0.44);
    const panel = ticketPanel(this, W / 2, py, pw, ph);
    panel.bulbs?.chase(130);
    const top = py - ph / 2;

    const rb = ribbon(this, W / 2, top + 4, "Show time!", 400);
    rb.setScale(0.4);
    this.tweens.add({ targets: rb, scale: 1, duration: 320, ease: 'Back.easeOut' });

    label(this, W / 2, top + 84, 'Score', 'label');
    const scoreText = label(this, W / 2, top + 140, '0', 'big').setName('score');
    const counter = { v: 0 };
    this.tweens.add({
      targets: counter, v: score, duration: Math.min(900, 300 + score / 10), ease: 'Cubic.easeOut',
      onUpdate: () => scoreText.setText(fmt(counter.v)),
      onComplete: () => scoreText.setText(fmt(score)),
    });

    resultStars(this, W / 2, top + ph * 0.42, starsFor(score), 3, 30);

    const bestY = top + ph * 0.6;
    if (newBest) {
      const nb = ribbon(this, W / 2, bestY, 'New best!', 320).setName('new-best');
      nb.setScale(0.9);
      this.tweens.add({ targets: nb, scale: 1.05, duration: 420, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      sfx.win();
    } else {
      label(this, W / 2, bestY - 16, 'Best', 'label');
      label(this, W / 2, bestY + 18, fmt(best), 'score', { size: 36 }).setName('best');
    }

    // stub: bucket count
    const stubMid = py + (panel.stubY + ph / 2) / 2;
    const stub = data.buckets !== undefined
      ? `Buckets filled  ${data.buckets}`
      : data.pieces !== undefined ? `Kernels popped  ${data.pieces}` : `Best  ${fmt(best)}`;
    label(this, W / 2, stubMid, stub, 'label', { color: HEX.butter, size: 20 });

    // buttons
    const bottom = py + ph / 2;
    const homeY = Math.min(H - EDGE - TOUCH / 2 - 4, bottom + 80 + 112);
    const retryY = homeY - 112;
    mainButton(this, W / 2, retryY, 'Retry', () => this.scene.start('play', {}), { w: 400, h: 100, icon: 'retry' }).setName('retry');
    secondaryButton(this, W / 2, homeY, 'Home', () => this.scene.start('title'), { w: 320, h: 88, icon: 'home' }).setName('home');

    this.input.keyboard?.once('keydown-SPACE', () => this.scene.start('play', {}));
  }
}
