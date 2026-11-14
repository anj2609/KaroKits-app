// The win card over the board: the "Delicious!" ribbon (AdForge sprite), the full cup (AdForge
// sprite), stars popping in one by one, moves vs best, Next / Replay / Levels.
import * as Phaser from 'phaser';
import { W, H, vibrate } from '../kit';
import { LEVELS } from './progress';
import { C, block, cafeButton, iconButton, label, sfx, star } from './style';

export class Win extends Phaser.Scene {
  state = { stars: 0 };
  constructor() { super('win'); }
  create(d: { level: number; moves: number; best: number; stars: number; newBest: boolean }) {
    this.state = { stars: d.stars };
    const dim = this.add.rectangle(W / 2, H / 2, W, H, C.walnutD, 0).setInteractive();
    this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 220 });
    const cy = H * 0.53;
    const card = this.add.container(W / 2, cy + 80).setAlpha(0);
    const g = this.add.graphics();
    block(g, -300, -380, 600, 760, C.cream, C.latte, C.cream, 44);
    card.add(g);
    const banner = this.add.image(0, -380, 'win_banner').setDisplaySize(640, 160);
    const cup = this.add.image(0, -170, 'cup').setDisplaySize(230, 230);
    card.add([banner, cup]);
    card.add(label(this, 0, 90, `Solved in ${d.moves} moves`, 36, C.walnut));
    card.add(label(this, 0, 136, d.stars === 3 ? 'perfect pour!' : `the best pour takes ${d.best}`, 26, C.terraD));
    const last = d.level >= LEVELS.length - 1;
    card.add(cafeButton(this, 0, 240, last ? 'LEVELS' : 'NEXT', () => this.go(last ? 'select' : 'play', last ? undefined : { level: d.level + 1 }), { w: 340, h: 110, size: 46 }));
    card.add(iconButton(this, -210, 240, 'restart', () => this.go('play', { level: d.level }), { r: 40 }));
    card.add(iconButton(this, 210, 240, 'levels', () => this.go('select'), { face: C.walnut, edge: C.walnutD, r: 40 }));
    this.tweens.add({ targets: card, y: cy, alpha: 1, duration: 340, ease: 'Back.easeOut' });

    sfx.jingle(); vibrate(20);
    for (let k = 0; k < 3; k++) {
      this.time.delayedCall(450 + k * 260, () => {
        const filled = k < d.stars;
        const s = this.add.graphics({ x: -110 + k * 110, y: -12 });
        star(s, 0, 0, 44, filled);
        card.add(s);
        if (filled) {
          sfx.starPop(k);
          s.setScale(0.2); this.tweens.add({ targets: s, scale: 1, duration: 260, ease: 'Back.easeOut' });
          const em = this.add.particles(W / 2 - 110 + k * 110, cy - 12, 'drop', {
            speed: { min: 80, max: 220 }, angle: { min: 0, max: 360 }, lifespan: 500, scale: { start: 0.7, end: 0 }, tint: [C.gold, 0xffffff], emitting: false,
          });
          em.explode(12);
        }
      });
    }
  }
  private go(scene: string, data?: object) {
    this.scene.stop('play');
    this.scene.start(scene, data);
  }
}
