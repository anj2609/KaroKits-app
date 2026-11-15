/**
 * Pause (key `pause`), launched over play with `{ from: 'play' }`: asphalt dim at 70%, the
 * yellow slash band "PAUSED" wipes in, then Resume / Restart / Home / Settings. Resume, Restart and
 * Home are the same size (hub-rules: equal pause buttons): Resume main, the others secondary.
 * Escape, P, Space (and the hub back button) resume. Pauses `from` itself on create
 * (harmless if play already paused itself).
 */
import * as Phaser from 'phaser';
import { STR, goTo, onBack, sound, unlockAudio } from './shared';
import { BUTTON, DUR, EASE, PAL, iconButton, mainButton, secondaryButton, slashBand, slideIn } from './style';

/** Pause overlay scene. */
export class Pause extends Phaser.Scene {
  /** Public state for the checks. */
  state = { from: 'play' };
  private from = 'play';
  private closing = false;
  private root!: Phaser.GameObjects.Container;

  constructor() {
    super('pause');
  }

  create(data: { from?: string } = {}): void {
    const W = this.scale.width;
    const H = this.scale.height;
    this.from = data.from ?? 'play';
    this.state = { from: this.from };
    this.closing = false;
    if (this.scene.isActive(this.from)) this.scene.pause(this.from);

    const dim = this.add.rectangle(0, 0, W, H, PAL.asphalt, 0.7).setOrigin(0, 0).setInteractive();
    dim.setAlpha(0);
    this.tweens.add({ targets: dim, alpha: 1, duration: DUR.slide, ease: EASE.out });

    const bandY = Math.max(200, H / 2 - 250);
    const band = slashBand(this, W / 2, bandY, W + 120, 150, STR.paused);
    const resume = mainButton(this, W / 2, bandY + 190, STR.resume, () => this.resume());
    const restart = secondaryButton(this, W / 2, bandY + 322, STR.restart, () => this.restart(), BUTTON.main);
    const home = secondaryButton(this, W / 2, bandY + 454, STR.home, () => this.home(), BUTTON.main);
    const settings = iconButton(this, W / 2, bandY + 584, 'settings', () => this.settings());
    this.root = this.add.container(0, 0, [dim, band, resume, restart, home, settings]);

    slideIn(this, band, 'left');
    slideIn(this, resume, 'right', { delay: 60 });
    slideIn(this, restart, 'left', { delay: 100 });
    slideIn(this, home, 'right', { delay: 100 });
    settings.setAlpha(0);
    this.tweens.add({ targets: settings, alpha: 1, duration: DUR.slide, delay: 140, ease: EASE.out });

    this.input.once(Phaser.Input.Events.POINTER_DOWN, () => unlockAudio());
    this.input.keyboard?.on('keydown-P', () => this.resume());
    this.input.keyboard?.on('keydown-SPACE', () => this.resume());
    onBack(this, () => this.resume());
  }

  /** Resume play at once; the overlay eases out and stops itself. */
  private resume(): void {
    if (this.closing) return;
    this.closing = true;
    sound.tap();
    this.input.enabled = false;
    this.scene.resume(this.from);
    this.tweens.add({ targets: this.root, alpha: 0, duration: DUR.wipeOut, ease: EASE.in });
    this.time.delayedCall(DUR.wipeOut, () => {
      this.input.enabled = true;
      this.scene.stop();
    });
  }

  private restart(): void {
    if (this.closing) return;
    sound.tap();
    goTo(this, () => {
      this.scene.stop(this.from);
      this.scene.start('play');
    });
  }

  private home(): void {
    if (this.closing) return;
    sound.tap();
    goTo(this, () => {
      this.scene.stop(this.from);
      this.scene.start('title');
    });
  }

  private settings(): void {
    if (this.closing) return;
    sound.tap();
    this.scene.launch('settings', { from: 'pause' });
    this.scene.pause();
  }
}
