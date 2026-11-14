// Boot: loads the three ad-able sprites by their AdForge keys (the kit's patched loader swaps in an
// ad when one is booked), makes the paper grain tile, applies saved sound settings, opens the title.
import * as Phaser from 'phaser';
import balloonUrl from '../../assets/sprites/balloon.png';
import bannerUrl from '../../assets/sprites/top_banner.png';
import skyUrl from '../../assets/sprites/sky_backdrop.png';
import { applySoundSettings, makeGrain } from './style';

/** Scene 'boot': loads assets, then starts 'title'. */
export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }

  preload(): void {
    this.load.image('balloon', balloonUrl);
    this.load.image('top_banner', bannerUrl);
    this.load.image('sky_backdrop', skyUrl);
  }

  create(): void {
    makeGrain(this);
    applySoundSettings();
    this.scene.start('title');
  }
}
