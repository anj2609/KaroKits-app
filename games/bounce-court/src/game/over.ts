/**
 * Game over (key `over`), data `{ score, best, newBest, swishes?, streak? }`: the match-day
 * "FINAL" poster card slams in over the court, the score counts up (300 ms), BEST below,
 * optional stat rows, the green "NEW BEST" spray tag + `sound.newBest()` when newBest.
 * RETRY (main) restarts play, HOME (secondary) goes to the title. Space retries; back = home.
 * Does not write the save: play owns `save.data.best`.
 */
import * as Phaser from 'phaser';
import { STR, drawCourt, fadeIn, goTo, onBack, sound, unlockAudio } from './shared';
import { CSS, DUR, EASE, PAL, SIZE, label, mainButton, newBestTag, panel, secondaryButton, slideIn, stamp } from './style';

/** What play passes to `over`. */
export interface OverData {
  score: number;
  best: number;
  newBest: boolean;
  /** Optional stat rows. */
  swishes?: number;
  streak?: number;
}

/** Game-over scene. */
export class Over extends Phaser.Scene {
  /** Public state for the checks. */
  state = { score: 0, best: 0, newBest: false };

  constructor() {
    super('over');
  }

  create(data: Partial<OverData> = {}): void {
    const W = this.scale.width;
    const H = this.scale.height;
    const score = Math.max(0, Math.floor(data.score ?? 0));
    const best = Math.max(score, Math.floor(data.best ?? 0));
    const newBest = Boolean(data.newBest);
    this.state = { score, best, newBest };

    drawCourt(this, { scrim: 0.7, mural: false });

    const rows: string[] = [];
    if (data.swishes !== undefined) rows.push(`${STR.swishes} ${data.swishes}`);
    if (data.streak !== undefined) rows.push(`${STR.streak} ${data.streak}`);
    const ch = 480 + rows.length * 56;
    const total = ch + 60 + 112 + 40 + 96;
    const top = Math.max(70, (H - 200 - total) / 2 + 30);
    const cy = top + ch / 2;

    const card = panel(this, W / 2, cy, 560, ch, { drips: PAL.yellow });
    card.add(label(this, 0, -ch / 2 + 70, STR.final, SIZE.heading, { color: CSS.chalk, spacing: 6, squeeze: true }));
    const digits = label(this, 0, -ch / 2 + 210, '0', SIZE.score, { color: CSS.yellow, stroke: 8, shadow: 6, squeeze: true });
    card.add(digits);
    card.add(label(this, 0, -ch / 2 + 340, `${STR.best} ${best}`, SIZE.heading, { color: CSS.chalk, squeeze: true }));
    rows.forEach((r, i) => card.add(label(this, 0, -ch / 2 + 410 + i * 56, r, SIZE.body + 8, { color: CSS.chalk, squeeze: true })));
    stamp(this, card, { shake: 4 });

    // Score flip counter: visual tween, final value guaranteed on the scene clock.
    const counter = { v: 0 };
    this.tweens.add({
      targets: counter,
      v: score,
      duration: DUR.countUp,
      delay: DUR.stamp,
      ease: EASE.out,
      onUpdate: () => digits.setText(String(Math.round(counter.v))),
    });
    this.time.delayedCall(DUR.stamp + DUR.countUp, () => {
      digits.setText(String(score));
      stamp(this, digits);
      if (newBest) {
        const tag = newBestTag(this, W / 2 + 150, cy - ch / 2 + 120, STR.newBest);
        tag.setDepth(10);
        sound.newBest();
      }
    });

    const by = cy + ch / 2 + 60 + 56;
    const retry = mainButton(this, W / 2, by, STR.retry, () => this.retry());
    const home = secondaryButton(this, W / 2, by + 56 + 40 + 48, STR.home, () => this.home());
    // Short slanted wipes from their final, centred spots; snapped there on the scene clock
    // so a slow or stepped frame can never leave a button off-centre or off-screen.
    slideIn(this, retry, 'right', { distance: 90 });
    slideIn(this, home, 'left', { distance: 90 });
    this.time.delayedCall(DUR.slide + 60, () => {
      for (const [b, y] of [[retry, by], [home, by + 144]] as const) {
        this.tweens.killTweensOf(b);
        b.setPosition(W / 2, y).setAlpha(1);
      }
    });
    fadeIn(this);

    this.input.once(Phaser.Input.Events.POINTER_DOWN, () => unlockAudio());
    this.input.keyboard?.on('keydown-SPACE', () => this.retry());
    this.input.keyboard?.on('keydown-ENTER', () => this.retry());
    onBack(this, () => this.home());
  }

  private retry(): void {
    unlockAudio();
    sound.tap();
    goTo(this, () => {
      this.scene.stop('play');
      this.scene.start('play');
    });
  }

  private home(): void {
    sound.tap();
    goTo(this, () => {
      this.scene.stop('play');
      this.scene.start('title');
    });
  }
}
