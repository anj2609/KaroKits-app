// Bounce Court play scene (design/game-brief.md: "Core loop", "Fail state", "Rules and numbers",
// "Screens", "Ad-able sprites"). All rules come from src/game/rules.ts on the fixed step cfg.dt,
// stepped from update() on the scene clock (accumulator, at most max_steps_per_frame steps).
// Everything else here is presentation: hoop and ball tweens are visual only; the logic position
// switches at once when a placement is applied.
//
// Checks read `this.state` every frame (see PlayState). Ad-able sprites (ball, hoop_sign,
// court_logo; court_bg and mural_wall via drawCourt) are drawn with setDisplaySize at their slot
// size; the readability marks (ball ring, chalk frames, baseline, rim, net, board) are drawn by
// the game around them.
import * as Phaser from 'phaser';
import { H, W } from '../kit';
import { adEvent, runEnd } from '../kit/adforge';
import { seedFrom } from '../hook';
import { config as cfg } from './config';
import {
  clamp, flickToVelocity, floorY, generatePlacement, hoopX, launchSpot, lerp, makeRng, missShot,
  newRun, newShot, onFire, scoreBasket, stepBall,
  type Ball, type Phase, type Placement, type RunState, type Shot, type ShotEvents, type ShotResult,
  type Side, type Velocity,
} from './rules';
import {
  CSS, EASE, MOTION, NET_ALPHA, PAL, SIZE, callout, comboMeter, iconButton, label, scoreboard, slab,
  type ComboMeter, type Scoreboard, type StyleButton,
} from './style';
import { buzz, drawCourt, onBack, save, sound, unlockAudio } from './shared';

/** The public state the checks read every frame. */
export interface PlayState {
  phase: Phase;
  score: number;
  best: number;
  combo: number;
  mult: number;
  baskets: number;
  /** The rules' current Placement (logic, not the tweened visual). */
  placement: Placement;
  /** Logic ball (launch spot while aiming). */
  ball: Ball;
  /** Hoop time: seconds since the current placement was applied (findFlick's t0 at launch). */
  tau: number;
  lastResult: ShotResult | null;
  seed: number;
  H: number;
  /** Logic rim centre now: (hoopX(placement, tau), placement.ry). */
  hoop: { x: number; y: number };
  floorY: number;
  /** Shots launched this run. */
  launches: number;
}

// Slot sizes and offsets from the brief's ad table (layout, not tuning).
const SIGN_W = 200, SIGN_H = 50, SIGN_DY = 130;
const LOGO_W = 640, LOGO_H = 160, LOGO_DY = 92;
const MURAL_W = 540, MURAL_H = 360, MURAL_GAP = 60;
// Presentation constants.
const TRAIL_N = 16;
const PARTICLE_N = 64;
const AIM_DOTS = 7, AIM_DT = 0.03;
const SB_Y = 56, METER_Y = 122, METER_W = 260, METER_H = 18;
const BEST_Y = 40;
const ARROW_Y = 168;

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: number; size: number }

export class Play extends Phaser.Scene {
  /** Read by the checks every frame. */
  state!: PlayState;

  private seed = 0;
  private rng: () => number = Math.random;
  private run!: RunState;
  private pl!: Placement;
  private recent: Side[] = [];
  private shot: Shot | null = null;
  private ball!: Ball;
  private tau = 0;
  private t0 = 0;
  private acc = 0;
  private fy = 0;
  private startBest = 0;
  private launches = 0;
  private swishes = 0;
  private runStartedAt = 0;
  private streak = 0;

  // input
  private dragging = false;
  private downX = 0;
  private downY = 0;
  private unlocked = false;

  // visuals
  private hoopBack!: Phaser.GameObjects.Container;
  private backG!: Phaser.GameObjects.Graphics;
  private frontG!: Phaser.GameObjects.Graphics;
  private ballImg!: Phaser.GameObjects.Image;
  private ballSX = 1;
  private ballSY = 1;
  private ringG!: Phaser.GameObjects.Graphics;
  private fireG!: Phaser.GameObjects.Graphics;
  private shadowG!: Phaser.GameObjects.Graphics;
  private trailG!: Phaser.GameObjects.Graphics;
  private fxG!: Phaser.GameObjects.Graphics;
  private flashG!: Phaser.GameObjects.Graphics;
  private aimG!: Phaser.GameObjects.Graphics;
  private arrowG!: Phaser.GameObjects.Graphics;
  private board!: Scoreboard;
  private meter!: ComboMeter;
  private bestText!: Phaser.GameObjects.Text;
  private bestG!: Phaser.GameObjects.Graphics;
  private pauseBtn!: StyleButton;

  private hoopFrom = { x: 0, y: 0 };
  private hoopK = { k: 1 };
  private hvX = 0;
  private hvY = 0;
  private roll = { x: 0, y: 0, active: false };
  private rollTween: Phaser.Tweens.Tween | null = null;
  private lastBX = 0;
  private squash = 0;
  private rimShake = 0;
  private netWob = 0;
  private netStretch = 0;
  private netPhase = 0;
  private inNet = false;

  private trailX = new Float32Array(TRAIL_N);
  private trailY = new Float32Array(TRAIL_N);
  private trailHead = 0;
  private trailCount = 0;
  private parts: Particle[] = [];

  private tutorial: { hand: Phaser.GameObjects.Graphics; text: Phaser.GameObjects.Container; p: { p: number }; dx: number; dy: number } | null = null;

  constructor() { super('play'); }

  create(data: { seed?: number } = {}): void {
    this.seed = data?.seed ?? seedFrom(Date.now());
    this.rng = makeRng(this.seed);
    this.fy = floorY(cfg, H);
    const saved = save.data;
    this.startBest = saved.best;
    this.run = newRun(saved.best);
    this.recent = [];
    const first = generatePlacement(this.rng, 0, cfg, H, this.recent);
    this.pl = first.placement;
    this.recent.push(this.pl.side);
    this.shot = null;
    this.tau = 0; this.t0 = 0; this.acc = 0; this.launches = 0; this.swishes = 0; this.streak = 0;
    this.runStartedAt = Date.now();
    this.dragging = false; this.unlocked = false;
    this.squash = 0; this.rimShake = 0; this.netWob = 0; this.netStretch = 0; this.netPhase = 0; this.inNet = false;
    this.trailHead = 0; this.trailCount = 0;
    this.hoopK.k = 1;
    this.roll.active = false; this.rollTween = null;
    const spot = launchSpot(this.pl, cfg, H);
    this.ball = { x: spot.x, y: spot.y, vx: 0, vy: 0 };
    this.lastBX = spot.x;
    this.hvX = this.pl.hx0; this.hvY = this.pl.ry;

    this.buildCourt();
    this.buildHoop();
    this.buildBall();
    this.buildHud();
    this.parts = [];
    for (let i = 0; i < PARTICLE_N; i++) this.parts.push({ x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, color: 0, size: 4 });

    this.state = {
      phase: 'aim', score: 0, best: saved.best, combo: 0, mult: 1, baskets: 0, placement: this.pl,
      ball: this.ball, tau: 0, lastResult: null, seed: this.seed, H,
      hoop: { x: this.pl.hx0, y: this.pl.ry }, floorY: this.fy, launches: 0,
    };

    // input
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p));
    onBack(this, () => this.openPause()); // Android's Back and Escape (kit): the pause overlay
    this.input.keyboard?.on('keydown-P', () => this.openPause());
    const onHubPause = (): void => this.openPause();
    this.game.events.on('hub-pause', onHubPause);
    this.events.on('resume', () => { this.acc = 0; });
    this.events.once('shutdown', () => { this.game.events.off('hub-pause', onHubPause); });

    this.tutorial = null;
    if (!saved.tutorialSeen) this.startTutorial(first.flick.dx, first.flick.dy);
    this.drawFrame(0);
  }

  // ------------------------------------------------------------------ build

  private buildCourt(): void {
    drawCourt(this, { scrim: 0.45, mural: true });
    // Play-only extra 30% scrim over the mural slot (brief: "In play an extra 30% asphalt scrim").
    const my = this.fy - MURAL_GAP - MURAL_H;
    this.add.graphics().setDepth(1).fillStyle(PAL.asphalt, 0.3)
      .fillRect(W / 2 - MURAL_W / 2 - 10, my - 10, MURAL_W + 20, MURAL_H + 20);
    // court_logo strip below the baseline, chalk frame + baseline drawn on top.
    const lx = W / 2 - LOGO_W / 2, ly = this.fy + LOGO_DY - LOGO_H / 2;
    this.add.image(W / 2, this.fy + LOGO_DY, 'court_logo').setDisplaySize(LOGO_W, LOGO_H).setDepth(2);
    const g = this.add.graphics().setDepth(3);
    g.lineStyle(4, PAL.asphalt, 1).strokeRect(lx - 8, ly - 8, LOGO_W + 16, LOGO_H + 16);
    g.lineStyle(6, PAL.chalk, 1).strokeRect(lx - 3, ly - 3, LOGO_W + 6, LOGO_H + 6);
    g.fillStyle(PAL.asphalt, 1).fillRect(0, this.fy - 5, W, 10);
    g.fillStyle(PAL.chalk, 1).fillRect(0, this.fy - 3, W, 6);
  }

  private buildHoop(): void {
    this.backG = this.add.graphics();
    const sign = this.add.image(0, SIGN_DY, 'hoop_sign').setDisplaySize(SIGN_W, SIGN_H);
    const frame = this.add.graphics();
    const sx = -SIGN_W / 2, sy = SIGN_DY - SIGN_H / 2;
    frame.lineStyle(4, PAL.asphalt, 1).strokeRect(sx - 8, sy - 8, SIGN_W + 16, SIGN_H + 16);
    frame.lineStyle(6, PAL.chalk, 1).strokeRect(sx - 3, sy - 3, SIGN_W + 6, SIGN_H + 6);
    this.hoopBack = this.add.container(this.hvX, this.hvY, [this.backG, sign, frame]).setDepth(5);
    this.redrawBack();
    this.frontG = this.add.graphics().setDepth(10);
    this.flashG = this.add.graphics().setDepth(34).setAlpha(0);
    this.flashG.fillStyle(PAL.net, 0.55).fillCircle(0, 0, cfg.rimHalf + 50);
    this.flashG.fillStyle(PAL.green, 0.35).fillCircle(0, 0, cfg.rimHalf + 20);
  }

  /** Backboard, arm and sign brackets for the current side (hoop-local coordinates). */
  private redrawBack(): void {
    const g = this.backG, s = this.pl.side;
    const bx = s * (cfg.rimHalf + cfg.boardGap), top = -cfg.boardAbove, h = cfg.boardAbove + cfg.boardBelow;
    g.clear();
    // brackets from the sign up to the board's foot (visual only)
    const signTop = SIGN_DY - SIGN_H / 2 - 10;
    g.lineStyle(4, PAL.concreteMid, 1);
    g.lineBetween(-SIGN_W / 2 + 30, signTop, bx, cfg.boardBelow);
    g.lineBetween(SIGN_W / 2 - 30, signTop, bx, cfg.boardBelow);
    // mounting arm off the far side
    g.fillStyle(PAL.concreteMid, 1).fillRect(Math.min(bx, bx + s * 60), top + 24, 60, 8);
    // edge-on board: black bar, neon-yellow edge facing the ball
    g.fillStyle(PAL.chalk, 1).fillRect(bx - 7, top - 2, 14, h + 4);
    g.fillStyle(PAL.asphalt, 1).fillRect(bx - 5, top, 10, h);
    g.fillStyle(PAL.yellow, 1).fillRect(bx - s * 5 - 1.5, top, 3, h);
  }

  private buildBall(): void {
    this.shadowG = this.add.graphics().setDepth(9);
    this.trailG = this.add.graphics().setDepth(18);
    this.fireG = this.add.graphics().setDepth(19);
    this.ballImg = this.add.image(this.ball.x, this.ball.y, 'ball').setDisplaySize(cfg.ballR * 2, cfg.ballR * 2).setDepth(20);
    this.ballSX = this.ballImg.scaleX; this.ballSY = this.ballImg.scaleY;
    const ringR = Math.ceil(cfg.ballR * Math.SQRT2) + 2;
    this.ringG = this.add.graphics().setDepth(21);
    this.ringG.lineStyle(3, PAL.asphalt, 1).strokeCircle(0, 0, ringR + 3.5);
    this.ringG.lineStyle(4, PAL.yellow, 1).strokeCircle(0, 0, ringR);
    this.fxG = this.add.graphics().setDepth(35);
    this.aimG = this.add.graphics().setDepth(40);
    this.arrowG = this.add.graphics().setDepth(55);
  }

  private buildHud(): void {
    this.board = scoreboard(this, W / 2, SB_Y, { size: 88, minWidth: 180 });
    this.board.root.setDepth(50);
    this.board.set(0);
    // Combo meter always visible (empty at c = 0): a chalk-edged concrete backing so the dark
    // track reads on the asphalt HUD band, drawn in front of the scoreboard's shadow.
    const mb = this.add.graphics().setDepth(51);
    slab(mb, W / 2, METER_Y, METER_W + 26, METER_H + 26, PAL.concreteMid, { outline: 3, outlineColor: PAL.chalk, shadow: 6 });
    this.meter = comboMeter(this, W / 2, METER_Y, METER_W, METER_H);
    this.meter.root.setDepth(52);
    this.meter.set(0, 1, false);
    // BEST n: body-size (or larger) chalk text on a small concrete slab, top-left.
    this.bestG = this.add.graphics().setDepth(50);
    this.bestText = label(this, 0, BEST_Y, '', SIZE.body + 6, { stroke: 4, color: CSS.chalk }).setDepth(51);
    this.setBest(this.run.best);
    this.pauseBtn = iconButton(this, W - 64, SB_Y, 'pause', () => this.openPause());
    this.pauseBtn.setDepth(50);
  }

  /** "BEST n" with its slab sized to the text, left edge at 24. */
  private setBest(n: number): void {
    this.bestText.setText('BEST ' + n);
    const w = this.bestText.displayWidth + 32, h = this.bestText.displayHeight + 8;
    const cx = 28 + w / 2;
    this.bestText.setX(cx);
    this.bestG.clear();
    slab(this.bestG, cx, BEST_Y, w, h, PAL.concrete, { outline: 4, shadow: 6 });
  }

  // ------------------------------------------------------------------ tutorial

  private startTutorial(dx: number, dy: number): void {
    const hand = this.add.graphics().setDepth(60);
    // Label above the ball, between ball and rim height, on the side away from the hoop (clear of
    // the swipe, the court_logo strip and the hoop), on an asphalt slab so it reads over the mural.
    const lx = clamp(this.ball.x - this.pl.side * 150, 170, W - 170);
    const ly = Math.round((this.ball.y + this.pl.ry) / 2);
    const txt = label(this, 0, 0, 'FLICK IT', SIZE.heading, { color: CSS.yellow, stroke: 8, shadow: 6, angle: -6 });
    const bg = this.add.graphics();
    slab(bg, 0, 0, txt.displayWidth + 48, txt.displayHeight + 20, PAL.asphalt, { outline: 4, outlineColor: PAL.concreteMid, shadow: 8 });
    const text = this.add.container(lx, ly, [bg, txt]).setDepth(60);
    const p = { p: MOTION.reduced ? 1 : 0 };
    this.tutorial = { hand, text, p, dx, dy };
    if (!MOTION.reduced) {
      this.tweens.add({ targets: p, p: 1, duration: 900, ease: EASE.out, hold: 350, repeat: -1, repeatDelay: 300 });
      this.tweens.add({ targets: text, alpha: 0.55, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }

  private drawTutorial(): void {
    const t = this.tutorial;
    if (!t) return;
    const g = t.hand, bx = this.ball.x, by = this.ball.y, p = t.p.p;
    g.clear();
    const len = Math.hypot(t.dx, t.dy), ux = t.dx / len, uy = t.dy / len;
    const cur = len * p;
    for (let d = 0; d <= cur; d += 18) {
      g.fillStyle(PAL.asphalt, 1).fillCircle(bx + ux * d, by + uy * d, 7);
      g.fillStyle(PAL.yellow, 1).fillCircle(bx + ux * d, by + uy * d, 4.5);
    }
    const hx = bx + ux * cur, hy = by + uy * cur;
    // ghost hand: fingertip + palm, solid chalk with a heavy asphalt outline (reads over the mural)
    g.lineStyle(6, PAL.asphalt, 1);
    g.fillStyle(PAL.chalk, 0.95);
    g.fillRoundedRect(hx - 12, hy - 6, 24, 54, 12);
    g.strokeRoundedRect(hx - 12, hy - 6, 24, 54, 12);
    g.fillRoundedRect(hx - 22, hy + 28, 52, 52, 16);
    g.strokeRoundedRect(hx - 22, hy + 28, 52, 52, 16);
    g.fillStyle(PAL.yellow, 0.9).fillCircle(hx, hy, 7);
  }

  private endTutorial(): void {
    if (!this.tutorial) return;
    this.tweens.killTweensOf(this.tutorial.p);
    this.tweens.killTweensOf(this.tutorial.text);
    this.tutorial.hand.destroy();
    this.tutorial.text.destroy();
    this.tutorial = null;
    save.write({ tutorialSeen: true });
  }

  // ------------------------------------------------------------------ input

  private onDown(p: Phaser.Input.Pointer): void {
    if (!this.unlocked) { this.unlocked = true; unlockAudio(); }
    if (this.run.phase !== 'aim' || p.y < cfg.hudBottom) return;
    this.dragging = true;
    this.downX = p.x; this.downY = p.y;
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (!this.dragging || this.run.phase !== 'aim') return;
    this.drawAim(p.x - this.downX, p.y - this.downY);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.aimG.clear();
    if (this.run.phase !== 'aim') return;
    const vel = flickToVelocity(p.x - this.downX, p.y - this.downY, cfg);
    if (vel) this.launch(vel);
  }

  /** Short dotted aim guide from the ball: the first AIM_DOTS * AIM_DT seconds of the arc. */
  private drawAim(dx: number, dy: number): void {
    const g = this.aimG;
    g.clear();
    const v = flickToVelocity(dx, dy, cfg);
    if (!v) return;
    for (let k = 1; k <= AIM_DOTS; k++) {
      const t = k * AIM_DT;
      const x = this.ball.x + v.vx * t, y = this.ball.y + v.vy * t + 0.5 * cfg.gravity * t * t;
      const r = 7 - k * 0.5;
      g.fillStyle(PAL.asphalt, 0.8).fillCircle(x, y, r + 2);
      g.fillStyle(PAL.yellow, 1).fillCircle(x, y, r);
    }
  }

  private launch(vel: Velocity): void {
    if (this.rollTween) { this.rollTween.stop(); this.rollTween = null; }
    this.roll.active = false;
    this.shot = newShot(this.pl, vel, cfg, H);
    this.t0 = this.tau;
    this.run.phase = 'flight';
    this.launches++;
    adEvent('ball', 'used');
    this.trailCount = 0;
    this.inNet = false;
    sound.tap();
    this.endTutorial();
  }

  private openPause(): void {
    if (this.run.phase === 'over' || !this.scene.isActive()) return;
    this.dragging = false;
    this.aimG.clear();
    this.scene.launch('pause', { from: 'play' });
    this.scene.pause();
  }

  // ------------------------------------------------------------------ loop

  update(_time: number, delta: number): void {
    this.acc += delta / 1000;
    const maxN = Math.min(8, cfg.maxStepsPerFrame);
    let n = 0;
    while (this.acc >= cfg.dt * 0.999 && n < maxN) {
      this.acc -= cfg.dt;
      this.physicsStep();
      n++;
    }
    if (this.acc >= cfg.dt) this.acc = 0; // drop catch-up beyond the cap
    this.drawFrame(delta / 1000);
  }

  private physicsStep(): void {
    this.tau += cfg.dt;
    const shot = this.shot;
    if (!shot) return;
    stepBall(shot, this.pl, this.t0, cfg, H);
    const b = shot.ball;
    this.ball.x = b.x; this.ball.y = b.y; this.ball.vx = b.vx; this.ball.vy = b.vy;
    this.trailX[this.trailHead] = b.x;
    this.trailY[this.trailHead] = b.y;
    this.trailHead = (this.trailHead + 1) % TRAIL_N;
    if (this.trailCount < TRAIL_N) this.trailCount++;
    this.onEvents(shot.ev);
    if (this.run.phase === 'flight' && shot.result !== null) this.onResult(shot.result);
  }

  private onEvents(ev: ShotEvents): void {
    if (ev.floor > 120) {
      const s = clamp(ev.floor / 1500, 0.15, 1);
      sound.bounce(s);
      this.squash = Math.max(this.squash, s);
    }
    if (ev.rim > 0) {
      const s = clamp(ev.rim / 1200, 0.2, 1);
      sound.rim(s);
      this.rimShake = 1;
      this.squash = Math.max(this.squash, s * 0.7);
    }
    if (ev.board > 60) {
      sound.board();
      this.squash = Math.max(this.squash, 0.5);
    }
    if (ev.net && !this.inNet) {
      sound.net();
      this.netWob = 1;
    }
    if (ev.net) this.netStretch = 1;
    this.inNet = ev.net;
  }

  private onResult(res: ShotResult): void {
    if (res === 'miss') {
      this.run = missShot(this.run);
      runEnd(this.run.score, Date.now() - this.runStartedAt, 'miss');
      const best = Math.max(this.startBest, this.run.score);
      const newBest = this.run.score > this.startBest;
      save.write({ best });
      sound.miss();
      buzz(cfg.vibrateMiss);
      if (!MOTION.reduced) this.cameras.main.shake(260, 0.012);
      const m = callout(this, W / 2, H * 0.42, 'MISS', PAL.rimRed, { persist: true, shake: 6, size: SIZE.title });
      m.setDepth(52);
      this.time.delayedCall(cfg.overDelay * 1000, () => {
        this.scene.start('over', { score: this.run.score, best, newBest, swishes: this.swishes, streak: this.streak });
      });
      return;
    }
    const swish = res === 'swish';
    const prevMult = this.run.mult;
    const wasFire = onFire(this.run, cfg);
    this.run = scoreBasket(this.run, swish, cfg);
    if (swish) this.swishes++;
    this.streak = Math.max(this.streak, this.run.baskets);
    const hx = this.hvX, ry = this.hvY;
    if (swish) { sound.swish(); buzz(cfg.vibrateSwish); } else { sound.basket(); buzz(cfg.vibrateBasket); }
    this.burst(hx, ry + 30, swish ? 28 : 14, swish);
    if (swish) {
      this.flashG.setPosition(hx, ry + 20).setAlpha(1);
      this.tweens.add({ targets: this.flashG, alpha: 0, duration: 260, ease: EASE.out });
      callout(this, clamp(hx, 170, W - 170), ry - 120, 'SWISH!', PAL.green, { shake: 6 }).setDepth(52);
    }
    this.scorePop(hx, ry - 40, this.run.lastPoints);
    if (this.run.mult > prevMult) sound.combo(this.run.mult - 1);
    if (onFire(this.run, cfg) && !wasFire) {
      sound.fire();
      callout(this, W / 2, H * 0.4, 'ON FIRE', PAL.rimRed, { shake: 6, hold: 700 }).setDepth(52);
    }
    const maxed = this.run.mult >= cfg.multMax;
    this.meter.set(maxed ? 1 : (this.run.combo % cfg.comboStep) / cfg.comboStep, this.run.mult, maxed);
    if (this.run.score > this.startBest) this.setBest(this.run.score);
    this.time.delayedCall(cfg.resetDelay * 1000, () => this.nextHoop());
  }

  /** "+n" stamped at the hoop, then flown into the scoreboard (which shows the new score on arrival). */
  private scorePop(x: number, y: number, pts: number): void {
    const t = callout(this, clamp(x, 120, W - 120), y, '+' + pts, PAL.yellow, { persist: true, size: SIZE.heading });
    t.setDepth(53);
    const score = this.run.score;
    this.tweens.add({
      targets: t, x: W / 2, y: SB_Y, scaleX: t.scaleX * 0.6, scaleY: t.scaleY * 0.6, delay: 260, duration: 420, ease: EASE.in,
      onComplete: () => { t.destroy(); this.board.set(score); },
    });
  }

  /** Applies the next placement: logic switches at once, hoop and ball tween there (visual). */
  private nextHoop(): void {
    if (this.run.phase !== 'scored') return;
    const fromX = this.hvX, fromY = this.hvY;
    const bx = this.ballImg.x, by = this.ballImg.y;
    this.pl = generatePlacement(this.rng, this.run.baskets, cfg, H, this.recent).placement;
    this.recent.push(this.pl.side);
    if (this.recent.length > 4) this.recent.shift();
    this.tau = 0;
    this.shot = null;
    const spot = launchSpot(this.pl, cfg, H);
    this.ball.x = spot.x; this.ball.y = spot.y; this.ball.vx = 0; this.ball.vy = 0;
    this.run.phase = 'aim';
    this.trailCount = 0;
    this.redrawBack();
    if (MOTION.reduced) { this.hoopK.k = 1; return; }
    this.hoopFrom.x = fromX; this.hoopFrom.y = fromY;
    this.hoopK.k = 0;
    this.tweens.add({ targets: this.hoopK, k: 1, duration: 420, ease: EASE.out });
    this.roll.x = bx; this.roll.y = by; this.roll.active = true;
    this.rollTween = this.tweens.add({
      targets: this.roll, x: spot.x, y: spot.y, duration: 420, ease: EASE.out,
      onComplete: () => { this.roll.active = false; this.rollTween = null; },
    });
  }

  // ------------------------------------------------------------------ juice

  private burst(x: number, y: number, n: number, swish: boolean): void {
    const cols = swish ? [PAL.green, PAL.net, PAL.yellow] : [PAL.yellow, PAL.orange, PAL.chalk];
    const count = MOTION.reduced ? Math.ceil(n / 3) : n;
    let made = 0;
    for (let i = 0; i < PARTICLE_N && made < count; i++) {
      const p = this.parts[i];
      if (p.life > 0) continue;
      const a = -Math.PI / 2 + (this.rng() - 0.5) * 2.6;
      const v = 220 + this.rng() * 420;
      p.x = x + (this.rng() - 0.5) * cfg.rimHalf; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.max = p.life = 0.45 + this.rng() * 0.35;
      p.color = cols[made % cols.length];
      p.size = 4 + this.rng() * 5;
      made++;
    }
  }

  private drawFrame(dts: number): void {
    const pl = this.pl, r = cfg.ballR;
    // hoop visual
    const lx = hoopX(pl, this.tau), k = this.hoopK.k;
    this.hvX = k >= 1 ? lx : lerp(this.hoopFrom.x, lx, k);
    this.hvY = k >= 1 ? pl.ry : lerp(this.hoopFrom.y, pl.ry, k);
    this.hoopBack.setPosition(this.hvX, this.hvY);

    // ball visual
    const bx = this.roll.active ? this.roll.x : this.ball.x;
    const by = this.roll.active ? this.roll.y : this.ball.y;
    this.ballImg.rotation += (bx - this.lastBX) / r;
    this.lastBX = bx;
    this.squash = Math.max(0, this.squash - dts * 7);
    const q = MOTION.reduced ? 0 : this.squash * 0.2;
    this.ballImg.setPosition(bx, by).setScale(this.ballSX * (1 + q), this.ballSY * (1 - q));
    this.ringG.setPosition(bx, by);

    const fire = onFire(this.run, cfg) && this.run.phase !== 'over';
    this.fireG.clear();
    if (fire) {
      const ringR = Math.ceil(r * Math.SQRT2) + 2, tm = this.time.now * 0.012;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + tm * 0.3;
        const fl = 10 + 6 * Math.sin(tm + i * 1.7);
        this.fireG.fillStyle(i % 2 ? PAL.orange : PAL.rimRed, 0.85)
          .fillCircle(bx + Math.cos(a) * (ringR + 8), by + Math.sin(a) * (ringR + 8) - fl * 0.4, fl * 0.6);
      }
    }

    // floor shadow
    const height = Math.max(0, this.fy - (by + r));
    this.shadowG.clear();
    this.shadowG.fillStyle(PAL.asphalt, clamp(0.6 - height / 900, 0.12, 0.6))
      .fillEllipse(bx, this.fy - 6, 2 * r * (1.2 - Math.min(height / 900, 0.6)), 12);

    // trail
    this.trailG.clear();
    if (this.shot && this.run.phase !== 'aim') {
      const c = this.trailCount;
      for (let j = 1; j < c; j++) {
        const idx = (this.trailHead - 1 - j + TRAIL_N * 2) % TRAIL_N;
        const f = 1 - j / c;
        this.trailG.fillStyle(fire ? PAL.orange : PAL.net, 0.3 * f).fillCircle(this.trailX[idx], this.trailY[idx], r * (0.35 + 0.55 * f));
      }
    }

    // rim + net (front layer when the ball is at or below the rim line)
    this.rimShake = Math.max(0, this.rimShake - dts * 6);
    this.netWob = Math.max(0, this.netWob - dts * 2.2);
    this.netStretch = Math.max(0, this.netStretch - dts * 4);
    this.netPhase += dts * 14;
    this.frontG.setDepth(by > this.hvY - r ? 30 : 10);
    this.drawRimNet();

    // particles
    this.fxG.clear();
    for (let i = 0; i < PARTICLE_N; i++) {
      const p = this.parts[i];
      if (p.life <= 0) continue;
      p.life -= dts;
      p.vy += 1400 * dts;
      p.x += p.vx * dts; p.y += p.vy * dts;
      if (p.life <= 0) continue;
      this.fxG.fillStyle(p.color, clamp(p.life / p.max, 0, 1)).fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }

    // off-screen arrow (no ceiling)
    this.arrowG.clear();
    if (by + r < 0) {
      const ax = clamp(bx, 30, W - 30);
      this.arrowG.fillStyle(PAL.asphalt, 1).fillTriangle(ax, ARROW_Y - 24, ax - 24, ARROW_Y + 16, ax + 24, ARROW_Y + 16);
      this.arrowG.fillStyle(PAL.yellow, 1).fillTriangle(ax, ARROW_Y - 15, ax - 15, ARROW_Y + 10, ax + 15, ARROW_Y + 10);
    }

    this.drawTutorial();
    this.syncState();
  }

  private drawRimNet(): void {
    const g = this.frontG, rh = cfg.rimHalf, rp = cfg.rimPtR, s = this.pl.side;
    const tm = this.time.now;
    const shake = MOTION.reduced ? 0 : this.rimShake;
    const ox = Math.sin(tm * 0.09) * shake * 3, oy = Math.cos(tm * 0.11) * shake * 1.5;
    g.setPosition(this.hvX + ox, this.hvY + oy);
    g.clear();
    // net: 7 strings that sway, joined at the middle and bottom rows
    const depth = cfg.netDepth * 0.85 + this.netStretch * cfg.netDepth * 0.15;
    const amp = (MOTION.reduced ? 2 : 8) * this.netWob;
    g.lineStyle(2, PAL.net, NET_ALPHA);
    let pmx = 0, pmy = 0, pbx = 0;
    for (let i = 0; i <= 6; i++) {
      const tx = -rh + (i * 2 * rh) / 6;
      const bxx = tx * 0.55 + Math.sin(this.netPhase * 0.7 + i) * amp * 0.5;
      const mx = (tx + bxx) / 2 + Math.sin(this.netPhase + i * 0.9) * amp, my = depth * 0.5;
      g.lineBetween(tx, 0, mx, my);
      g.lineBetween(mx, my, bxx, depth);
      if (i > 0) {
        g.lineBetween(pmx, pmy, mx, my);
        g.lineBetween(pbx, depth, bxx, depth);
        g.lineBetween(-rh + ((i - 1) * 2 * rh) / 6, 0, mx, my);
      }
      pmx = mx; pmy = my; pbx = bxx;
    }
    // rim: rim-red bar with asphalt outline, both points, link to the board
    const bx = s * (rh + cfg.boardGap);
    g.fillStyle(PAL.asphalt, 1).fillRect(Math.min(s * rh, bx), -4, Math.abs(bx - s * rh), 8);
    g.fillStyle(PAL.asphalt, 1).fillRect(-rh - rp - 3, -7, 2 * (rh + rp + 3), 14);
    g.fillStyle(PAL.rimRed, 1).fillRect(-rh - rp, -4, 2 * (rh + rp), 8);
    for (let j = -1; j <= 1; j += 2) {
      g.fillStyle(PAL.asphalt, 1).fillCircle(j * rh, 0, rp + 3);
      g.fillStyle(PAL.rimRed, 1).fillCircle(j * rh, 0, rp);
    }
  }

  private syncState(): void {
    const s = this.state, run = this.run;
    s.phase = run.phase; s.score = run.score; s.best = run.best; s.combo = run.combo; s.mult = run.mult;
    s.baskets = run.baskets; s.lastResult = run.lastResult; s.placement = this.pl; s.tau = this.tau;
    s.hoop.x = hoopX(this.pl, this.tau); s.hoop.y = this.pl.ry; s.launches = this.launches;
  }
}
