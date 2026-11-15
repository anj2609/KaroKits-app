// Popcorn Panic boot: loads every AdForge sprite under its manifest key with this.load.image (the kit
// has already told Phaser to load a brand's picture for any key that has one), the lobby backdrop
// (the game's own picture, never an ad slot), binds the sound to the hub's pause, then the title.
import * as Phaser from 'phaser';
import kernelRed from '../../assets/sprites/kernel_red.png';
import kernelGold from '../../assets/sprites/kernel_gold.png';
import kernelBlue from '../../assets/sprites/kernel_blue.png';
import kernelGreen from '../../assets/sprites/kernel_green.png';
import popcorn from '../../assets/sprites/popcorn.png';
import drinkCan from '../../assets/sprites/drink_can.png';
import ticket from '../../assets/sprites/ticket.png';
import coin from '../../assets/sprites/coin.png';
import star from '../../assets/sprites/star.png';
import lobby from '../../assets/backgrounds/lobby.png';
import { H, W } from '../kit';
import { C, sfx } from './style';

/** Every ad-able sprite: key (same as adforge/adforge-game.json) to file. */
export const SPRITES: Record<string, string> = {
  kernel_red: kernelRed,
  kernel_gold: kernelGold,
  kernel_blue: kernelBlue,
  kernel_green: kernelGreen,
  popcorn,
  drink_can: drinkCan,
  ticket,
  coin,
  star,
};

export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }

  preload(): void {
    // a thin marquee-gold loading bar on velvet
    this.cameras.main.setBackgroundColor(C.velvet);
    const bar = this.add.graphics();
    this.load.on('progress', (p: number) => {
      bar.clear();
      bar.fillStyle(C.velvetDeep, 1);
      bar.fillRoundedRect(W / 2 - 160, H / 2 - 8, 320, 16, 8);
      bar.fillStyle(C.gold, 1);
      bar.fillRoundedRect(W / 2 - 160, H / 2 - 8, Math.max(16, 320 * p), 16, 8);
    });
    for (const [key, url] of Object.entries(SPRITES)) this.load.image(key, url);
    this.load.image('lobby', lobby);
  }

  create(): void {
    sfx.bind(this.game);
    this.scene.start('title');
  }
}
