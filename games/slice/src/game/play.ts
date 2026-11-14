// Lantern Slash play scene. Design source: design/game-brief.md "Rules and numbers"; story
// production/epics/lantern-slash/story-001-toss-and-slice.md (toss, slice, halves, miss, lives)
// story-002-firecracker-hazard.md (firecracker spawn, cut ends the run, endedBy),
// story-003-combo-score-koi.md (stroke state machine, combo bonus at stroke end, callout, koi) and
// story-004-rising-pace.md (paceAt drives the spawner; t advances only in unpaused update()) and
// story-006-tutorial-hud-pause.md (HUD scene in ./hud.ts, first-play tutorial, Escape pauses).
// Pure rules live in ./rules.ts; every tuning value comes from data/config.json via ./config.ts.
import * as Phaser from 'phaser';
import { H, W, kit, audio } from '../kit/game';
import { flash, floatText, shake } from '../kit/juice';
import { text } from '../kit/ui';
import { adEvent, isBrandPicture, runEnd } from '../kit/adforge';
import { manual, seedFrom } from '../hook';
import { config as cfg } from './config';
import { Fx, RIM_KEY, RING_KEY, RING_PX } from './fx';
import { HUD_KEY, LanternHud, PAUSE_RECT, SCORE_Y, TutorialHint, inRect, type HudData } from './hud';
import { LanternSfx, defineSounds } from './sounds';
import {
  LANTERN_TYPES, cutScore, frameDt, gravity, halfAngle, hitRadiusFracFor, isCut, isGone, isMissed, makeRng,
  newStroke, paceAt, pickKind, pickLanternType, rollKoi, rollToss, sampleSpeed, slotFor, strokeBegin, strokeCut,
  strokeEnd, strokeFast, strokeIdle, tossVy, tossY,
  type LanternType, type ObjectKind, type Pace, type Toss,
} from './rules';

// ---- Art-bible values (design/art/art-bible.md §4); presentation, not tuning --------------------
/** Type colours, used for each cut's spark burst (the rings themselves are baked in ./fx.ts). */
const RING_COLOR: Record<LanternType, number> = { red: 0xff6b5b, teal: 0x2ec4b6, gold: 0xf7b733, violet: 0xa77bff };
const KOI_SPARK = [0xffd34d, 0xfff3dc, 0xffffff];
const GOLD_SPRAY = [0xffd34d, 0xffe38a, 0xfff3dc];
const BLAST_SPARK = [0xe0202a, 0x1e1a1c, 0xffffff, 0xff7a1f];
const GOLD_CSS = '#FFD34D', INK_CSS = '#120C24', CREAM_CSS = '#FFF3DC';
/** Combo callout and bonus text. */
const COMBO_Y_H = 0.3;
const COMBO_SIZE = 64;
const COMBO_FADE_MS = 400;
/** The callout holds this long after the stroke ends, so a quick swipe still reads it. */
const COMBO_HOLD_MS = 450;
const FLY_MS = 520;
/** Objects left on screen once a firecracker is cut: dim to 50 % (art bible §4) and grey. */
const FROZEN_ALPHA = 0.5;
const FROZEN_TINT = 0x9a9a9a;
/** Display depths. */
const DEPTH = { objects: 100, halves: 200, fx: 300, trail: 350, blast: 380, hud: 4000 } as const;

// Sprite keys, built once (no string allocation in update()).
const WHOLE_KEY = {} as Record<LanternType, string>;
const LEFT_KEY = {} as Record<LanternType, string>;
const RIGHT_KEY = {} as Record<LanternType, string>;
for (const t of LANTERN_TYPES) { WHOLE_KEY[t] = `lantern_${t}`; LEFT_KEY[t] = `lantern_${t}_left`; RIGHT_KEY[t] = `lantern_${t}_right`; }

/** One whole object as the checks see it (plain data, readable through window.game.state). */
export interface ObjectView {
  alive: boolean;
  kind: ObjectKind;
  type: LanternType;
  slot: number;
  x: number;
  y: number;
  /** Vertical speed, px/s, y down (negative while rising). */
  vy: number;
  cut: boolean;
}

/** One half as the checks see it (pool entry; `angle` in degrees, 0 at the cut). */
export interface HalfView { alive: boolean; side: 'left' | 'right'; x: number; y: number; angle: number; age: number }

/** Why the round ended: lives ran out, a firecracker was cut, or still playing. */
export type EndedBy = 'lives' | 'firecracker' | null;

/** The round's public state (window.game.state). */
export interface PlayState {
  score: number;
  lives: number;
  /** Live whole objects on screen. */
  objects: number;
  over: boolean;
  /** Seconds since the round started. */
  t: number;
  /** The whole-object pool, fixed length; entries with `alive` are on screen. */
  items: ObjectView[];
  /** Halves currently flying. */
  halves: number;
  /** The half pool, fixed length; entries with `alive` are flying. */
  halfItems: HalfView[];
  /** How the round ended (null while playing). */
  endedBy: EndedBy;
  /** Cuts (lanterns + koi) in the current stroke, n; 0 between strokes. */
  combo: number;
  /** The combo bonus paid when the last stroke ended (0 if none). */
  lastBonus: number;
  /** Strokes ended this round. */
  strokes: number;
  /** Koi spawned this round. */
  kois: number;
  /** First play: the tutorial (one slow lantern, ghost finger, howTo line) is up until the first cut. */
  tutorial: boolean;
  /** Test-only (present only under ?manual=1): places a resting object (vx = vy0 = 0) at x, y. */
  spawnAt?: (kind: ObjectKind, x: number, y: number, type?: LanternType) => boolean;
}

/** A pooled whole object: its toss, its age and its view (identity glow behind the ad-able sprite,
 *  identity rim in front of it). */
interface Obj extends Toss {
  s: ObjectView;
  age: number;
  view: Phaser.GameObjects.Container;
  /** Gravity multiplier: 1, or tutorial_gravity_mul for the slow tutorial lantern. */
  gk: number;
  /** True for the tutorial lantern (a miss re-tosses it and costs no life). */
  tut: boolean;
  /** The baked identity glow (ASSET-010) behind the sprite, at ring_glow_scale x slot; pulses
   *  (hazard) or rotates (koi). */
  ring: Phaser.GameObjects.Image;
  /** The glow's scale (ring_glow_scale x slot / RING_PX), before the pulse. */
  ringScale: number;
  /** The identity rim in front of the sprite, at ring_rim_scale x slot (hidden for the hazard). */
  rim: Phaser.GameObjects.Image;
  /** The rim's scale (ring_rim_scale x slot / RING_PX). */
  rimScale: number;
  img: Phaser.GameObjects.Image;
}

/** A pooled half: free flight under gravity, spinning and fading. */
interface Half {
  v: HalfView;
  img: Phaser.GameObjects.Image;
  vx: number; vy: number; spin: number; slot: number;
}

function freshState(): PlayState {
  return {
    score: 0, lives: cfg.lives, objects: 0, over: false, t: 0, items: [], halves: 0, halfItems: [], endedBy: null,
    combo: 0, lastBonus: 0, strokes: 0, kois: 0, tutorial: false,
  };
}

export class SlicePlay extends Phaser.Scene {
  state: PlayState = freshState();
  private rng = makeRng(1);
  private objs: Obj[] = [];
  private halves: Half[] = [];
  private g = 0;
  private comboText!: Phaser.GameObjects.Text;
  private hint: TutorialHint | null = null;
  private fx!: Fx;
  private sfx!: LanternSfx;
  /** Fuse hiss ticker (ms since the last grain), one for all firecrackers on screen. */
  private fuseMs = 0;

  // Spawner
  private spawnIn = 0;
  private pending = 0;
  private staggerIn = 0;
  private volleyIndex = 0;
  private volleyCrackers = 0;
  private pace: Pace = { gap: 0, size: 0, crackerP: 0 };
  private lastKoiT = -1;

  // Stroke (single pointer): the pointer that owns it, the last sample, and the stroke's cuts.
  private playMs = 0;
  private frameMs = 1000 / 60;
  private strokePointer = -1;
  private stroke = newStroke();
  private lastX = 0;
  private lastY = 0;
  private lastMs = 0;

  constructor() { super('play'); }

  create() {
    this.initState();
    this.singleTextureBatches();
    kit.def.backdrop(this);
    defineSounds();
    this.sfx = new LanternSfx(cfg, (ms, fn) => { this.time.delayedCall(ms, fn); });
    this.fx = new Fx(this, cfg, DEPTH);
    this.buildPools();
    if (manual) this.state.spawnAt = (kind, x, y, type) => this.spawnAt(kind, x, y, type);
    this.buildHud();
    this.bindInput();
    // First play: the spawner waits; one slow lantern rises with a ghost finger and the howTo line.
    this.hint = null;
    if (kit.firstPlay) {
      this.state.tutorial = true;
      this.hint = new TutorialHint(this, kit.def.howTo, DEPTH.hud);
    }
  }

  /**
   * Render fix (polish phase 3): Phaser 4.2.1's multi-texture fragment shader picks the sampler with an
   * exact float compare on the interpolated texture id, and a ROTATED quad on a texture unit above 0
   * loses whole triangles (the cut halves, the trail and the slash lines are all rotated). Phaser
   * already batches one texture at a time on phones (autoMobileTextures), where the game runs in the
   * hub; this does the same on desktop browsers, so the look and the draw-call count match the target.
   */
  private singleTextureBatches() {
    const r = this.game.renderer as Phaser.Renderer.WebGL.WebGLRenderer | Phaser.Renderer.Canvas.CanvasRenderer;
    (r as Phaser.Renderer.WebGL.WebGLRenderer).renderNodes?.setMaxParallelTextureUnits(1);
  }

  /** Resets the round: public state, rng, gravity, stroke and spawner. */
  private initState() {
    this.state = freshState();
    this.rng = makeRng(seedFrom(cfg.seed));
    this.g = gravity(cfg, H);
    this.playMs = 0; this.fuseMs = 0;
    this.strokePointer = -1; this.stroke = newStroke();
    this.spawnIn = cfg.firstVolleyDelayS; this.pending = 0; this.staggerIn = 0;
    this.volleyIndex = 0; this.volleyCrackers = 0; this.lastKoiT = -1;
  }

  /** The combo callout, and the HUD scene (score, lives, kit pause button) directly above this one,
   *  so the kit's Over dim can sit between the playfield and the HUD (see ./hud.ts). */
  private buildHud() {
    this.comboText = text(this, W / 2, H * COMBO_Y_H, '', COMBO_SIZE, GOLD_CSS, INK_CSS).setDepth(DEPTH.hud).setAlpha(0);
    if (!this.game.scene.getScene(HUD_KEY)) this.scene.add(HUD_KEY, LanternHud, false);
    const hudData: HudData = { source: () => this.state, lives: cfg.lives };
    this.scene.launch(HUD_KEY, hudData);
    this.scene.moveAbove('play', HUD_KEY);
  }

  /** Pointer stroke input and Escape/P to pause (while paused the kit's overlay takes Escape to
   *  resume; this scene is then not active, so the listener ignores it); all unbound on shutdown. */
  private bindInput() {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat && this.scene.isActive() && !this.state.over) kit.pause(this);
    };
    window.addEventListener('keydown', onKey);
    const down = (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => this.onDown(p, over);
    const move = (p: Phaser.Input.Pointer) => this.onMove(p);
    const up = (p: Phaser.Input.Pointer) => this.onUp(p);
    const reset = () => this.releasePointer();
    this.input.on('pointerdown', down);
    this.input.on('pointermove', move);
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    this.events.on('pause', reset);
    this.events.on('resume', reset);
    this.events.once('shutdown', () => {
      this.input.off('pointerdown', down); this.input.off('pointermove', move);
      this.input.off('pointerup', up); this.input.off('pointerupoutside', up);
      this.events.off('pause', reset); this.events.off('resume', reset);
      window.removeEventListener('keydown', onKey);
      this.scene.stop(HUD_KEY);
      this.hint = null;
    });
  }

  // ---- Pools (lantern_pool, half_pool): built once per round, reused, never grown --------------

  private buildPools() {
    const slot = cfg.lanternSlot;
    this.objs = [];
    this.state.items = [];
    for (let i = 0; i < cfg.lanternPool; i++) {
      const ring = this.add.image(0, 0, RING_KEY.red);
      const img = this.add.image(0, 0, WHOLE_KEY.red).setDisplaySize(slot, slot);
      const rim = this.add.image(0, 0, RIM_KEY.red);
      const view = this.add.container(0, 0, [ring, img, rim]).setDepth(DEPTH.objects).setVisible(false);
      const s: ObjectView = { alive: false, kind: 'lantern', type: 'red', slot, x: 0, y: 0, vy: 0, cut: false };
      this.state.items.push(s);
      this.objs.push({ s, age: 0, gk: 1, tut: false, view, ring, ringScale: 1, rim, rimScale: 1, img, x0: 0, y0: 0, vx: 0, vy0: 0 });
    }
    this.halves = [];
    this.state.halfItems = [];
    for (let i = 0; i < cfg.halfPool; i++) {
      const img = this.add.image(0, 0, LEFT_KEY.red).setDepth(DEPTH.halves).setVisible(false);
      const v: HalfView = { alive: false, side: 'left', x: 0, y: 0, angle: 0, age: 0 };
      this.state.halfItems.push(v);
      this.halves.push({ v, img, vx: 0, vy: 0, spin: 0, slot });
    }
  }

  private freeObj(): Obj | null {
    for (const o of this.objs) if (!o.s.alive) return o;
    return null;
  }

  private freeHalf(): Half | null {
    for (const h of this.halves) if (!h.v.alive) return h;
    return null;
  }

  // ---- Spawning ------------------------------------------------------------------------------

  /** Spawns the volley's next object: a lantern or a firecracker (pickKind); a lantern may then
   *  become the koi (rollKoi: koi_chance from koi_start_s, koi_min_gap_s apart). */
  private spawnObject() {
    const o = this.freeObj();
    if (!o) return;
    const t = this.state.t;
    let kind: ObjectKind = pickKind(this.rng, t, this.volleyIndex, this.volleyCrackers, cfg);
    this.volleyIndex++;
    if (kind === 'firecracker') this.volleyCrackers++;
    else if (rollKoi(this.rng, t, this.lastKoiT, cfg)) { kind = 'koi'; this.lastKoiT = t; this.state.kois++; }
    const type: LanternType = kind === 'lantern' ? pickLanternType(this.rng) : 'red';
    rollToss(this.rng, cfg, W, H, slotFor(kind, cfg), o);
    o.gk = 1; o.tut = false;
    this.show(o, kind, type);
  }

  /** Test-only spawn (?manual=1): a resting object at x, y that then falls under gravity. A lantern
   *  is `type` (default red); the koi and the firecracker ignore it. */
  private spawnAt(kind: ObjectKind, x: number, y: number, type: LanternType = 'red'): boolean {
    const o = this.freeObj();
    if (!o || this.state.over) return false;
    o.x0 = x; o.y0 = y; o.vx = 0; o.vy0 = 0; o.gk = 1; o.tut = false;
    this.show(o, kind, kind === 'lantern' && LANTERN_TYPES.includes(type) ? type : 'red');
    return true;
  }

  /** Puts a pooled object on screen from its toss (o.x0, o.y0, o.vx, o.vy0). */
  private show(o: Obj, kind: ObjectKind, type: LanternType) {
    const slot = slotFor(kind, cfg);
    o.age = 0;
    const s = o.s;
    s.alive = true; s.kind = kind; s.type = type; s.slot = slot; s.cut = false;
    s.x = o.x0; s.y = o.y0; s.vy = -o.vy0;
    const ringKey = kind === 'firecracker' ? RING_KEY.hazard : kind === 'koi' ? RING_KEY.koi : RING_KEY[type];
    const imgKey = kind === 'firecracker' ? 'hazard_firecracker' : kind === 'koi' ? 'bonus_koi' : WHOLE_KEY[type];
    o.ringScale = (slot * cfg.ringGlowScale) / RING_PX;
    o.ring.setTexture(ringKey).setScale(o.ringScale).setRotation(0).clearTint();
    o.rimScale = (slot * cfg.ringRimScale) / RING_PX;
    // A brand's own lantern (or koi) is the object itself: no game rim painted over it (the glow behind stays).
    if (kind === 'firecracker' || isBrandPicture(imgKey)) o.rim.setVisible(false);
    else o.rim.setTexture(kind === 'koi' ? RIM_KEY.koi : RIM_KEY[type]).setScale(o.rimScale).setRotation(0).clearTint().setVisible(true);
    o.img.setTexture(imgKey).setDisplaySize(slot, slot).clearTint();
    this.tweens.killTweensOf(o.view);
    o.view.setScale(1);
    o.view.setPosition(s.x, s.y).setVisible(true).setAlpha(1);
  }

  /** The tutorial lantern: straight up from the bottom centre under tutorial_gravity_mul, so it
   *  rises slowly to tutorial_peak_h and hangs there long enough to read the ghost finger. */
  private spawnTutorial() {
    const o = this.freeObj();
    if (!o) return;
    const slot = slotFor('lantern', cfg), g = this.g * cfg.tutorialGravityMul;
    o.x0 = W / 2; o.y0 = H + slot / 2; o.vx = 0;
    o.vy0 = Math.sqrt(2 * g * (o.y0 - H * cfg.tutorialPeakH));
    o.gk = cfg.tutorialGravityMul; o.tut = true;
    this.show(o, 'lantern', 'gold');
  }

  /** The tutorial lantern on screen, or null. */
  private tutorialObj(): Obj | null {
    for (const o of this.objs) if (o.s.alive && o.tut) return o;
    return null;
  }

  /** The first cut ends the tutorial: the hint fades, the save remembers, the spawner starts. */
  private endTutorial() {
    if (!this.state.tutorial) return;
    this.state.tutorial = false;
    this.hint?.dismiss();
    this.hint = null;
    kit.markTutorialSeen();
    this.spawnIn = cfg.firstVolleyDelayS;
  }

  private updateSpawner(dt: number) {
    if (this.state.tutorial) {
      if (this.tutorialObj()) return;
      this.spawnIn -= dt;
      if (this.spawnIn <= 0) this.spawnTutorial();
      return;
    }
    if (this.pending > 0) {
      this.staggerIn -= dt;
      if (this.staggerIn <= 0) {
        this.spawnObject();
        this.pending--;
        this.staggerIn = cfg.volleyStaggerS;
        if (this.pending === 0) this.spawnIn = paceAt(this.state.t, cfg, this.pace).gap;
      }
      return;
    }
    this.spawnIn -= dt;
    if (this.spawnIn <= 0 && this.state.objects < cfg.maxObjects) {
      this.pending = paceAt(this.state.t, cfg, this.pace).size;
      this.staggerIn = 0;
      this.volleyIndex = 0; this.volleyCrackers = 0;
    }
  }

  // ---- Stroke and cut --------------------------------------------------------------------------

  /** The sample clock: game time under ?manual=1 (step() is the only clock), else real time. */
  private nowMs(): number { return manual ? this.playMs : performance.now(); }

  /** The dt floor for a sample. Under ?manual=1 the hook moves one frame per swipe point, so a
   *  sample that game time has not yet advanced past counts as one frame, not as instant. */
  private dtFloorMs(): number { return manual ? Math.max(cfg.sampleDtFloorMs, this.frameMs) : cfg.sampleDtFloorMs; }

  private onDown(p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) {
    // Single pointer; a stroke that starts on the pause button (or any UI) never cuts.
    if (this.state.over || this.strokePointer !== -1 || over.length > 0 || inRect(PAUSE_RECT, p.x, p.y)) return;
    this.strokePointer = p.id;
    this.lastX = p.x; this.lastY = p.y; // fixed camera: pointer x/y are world coordinates
    this.lastMs = this.nowMs();
    strokeBegin(this.stroke, this.lastMs);
    this.fx.trailBegin(p.x, p.y, this.lastMs);
  }

  private onMove(p: Phaser.Input.Pointer) {
    if (p.id !== this.strokePointer || this.state.over) return;
    const ms = this.nowMs(), x = p.x, y = p.y;
    this.fx.trailPush(x, y, ms);
    const speed = sampleSpeed(this.lastX, this.lastY, x, y, ms - this.lastMs, this.dtFloorMs());
    if (speed >= cfg.minCutSpeed) {
      strokeFast(this.stroke, ms);
      // Lanterns on this segment are cut (and keep their points) before a firecracker ends the run.
      let cracker: Obj | null = null;
      for (const o of this.objs) {
        const s = o.s;
        if (!s.alive || s.cut) continue;
        if (!isCut(speed, cfg.minCutSpeed, this.lastX, this.lastY, x, y, s.x, s.y, s.slot, hitRadiusFracFor(s.kind, cfg))) continue;
        if (s.kind === 'firecracker') { if (!cracker) cracker = o; } else this.cut(o, x - this.lastX, y - this.lastY);
      }
      if (cracker) { this.explode(cracker); return; }
    }
    this.lastX = x; this.lastY = y; this.lastMs = ms;
  }

  private onUp(p: Phaser.Input.Pointer) {
    if (p.id !== this.strokePointer) return;
    this.releasePointer();
  }

  private releasePointer() {
    this.endStroke();
    this.strokePointer = -1;
  }

  /** Ends the active stroke (pointer up, idle, pause, run over) and pays its combo bonus:
   *  comboBonus(n), or nothing when the stroke cut a firecracker (rules.strokeEnd). */
  private endStroke() {
    if (this.stroke.phase !== 'active') return;
    const bonus = strokeEnd(this.stroke, cfg);
    this.state.strokes++;
    this.state.lastBonus = bonus;
    this.state.combo = 0;
    if (bonus > 0) {
      this.addScore(bonus);
      this.flyToScore(W / 2, H * COMBO_Y_H + COMBO_SIZE, '+' + bonus, 52, GOLD_CSS);
    }
    this.tweens.killTweensOf(this.comboText);
    if (this.comboText.alpha > 0) {
      const c = this.comboText;
      if (c.alpha < 1) this.tweens.add({ targets: c, alpha: 1, scale: 1, duration: 80, ease: 'Quad.easeOut' });
      this.tweens.add({ targets: c, alpha: 0, scale: 1.12, delay: COMBO_HOLD_MS, duration: COMBO_FADE_MS, ease: 'Quad.easeOut' });
    }
  }

  /** Adds to the score; the HUD scene sees the change and rolls its counter up (kit countTo). */
  private addScore(points: number) {
    this.state.score += points;
  }

  /** A "+N" that pops in where it was earned and flies into the score counter (kit floatText:
   *  its rise carries it up to the counter; an x tween curves it in). */
  private flyToScore(x: number, y: number, label: string, size: number, color: string) {
    // Below the combo callout (DEPTH.hud), so a +1 flying up through it never covers the words.
    const t = floatText(this, x, y, label, { size, color, stroke: INK_CSS, rise: y - SCORE_Y, ms: FLY_MS, depth: DEPTH.hud - 2 });
    this.tweens.add({ targets: t, x: W / 2, delay: 250, duration: FLY_MS, ease: 'Sine.easeOut' });
  }

  /** A cut object that leaves no halves (koi, firecracker) swells and fades out, never in one frame. */
  private fadeOut(o: Obj, scale: number, ms: number) {
    this.tweens.killTweensOf(o.view);
    this.tweens.add({ targets: o.view, scale, alpha: 0, duration: ms, ease: 'Quad.easeOut', onComplete: () => o.view.setVisible(false) });
  }

  /** Cuts a lantern (two halves fly apart) or the koi (a gold burst, no halves): +score, n += 1,
   *  and the gold "COMBO xN!" callout once n reaches combo_min. Juice per story 005. */
  private cut(o: Obj, dx: number, dy: number) {
    const s = o.s;
    s.cut = true;
    s.alive = false;
    strokeCut(this.stroke, s.kind);
    const n = this.stroke.n;
    this.state.combo = n;
    const speed = Math.sqrt(dx * dx + dy * dy);
    this.fx.slash(s.x, s.y, dx, dy, s.slot * 1.2);
    // Measurement: the whole piece's sprite key (a lantern's halves are parts of it).
    adEvent(s.kind === 'koi' ? 'bonus_koi' : WHOLE_KEY[s.type], 'sliced');
    if (s.kind === 'koi') {
      this.fadeOut(o, 1.3, 180);
      this.fx.burst(s.x, s.y, { color: KOI_SPARK, count: 24, texture: 'kit-spark', speed: 460 + speed, depth: DEPTH.fx });
      this.flyToScore(s.x, s.y - s.slot * 0.7, '+' + cfg.scoreKoi, 52, GOLD_CSS);
      this.sfx.koi();
    } else {
      o.view.setVisible(false); // the two halves start exactly where the whole was
      const split = cfg.halfSplitSpeedW * W;
      this.spawnHalf('left', LEFT_KEY[s.type], s, o.vx - split, -cfg.halfSpinDps);
      this.spawnHalf('right', RIGHT_KEY[s.type], s, o.vx + split, cfg.halfSpinDps);
      this.fx.burst(s.x, s.y, { color: [RING_COLOR[s.type], 0xfff3dc], count: 12, texture: 'kit-spark', speed: 380 + speed, depth: DEPTH.fx });
      // Starts above the halves and is offset per cut (x and y), so a stroke's +1s never stack.
      this.flyToScore(s.x + ((n % 3) - 1) * 34, s.y - s.slot * 0.7 - (n % 2) * 40, '+' + cutScore(s.kind, cfg), 44, CREAM_CSS);
      this.sfx.slice(n, this.playMs);
    }
    this.addScore(cutScore(s.kind, cfg));
    if (n >= cfg.comboMin) this.comboCallout(n);
    this.endTutorial();
  }

  /** The gold "COMBO xN!": fades in from a 1.35x pop (ease-out), with a gold spark spray. */
  private comboCallout(n: number) {
    const c = this.comboText;
    this.tweens.killTweensOf(c);
    const fresh = c.alpha < 0.5;
    c.setText('COMBO x' + n + '!').setScale(fresh ? 0.6 : 1.35);
    this.tweens.add({ targets: c, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, alpha: 1, duration: 70, ease: 'Quad.easeOut' });
    this.fx.burst(W / 2 - 170, H * COMBO_Y_H, { color: GOLD_SPRAY, count: 8, texture: 'kit-spark', speed: 480, gravity: 500, depth: DEPTH.hud - 1 });
    this.fx.burst(W / 2 + 170, H * COMBO_Y_H, { color: GOLD_SPRAY, count: 8, texture: 'kit-spark', speed: 480, gravity: 500, depth: DEPTH.hud - 1 });
    this.sfx.combo(n);
  }

  /**
   * Starts a pooled half exactly over the whole lantern: the half textures are full-size (256 x 256,
   * the half's pixels on its own side), so at the whole's spot, slot size and angle 0 the two halves
   * together read as the whole lantern. Every display property is reset on reuse (texture, origin,
   * flip, angle, display size, alpha); the angle is then set from age, never accumulated.
   */
  private spawnHalf(side: 'left' | 'right', key: string, s: ObjectView, vx: number, spin: number) {
    const h = this.freeHalf();
    if (!h) return;
    const v = h.v;
    v.alive = true; v.side = side; v.x = s.x; v.y = s.y; v.angle = 0; v.age = 0;
    h.vx = vx; h.vy = s.vy; h.spin = spin; h.slot = s.slot;
    h.img.setTexture(key).setOrigin(0.5, 0.5).setFlip(false, false).setAngle(0)
      .setDisplaySize(s.slot, s.slot).setPosition(v.x, v.y).setAlpha(1).setVisible(true);
  }

  /**
   * A cut firecracker ends the run at once (brief "Firecracker cut"): input and spawning stop, the
   * objects left on screen freeze and dim to 50 % grey, then after firecracker_end_delay_s
   * kit.gameOver. Points already scored stay. Juice: red-black starburst with a white core, white
   * flash, heavy shake, ls_blast and its buzz.
   */
  private explode(o: Obj) {
    if (this.state.over) return;
    const s = o.s;
    s.cut = true; s.alive = false;
    this.fadeOut(o, 1.25, 140);
    this.state.over = true;
    this.state.endedBy = 'firecracker';
    this.pending = 0;
    strokeCut(this.stroke, 'firecracker'); // the stroke's combo bonus is void
    this.releasePointer();
    for (const other of this.objs) {
      if (!other.s.alive) continue;
      other.img.setTint(FROZEN_TINT); other.ring.setTint(FROZEN_TINT); other.rim.setTint(FROZEN_TINT);
      this.tweens.add({ targets: other.view, alpha: FROZEN_ALPHA, duration: 240, ease: 'Quad.easeOut' });
    }
    this.fx.blast(s.x, s.y, s.slot);
    this.fx.burst(s.x, s.y, { color: BLAST_SPARK, count: 36, texture: 'kit-spark', speed: 680, scale: 0.9, life: 700, depth: DEPTH.blast });
    this.fx.burst(s.x, s.y, { color: [0x1e1a1c, 0x4a2347], count: 14, texture: 'kit-dot', speed: 260, gravity: 200, life: 800, depth: DEPTH.fx });
    flash(this, 0xffffff, 0.7, 240);
    shake(this, 0.03, 420);
    this.sfx.blast();
    this.time.delayedCall(cfg.firecrackerEndDelayS * 1000, () => this.finish());
  }

  // ---- Miss and game over ----------------------------------------------------------------------

  /** A lantern fell uncut: short shake, ls_miss, and the lost life icon gutters out (ASSET-013). */
  private loseLife() {
    if (this.state.over) return;
    this.state.lives = Math.max(0, this.state.lives - 1); // the HUD scene gutters the icon out
    shake(this, 0.008, 160);
    this.sfx.miss(this.playMs);
    if (this.state.lives <= 0) {
      // Game over by lives: no flash (art bible §2); the last icon guttering out is the cue.
      this.state.over = true;
      this.state.endedBy = 'lives';
      this.releasePointer();
      this.time.delayedCall(cfg.livesEndDelayS * 1000, () => this.finish());
    }
  }

  /** Opens the kit Over overlay and lifts the HUD above its dim (score and lives stay full strength). */
  private finish() {
    runEnd(this.state.score, this.playMs, this.state.endedBy ?? undefined);
    kit.gameOver(this, this.state.score);
    this.scene.bringToTop(HUD_KEY);
  }

  // ---- Frame ---------------------------------------------------------------------------------

  update(_time: number, delta: number) {
    // Runs only while the scene is active: the kit's pause (and the hub's pause, which opens it and
    // sleeps the loop) stop update(), so t counts only unpaused play time; frameDt caps a long frame.
    const dt = frameDt(delta, cfg);
    this.playMs += dt * 1000;
    this.frameMs = delta;
    if (!this.state.over) {
      this.state.t += dt;
      if (strokeIdle(this.stroke, this.nowMs(), cfg)) this.endStroke();
      this.updateSpawner(dt);
    }
    const crackers = this.updateObjects(dt);
    this.updateFuse(dt, crackers);
    this.updateHalves(dt);
    if (this.hint) {
      const tut = this.tutorialObj();
      this.hint.update(dt, tut ? tut.s.x : W / 2, tut ? tut.s.y : H * cfg.tutorialPeakH, tut !== null);
    }
    const combo = this.stroke.phase === 'active' && this.stroke.n >= cfg.comboMin;
    this.fx.update(this.nowMs(), combo ? cfg.trailComboMul : 1);
  }

  /** Moves every live whole object along its toss, retires the gone ones (an uncut lantern costs a
   *  life) and animates the identity glow. Returns the firecrackers on screen. No allocation. */
  private updateObjects(dt: number): number {
    // After a firecracker is cut the remaining objects freeze where they are.
    const frozen = this.state.endedBy === 'firecracker';
    const pulseW = cfg.hazardPulseHz * Math.PI * 2, koiW = cfg.koiPulseHz * Math.PI * 2;
    const objs = this.objs;
    let live = 0, crackers = 0;
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i], s = o.s;
      if (!s.alive) continue;
      if (frozen) { live++; continue; }
      o.age += dt;
      s.x = o.x0 + o.vx * o.age;
      const g = this.g * o.gk;
      s.y = tossY(o.y0, o.vy0, g, o.age);
      s.vy = tossVy(o.vy0, g, o.age);
      if (isGone(s.vy, s.y, H, s.slot)) {
        s.alive = false;
        o.view.setVisible(false);
        // A missed tutorial lantern costs nothing: it is tossed again after tutorial_retoss_s.
        if (o.tut) { o.tut = false; this.spawnIn = cfg.tutorialRetossS; continue; }
        if (isMissed(s.kind, s.cut, s.vy, s.y, H, s.slot)) this.loseLife();
        continue;
      }
      o.view.setPosition(s.x, s.y);
      // Identity glow motion, set from age (never accumulated): the hazard pulses with the fuse, the
      // koi sunburst breathes; lantern rings stay still. Identity layers are never rotated: Phaser
      // 4.2.1's multi-texture shader selects the sampler with an exact float compare on the
      // interpolated texture id, so a rotated quad on a texture unit above 0 loses whole triangles.
      if (s.kind === 'firecracker') { o.ring.setScale(o.ringScale * (1 + 0.04 * (1 - Math.cos(o.age * pulseW)))); crackers++; }
      else if (s.kind === 'koi') o.ring.setScale(o.ringScale * (1 + cfg.koiPulseAmp * (1 - Math.cos(o.age * koiW))));
      live++;
    }
    this.state.objects = live;
    return crackers;
  }

  /** One fuse-hiss ticker for every firecracker on screen; stops on blast, pause and game over. */
  private updateFuse(dt: number, crackers: number) {
    if (crackers > 0 && !this.state.over) {
      this.fuseMs += dt * 1000;
      if (this.fuseMs >= cfg.fuseTickMs) { this.fuseMs -= cfg.fuseTickMs; this.sfx.fuse(); }
    } else this.fuseMs = 0;
  }

  /** Flies, spins and fades the live halves; retires them after half_fade_s or below the screen. */
  private updateHalves(dt: number) {
    const fade = cfg.halfFadeS, halves = this.halves;
    let flying = 0;
    for (let i = 0; i < halves.length; i++) {
      const h = halves[i], v = h.v;
      if (!v.alive) continue;
      v.age += dt;
      h.vy += this.g * dt;
      v.x += h.vx * dt;
      v.y += h.vy * dt;
      if (v.age >= fade || v.y > H + h.slot) { v.alive = false; h.img.setVisible(false); continue; }
      v.angle = halfAngle(h.spin, v.age);
      const u = v.age / fade; // smoothstep fade: holds, then eases out; never a pop
      h.img.setPosition(v.x, v.y).setAngle(v.angle).setAlpha(1 - u * u * (3 - 2 * u));
      flying++;
    }
    this.state.halves = flying;
  }
}
