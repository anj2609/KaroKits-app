/**
 * Boot: loads the five AdForge sprites by key (the kit has patched Phaser so a key with an
 * ad loads the ad, fitted to the sprite's size), wires the hub, then starts the title.
 */
import * as Phaser from 'phaser';
import ballUrl from '../../assets/sprites/ball.png';
import hoopSignUrl from '../../assets/sprites/hoop_sign.png';
import muralUrl from '../../assets/sprites/mural_wall.png';
import logoUrl from '../../assets/sprites/court_logo.png';
import bgUrl from '../../assets/sprites/court_bg.png';
import { STR, wireHub } from './shared';
import { CSS, PAL, SIZE, hazard, label, slab } from './style';

/** Loading scene (key `boot`). */
export class Boot extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const bw = 440;
    const bh = 36;
    const frame = this.add.graphics();
    slab(frame, W / 2, H / 2, bw + 8, bh + 8, PAL.concrete, { outline: 6, shadow: 6 });
    const bar = this.add.graphics();
    label(this, W / 2, H / 2 - 70, STR.loading, SIZE.body, { color: CSS.chalk, spacing: 2 });
    this.load.on(Phaser.Loader.Events.PROGRESS, (p: number) => {
      bar.clear();
      hazard(bar, W / 2, H / 2, bw, bh, { fill: p, stripe: 20 });
    });

    this.load.image('ball', ballUrl);
    this.load.image('hoop_sign', hoopSignUrl);
    this.load.image('mural_wall', muralUrl);
    this.load.image('court_logo', logoUrl);
    this.load.image('court_bg', bgUrl);
  }

  create(): void {
    wireHub(this.game);
    this.scene.start('title');
  }
}
