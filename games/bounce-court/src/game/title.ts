/**
 * Title (key `title`): the match-day poster. Court with mural, stacked "BOUNCE / COURT",
 * the ball idle-bouncing inside its hi-vis ring, BEST on a taped card, PLAY, and icon
 * buttons for settings and sound. Back / Escape asks "Leave game?". Space / Enter plays.
 * Layout is relative to the floor line (H - 200) and the top edge, so it fits 720x1000 up.
 */
import * as Phaser from 'phaser';
import { exitToHub } from '../kit';
import { STR, drawCourt, fadeIn, goTo, onBack, save, sound, unlockAudio } from './shared';
import {
  CSS,
  DUR,
  EASE,
  MOTION,
  PAL,
  SIZE,
  type StyleButton,
  iconButton,
  label,
  mainButton,
  panel,
  secondaryButton,
  slideIn,
  stamp,
  title,
} from './style';

/** Ball display size on the title (diameter) and its ring radius ceil(r*sqrt2)+2. */
const BALL_D = 70;
const RING_R = Math.ceil((BALL_D / 2) * Math.SQRT2) + 2;
/** Idle bounce height (px) and half-period (ms). */
const BOUNCE_H = 70;
const BOUNCE_MS = 380;

/** Title scene. */
export class Title extends Phaser.Scene {
  /** Public state for the checks. */
  state = { best: 0, confirm: false };

  private ball!: Phaser.GameObjects.Image;
  private ring!: Phaser.GameObjects.Graphics;
  private shadow!: Phaser.GameObjects.Ellipse;
  private floorY = 0;
  private soundBtn!: StyleButton;
  private confirm: Phaser.GameObjects.Container | null = null;

  constructor() {
    super('title');
  }

  create(): void {
    const W = this.scale.width;
    this.state = { best: save.data.best, confirm: false };
    this.confirm = null;
    // Floor up: PLAY band (F-136..F-6), 10 px gap, whole mural (bottom frame at F-146), title above.
    const H = this.scale.height;
    const F0 = H - 200;
    const F = drawCourt(this, { scrim: 0.45, mural: true, muralBottom: F0 - 156 });
    this.floorY = F;

    // Top bar: settings (left), BEST card (centre), sound (right).
    const settingsBtn = iconButton(this, 72, 80, 'settings', () => this.openSettings());
    this.soundBtn = iconButton(this, W - 72, 80, 'sound', () => this.toggleSound());
    this.refreshSound();
    const bestCard = panel(this, W / 2, 84, 280, 84, { outlineColor: PAL.concreteMid });
    bestCard.add(label(this, 0, 4, `${STR.best} ${save.data.best}`, SIZE.heading - 12, { color: CSS.chalk, squeeze: true }));

    // Title stack above the mural's top frame (mural image F-516..F-156).
    const t1y = Math.max(190, F - 706);
    const t1 = title(this, W / 2, t1y, STR.title1);
    const t2 = title(this, W / 2, t1y + 110, STR.title2);
    // PLAY on its own asphalt band below the mural's bottom frame, just above the floor line.
    const bandTop = F - 136;
    const bandH = 130;
    const playY = bandTop + bandH / 2;
    const band = this.add.graphics();
    band.fillStyle(PAL.asphalt, 0.88);
    band.fillRect(0, bandTop, W, bandH);
    band.fillStyle(PAL.yellow, 1);
    band.fillRect(0, bandTop, W, 6);
    const play = mainButton(this, W / 2, playY, STR.play, () => this.start());
    // The idle ball bounces on the floor line at the right, clear of PLAY and the mural text.
    const ballX = W - 62;

    this.shadow = this.add.ellipse(ballX, F + 2, BALL_D, 14, PAL.asphalt, 0.6);
    this.ball = this.add.image(ballX, F - BALL_D / 2, 'ball').setDisplaySize(BALL_D, BALL_D);
    this.ring = this.add.graphics();
    this.ring.lineStyle(4, PAL.yellow, 1);
    this.ring.strokeCircle(0, 0, RING_R);
    this.ring.lineStyle(3, PAL.asphalt, 1);
    this.ring.strokeCircle(0, 0, RING_R + 3.5);
    this.startBounce();

    // Arrivals: stamps and slanted wipes, eased.
    stamp(this, t1);
    stamp(this, t2, { delay: 70 });
    slideIn(this, play, 'right', { delay: 120 });
    slideIn(this, bestCard, 'left', { distance: 400 });
    for (const b of [settingsBtn, this.soundBtn]) {
      b.setAlpha(0);
      this.tweens.add({ targets: b, alpha: 1, duration: DUR.slide, delay: 140, ease: EASE.out });
    }
    fadeIn(this);

    // Audio unlocks on the first gesture.
    this.input.once(Phaser.Input.Events.POINTER_DOWN, () => unlockAudio());
    this.input.keyboard?.on('keydown-SPACE', () => this.start());
    this.input.keyboard?.on('keydown-ENTER', () => this.start());
    onBack(this, () => (this.confirm ? this.closeConfirm() : this.openConfirm()));
    this.events.on(Phaser.Scenes.Events.RESUME, () => this.refreshSound());
  }

  update(_t: number, dt: number): void {
    const b = this.ball;
    this.ring.setPosition(b.x, b.y);
    if (!MOTION.reduced) b.rotation += dt * 0.0025;
    const h = Phaser.Math.Clamp((this.floorY - BALL_D / 2 - b.y) / BOUNCE_H, 0, 1);
    this.shadow.setScale(1 - 0.45 * h, 1 - 0.45 * h).setAlpha(0.6 - 0.35 * h);
  }

  /** Idle bounce: up with Quad out, down mirrored (gravity), squash 0.85 on each landing. */
  private startBounce(): void {
    if (MOTION.reduced) return;
    const rx = this.ball.scaleX;
    const ry = this.ball.scaleY;
    const restY = this.ball.y;
    this.tweens.add({
      targets: this.ball,
      y: restY - BOUNCE_H,
      duration: BOUNCE_MS,
      ease: 'Quad.easeOut',
      yoyo: true,
      repeat: -1,
      onRepeat: () => {
        this.tweens.add({
          targets: this.ball,
          scaleX: rx * 1.12,
          scaleY: ry * 0.85,
          duration: 50,
          yoyo: true,
          ease: EASE.pop,
          onComplete: () => this.ball.setScale(rx, ry),
        });
      },
    });
  }

  private start(): void {
    if (this.confirm) return;
    unlockAudio();
    sound.tap();
    goTo(this, () => this.scene.start('play'));
  }

  private openSettings(): void {
    if (this.confirm) return;
    unlockAudio();
    sound.tap();
    this.scene.launch('settings', { from: 'title' });
    this.scene.pause();
  }

  /** The title's sound icon switches all audio (effects and music) together. */
  private toggleSound(): void {
    unlockAudio();
    const on = !(save.data.sfx || save.data.music);
    save.write({ sfx: on, music: on });
    sound.setSfx(on);
    sound.setMusic(on);
    this.refreshSound();
    sound.tap();
  }

  private refreshSound(): void {
    this.soundBtn.setToggled(save.data.sfx || save.data.music);
  }

  /** "Leave game?" card over a dim; LEAVE exits to the hub, STAY closes. */
  private openConfirm(): void {
    if (this.confirm) return;
    sound.tap();
    const W = this.scale.width;
    const H = this.scale.height;
    const root = this.add.container(0, 0).setDepth(500);
    const dim = this.add.rectangle(0, 0, W, H, PAL.asphalt, 0.7).setOrigin(0, 0).setInteractive();
    dim.setAlpha(0);
    this.tweens.add({ targets: dim, alpha: 1, duration: DUR.slide, ease: EASE.out });
    const card = panel(this, W / 2, H / 2, 560, 420, { halftone: true });
    card.add(label(this, 0, -130, STR.leaveAsk, SIZE.heading, { color: CSS.yellow, stroke: 6, squeeze: true }));
    const yes = mainButton(this, 0, 0, STR.leave, () => {
      sound.tap();
      exitToHub();
      this.closeConfirm();
    });
    const no = secondaryButton(this, 0, 130, STR.stay, () => {
      sound.tap();
      this.closeConfirm();
    });
    card.add([yes, no]);
    root.add([dim, card]);
    slideIn(this, card, 'right');
    this.confirm = root;
    this.state.confirm = true;
  }

  private closeConfirm(): void {
    const c = this.confirm;
    if (!c) return;
    this.confirm = null;
    this.state.confirm = false;
    this.tweens.add({ targets: c, alpha: 0, duration: DUR.wipeOut, ease: EASE.in });
    this.time.delayedCall(DUR.wipeOut, () => c.destroy());
  }
}
