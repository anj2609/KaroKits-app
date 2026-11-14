/**
 * Settings (key `settings`), launched over title or pause with `{ from }` (that scene pauses
 * itself): taped card with toggles for sound effects, music and vibration, saved to `save`
 * and applied at once. Close (X, DONE, Escape, back) resumes `from` and stops this scene.
 */
import * as Phaser from 'phaser';
import { STR, buzz, onBack, save, sound, unlockAudio } from './shared';
import {
  CSS,
  DUR,
  EASE,
  PAL,
  SIZE,
  type StyleButton,
  iconButton,
  label,
  mainButton,
  panel,
  slideIn,
} from './style';

type Toggle = 'sfx' | 'music' | 'vibrate';

/** Settings overlay scene. */
export class Settings extends Phaser.Scene {
  /** Public state for the checks. */
  state = { from: 'title' };
  private from = 'title';
  private closing = false;
  private root!: Phaser.GameObjects.Container;

  constructor() {
    super('settings');
  }

  create(data: { from?: string } = {}): void {
    const W = this.scale.width;
    const H = this.scale.height;
    this.from = data.from ?? 'title';
    this.state = { from: this.from };
    this.closing = false;

    const dim = this.add.rectangle(0, 0, W, H, PAL.asphalt, 0.75).setOrigin(0, 0).setInteractive();
    dim.setAlpha(0);
    this.tweens.add({ targets: dim, alpha: 1, duration: DUR.slide, ease: EASE.out });

    const ch = 720;
    const card = panel(this, W / 2, H / 2, 580, ch, { halftone: true });
    card.add(label(this, -40, -ch / 2 + 70, STR.settings, SIZE.heading, { color: CSS.yellow, stroke: 6, squeeze: true }));
    card.add(iconButton(this, 210, -ch / 2 + 70, 'close', () => this.close()));
    this.row(card, -150, STR.sound, 'sfx', 'sound');
    this.row(card, -30, STR.music, 'music', 'music');
    this.row(card, 90, STR.vibration, 'vibrate', 'vibrate');
    card.add(mainButton(this, 0, ch / 2 - 80, STR.done, () => this.close()));
    this.root = this.add.container(0, 0, [dim, card]);
    slideIn(this, card, 'right');

    this.input.once(Phaser.Input.Events.POINTER_DOWN, () => unlockAudio());
    onBack(this, () => this.close());
  }

  /** One toggle row: label left, ON/OFF state, icon toggle right. */
  private row(card: Phaser.GameObjects.Container, y: number, text: string, key: Toggle, icon: 'sound' | 'music' | 'vibrate'): void {
    card.add(label(this, -230, y, text, SIZE.button - 4, { color: CSS.chalk, originX: 0, squeeze: true }));
    const state = label(this, 90, y, '', SIZE.body, { color: CSS.yellow, squeeze: true });
    let btn: StyleButton | null = null;
    const show = (): void => {
      const on = save.data[key];
      state.setText(on ? STR.on : STR.off).setColor(on ? CSS.yellow : CSS.concreteMid);
      btn?.setToggled(on);
    };
    btn = iconButton(this, 200, y, icon, () => {
      const on = !save.data[key];
      save.write({ [key]: on } as Partial<Record<Toggle, boolean>>);
      if (key === 'sfx') sound.setSfx(on);
      if (key === 'music') sound.setMusic(on);
      if (key === 'vibrate' && on) buzz(30);
      show();
      sound.tap();
    });
    card.add([state, btn]);
    show();
  }

  private close(): void {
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
}
