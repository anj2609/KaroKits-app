// The café backdrop (an AdForge sprite) covering the screen, with an optional cream wash so the
// foreground stays readable whatever a sponsor puts there.
import * as Phaser from 'phaser';
import { C } from './style';

export function backdrop(scene: Phaser.Scene, wash = 0): void {
  const { width: w, height: h } = scene.scale;
  const bg = scene.add.image(w / 2, h / 2, 'cafe_bg');
  bg.setScale(Math.max(w / bg.width, h / bg.height));
  if (wash > 0) scene.add.rectangle(w / 2, h / 2, w, h, C.cream, wash);
}
