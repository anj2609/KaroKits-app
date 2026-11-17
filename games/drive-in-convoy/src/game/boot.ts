// Loads every sprite by its AdForge key (the kit swaps in a brand's picture for any key that has one),
// plus the game's own backdrop (never an ad slot).
import * as Phaser from 'phaser';
import car from '../../assets/sprites/car.png';
import popcorn from '../../assets/sprites/popcorn.png';
import coin from '../../assets/sprites/coin.png';
import poster from '../../assets/sprites/poster.png';
import backdrop from '../../assets/sprites/backdrop.png';

export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  preload() {
    this.load.image('car', car);
    this.load.image('popcorn', popcorn);
    this.load.image('coin', coin);
    this.load.image('poster', poster);
    this.load.image('backdrop', backdrop);
  }
  create() { this.scene.start('title'); }
}
