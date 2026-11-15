// Popcorn Panic title: the lobby backdrop, a marquee logo, the bucket on its stand, best score,
// Play, the sound / music / vibration toggles and (inside the hub) the back-to-hub button.
// No onBack: on the home screen the kit leaves to the hub.
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import {
  C, EDGE, HEX, TOUCH, Bulbs, Marquee, drawFluff, drawLobby, drawKernelMark, fmt, hubBackButton, label,
  mainButton, progressStore, roundRectPoints, settingToggle, sfx,
} from './style';

export const LOBBY_KEY = 'lobby';

/** The lobby backdrop: the game's own picture when loaded (cover), the drawn lobby otherwise. */
export function lobbyBackdrop(scene: Phaser.Scene): void {
  if (scene.textures.exists(LOBBY_KEY)) {
    const img = scene.add.image(W / 2, H / 2, LOBBY_KEY).setDepth(-100);
    const s = Math.max(W / img.width, H / img.height);
    img.setScale(s);
  } else {
    drawLobby(scene, W, H);
  }
}

export class Title extends Phaser.Scene {
  constructor() { super('title'); }

  create(): void {
    sfx.bind(this.game);
    sfx.startMusic();
    lobbyBackdrop(this);
    hubBackButton(this);

    const best = progressStore.load().best;

    // logo marquee, kept below the back-to-hub button's row
    const logoY = Math.max(H * 0.19, EDGE + TOUCH + 16 + 104);
    const mq = new Marquee(this, W / 2, logoY, 560, 208);
    mq.bulbs.chase(140);
    label(this, W / 2, logoY - 42, 'Popcorn', 'logo', { size: 66 });
    label(this, W / 2, logoY + 44, 'Panic!', 'logo', { size: 66, color: HEX.cream, strokeColor: HEX.emberHot });

    // bucket on a stand with fluff and kernel marks around it
    const bucketY = H * 0.47;
    const stand = this.add.graphics();
    stand.fillStyle(C.black, 0.3);
    stand.fillEllipse(W / 2, bucketY + 112, 300, 40);
    stand.fillStyle(C.velvetDeep, 1);
    stand.fillRoundedRect(W / 2 - 130, bucketY + 92, 260, 28, 12);
    stand.lineStyle(3, C.gold, 0.8);
    stand.strokeRoundedRect(W / 2 - 130, bucketY + 92, 260, 28, 12);
    stand.fillStyle(C.gold, 0.12);
    stand.fillCircle(W / 2, bucketY, 150);
    const ring = new Bulbs(this, roundRectPoints(W / 2 - 150, bucketY - 150, 300, 300, 150, 30), 5);
    ring.chase(180);
    if (this.textures.exists('popcorn')) {
      this.add.image(W / 2, bucketY, 'popcorn').setDisplaySize(200, 200);
    }
    const deco = this.add.graphics();
    [[-200, -60, 0], [210, -30, 1], [-180, 70, 2], [196, 84, 3]].forEach(([dx, dy, s]) => drawFluff(deco, W / 2 + dx, bucketY + dy, 22, s));
    drawKernelMark(deco, 'red', W / 2 - 236, bucketY + 10, 22);
    drawKernelMark(deco, 'gold', W / 2 + 240, bucketY + 30, 22);
    drawKernelMark(deco, 'blue', W / 2 - 140, bucketY - 130, 20);
    drawKernelMark(deco, 'green', W / 2 + 150, bucketY - 120, 20);
    this.tweens.add({ targets: deco, y: -8, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // best score strip
    const bestY = H * 0.635;
    new Marquee(this, W / 2, bestY, 360, 104);
    label(this, W / 2, bestY - 22, 'Best', 'label');
    label(this, W / 2, bestY + 16, fmt(best), 'score', { size: 40 }).setName('best');

    // play
    const playY = H * 0.75;
    const play = mainButton(this, W / 2, playY, 'Play', () => this.scene.start('play', {}), { w: 420, h: 104, icon: 'play', fontSize: 36 });
    play.setName('play');
    this.tweens.add({ targets: play, scale: 1.04, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // toggles
    const tY = H - EDGE - TOUCH / 2 - 8;
    settingToggle(this, W / 2 - 130, tY, 'sound');
    settingToggle(this, W / 2, tY, 'music');
    settingToggle(this, W / 2 + 130, tY, 'vibration');

    this.input.keyboard?.once('keydown-SPACE', () => this.scene.start('play', {}));
  }
}
