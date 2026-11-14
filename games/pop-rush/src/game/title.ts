// Title: a party poster. Stacked misprint "Pop / Rush", three framed balloons bobbing in the sky
// band between the title and the Best ticket (never over the buttons), the Play pill, and the sound /
// music / vibration toggles. Laid out from the top (title) and the bottom (controls) so 1152 fits.
import { isBrandPicture } from '../kit/adforge';
import * as Phaser from 'phaser';
import { drawSky, fadeInPaper } from './backdrop';
import { STR } from './strings';
import { settingsToggles } from './toggles';
import {
  INK_CSS, TEXT_SIZE, drawBalloonFrame, label, loadSave, mainButton, sound, ticketPanel, type MisprintText,
} from './style';

/** One decorative balloon on the poster: bobs around a home point. */
interface Drifter {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  colorIndex: number;
  golden: boolean;
  phase: number;
}

const DRIFT_SCALE = 0.6;
const DRIFT_DRAW = 144 * DRIFT_SCALE;
const DRIFT_RING = 66;
const DRIFT_RING_W = 8;
const DRIFT_STRING = 40;
const BOB_PX = 10;

/** Scene 'title'. */
export class Title extends Phaser.Scene {
  /** What the checks can read: the saved best and toggles at open. */
  state = { best: 0, sfx: true, music: true, vibration: true };
  private drifters: Drifter[] = [];
  private frames!: Phaser.GameObjects.Graphics;
  private started = false;
  private t = 0;

  constructor() { super('title'); }

  create(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const save = loadSave();
    this.state = { best: save.best, sfx: save.sfx, music: save.music, vibration: save.vibration };
    this.started = false;
    this.t = 0;
    drawSky(this);

    // ----- top: stacked misprint title -----
    const titleY = Math.max(150, h * 0.15);
    const top = label(this, w / 2 - 40, titleY, STR.titleTop, {
      size: TEXT_SIZE.title * 1.25, color: INK_CSS.tangerine, misprint: true, misprintColor: INK_CSS.grape,
    }).setDepth(20);
    const bottom = label(this, w / 2 + 40, titleY + 130, STR.titleBottom, {
      size: TEXT_SIZE.title * 1.25, color: INK_CSS.teal, misprint: true, misprintColor: INK_CSS.grape,
    }).setDepth(20);
    top.setAngle(-4);
    bottom.setAngle(3);
    this.breathe([top, bottom]);
    for (const [i, t] of [top, bottom].entries()) {
      t.setAlpha(0).y -= 30;
      this.tweens.add({ targets: t, alpha: 1, y: t.y + 30, duration: 260, delay: 60 + i * 80, ease: 'Cubic.easeOut' });
    }

    // ----- bottom: best ticket, play pill, toggles -----
    const togglesY = h - 110;
    const playY = togglesY - 170;
    const bestY = playY - 150;
    const ticket = ticketPanel(this, w / 2, bestY, 300, 100).setDepth(20);
    ticket.add(label(this, 0, 6, STR.best(save.best), { size: TEXT_SIZE.heading, color: INK_CSS.grape, font: 'num' }));
    const go = () => this.startPlay();
    const play = mainButton(this, w / 2, playY, STR.play, go);
    play.container.setDepth(21);
    const toggles = settingsToggles(this, w / 2, togglesY, 21);
    const rise = [ticket, play.container, ...toggles.map((b) => b.container)];
    for (const [i, o] of rise.entries()) {
      o.setAlpha(0).y += 24;
      this.tweens.add({ targets: o, alpha: 1, y: o.y - 24, duration: 240, delay: 140 + i * 50, ease: 'Cubic.easeOut' });
    }

    // ----- sky band between the title and the Best ticket: decorative balloons -----
    const bandTop = titleY + 130 + 90 + DRIFT_RING + 30; // below "Rush", room for the golden halo
    const bandBottom = bestY - 50 - DRIFT_RING - 18 - DRIFT_STRING - BOB_PX; // knot + string clear the ticket
    const mid = (bandTop + bandBottom) / 2;
    const spread = Math.max(0, (bandBottom - bandTop) / 2);
    this.frames = this.add.graphics().setDepth(5);
    const homes = [
      { x: 130, y: mid + spread * 0.5, c: 0, g: false },
      { x: w / 2, y: mid - spread * 0.6, c: 2, g: true },
      { x: w - 130, y: mid + spread * 0.2, c: 4, g: false },
    ];
    this.drifters = homes.map((d, i) => ({
      img: this.add.image(d.x, d.y, 'balloon').setDisplaySize(DRIFT_DRAW, DRIFT_DRAW).setDepth(6),
      x: d.x, y: d.y, colorIndex: d.c, golden: d.g, phase: i * 2.1,
    }));

    // dev shortcut
    this.input.keyboard?.on('keydown-SPACE', go);
    this.input.keyboard?.on('keydown-ENTER', go);

    // hub lifecycle: silence while away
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

  update(_time: number, delta: number): void {
    this.t += delta / 1000;
    const g = this.frames;
    g.clear();
    for (const d of this.drifters) {
      const sway = d.phase + this.t * 2.9;
      const x = d.x + Math.sin(sway) * 4;
      const y = d.y + Math.sin(d.phase + this.t * 1.2) * BOB_PX;
      d.img.setPosition(x, y);
      drawBalloonFrame(g, x, y, d.colorIndex, {
        golden: d.golden, ringRadius: DRIFT_RING, ringWidth: DRIFT_RING_W, stringLength: DRIFT_STRING,
        swayPhase: sway, haloAngle: this.t * 0.4, brand: isBrandPicture('balloon'), bodyRadius: DRIFT_DRAW / 2,
      });
    }
  }

  /** The card's +-1 px misprint breathing on the title, every 3 s. */
  private breathe(texts: MisprintText[]): void {
    const o = { v: 0 };
    this.tweens.add({
      targets: o, v: 1, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
      onUpdate: () => { for (const t of texts) t.setOffset(5 + (o.v * 2 - 1), 4 + (o.v * 2 - 1)); },
    });
  }

  private startPlay(): void {
    if (this.started) return;
    this.started = true;
    sound.unlock();
    this.scene.start('play');
  }
}
