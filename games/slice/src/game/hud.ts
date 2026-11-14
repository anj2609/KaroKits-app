// Lantern Slash HUD and first-play tutorial (story 006: production/epics/lantern-slash/
// story-006-tutorial-hud-pause.md; art bible §4 colours; brief MVP feature 6).
//
// The HUD is its own small scene ('hud') launched by the play scene, so it can sit above the kit's
// Over overlay: the game-over dim then dims the playfield, never the score, lives or pause button.
// It owns no game state: every frame it reads the play scene's state (score, lives, over) through
// the `source` getter it was launched with, and animates the change (count-up, life guttering out).
import * as Phaser from 'phaser';
import { H, W, kit } from '../kit/game';
import { burst, countTo } from '../kit/juice';
import { text } from '../kit/ui';

/** The HUD scene's key. */
export const HUD_KEY = 'hud';

/** Score counter: top-centre, large paper text with a heavy ink stroke (reads over any ad). */
export const SCORE_Y = 110;
const SCORE_SIZE = 88;
const SCORE_STROKE = 14;
/** Life icons (ASSET-013 `ui_life`), top-left. Display only (no hit area). */
const LIFE_X = 60, LIFE_GAP = 72, LIFE_Y = 80, LIFE_SIZE = 64;
const LIFE_LOST_ALPHA = 0.25;
const LIFE_LOST_GREY = 0x77;
/**
 * The kit's pause button (kit.pauseButton: centre W - 70, 80, radius 46), as a rect with a small
 * margin. A stroke that starts inside it never cuts. 92 px across: above the 44 px minimum.
 */
export const PAUSE_RECT = { x: W - 70 - 52, y: 80 - 52, w: 104, h: 104 } as const;

/** True when (x, y) is inside the rect. */
export function inRect(r: { x: number; y: number; w: number; h: number }, x: number, y: number): boolean {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

/** What the HUD reads from the round each frame. */
export interface HudSource { score: number; lives: number; over: boolean }

/** Launch data for the HUD scene. */
export interface HudData { source: () => HudSource; lives: number }

/** The HUD scene: score top-centre, life icons top-left, the kit pause button top-right. */
export class LanternHud extends Phaser.Scene {
  private source: () => HudSource = () => ({ score: 0, lives: 0, over: false });
  private scoreText!: Phaser.GameObjects.Text;
  private icons: Phaser.GameObjects.Image[] = [];
  private pauseBtn!: Phaser.GameObjects.Container;
  private shownScore = 0;
  private shownLives = 0;
  private overSeen = false;

  constructor() { super(HUD_KEY); }

  create(data: HudData) {
    this.source = data.source;
    const t = kit.def.theme;
    this.shownScore = 0;
    this.shownLives = data.lives;
    this.overSeen = false;
    this.scoreText = text(this, W / 2, SCORE_Y, '0', SCORE_SIZE, t.paper, t.ink);
    this.scoreText.setStroke(t.ink, SCORE_STROKE).setShadow(0, 5, t.ink, 0, true, true);
    this.icons = [];
    for (let i = 0; i < data.lives; i++) {
      this.icons.push(this.add.image(LIFE_X + i * LIFE_GAP, LIFE_Y, 'ui_life').setDisplaySize(LIFE_SIZE, LIFE_SIZE));
    }
    this.pauseBtn = kit.pauseButton(this);
  }

  update() {
    const s = this.source();
    if (s.score !== this.shownScore) {
      // A pop still running is settled first, so rapid cuts never leave the counter at a stale scale.
      this.tweens.killTweensOf(this.scoreText);
      this.scoreText.setScale(1);
      countTo(this, this.scoreText, this.shownScore, s.score);
      this.shownScore = s.score;
    }
    while (this.shownLives > s.lives && this.shownLives > 0) {
      this.shownLives--;
      const icon = this.icons[this.shownLives];
      if (icon) this.gutterOut(icon);
    }
    if (s.over && !this.overSeen) {
      // The round is over: the pause button stays drawn at full strength but no longer takes taps
      // (kit.pause would refuse anyway while Over is open).
      this.overSeen = true;
      this.pauseBtn.disableInteractive();
    }
  }

  /** The lost life flares, dims to 25 % grey and puffs out a little smoke (ASSET-013). */
  private gutterOut(icon: Phaser.GameObjects.Image) {
    const sx = icon.scaleX, k = { v: 0 };
    // Flare up, then settle to 90 % in one continuous ease-out chain (no snap between the two).
    this.tweens.add({ targets: icon, scale: sx * 1.2, duration: 90, ease: 'Quad.easeOut',
      onComplete: () => this.tweens.add({ targets: icon, scale: sx * 0.9, duration: 330, ease: 'Quad.easeOut' }) });
    this.tweens.add({ targets: k, v: 1, duration: 420, ease: 'Quad.easeOut', onUpdate: () => {
      const g = Math.round(255 + (LIFE_LOST_GREY - 255) * k.v);
      icon.setAlpha(1 - (1 - LIFE_LOST_ALPHA) * k.v).setTint((g << 16) | (g << 8) | g);
    } });
    burst(this, icon.x, icon.y - 10, { color: [0x8a8494, 0x5a5468], count: 8, texture: 'kit-dot', speed: 90, gravity: -160, scale: 0.6, life: 520 });
  }
}

// ---- First-play tutorial: a ghost finger swipes across the slow lantern, with the howTo line ----

/** One sweep of the ghost finger, seconds; the finger moves for the first SWEEP_FRAC of it. */
const FINGER_PERIOD_S = 1.4;
const SWEEP_FRAC = 0.55;
/** Sweep half-length (x, y) around the lantern, game units: lower-left to upper-right. */
const SWEEP_DX = 200, SWEEP_DY = 80;
const HINT_Y_H = 0.34;
const HINT_SIZE = 40;
const FADE_MS = 300;

/** The finger's offset from the lantern and its alpha at phase p (0..1): fades in, sweeps, fades out. */
export function fingerAt(p: number): { dx: number; dy: number; alpha: number } {
  const q = Math.min(1, p / SWEEP_FRAC);
  const e = 1 - (1 - q) * (1 - q); // ease-out
  const alpha = p < 0.08 ? p / 0.08 : p < SWEEP_FRAC ? 1 : Math.max(0, 1 - (p - SWEEP_FRAC) / 0.2);
  return { dx: -SWEEP_DX + 2 * SWEEP_DX * e, dy: SWEEP_DY - 2 * SWEEP_DY * e, alpha };
}

/** The first-play hint, drawn in the play scene: the one-line howTo and a drawn ghost finger. */
export class TutorialHint {
  private readonly hint: Phaser.GameObjects.Text;
  private readonly finger: Phaser.GameObjects.Graphics;
  private readonly trail: Phaser.GameObjects.Graphics;
  private t = 0;
  private done = false;

  constructor(private readonly scene: Phaser.Scene, howTo: string, depth: number) {
    const th = kit.def.theme;
    this.hint = text(scene, W / 2, H * HINT_Y_H, howTo, HINT_SIZE, th.paper, th.ink).setDepth(depth).setAlpha(0);
    scene.tweens.add({ targets: this.hint, alpha: 1, duration: FADE_MS, ease: 'Quad.easeOut' });
    this.trail = scene.add.graphics().setDepth(depth);
    this.finger = scene.add.graphics().setDepth(depth + 1).setAlpha(0);
    drawFinger(this.finger);
  }

  /** Moves the finger across the lantern at (x, y); hidden when no lantern is up. */
  update(dt: number, x: number, y: number, visible: boolean) {
    if (this.done) return;
    this.t += dt;
    const p = (this.t % FINGER_PERIOD_S) / FINGER_PERIOD_S;
    const f = fingerAt(p);
    const a = visible ? f.alpha : 0;
    this.finger.setPosition(x + f.dx, y + f.dy).setAlpha(a * 0.9);
    this.trail.clear();
    if (a > 0 && p > 0.02) {
      this.trail.lineStyle(10, 0xfff3dc, 0.45 * a);
      this.trail.lineBetween(x - SWEEP_DX, y + SWEEP_DY, x + f.dx, y + f.dy);
    }
  }

  /** The first cut: the hint and finger fade out (never in one frame), then are destroyed. */
  dismiss() {
    if (this.done) return;
    this.done = true;
    this.trail.clear();
    this.scene.tweens.add({ targets: [this.hint, this.finger], alpha: 0, duration: FADE_MS, ease: 'Quad.easeOut',
      onComplete: () => { this.hint.destroy(); this.finger.destroy(); this.trail.destroy(); } });
  }
}

/** A pointing hand, fingertip at (0, 0): paper fill, ink outline (art bible §4), drawn once. */
function drawFinger(g: Phaser.GameObjects.Graphics) {
  const ink = 0x120c24, paper = 0xfff3dc;
  g.fillStyle(0x000000, 0.25); g.fillCircle(6, 8, 26);
  g.lineStyle(5, ink, 1); g.fillStyle(paper, 1);
  // Palm and three folded fingers below the pointing finger.
  g.fillRoundedRect(-22, 30, 58, 62, 18); g.strokeRoundedRect(-22, 30, 58, 62, 18);
  // Thumb.
  g.fillRoundedRect(-38, 40, 24, 40, 12); g.strokeRoundedRect(-38, 40, 24, 40, 12);
  // Pointing finger, tip at the origin.
  g.fillRoundedRect(-12, -6, 24, 64, 12); g.strokeRoundedRect(-12, -6, 24, 64, 12);
  // Touch ring at the fingertip.
  g.lineStyle(4, paper, 0.8); g.strokeCircle(0, 0, 22);
}
