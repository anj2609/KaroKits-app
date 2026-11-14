// Play: the run. Rules live in rules.ts (pure); this scene steps them on the scene clock, maps
// balloons to a pool of `balloon` images by id, redraws every ring/string/knot on one shared
// Graphics behind the images, and owns the HUD, the juice, the tutorial hand and the pause overlay.
// `this.state` IS the RunState (the checks read score / misses / over / balloons / tutorial).
import { adEvent, isBrandPicture, runEnd } from '../kit/adforge';
import * as Phaser from 'phaser';
import { seedFrom } from '../hook';
import { exitToHub, inHub } from '../kit';
import { drawSky, fadeInPaper } from './backdrop';
import { CONFIG } from './config';
import { createRun, step, tap, type RunState } from './rules';
import { STR } from './strings';
import { settingsToggles } from './toggles';
import {
  GOLD, INK, INK_CSS, MISPRINT, TEXT_SIZE, buzz, createConfetti, drawBalloonFrame as drawFrame, grainOverlay, iconButton, label, lifeMark, loadSave,
  mainButton, saveSave, secondaryButton, sound, ticketPanel,
  type Confetti, type LifeMark, type MisprintText, type UIButton,
} from './style';

/** Draw depths, back to front. */
const DEPTH = {
  bannerBack: 5, banner: 6, bannerFront: 7,
  frames: 10, balloons: 11, sparkle: 13, tags: 13.5, ghosts: 14,
  confetti: 50, hand: 60, hud: 80, fly: 85, overlay: 100,
} as const;

const POOL_SIZE = 24;
const GHOSTS = 6;
const FLY_POOL = 8;
const TAG_POOL = 4;
const BANNER_W = 640;
const BANNER_H = 160;
const BASE_BPM = 112;
const BPM_STEP = 4;
const TEMPO_EVERY_S = 15;
const OVER_DELAY_MS = 700;
const HUD_STRIP_H = 120;

/** One pooled balloon image and the balloon id it shows (-1 = free). */
interface Slot { img: Phaser.GameObjects.Image; id: number; stamp: number; color: number }

/** The Play scene currently running, for the hub's backButton (registered once per page). */
let activePlay: Play | null = null;
let backHooked = false;
function hookBackButton(): void {
  if (backHooked) return;
  backHooked = true;
  window.GameHub?.on?.('backButton', () => activePlay?.openPause(true));
}

/** Scene 'play'. */
export class Play extends Phaser.Scene {
  /** The run (rules.ts RunState). */
  state!: RunState;
  /** Whether the pause overlay is open. */
  paused = false;

  private slots: Slot[] = [];
  private frameNo = 0;
  private frames!: Phaser.GameObjects.Graphics;
  private sparkle!: Phaser.GameObjects.Graphics;
  private tags: Phaser.GameObjects.Text[] = [];
  private ghosts: Phaser.GameObjects.Image[] = [];
  private ghostNext = 0;
  private flies: MisprintText[] = [];
  private flyNext = 0;
  private confetti!: Confetti;
  private scoreText!: MisprintText;
  private bestText!: Phaser.GameObjects.Text;
  private lives: LifeMark[] = [];
  private hand!: Phaser.GameObjects.Graphics;
  private tint!: Phaser.GameObjects.Rectangle;
  private pauseBtn!: UIButton;
  private overlay: Phaser.GameObjects.GameObject[] = [];
  private prevBest = 0;
  private tempoStep = 0;
  private ended = false;
  private clockT = 0;
  private scoreY = 0;

  constructor() { super('play'); }

  create(): void {
    const w = this.scale.width;
    const h = this.scale.height;
    const save = loadSave();
    this.prevBest = save.best;
    this.paused = false;
    this.ended = false;
    this.tempoStep = 0;
    this.clockT = 0;
    this.frameNo = 0;
    this.overlay = [];
    this.state = createRun(CONFIG, {
      seed: seedFrom((Date.now() ^ 0x5eed) >>> 0), width: w, height: h, tutorial: !save.tutorialSeen,
    });

    drawSky(this);
    this.tint = this.add.rectangle(w / 2, h / 2, w, h, INK.brick, 1).setAlpha(0).setDepth(3);

    // ----- HUD (laid out from the top) -----
    // paper HUD strip with a pinked lower edge: above the balloons, so the score always reads
    this.drawHudStrip(w, HUD_STRIP_H);
    this.scoreY = 64;
    this.scoreText = label(this, w / 2, this.scoreY, '0', {
      size: TEXT_SIZE.score, font: 'num', color: INK_CSS.teal, misprint: true,
    }).setDepth(DEPTH.hud);
    this.bestText = label(this, 32, 56, STR.best(save.best), { size: TEXT_SIZE.body, font: 'num', origin: { x: 0, y: 0.5 } })
      .setDepth(DEPTH.hud);
    this.lives = [];
    for (let i = 0; i < CONFIG.missesMax; i++) {
      this.lives.push(lifeMark(this, w - 150 + i * 52, 56).setDepth(DEPTH.hud));
    }
    this.pauseBtn = iconButton(this, w - 76, 148, 'pause', () => this.openPause(false));
    this.pauseBtn.container.setDepth(DEPTH.hud);

    // ----- banner under the HUD, behind balloons -----
    const bannerY = 214 + BANNER_H / 2;
    this.drawBannerFrame(w / 2, bannerY);

    // ----- balloons: pooled images + one shared frame Graphics behind them -----
    this.frames = this.add.graphics().setDepth(DEPTH.frames);
    this.slots = [];
    for (let i = 0; i < POOL_SIZE; i++) {
      const img = this.add.image(-500, -500, 'balloon')
        .setDisplaySize(CONFIG.balloonDrawSize, CONFIG.balloonDrawSize).setDepth(DEPTH.balloons).setVisible(false);
      this.slots.push({ img, id: -1, stamp: -1, color: 0 });
    }
    this.tags = [];
    for (let i = 0; i < TAG_POOL; i++) {
      this.tags.push(label(this, 0, 0, STR.goldTag, { size: TEXT_SIZE.body, font: 'num', color: INK_CSS.ink })
        .setDepth(DEPTH.tags).setVisible(false));
    }
    this.sparkle = this.add.graphics().setDepth(DEPTH.sparkle);
    this.ghosts = [];
    for (let i = 0; i < GHOSTS; i++) {
      this.ghosts.push(this.add.image(-500, -500, 'balloon').setDepth(DEPTH.ghosts).setVisible(false));
    }
    this.confetti = createConfetti(this, 80);
    this.confetti.setDepth(DEPTH.confetti);
    this.flies = [];
    for (let i = 0; i < FLY_POOL; i++) {
      this.flies.push(label(this, 0, 0, '+1', {
        size: TEXT_SIZE.heading, font: 'num', color: INK_CSS.tangerine, misprint: true, misprintColor: INK_CSS.ink,
      }).setDepth(DEPTH.fly).setVisible(false));
    }

    // ----- tutorial hand -----
    this.hand = this.add.graphics().setDepth(DEPTH.hand).setVisible(this.state.tutorial);
    this.drawHand(this.hand);
    if (this.state.tutorial) {
      this.tweens.add({ targets: this.hand, scale: 0.86, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    // ----- input -----
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (this.paused || this.ended || over.length > 0) return;
      this.onTap(p.x, p.y);
    });
    this.input.keyboard?.on('keydown-ESC', () => this.togglePause());
    this.input.keyboard?.on('keydown-P', () => this.togglePause());

    // ----- hub lifecycle -----
    const onHubPause = () => this.openPause(false);
    this.game.events.on('hub-pause', onHubPause);
    activePlay = this;
    hookBackButton();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('hub-pause', onHubPause);
      if (activePlay === this) activePlay = null;
      sound.stopMusic();
      sound.setMusicTempo(1);
      this.confetti.destroy();
    });

    sound.setMusicTempo(1);
    sound.startMusic();
    fadeInPaper(this);
  }

  update(_time: number, delta: number): void {
    if (!this.paused && !this.ended) {
      const res = step(this.state, CONFIG, delta / 1000);
      if (res.escaped.length > 0) this.onEscape();
      if (this.state.over) this.onOver();
      const n = Math.floor(this.state.elapsed / TEMPO_EVERY_S);
      if (n !== this.tempoStep) {
        this.tempoStep = n;
        sound.setMusicTempo((BASE_BPM + BPM_STEP * n) / BASE_BPM);
      }
    }
    if (!this.paused) this.clockT += delta / 1000;
    this.render();
  }

  // -------------------------------------------------------------------------------------------
  // Rendering (no objects created here)
  // -------------------------------------------------------------------------------------------

  private render(): void {
    const s = this.state;
    const g = this.frames;
    const sp = this.sparkle;
    const frame = ++this.frameNo;
    g.clear();
    sp.clear();
    let tagIdx = 0;
    const half = CONFIG.balloonDrawSize / 2;
    for (const b of s.balloons) {
      let slot: Slot | null = null;
      for (const sl of this.slots) if (sl.id === b.id) { slot = sl; break; }
      if (!slot) {
        for (const sl of this.slots) if (sl.id < 0) { slot = sl; break; }
        if (!slot) continue;
        slot.id = b.id;
        slot.color = b.colorIndex;
        slot.img.setVisible(true).setDisplaySize(CONFIG.balloonDrawSize, CONFIG.balloonDrawSize).setDepth(DEPTH.balloons + b.id * 1e-6);
      }
      slot.stamp = frame;
      // fades as it leaves through the top edge
      const a = Phaser.Math.Clamp((b.y + b.radius) / (b.radius * 1.4), 0, 1);
      slot.img.setPosition(b.x, b.y).setAlpha(a);
      const golden = b.kind === 'golden';
      drawBalloonFrameAt(g, b.x, b.y, b.colorIndex, golden, b.swayPhase + b.age * 4, this.clockT);
      if (golden) {
        const R = CONFIG.ringRadius + CONFIG.ringWidth / 2;
        const side = b.x > this.state.width / 2 ? -1 : 1;
        const tx = b.x + side * (R + 62);
        const ty = b.y - R * 0.55;
        this.drawTag(sp, tx, ty); // in front of other balloons, like its text
        const tag = this.tags[tagIdx++];
        if (tag) tag.setPosition(tx, ty + 2).setVisible(true).setAlpha(a);
        // sparkle outside the ring, top corner
        const pulse = 0.7 + 0.3 * Math.sin(this.clockT * 9);
        drawSparkle(sp, b.x - side * (R + 26), b.y - R + 6, 20 * pulse);
        drawSparkle(sp, b.x + side * (half - 6), b.y + R + 18, 11 * (1.7 - pulse));
      }
    }
    for (const sl of this.slots) {
      if (sl.id >= 0 && sl.stamp !== frame) { sl.id = -1; sl.img.setVisible(false); }
    }
    for (let i = tagIdx; i < this.tags.length; i++) this.tags[i]!.setVisible(false);

    // tutorial hand over the tutorial balloon
    if (s.tutorial && s.balloons.length > 0) {
      const b = s.balloons[0]!;
      this.hand.setVisible(true).setPosition(b.x + 34, b.y + 54);
    } else if (this.hand.visible && !this.hand.getData('leaving')) {
      this.hand.setData('leaving', true);
      this.tweens.killTweensOf(this.hand);
      this.tweens.add({ targets: this.hand, alpha: 0, scale: 0.6, duration: 180, ease: 'Cubic.easeOut', onComplete: () => this.hand.setVisible(false) });
    }
  }

  /** The HUD strip: grape misprint, paper band, pinked (zigzag) lower edge, ink line, grain. */
  private drawHudStrip(w: number, sh: number): void {
    const g = this.add.graphics().setDepth(DEPTH.hud - 1);
    const tooth = 24, depth = 14, n = Math.ceil(w / tooth);
    const band = (dy: number, fill: number) => {
      g.fillStyle(fill, 1).fillRect(0, 0, w, sh + dy);
      for (let i = 0; i < n; i++) g.fillTriangle(i * tooth, sh + dy, (i + 1) * tooth, sh + dy, i * tooth + tooth / 2, sh + dy + depth);
    };
    band(MISPRINT.y, INK.grape);
    band(0, INK.paper);
    g.lineStyle(4, INK.ink, 1);
    for (let i = 0; i < n; i++) {
      g.lineBetween(i * tooth, sh, i * tooth + tooth / 2, sh + depth);
      g.lineBetween(i * tooth + tooth / 2, sh + depth, (i + 1) * tooth, sh);
    }
    grainOverlay(this, w / 2, sh / 2, w, sh, 0.16).setDepth(DEPTH.hud - 0.5);
  }

  private drawTag(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    const w = 72, hh = 44;
    g.fillStyle(GOLD.deep, 1).fillRoundedRect(x - w / 2 + MISPRINT.x, y - hh / 2 + MISPRINT.y, w, hh, 8);
    g.fillStyle(GOLD.main, 1).fillRoundedRect(x - w / 2, y - hh / 2, w, hh, 8);
    g.lineStyle(4, INK.ink, 1).strokeRoundedRect(x - w / 2, y - hh / 2, w, hh, 8);
    g.fillStyle(INK.ink, 1).fillCircle(x - w / 2 + 11, y, 4);
  }

  /** Printed ink frame around the banner: grape misprint block, paper mat, zigzag bunting, pegs. */
  private drawBannerFrame(x: number, y: number): void {
    const back = this.add.graphics().setDepth(DEPTH.bannerBack);
    const mw = BANNER_W + 24, mh = BANNER_H + 24;
    back.fillStyle(INK.grape, 1).fillRect(x - mw / 2 + MISPRINT.x, y - mh / 2 + MISPRINT.y, mw, mh);
    back.fillStyle(INK.paper, 1).fillRect(x - mw / 2, y - mh / 2, mw, mh);
    // zigzag bunting under the mat, alternating card inks
    const teeth = 16, tw = mw / teeth, by = y + mh / 2;
    const inks = [INK.tangerine, INK.teal, INK.gold, INK.brick];
    for (let i = 0; i < teeth; i++) {
      const lx = x - mw / 2 + i * tw;
      back.fillStyle(inks[i % inks.length]!, 1).fillTriangle(lx, by, lx + tw, by, lx + tw / 2, by + 22);
      back.lineStyle(3, INK.ink, 1).strokeTriangle(lx, by, lx + tw, by, lx + tw / 2, by + 22);
    }
    this.add.image(x, y, 'top_banner').setDisplaySize(BANNER_W, BANNER_H).setDepth(DEPTH.banner);
    const front = this.add.graphics().setDepth(DEPTH.bannerFront);
    front.lineStyle(4, INK.ink, 1).strokeRect(x - BANNER_W / 2 - 2, y - BANNER_H / 2 - 2, BANNER_W + 4, BANNER_H + 4);
    front.lineStyle(4, INK.ink, 1).strokeRect(x - mw / 2, y - mh / 2, mw, mh);
    for (const px of [x - mw / 2 + 22, x + mw / 2 - 22]) {
      front.fillStyle(INK.brick, 1).fillCircle(px, y - mh / 2, 11);
      front.lineStyle(3, INK.ink, 1).strokeCircle(px, y - mh / 2, 11);
    }
  }

  /** Pointing hand in card inks, fingertip at (0, 0) pointing up-left. */
  private drawHand(g: Phaser.GameObjects.Graphics): void {
    g.clear();
    const draw = (dx: number, dy: number, fill: number, line: boolean) => {
      g.fillStyle(fill, 1);
      g.fillRoundedRect(-12 + dx, -4 + dy, 24, 56, 12); // finger
      g.fillRoundedRect(-18 + dx, 36 + dy, 64, 62, 20); // palm
      g.fillRoundedRect(10 + dx, 30 + dy, 20, 34, 10);
      g.fillRoundedRect(26 + dx, 34 + dy, 20, 32, 10);
      if (line) {
        g.lineStyle(4, INK.ink, 1);
        g.strokeRoundedRect(-12 + dx, -4 + dy, 24, 56, 12);
        g.strokeRoundedRect(-18 + dx, 36 + dy, 64, 62, 20);
      }
    };
    draw(MISPRINT.x, MISPRINT.y, INK.grape, false);
    draw(0, 0, INK.paper, true);
    g.setAngle(-24);
  }

  // -------------------------------------------------------------------------------------------
  // Game events
  // -------------------------------------------------------------------------------------------

  private onTap(x: number, y: number): void {
    const wasTutorial = this.state.tutorial;
    const pop = tap(this.state, CONFIG, x, y);
    if (!pop) return;
    adEvent('balloon', 'popped');
    const golden = pop.kind === 'golden';
    const ci = golden ? -1 : this.colorOf(pop.id);
    this.confetti.burst(pop.x, pop.y, ci, golden ? 14 : 12);
    this.confetti.splash(pop.x, pop.y, ci, CONFIG.ringRadius);
    this.ghostPop(pop.x, pop.y);
    if (golden) sound.golden(); else sound.pop(1 + (pop.id % 3) * 0.06);
    buzz(15);
    this.cameras.main.shake(80, 3 / this.scale.width);
    if (wasTutorial && !this.state.tutorial) saveSave({ tutorialSeen: true });
    if (pop.points > 0) this.flyScore(pop.x, pop.y, pop.points, golden);
  }

  /** Ring colour of a just-popped balloon, from the pool slot that drew it last frame. */
  private colorOf(id: number): number {
    for (const sl of this.slots) if (sl.id === id) return sl.color;
    return 0;
  }

  private ghostPop(x: number, y: number): void {
    const gimg = this.ghosts[this.ghostNext]!;
    this.ghostNext = (this.ghostNext + 1) % this.ghosts.length;
    this.tweens.killTweensOf(gimg);
    gimg.setPosition(x, y).setVisible(true).setAlpha(1).setDisplaySize(CONFIG.balloonDrawSize, CONFIG.balloonDrawSize);
    const s = gimg.scaleX;
    this.tweens.add({
      targets: gimg, scaleX: s * 1.18, scaleY: s * 1.18, duration: 60, ease: 'Cubic.easeOut',
      onComplete: () => {
        this.tweens.add({ targets: gimg, alpha: 0, duration: 60, ease: 'Cubic.easeOut', onComplete: () => gimg.setVisible(false) });
      },
    });
  }

  private flyScore(x: number, y: number, points: number, golden: boolean): void {
    const t = this.flies[this.flyNext]!;
    this.flyNext = (this.flyNext + 1) % this.flies.length;
    this.tweens.killTweensOf(t);
    t.setText(STR.plus(points));
    if (golden) t.setColors(GOLD.css, INK_CSS.ink); else t.setColors(INK_CSS.tangerine, INK_CSS.ink);
    t.setPosition(x, y).setVisible(true).setAlpha(1).setScale(0.2);
    const big = golden ? 1.35 : 1;
    this.tweens.add({
      targets: t, scale: big, y: y - 50, duration: 170, ease: 'Back.easeOut',
      onComplete: () => {
        this.tweens.add({
          targets: t, x: this.scale.width / 2, y: this.scoreY, scale: 0.5, duration: 380, ease: 'Cubic.easeOut',
          onComplete: () => {
            t.setVisible(false);
            this.scoreText.setText(String(this.state.score));
            this.punchScore();
          },
        });
      },
    });
  }

  private punchScore(): void {
    this.tweens.killTweensOf(this.scoreText);
    this.scoreText.setScale(1);
    this.tweens.add({ targets: this.scoreText, scale: 1.12, duration: 60, yoyo: true, ease: 'Sine.easeOut' });
  }

  private onEscape(): void {
    sound.miss();
    buzz([20, 40, 20]);
    this.cameras.main.shake(150, 6 / this.scale.width);
    this.tweens.killTweensOf(this.tint);
    this.tint.setAlpha(0);
    this.tweens.add({ targets: this.tint, alpha: 0.08, duration: 60, yoyo: true, ease: 'Sine.easeOut' });
    for (let i = 0; i < this.lives.length; i++) {
      // lives are spent from the right
      this.lives[this.lives.length - 1 - i]!.setLost(i < this.state.misses);
    }
  }

  private onOver(): void {
    if (this.ended) return;
    this.ended = true;
    const score = this.state.score;
    runEnd(score, this.state.elapsed * 1000, 'missed');
    const newBest = score > this.prevBest;
    const best = Math.max(this.prevBest, score);
    saveSave({ best });
    this.scoreText.setText(String(score));
    sound.stopMusic();
    sound.gameOver();
    this.pauseBtn.setEnabled(false);
    this.time.delayedCall(OVER_DELAY_MS, () => this.scene.start('over', { score, best, newBest }));
  }

  // -------------------------------------------------------------------------------------------
  // Pause overlay
  // -------------------------------------------------------------------------------------------

  private togglePause(): void {
    if (this.paused) this.closePause(); else this.openPause(false);
  }

  /** Opens the pause overlay. `fromBack`: the hub's back button, so it reads "Leave game?". */
  openPause(fromBack: boolean): void {
    if (this.ended || this.paused) return;
    this.paused = true;
    sound.suspend();
    this.tweens.pauseAll();
    const w = this.scale.width, h = this.scale.height;
    const scrim = this.add.rectangle(w / 2, h / 2, w, h, INK.paper, 0.8).setDepth(DEPTH.overlay).setInteractive();
    const cy = h / 2;
    const panel = ticketPanel(this, w / 2, cy, 560, 580).setDepth(DEPTH.overlay + 1);
    panel.add(label(this, 0, -215, fromBack ? STR.leaveGame : STR.paused, { size: TEXT_SIZE.heading, color: INK_CSS.grape }));
    const resume = mainButton(this, w / 2, cy - 80, STR.resume, () => this.closePause());
    const leaveLabel = fromBack ? STR.leave : STR.home;
    const home = secondaryButton(this, w / 2, cy + 50, leaveLabel, () => {
      sound.resume();
      if (!this.ended) runEnd(this.state.score, this.state.elapsed * 1000, 'quit');
      if (fromBack && inHub()) exitToHub();
      else this.scene.start('title');
    });
    resume.container.setDepth(DEPTH.overlay + 2);
    home.container.setDepth(DEPTH.overlay + 2);
    const toggles = settingsToggles(this, w / 2, cy + 180, DEPTH.overlay + 2);
    // fully visible at once: the run's tweens are paused (and a hub pause sleeps the loop), so no
    // tween may gate the overlay's visibility.
    this.overlay = [scrim, panel, resume.container, home.container, ...toggles.map((t) => t.container)];
  }

  private closePause(): void {
    if (!this.paused) return;
    for (const o of this.overlay) o.destroy();
    this.overlay = [];
    this.paused = false;
    this.tweens.resumeAll();
    sound.resume();
  }
}

/** Shared frame drawing for a run balloon, with the config's ring sizes. */
function drawBalloonFrameAt(
  g: Phaser.GameObjects.Graphics, x: number, y: number, colorIndex: number, golden: boolean, sway: number, t: number,
): void {
  drawFrame(g, x, y, colorIndex, {
    golden, ringRadius: CONFIG.ringRadius, ringWidth: CONFIG.ringWidth, swayPhase: sway, haloAngle: t * 0.6,
    brand: isBrandPicture('balloon'), bodyRadius: CONFIG.balloonDrawSize / 2,
  });
}

/** A 4-point sparkle in gold with an ink outline. */
function drawSparkle(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  const k = r * 0.28;
  g.fillStyle(GOLD.main, 1);
  g.fillTriangle(x, y - r, x - k, y, x + k, y);
  g.fillTriangle(x, y + r, x - k, y, x + k, y);
  g.fillTriangle(x - r, y, x, y - k, x, y + k);
  g.fillTriangle(x + r, y, x, y - k, x, y + k);
  g.fillStyle(INK.paper, 1).fillCircle(x, y, k * 0.6);
}

