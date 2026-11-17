// Boot: loads every AdForge sprite under its manifest key (the kit has already told Phaser to load an
// advertiser's picture for any key that has one), then goes to the title.
import * as Phaser from 'phaser';
import drinkBottle from '../../assets/sprites/drink_bottle.png';
import giftBox from '../../assets/sprites/gift_box.png';
import coin from '../../assets/sprites/coin.png';
import signPlate from '../../assets/sprites/sign_plate.png';

export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  preload(): void {
    this.load.image('drink_bottle', drinkBottle);
    this.load.image('gift_box', giftBox);
    this.load.image('coin', coin);
    this.load.image('sign_plate', signPlate);
  }
  create(): void { this.scene.start('title'); }
}
