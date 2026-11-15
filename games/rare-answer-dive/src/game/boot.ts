// Boot: loads every picture the game draws. The AdForge sprites (balloon, gem, mascot, lantern) are
// loaded with this.load.image under the same key as adforge/adforge-game.json, so the kit can swap in
// a sponsor's picture fitted to the sprite's size. sub and backdrop are the game's own art (never ads).
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import { C } from './style';
import balloon from '../../assets/sprites/balloon.png';
import gem from '../../assets/sprites/gem.png';
import mascot from '../../assets/sprites/mascot.png';
import lantern from '../../assets/sprites/lantern.png';
import sub from '../../assets/sprites/sub.png';
import backdrop from '../../assets/sprites/backdrop.png';

/** The ad sprite keys (same as adforge/adforge-game.json). */
export const AD_KEYS = ['balloon', 'gem', 'mascot', 'lantern'] as const;

export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }

  preload() {
    // a quiet cyan loading line on abyss
    this.cameras.main.setBackgroundColor(C.abyss);
    const track = this.add.rectangle(W / 2, H / 2, 360, 6, C.deep).setOrigin(0.5);
    const bar = this.add.rectangle(W / 2 - 180, H / 2, 1, 6, C.cyan).setOrigin(0, 0.5);
    this.load.on('progress', (v: number) => { bar.width = Math.max(1, 360 * v); });
    this.load.once('complete', () => { track.destroy(); bar.destroy(); });

    this.load.image('balloon', balloon);
    this.load.image('gem', gem);
    this.load.image('mascot', mascot);
    this.load.image('lantern', lantern);
    this.load.image('sub', sub);
    this.load.image('backdrop', backdrop);
  }

  create() { this.scene.start('title'); }
}
