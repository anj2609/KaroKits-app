// Result card (win or lose). The play scene starts 'over' with
//   { score, best, won?, stars?, reason?: 'jam' | 'time', level? }
// won defaults to false, reason to 'jam', level to the selected level (progress.ts).
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import { LEVEL_COUNT } from './config';
import { selectedLevel, setSelectedLevel } from './progress';
import {
  C, HEX, bindHubAudio, chip, label, mainButton, marquee, nightLot, panel, ratingStars, ribbon, scoreText,
  secondaryButton, sfx,
} from './style';

export interface OverData { score?: number; best?: number; won?: boolean; stars?: number; reason?: 'jam' | 'time'; level?: number }

export class Over extends Phaser.Scene {
  constructor() { super('over'); }

  create(data: OverData) {
    bindHubAudio(this);
    const score = data?.score ?? 0;
    const best = Math.max(data?.best ?? 0, score);
    const won = !!data?.won;
    const stars = won ? Math.max(1, Math.min(3, data?.stars ?? 1)) : 0;
    const level = data?.level ?? selectedLevel();
    const newBest = score > 0 && score >= best;
    nightLot(this);

    const ph = 900, pw = 620, top = H / 2 - ph / 2, cx = W / 2;
    const accent = won ? C.lime : C.rose;
    panel(this, cx, H / 2, pw, ph, { accent, stub: true });
    const headline = won ? 'Lot cleared!' : data?.reason === 'time' ? "Time's up!" : 'Road jam!';
    const title = marquee(this, cx, top + 80, headline, 84, won ? HEX.lime : HEX.rose);
    label(this, cx, top + 150, `Level ${level}`, { size: 30, color: HEX.dim, caps: true });
    ratingStars(this, cx, top + 225, stars, 84);
    label(this, cx, top + 298, 'Score', { size: 26, color: HEX.dim, caps: true });
    const sc = scoreText(this, cx, top + 352, score, 96, 0.5);
    chip(this, cx, top + 428, 340, `Best ${best}`, C.cyan);
    if (newBest) ribbon(this, cx, top + 510, 'New best');

    const last = won && level >= LEVEL_COUNT;
    const next = won && !last;
    const go = (lvl: number) => { setSelectedLevel(lvl); this.scene.start('play', {}); };
    mainButton(this, cx, top + 640, next ? 'Next' : 'Retry', next ? 'next' : 'retry', () => go(next ? level + 1 : level));
    secondaryButton(this, cx, top + 794, 'Home', 'home', () => this.scene.start('title'));

    if (won) sfx.win(); else if (data?.reason === 'time') sfx.fail(); else sfx.jam();
    title.setScale(0.7).setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 320, ease: 'Back.easeOut' });
    sc.setScale(0.8);
    this.tweens.add({ targets: sc, scale: 1, duration: 360, ease: 'Back.easeOut', delay: 120 });
  }
}
