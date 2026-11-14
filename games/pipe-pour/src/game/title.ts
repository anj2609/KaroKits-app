// Title: the café wall with its poster, the tap pouring into the cup, and Play.
import * as Phaser from 'phaser';
import { W, H, inHub, exitToHub } from '../kit';
import { backdrop } from './backdrop';
import { LEVELS, progress } from './progress';
import { C, cafeButton, iconButton, label, sfx, star } from './style';

export class Title extends Phaser.Scene {
  constructor() { super('title'); }
  create() {
    backdrop(this);
    const title = label(this, W / 2, H * 0.12, 'Pipe Pour', 104, C.walnut, C.cream).setScale(0.7).setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 360, ease: 'Back.easeOut' });
    label(this, W / 2, H * 0.12 + 78, 'slide the pipes, pour the drink', 30, C.walnut, C.cream);

    // scenery scales with the screen's height so short phones are not crowded
    const k = Phaser.Math.Clamp((H - 1000) / 560, 0.62, 1);
    // the poster on the wall (an AdForge sprite), hung slightly crooked
    const poster = this.add.image(W / 2, H * 0.34, 'poster').setDisplaySize(450 * k, 300 * k).setAngle(-2);
    this.tweens.add({ targets: poster, angle: 1, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // the tap pouring into the cup (both AdForge sprites)
    const tapY = H * 0.55, cupY = H * 0.68;
    this.add.image(W / 2, tapY, 'tap').setDisplaySize(170 * k, 170 * k);
    const stream = this.add.rectangle(W / 2, tapY + 80 * k, 14 * k, 0, C.water).setOrigin(0.5, 0);
    this.tweens.add({ targets: stream, height: Math.max(0, cupY - tapY - 160 * k), duration: 700, ease: 'Sine.easeIn', delay: 400 });
    const cup = this.add.image(W / 2, cupY, 'cup').setDisplaySize(190 * k, 190 * k);
    this.tweens.add({ targets: cup, scaleX: cup.scaleX * 1.04, scaleY: cup.scaleY * 0.96, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // stars so far
    const sg = this.add.graphics(); star(sg, W / 2 - 70, H * 0.775, 18, true);
    label(this, W / 2 + 10, H * 0.775, `${progress.totalStars()} / ${LEVELS.length * 3}`, 32, C.walnut, C.cream);

    const play = cafeButton(this, W / 2, H * 0.86, 'PLAY', () => this.go('play', { level: progress.next() }), { w: 380, h: 124, size: 56 });
    this.tweens.add({ targets: play, scale: 1.04, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    iconButton(this, W / 2 - 250, H * 0.86, 'levels', () => this.go('select'), { face: C.walnut, edge: C.walnutD, r: 40 });
    const snd = iconButton(this, W / 2 + 250, H * 0.86, progress.sound ? 'sound' : 'mute', () => {
      progress.sound = !progress.sound; sfx.on = progress.sound;
      (snd as unknown as { setGlyph(g: string): void }).setGlyph(progress.sound ? 'sound' : 'mute');
    }, { face: C.walnut, edge: C.walnutD, r: 40 });
    if (inHub()) iconButton(this, 70, 70, 'back', () => exitToHub(), { face: C.walnut, edge: C.walnutD, r: 36 });

    this.input.keyboard?.once('keydown-SPACE', () => this.go('play', { level: progress.next() }));
    this.cameras.main.fadeIn(200, 0xfb, 0xf3, 0xe6);
  }
  private go(scene: string, data?: object) {
    this.cameras.main.fadeOut(160, 0xfb, 0xf3, 0xe6);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(scene, data));
  }
}
