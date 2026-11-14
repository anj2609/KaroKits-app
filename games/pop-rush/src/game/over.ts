// Game over: a ticket card drifts down with "Party's over", the score huge (counts up, visual only:
// the real number is in `state` at once), best, a gold "New best!" stamp when beaten, Again / Home.
import * as Phaser from 'phaser';
import { drawSky, fadeInPaper } from './backdrop';
import { STR } from './strings';
import {
  GOLD, INK, INK_CSS, MISPRINT, TEXT_SIZE, buzz, label, mainButton, secondaryButton, sound, ticketPanel,
} from './style';

/** What 'play' passes to 'over'. */
export interface OverData { score: number; best: number; newBest: boolean }

/** Scene 'over'. */
export class Over extends Phaser.Scene {
  /** The result, set immediately (the count-up is only visual). */
  state: OverData = { score: 0, best: 0, newBest: false };
  private leaving = false;

  constructor() { super('over'); }

  create(data: Partial<OverData>): void {
    const w = this.scale.width;
    const h = this.scale.height;
    this.state = { score: data.score ?? 0, best: data.best ?? 0, newBest: data.newBest ?? false };
    this.leaving = false;
    drawSky(this);

    // card: sized to its content, centred in the space above the buttons (stamp room above it)
    const cardW = 600, cardH = 420;
    const buttonsTop = h - 300 - 70;
    const cardY = Math.max(cardH / 2 + 110, (110 + buttonsTop) / 2);
    const card = ticketPanel(this, w / 2, cardY, cardW, cardH).setDepth(20);
    card.add(label(this, 0, -140, STR.partyOver, { size: TEXT_SIZE.heading, color: INK_CSS.grape }));
    const scoreText = label(this, 0, -10, '0', {
      size: TEXT_SIZE.score * 1.6, font: 'num', color: INK_CSS.teal, misprint: true,
    });
    card.add(scoreText);
    card.add(label(this, 0, 135, STR.best(this.state.best), { size: TEXT_SIZE.heading * 0.8, font: 'num', color: INK_CSS.ink }));

    card.setAlpha(0).y -= 60;
    this.tweens.add({ targets: card, alpha: 1, y: card.y + 60, duration: 260, ease: 'Cubic.easeOut' });
    const counter = { v: 0 };
    this.tweens.add({
      targets: counter, v: this.state.score, duration: Math.min(900, 300 + this.state.score * 12), delay: 200,
      ease: 'Cubic.easeOut',
      onUpdate: () => scoreText.setText(String(Math.round(counter.v))),
      onComplete: () => scoreText.setText(String(this.state.score)),
    });

    // stamp tilted over the card's top-right corner, above the heading
    if (this.state.newBest) this.stamp(w / 2 + cardW / 2 - 140, cardY - cardH / 2 - 20);

    // buttons: from the bottom
    const retry = mainButton(this, w / 2, h - 300, STR.retry, () => this.go('play'));
    const home = secondaryButton(this, w / 2, h - 160, STR.home, () => this.go('title'));
    retry.container.setDepth(21);
    home.container.setDepth(21);
    for (const [i, o] of [retry.container, home.container].entries()) {
      o.setAlpha(0).y += 24;
      this.tweens.add({ targets: o, alpha: 1, y: o.y - 24, duration: 240, delay: 260 + i * 60, ease: 'Cubic.easeOut' });
    }

    this.input.keyboard?.on('keydown-SPACE', () => this.go('play'));

    const onPause = () => sound.suspend();
    const onResume = () => sound.resume();
    this.game.events.on('hub-pause', onPause);
    this.game.events.on('hub-resume', onResume);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('hub-pause', onPause);
      this.game.events.off('hub-resume', onResume);
    });

    fadeInPaper(this);
  }

  /** The gold "New best!" stamp: printed slightly rotated, lands with Back.easeOut. */
  private stamp(x: number, y: number): void {
    const c = this.add.container(x, y).setDepth(25);
    const g = this.add.graphics();
    const sw = 290, sh = 84;
    g.fillStyle(GOLD.deep, 1).fillRoundedRect(-sw / 2 + MISPRINT.x, -sh / 2 + MISPRINT.y, sw, sh, 12);
    g.fillStyle(GOLD.main, 1).fillRoundedRect(-sw / 2, -sh / 2, sw, sh, 12);
    g.lineStyle(4, INK.ink, 1).strokeRoundedRect(-sw / 2, -sh / 2, sw, sh, 12);
    g.lineStyle(3, INK.ink, 1).strokeRoundedRect(-sw / 2 + 8, -sh / 2 + 8, sw - 16, sh - 16, 8);
    c.add([g, label(this, 0, 0, STR.newBest, { size: TEXT_SIZE.button, color: INK_CSS.ink })]);
    c.setAngle(-8).setScale(1.8).setAlpha(0);
    this.tweens.add({
      targets: c, scale: 1, alpha: 1, duration: 260, delay: 700, ease: 'Back.easeOut',
      onStart: () => { sound.golden(); buzz(25); },
      onComplete: () => this.cameras.main.shake(80, 3 / this.scale.width),
    });
  }

  private go(key: 'play' | 'title'): void {
    if (this.leaving) return;
    this.leaving = true;
    this.scene.start(key);
  }
}
