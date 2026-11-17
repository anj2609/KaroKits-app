// How to play: 3 one-line steps, each with a small picture from the game's own sprites, one big
// `play` button (Kit flow: closeHowto). No onBack: the kit returns to the title.
import * as Phaser from 'phaser';
import { H, W, closeHowto } from '../kit';
import { C, CAR_COLORS, EDGE, HEX, drawChevron, label, mainButton, marquee, nightLot, panel, rewardDisc, tubeRect } from './style';

const ANGLE = { right: 0, down: Math.PI / 2 } as const;

export class Howto extends Phaser.Scene {
  constructor() { super('howto'); }

  /** A neon bay plate with the car sprite and its arrow, centred on (x, y). */
  private miniCar(x: number, y: number, size: number, colorIndex: number, angle = 0): void {
    const k = CAR_COLORS[colorIndex];
    const g = this.add.graphics();
    g.fillStyle(k.body, 1).fillRoundedRect(x - size / 2, y - size / 2, size, size, size * 0.2);
    tubeRect(g, x, y, size, size, size * 0.2, k.color, 3);
    this.add.image(x, y, 'car').setDisplaySize(size * 0.78, size * 0.78).setAngle(Phaser.Math.RadToDeg(angle));
    const c = Math.cos(angle), s = Math.sin(angle);
    drawChevron(g, x + c * size * 0.34, y + s * size * 0.34, size * 0.22, angle, C.cream, 3);
  }

  create() {
    nightLot(this, { bays: false });
    marquee(this, W / 2, EDGE + 90, 'How to play', 80);

    const pitch = 180 + Math.max(0, H - 1000) * 0.1;
    const top = 300 + Math.max(0, H - 1000) * 0.05;
    const steps = ['Tap a car to send it along its arrow.', 'Touching, same colour and way: convoy!', 'A full exit road ends the round.'];
    steps.forEach((text, i) => {
      const y = top + i * pitch;
      panel(this, W / 2, y, W - 2 * EDGE - 16, 156, { accent: [C.lime, C.cyan, C.rose][i] });
      const px = 170;
      if (i === 0) {
        this.miniCar(px - 20, y, 96, 0, 0);
        const g = this.add.graphics();
        g.lineStyle(4, C.cream, 0.5).lineBetween(px + 40, y, px + 80, y);
        drawChevron(g, px + 84, y, 24, 0, C.cream, 5);
      } else if (i === 1) {
        this.miniCar(px - 60, y, 84, 1, 0);
        this.miniCar(px + 28, y, 84, 1, 0);
        const g = this.add.graphics();
        g.lineStyle(6, C.lime, 1).lineBetween(px - 18, y, px - 14, y);
        g.fillStyle(C.lime, 1).fillCircle(px - 16, y, 7);
        rewardDisc(this, px + 92, y - 40, 'popcorn', 56, C.amber);
      } else {
        const g = this.add.graphics();
        for (let s = 0; s < 6; s++) {
          const sx = px - 100 + s * 40;
          g.fillStyle(C.night, 1).fillRoundedRect(sx - 18, y - 18, 36, 36, 8);
          tubeRect(g, sx, y, 36, 36, 8, s < 5 ? C.rose : C.stall, 2);
          if (s < 5) this.add.image(sx, y, 'car').setDisplaySize(30, 30);
        }
        g.fillStyle(C.rose, 1);
        for (let s = 0; s < 6; s++) g.fillCircle(px - 100 + s * 40, y + 38, 5);
      }
      label(this, 300, y, text, { size: 30, align: 'left', originX: 0, wrap: W - 300 - EDGE - 24 });
    });

    mainButton(this, W / 2, H - 130, 'Got it', 'play', () => closeHowto(this));
  }
}
void HEX;
