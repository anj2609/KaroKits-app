// Loads the art (ad-able sprites by their AdForge keys: the kit has already pointed Phaser at any
// booked ads), draws the board pieces, then opens the title, or a level straight away with ?level=N.
import * as Phaser from 'phaser';
import { params } from '../hook';
import cup from '../../assets/sprites/cup.png';
import tap from '../../assets/sprites/tap.png';
import poster from '../../assets/sprites/poster.png';
import winBanner from '../../assets/sprites/win_banner.png';
import cafeBg from '../../assets/sprites/cafe_bg.png';
import { LEVELS } from './progress';
import { C } from './style';
import { makeTileTextures } from './tiles';
import { sfx } from './style';
import { progress } from './progress';

export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  preload() {
    const { width: w, height: h } = this.scale;
    const bar = this.add.graphics();
    this.load.on('progress', (p: number) => {
      bar.clear(); bar.fillStyle(C.walnut, 0.25); bar.fillRoundedRect(w / 2 - 150, h / 2, 300, 18, 9);
      bar.fillStyle(C.terra, 1); bar.fillRoundedRect(w / 2 - 150, h / 2, 300 * p, 18, 9);
    });
    this.load.image('cup', cup);
    this.load.image('tap', tap);
    this.load.image('poster', poster);
    this.load.image('win_banner', winBanner);
    this.load.image('cafe_bg', cafeBg);
  }
  create() {
    makeTileTextures(this);
    sfx.on = progress.sound;
    window.addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
    const asked = Number(params.get('level'));
    if (asked >= 1 && asked <= LEVELS.length) this.scene.start('play', { level: asked - 1 });
    else this.scene.start('title');
  }
}
