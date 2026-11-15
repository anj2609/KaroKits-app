// Popcorn Panic play scene. The rules (rules.ts) run on the scene clock: update() calls step(state, dt)
// and a tap calls tap(state, c, r); both return events this scene animates (bursts, falls, flights,
// pop-ups, shakes). Everything drawn comes from style.ts. Kernels, the bucket and the collectibles
// are AdForge sprites drawn with setDisplaySize to their slot; their colour meaning sits on a plate
// the game draws behind them (hidden when a brand's own picture is shown, hub-rules §2).
import * as Phaser from 'phaser';
import { H, W, adEvent, isBrandPicture, runEnd, track } from '../kit';
import { seedFrom } from '../hook';
import {
  BUCKET_CAP, BUCKET_SIZE, BURST_MAX_MS, BURST_STAGGER_MS, CELL, COLLECT_SIZE, COLS, FALL_SPEED, FLIGHT_MS,
  HEAT_BAR_FROM, HEAT_SHAKE_FROM, HINT_MS, KERNEL_SIZE, PAN_MARGIN, ROUND_S, ROWS,
} from './config';
import { groupAt, isSlow, newState, setupHint, step, tap, type Cell, type Ev, type Flight, type KernelColor, type State } from './rules';
import {
  C, EDGE, HEX, KERNELS, Marquee, TOUCH, buzz, dimmer, drawFlame, drawFluff, drawHand, drawKernelPlate, drawStar,
  floatText, fmt, heatColor, iconButton, label, mainButton, progressStore, ribbon, secondaryButton, sfx, ticketPanel,
} from './style';
import { lobbyBackdrop } from './title';
import type { OverData } from './over';

/** The play scene's public state: the rules' State plus the scene's own flags. */
export type PlayState = State & { paused: boolean; hint: boolean };

interface KView {
  id: number;
  color: KernelColor;
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  /** Horizontal jiggle offset (lone tap). */
  jx: number;
  /** Visual scale (pop, bump). */
  s: number;
  /** A brand's own picture: no plate or rim drawn. */
  brand: boolean;
  wob: boolean;
  heat: number;
}

const HUD_H = 88;
const HUD_Y = EDGE + HUD_H / 2;
const GRID_W = COLS * CELL;
const GRID_H = ROWS * CELL;
const PLATE = 88;

export class Play extends Phaser.Scene {
  state!: PlayState;

  private views = new Map<number, KView>();
  private popping = new Set<KView>();
  private flights = new Map<number, Phaser.GameObjects.Container>();
  private gx = 0;
  private gy = 0;
  private bx = 0;
  private by = 0;
  private glowG!: Phaser.GameObjects.Graphics;
  private plateG!: Phaser.GameObjects.Graphics;
  private topG!: Phaser.GameObjects.Graphics;
  private heapG!: Phaser.GameObjects.Graphics;
  private meterG!: Phaser.GameObjects.Graphics;
  private hudG!: Phaser.GameObjects.Graphics;
  private scoreText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private bucketText!: Phaser.GameObjects.Text;
  private coolText!: Phaser.GameObjects.Text;
  private marquee!: Marquee;
  private bucketImg!: Phaser.GameObjects.Image;
  private bucketFx = { s: 1 };
  private shownScore = 0;
  private shownBucket = 0;
  private heapCount = -1;
  private lastScore = 0;
  private lastTick = -1;
  private lastPlink = 0;
  private pressCell: { c: number; r: number } | null = null;
  private pressedIds: Set<number> | null = null;
  private hintIds: Set<number> | null = null;
  private hintHot: number | null = null;
  private hintHand: Phaser.GameObjects.Graphics | null = null;
  private pauseLayer: Phaser.GameObjects.Container | null = null;
  private ended = false;

  constructor() { super('play'); }

  create(): void {
    const seed = seedFrom((Date.now() % 2147483646) + 1);
    this.state = Object.assign(newState(seed), { paused: false, hint: false });
    this.views = new Map();
    this.popping = new Set();
    this.flights = new Map();
    this.bucketFx = { s: 1 };
    this.shownScore = 0;
    this.shownBucket = 0;
    this.heapCount = -1;
    this.lastScore = 0;
    this.lastTick = -1;
    this.lastPlink = 0;
    this.pressCell = null;
    this.pressedIds = null;
    this.hintIds = null;
    this.hintHot = null;
    this.hintHand = null;
    this.pauseLayer = null;
    this.ended = false;

    // layout: HUD 24..112, bucket area the bottom 200, pan centred between them
    this.gx = Math.round((W - GRID_W) / 2);
    const panTop = EDGE + HUD_H;
    const bucketTop = H - 200;
    this.gy = Math.round((panTop + bucketTop) / 2 - GRID_H / 2);
    this.bx = W / 2;
    this.by = H - 130;

    lobbyBackdrop(this);
    this.drawPan();
    this.glowG = this.add.graphics().setDepth(1);
    this.plateG = this.add.graphics().setDepth(2);
    this.topG = this.add.graphics().setDepth(4);

    // first-play hint: a pre-arranged group of 4 and one hot kernel
    if (!progressStore.load().hintSeen) {
      const h = setupHint(this.state);
      this.state.hint = true;
      this.hintIds = new Set(h.cells.map((x) => x.id));
      this.hintHot = h.hot.id;
    }

    const s = this.state;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const k = s.grid[r][c];
      const v = this.makeView(k.id, k.color, c, this.cy(r));
      v.s = 0;
      this.tweens.add({ targets: v, s: 1, delay: (r + c) * 18, duration: 220, ease: 'Back.easeOut' });
    }

    this.buildBucket();
    this.buildHud();
    if (s.hint) this.buildHintHand();

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointerup', this.onUp, this);
    this.game.events.on('hub-pause', this.onHubPause, this);
    this.events.once('shutdown', () => {
      this.game.events.off('hub-pause', this.onHubPause, this);
      this.input.off('pointerdown', this.onDown, this);
      this.input.off('pointerup', this.onUp, this);
    });
    sfx.startMusic();
  }

  update(_time: number, delta: number): void {
    const s = this.state;
    if (!s.paused && !s.over) {
      const ev = step(s, Math.min(delta, 100));
      if (ev.length) this.handle(ev);
      if (s.hint && s.now >= HINT_MS) this.endHint();
    }
    this.draw();
    this.updateHud(delta);
  }

  /** Back: opens the pause overlay; with it open, resumes. */
  onBack(): boolean {
    if (this.state.over) return true;
    if (this.state.paused) this.closePause();
    else this.openPause();
    return true;
  }

  // ------------------------------------------------------------ layout helpers

  private cx(c: number): number { return this.gx + c * CELL + CELL / 2; }
  private cy(r: number): number { return this.gy + r * CELL + CELL / 2; }

  private cellAt(x: number, y: number): { c: number; r: number } | null {
    const c = Math.floor((x - this.gx) / CELL);
    const r = Math.floor((y - this.gy) / CELL);
    return c >= 0 && c < COLS && r >= 0 && r < ROWS ? { c, r } : null;
  }

  private centreOf(cells: Cell[]): [number, number] {
    const n = Math.max(1, cells.length);
    return [cells.reduce((a, x) => a + this.cx(x.c), 0) / n, cells.reduce((a, x) => a + this.cy(x.r), 0) / n];
  }

  // ------------------------------------------------------------ building

  private drawPan(): void {
    const g = this.add.graphics().setDepth(0);
    const m = PAN_MARGIN;
    const x0 = this.gx - m;
    const y0 = this.gy - m;
    const w = GRID_W + 2 * m;
    const h = GRID_H + 2 * m;
    g.fillStyle(C.black, 0.35);
    g.fillRoundedRect(x0, y0 + 10, w, h, 30);
    g.fillStyle(C.velvetDeep, 1);
    g.fillRoundedRect(x0, y0, w, h, 30);
    g.fillStyle(C.ember, 1);
    g.fillRoundedRect(this.gx - 4, this.gy - 4, GRID_W + 8, GRID_H + 8, 22);
    // ember glow rising from the bottom edge
    for (let i = 0; i < 6; i++) {
      const top = this.gy + GRID_H * (0.5 + i * 0.08);
      g.fillStyle(C.emberHot, 0.07);
      g.fillRoundedRect(this.gx - 4, top, GRID_W + 8, this.gy + GRID_H + 4 - top, 22);
    }
    g.lineStyle(3, C.black, 0.3);
    g.strokeRoundedRect(this.gx - 4, this.gy - 4, GRID_W + 8, GRID_H + 8, 22);
    g.lineStyle(3, C.gold, 0.55);
    g.strokeRoundedRect(x0, y0, w, h, 30);
    g.fillStyle(C.white, 0.06);
    g.fillRoundedRect(x0 + 20, y0 + 4, w - 40, 8, 4);
  }

  private makeView(id: number, color: KernelColor, c: number, y: number): KView {
    const key = KERNELS[color].key;
    const img = this.add.image(this.cx(c), y, key).setDepth(3).setDisplaySize(KERNEL_SIZE, KERNEL_SIZE);
    const v: KView = { id, color, img, x: this.cx(c), y, jx: 0, s: 1, brand: isBrandPicture(key), wob: false, heat: 0 };
    this.views.set(id, v);
    return v;
  }

  private buildBucket(): void {
    const { bx, by } = this;
    const g = this.add.graphics().setDepth(14);
    g.fillStyle(C.gold, 0.12);
    g.fillCircle(bx, by, 98);
    g.fillStyle(C.black, 0.3);
    g.fillEllipse(bx, by + 82, 250, 28);
    g.fillStyle(C.velvetDeep, 1);
    g.fillRoundedRect(bx - 110, by + 62, 220, 24, 10);
    g.lineStyle(3, C.gold, 0.8);
    g.strokeRoundedRect(bx - 110, by + 62, 220, 24, 10);
    this.bucketImg = this.add.image(bx, by, 'popcorn').setDepth(15).setDisplaySize(BUCKET_SIZE, BUCKET_SIZE);
    if (!isBrandPicture('popcorn')) {
      const rim = this.add.graphics().setDepth(15);
      rim.lineStyle(3, C.cream, 0.85);
      rim.strokeCircle(bx, by, BUCKET_SIZE / 2 + 8);
      this.bucketImg.once('destroy', () => rim.destroy());
    }
    this.heapG = this.add.graphics().setDepth(16);
    this.meterG = this.add.graphics().setDepth(16);
    label(this, bx - 180, by - 20, 'Bucket', 'small').setDepth(16);
    this.bucketText = label(this, bx - 180, by + 14, `0/${BUCKET_CAP}`, 'title', { size: 28 }).setDepth(16);
    this.coolText = label(this, bx + 212, by, 'Cool down', 'label', { color: HEX.butter }).setDepth(16).setVisible(false);
    this.drawMeter(0);
  }

  private drawMeter(f: number): void {
    const g = this.meterG;
    const mx = this.bx + 96;
    const my = this.by - 66;
    g.clear();
    g.fillStyle(C.velvetDeep, 1);
    g.fillRoundedRect(mx, my, 24, 132, 12);
    const fh = 124 * Phaser.Math.Clamp(f, 0, 1);
    if (fh > 2) {
      g.fillStyle(C.butter, 1);
      g.fillRoundedRect(mx + 4, my + 4 + 124 - fh, 16, fh, 8);
      g.fillStyle(C.cream, 1);
      g.fillRoundedRect(mx + 4, my + 4 + 124 - fh, 10, fh, 5);
    }
    g.lineStyle(2, C.gold, 0.9);
    g.strokeRoundedRect(mx, my, 24, 132, 12);
    // fluff heap rising over the bucket mouth
    const n = Math.round(Phaser.Math.Clamp(f, 0, 1) * 7);
    if (n !== this.heapCount) {
      this.heapCount = n;
      this.heapG.clear();
      for (let i = 0; i < n; i++) {
        const x = this.bx + ((i % 4) - 1.5) * 26 + (i >= 4 ? 13 : 0);
        const y = this.by - 62 - (i >= 4 ? 18 : 0);
        drawFluff(this.heapG, x, y, 15, i);
      }
    }
  }

  private buildHud(): void {
    const mw = W - 2 * EDGE - TOUCH - 12;
    this.marquee = new Marquee(this, EDGE + mw / 2, HUD_Y, mw, HUD_H).setDepth(30);
    this.marquee.bulbs.chase(120);
    label(this, EDGE + 24, HUD_Y - 20, 'Score', 'small', { originX: 0 }).setDepth(31);
    this.scoreText = label(this, EDGE + 24, HUD_Y + 14, '0', 'score', { originX: 0, size: 38 }).setDepth(31).setName('score');
    this.timerText = label(this, W / 2, HUD_Y - 10, String(ROUND_S), 'score', { size: 40, color: HEX.cream }).setDepth(31).setName('timer');
    this.hudG = this.add.graphics().setDepth(31);
    iconButton(this, W - EDGE - TOUCH / 2, HUD_Y, 'pause', () => this.openPause()).setDepth(30).setName('pause');
  }

  private buildHintHand(): void {
    const hand = this.add.graphics().setDepth(60);
    drawHand(hand, 0, 0, 72);
    const x = this.cx(2) + 8;
    const y = this.cy(3) + 8;
    hand.setPosition(x, y + 34);
    this.tweens.add({ targets: hand, y, scale: 0.92, duration: 460, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hintHand = hand;
  }

  private endHint(): void {
    if (!this.state.hint) return;
    this.state.hint = false;
    this.hintIds = null;
    this.hintHot = null;
    if (this.hintHand) {
      const h = this.hintHand;
      this.hintHand = null;
      this.tweens.killTweensOf(h);
      this.tweens.add({ targets: h, alpha: 0, duration: 200, onComplete: () => h.destroy() });
    }
    progressStore.update({ hintSeen: true });
  }

  // ------------------------------------------------------------ input

  private onDown(p: Phaser.Input.Pointer): void {
    const s = this.state;
    if (s.paused || s.over) return;
    const cell = this.cellAt(p.x, p.y);
    if (!cell) return;
    this.pressCell = cell;
    const g = groupAt(s.grid, cell.c, cell.r);
    this.pressedIds = g.length >= 2 ? new Set(g.map((x) => x.id)) : null;
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const had = this.pressCell;
    this.pressCell = null;
    this.pressedIds = null;
    const s = this.state;
    if (!had || s.paused || s.over) return;
    const cell = this.cellAt(p.x, p.y) ?? had;
    sfx.unlock();
    const ev = tap(s, cell.c, cell.r);
    if (s.hint) this.endHint();
    this.handle(ev);
  }

  // ------------------------------------------------------------ events

  private handle(evs: Ev[]): void {
    for (const e of evs) {
      switch (e.type) {
        case 'tapPop': this.onTapPop(e); break;
        case 'autoPop': this.onAutoPop(e); break;
        case 'lone': this.onLone(e.id); break;
        case 'wobble': { const v = this.views.get(e.id); if (v) v.wob = true; break; }
        case 'blast': for (const id of e.ids) this.bump(id, 1.14); break;
        case 'fall': this.onFall(e); break;
        case 'recolour': this.onRecolour(e.id, e.color); break;
        case 'spawn': this.makeFlight(e.flight); break;
        case 'collect': this.onCollect(e.id, e.kind, e.points); break;
        case 'bucketFull': this.onBucketFull(e.points, e.timeAdded); break;
        case 'wave': this.onWave(e.wave); break;
        case 'gold':
          floatText(this, W / 2, this.gy + 40, 'Gold kernels!', HEX.gold, 30);
          sfx.success();
          break;
        case 'chainEnd': break;
        case 'over': this.finish(); break;
      }
    }
    if (this.state.score !== this.lastScore) {
      this.lastScore = this.state.score;
      this.tweens.killTweensOf(this.scoreText);
      this.scoreText.setScale(1);
      this.tweens.add({ targets: this.scoreText, scale: 1.15, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
    }
  }

  private onTapPop(e: Extract<Ev, { type: 'tapPop' }>): void {
    for (const cell of e.cells) adEvent(KERNELS[cell.color].key, 'popped');
    this.popCells(e.cells, true);
    const [x, y] = this.centreOf(e.cells);
    floatText(this, x, y - 10, `+${fmt(e.points)}`, HEX.gold, 28 + Math.min(e.n, 12) * 1.5);
    const word = e.n >= 12 ? 'Show stopper!' : e.n >= 9 ? 'Blockbuster!' : e.n >= 5 ? 'Sweet!' : '';
    if (word) floatText(this, x, y - 56, word, HEX.cream, 30);
    sfx.pop(0);
    if (e.n >= 8) {
      this.cameras.main.shake(140, 0.003);
      this.flashBulbs();
      buzz([20, 30, 20]);
    } else {
      buzz(14);
    }
  }

  private onAutoPop(e: Extract<Ev, { type: 'autoPop' }>): void {
    this.popCells(e.cells, false);
    const [x, y] = this.centreOf(e.cells);
    const pts = e.points + e.chainBonus;
    if (pts > 0) floatText(this, x, y - 10, `+${fmt(pts)}`, HEX.butter, 26);
    sfx.autoPop();
    if (e.step >= 2) {
      sfx.chain(e.step);
      floatText(this, x, y - 52, `Chain x${e.step}`, HEX.emberHot, 30 + Math.min(e.step, 6) * 2);
    }
    if (e.step >= 3) {
      this.cameras.main.shake(120, 0.004);
      this.flashBulbs();
    }
    buzz(10);
  }

  private onLone(id: number): void {
    const v = this.views.get(id);
    if (v) {
      this.tweens.add({ targets: v, jx: 6, duration: 40, yoyo: true, repeat: 2, ease: 'Sine.easeInOut', onComplete: () => { v.jx = 0; } });
    }
    sfx.fail();
    buzz(8);
  }

  private onFall(e: Extract<Ev, { type: 'fall' }>): void {
    for (const m of e.moves) {
      const v = this.views.get(m.id);
      if (v) this.fallTo(v, this.cy(m.toR));
    }
    for (const sp of e.spawns) {
      const v = this.makeView(sp.id, sp.color, sp.c, this.cy(sp.fromR));
      this.fallTo(v, this.cy(sp.r));
    }
  }

  private fallTo(v: KView, ty: number): void {
    this.tweens.killTweensOf(v);
    v.s = 1;
    v.jx = 0;
    const d = Math.abs(ty - v.y);
    this.tweens.add({ targets: v, y: ty, duration: Math.max(180, (d / FALL_SPEED) * 1000 + 120), ease: 'Bounce.easeOut' });
  }

  private onRecolour(id: number, color: KernelColor): void {
    const v = this.views.get(id);
    if (!v) return;
    const key = KERNELS[color].key;
    v.color = color;
    v.img.setTexture(key);
    v.brand = isBrandPicture(key);
    this.bump(id, 1.2);
    this.sparkle(v.x, v.y);
  }

  private bump(id: number, to: number): void {
    const v = this.views.get(id);
    if (!v) return;
    this.tweens.add({ targets: v, s: to, duration: 80, yoyo: true, ease: 'Quad.easeOut', onComplete: () => { v.s = 1; } });
  }

  private popCells(cells: Cell[], tapped: boolean): void {
    cells.forEach((cell, i) => {
      const v = this.views.get(cell.id);
      if (!v) return;
      this.views.delete(cell.id);
      this.popping.add(v);
      v.wob = false;
      this.tweens.killTweensOf(v);
      const delay = tapped ? Math.min(i * BURST_STAGGER_MS, BURST_MAX_MS) : Math.min(i * 15, 150);
      this.tweens.add({
        targets: v, s: 1.25, delay, duration: 70, ease: 'Quad.easeOut',
        onComplete: () => {
          this.burst(v.x, v.y, v.color, cell.id);
          this.popping.delete(v);
          v.img.destroy();
        },
      });
    });
  }

  /** A fluffy popcorn burst with sparks; one puff flies along an arc into the bucket. */
  private burst(x: number, y: number, color: KernelColor, seed: number): void {
    const f = this.add.graphics().setDepth(10);
    drawFluff(f, 0, 0, 22, seed);
    f.setPosition(x, y).setScale(0.4);
    this.tweens.add({ targets: f, scale: 1.15, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({ targets: f, alpha: 0, delay: 140, duration: 260, onComplete: () => f.destroy() });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.random();
      const sp = this.add.graphics().setDepth(10);
      sp.fillStyle(i % 2 ? KERNELS[color].body : C.cream, 1);
      sp.fillCircle(0, 0, 5);
      sp.setPosition(x, y);
      this.tweens.add({
        targets: sp, x: x + Math.cos(a) * 64, y: y + Math.sin(a) * 64, alpha: 0, scale: 0.3,
        duration: 320, ease: 'Cubic.easeOut', onComplete: () => sp.destroy(),
      });
    }
    const fl = this.add.graphics().setDepth(17);
    drawFluff(fl, 0, 0, 12, seed + 1);
    fl.setPosition(x, y);
    const sx = x;
    const sy = y;
    const ex = this.bx + (Math.random() - 0.5) * 60;
    const ey = this.by - 60;
    const mx = (sx + ex) / 2 + (sx < ex ? -70 : 70);
    const my = Math.min(sy, ey) - 120;
    const p = { t: 0 };
    this.tweens.add({
      targets: p, t: 1, duration: 350, ease: 'Cubic.easeOut',
      onUpdate: () => {
        const u = p.t;
        const iu = 1 - u;
        fl.setPosition(iu * iu * sx + 2 * iu * u * mx + u * u * ex, iu * iu * sy + 2 * iu * u * my + u * u * ey);
        fl.setScale(1 - 0.4 * u);
      },
      onComplete: () => {
        fl.destroy();
        if (this.time.now - this.lastPlink > 45) { this.lastPlink = this.time.now; sfx.plink(); }
      },
    });
  }

  private sparkle(x: number, y: number): void {
    const g = this.add.graphics().setDepth(18);
    drawStar(g, 0, 0, 14, C.cream, 1, 4);
    g.setPosition(x, y).setScale(0.3);
    this.tweens.add({ targets: g, scale: 1.4, alpha: 0, angle: 90, duration: 380, ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  }

  private makeFlight(f: Flight): void {
    const key = f.kind;
    const ticket = f.kind === 'ticket';
    const sx = ticket ? W / 2 : this.cx(f.c);
    const sy = ticket ? 150 : this.cy(f.r);
    const c = this.add.container(sx, sy).setDepth(20);
    const glow = this.add.graphics();
    glow.fillStyle(C.gold, 0.22);
    glow.fillCircle(0, 0, 62);
    glow.fillStyle(C.cream, 0.16);
    glow.fillCircle(0, 0, 52);
    c.add(glow);
    if (!isBrandPicture(key)) {
      const rim = this.add.graphics();
      rim.lineStyle(3, C.cream, 0.9);
      rim.strokeCircle(0, 0, COLLECT_SIZE / 2 + 4);
      c.add(rim);
    }
    c.add(this.add.image(0, 0, key).setDisplaySize(COLLECT_SIZE, COLLECT_SIZE));
    c.setScale(0.3);
    this.tweens.add({ targets: c, scale: 1, duration: 140, ease: 'Back.easeOut' });
    this.tweens.add({ targets: c, x: this.bx, y: this.by - 40, duration: Math.max(1, f.landAt - f.at) || FLIGHT_MS, ease: 'Cubic.easeIn' });
    this.flights.set(f.id, c);
  }

  private onCollect(id: number, kind: Flight['kind'], points: number): void {
    const c = this.flights.get(id);
    if (c) {
      this.flights.delete(id);
      this.tweens.killTweensOf(c);
      c.destroy();
    }
    adEvent(kind, 'collected');
    this.sparkle(this.bx, this.by - 40);
    floatText(this, this.bx, this.by - 110, `+${fmt(points)}`, HEX.gold, 28);
    if (kind === 'coin') sfx.coin();
    else if (kind === 'star') sfx.star();
    else if (kind === 'ticket') sfx.ticket();
    else {
      sfx.combo();
      floatText(this, this.bx, this.by - 160, 'Cool down!', HEX.cream, 28);
    }
    this.bumpBucket(1.1);
    buzz(12);
  }

  private onBucketFull(points: number, timeAdded: number): void {
    adEvent('popcorn', 'filled');
    sfx.fill();
    floatText(this, this.bx, this.by - 120, `+${fmt(points)}`, HEX.gold, 34);
    if (timeAdded > 0) floatText(this, this.bx, this.by - 170, `+${timeAdded}s`, HEX.cream, 30);
    this.cameras.main.shake(180, 0.004);
    this.flashBulbs();
    this.bumpBucket(1.2);
    buzz([20, 40, 20]);
    this.shownBucket = 0;
    for (let i = 0; i < 5; i++) this.time.delayedCall(i * 60, () => this.sparkle(this.bx + (i - 2) * 30, this.by - 70 - (i % 2) * 20));
  }

  private onWave(wave: number): void {
    const rb = ribbon(this, W / 2, 150, `Wave ${wave}`, 300).setDepth(40).setScale(0.3);
    this.tweens.add({ targets: rb, scale: 1, duration: 260, ease: 'Back.easeOut' });
    this.tweens.add({ targets: rb, alpha: 0, delay: 1300, duration: 300, onComplete: () => rb.destroy() });
    sfx.success();
    this.flashBulbs();
  }

  private bumpBucket(to: number): void {
    this.tweens.killTweensOf(this.bucketFx);
    this.bucketFx.s = 1;
    this.tweens.add({ targets: this.bucketFx, s: to, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
  }

  private flashBulbs(): void {
    this.marquee.bulbs.setLevel(2);
    this.time.delayedCall(600, () => { if (this.marquee.active) this.marquee.bulbs.setLevel(1); });
  }

  // ------------------------------------------------------------ drawing

  private draw(): void {
    const t = this.time.now / 1000;
    const s = this.state;
    const heat = new Map<number, number>();
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const k = s.grid[r][c];
      if (k) heat.set(k.id, k.heat);
    }
    this.glowG.clear();
    this.plateG.clear();
    this.topG.clear();
    const hintPulse = 0.55 + 0.45 * Math.sin(t * Math.PI * 4);
    const outlined = this.pressedIds ?? this.hintIds;
    const one = (v: KView, live: boolean) => {
      const h = live ? (heat.get(v.id) ?? 0) : v.heat;
      if (live) v.heat = h;
      let sx = v.jx;
      let sy = 0;
      let rot = 0;
      if (live && h > HEAT_SHAKE_FROM) sx += Math.sin(t * Math.PI * 2 * 12 + v.id) * 2;
      if (v.wob) rot = Math.sin(t * 50 + v.id) * 0.18;
      const lifted = live && !!outlined?.has(v.id);
      const lift = lifted && this.pressedIds ? 1.06 : 1;
      if (lifted && this.pressedIds) sy -= 4;
      const sc = v.s * lift;
      const x = v.x + sx;
      const y = v.y + sy;
      const a = Phaser.Math.Clamp((y - (this.gy - CELL / 2)) / CELL, 0, 1);
      if (a <= 0) { v.img.setVisible(false); return; }
      v.img.setVisible(true);
      // heat glow behind (stays for a brand's picture)
      const pulse = Math.sin(t * Math.PI * 2 * (1 + 4 * h) + v.id);
      const d = 88 + 16 * h + pulse * 3 * h;
      this.glowG.fillStyle(heatColor(h), (0.12 + 0.55 * h) * a);
      this.glowG.fillCircle(x, y, (d / 2) * Math.max(0.6, sc));
      if (!v.brand) drawKernelPlate(this.plateG, v.color, x, y, PLATE * sc, a);
      v.img.setPosition(x, y).setRotation(rot).setAlpha(a).setDisplaySize(KERNEL_SIZE * sc, KERNEL_SIZE * sc);
      if (live && h >= HEAT_BAR_FROM) {
        this.topG.fillStyle(C.velvetDeep, 0.9 * a);
        this.topG.fillRoundedRect(x - 32, y + 37, 64, 8, 4);
        this.topG.fillStyle(heatColor(h), a);
        this.topG.fillRoundedRect(x - 31, y + 38, Math.max(6, 62 * h), 6, 3);
      }
      if (lifted) {
        this.topG.lineStyle(4, C.white, this.pressedIds ? 0.95 : hintPulse);
        this.topG.strokeCircle(x, y, 46 * sc);
      }
      if (live && s.hint && v.id === this.hintHot) drawFlame(this.topG, x + 30, y - 32, 30);
    };
    for (const v of this.views.values()) one(v, true);
    for (const v of this.popping) one(v, false);
    this.bucketImg.setDisplaySize(BUCKET_SIZE * this.bucketFx.s, BUCKET_SIZE * this.bucketFx.s);
  }

  private updateHud(delta: number): void {
    const s = this.state;
    const k = Math.min(1, delta * 0.012);
    this.shownScore += (s.score - this.shownScore) * k;
    if (Math.abs(s.score - this.shownScore) < 1) this.shownScore = s.score;
    this.scoreText.setText(fmt(this.shownScore));
    this.shownBucket += (s.bucket - this.shownBucket) * k;
    if (Math.abs(s.bucket - this.shownBucket) < 0.05) this.shownBucket = s.bucket;
    this.drawMeter(this.shownBucket / BUCKET_CAP);
    this.bucketText.setText(`${s.bucket}/${BUCKET_CAP}`);
    this.coolText.setVisible(isSlow(s) && !s.over);

    const tl = s.timeLeft;
    const sec = Math.ceil(tl);
    const urgent = tl < 10;
    this.timerText.setText(String(sec)).setColor(urgent ? HEX.red : HEX.cream);
    if (!s.paused && !s.over && sec <= 5 && sec > 0 && sec !== this.lastTick) {
      this.lastTick = sec;
      sfx.tick(sec <= 3);
      this.tweens.add({ targets: this.timerText, scale: 1.2, duration: 90, yoyo: true });
    }
    const f = Phaser.Math.Clamp(tl / (ROUND_S + s.bonusS), 0, 1);
    const g = this.hudG;
    g.clear();
    g.fillStyle(C.black, 0.4);
    g.fillRoundedRect(W / 2 - 90, HUD_Y + 18, 180, 10, 5);
    if (f > 0) {
      g.fillStyle(urgent ? C.red : C.gold, 1);
      g.fillRoundedRect(W / 2 - 90, HUD_Y + 18, Math.max(10, 180 * f), 10, 5);
    }
  }

  // ------------------------------------------------------------ pause and end

  private onHubPause(): void {
    if (!this.state.over) this.openPause();
  }

  private openPause(): void {
    const s = this.state;
    if (s.paused || s.over) return;
    s.paused = true;
    this.pressCell = null;
    this.pressedIds = null;
    this.tweens.pauseAll();
    this.marquee.bulbs.stopChase();
    const layer = this.add.container(0, 0).setDepth(200);
    layer.add(dimmer(this, W, H, 0.8));
    const ph = 460;
    layer.add(ticketPanel(this, W / 2, H / 2, 520, ph));
    layer.add(label(this, W / 2, H / 2 - 150, 'Paused', 'title'));
    layer.add(label(this, W / 2, H / 2 - 100, `Score  ${fmt(s.score)}`, 'label'));
    layer.add(mainButton(this, W / 2, H / 2 + 6, 'Resume', () => this.closePause(), { w: 360, h: 96, icon: 'play' }).setName('resume'));
    layer.add(secondaryButton(this, W / 2, H / 2 + 150, 'Home', () => this.quitHome(), { w: 300, h: 88, icon: 'home' }).setName('home'));
    this.pauseLayer = layer;
  }

  private closePause(): void {
    if (!this.state.paused) return;
    this.state.paused = false;
    this.pauseLayer?.destroy();
    this.pauseLayer = null;
    this.tweens.resumeAll();
    this.marquee.bulbs.chase(120);
  }

  private quitHome(): void {
    const s = this.state;
    if (!this.ended) {
      this.ended = true;
      runEnd(s.score, Math.round(s.now), 'quit');
    }
    this.tweens.resumeAll();
    this.scene.start('title');
  }

  private finish(): void {
    if (this.ended) return;
    this.ended = true;
    const s = this.state;
    this.pressCell = null;
    this.pressedIds = null;
    if (s.hint) this.endHint();
    runEnd(s.score, Math.round(s.now), 'time');
    track('round_stats', { popped: s.popped, tapped: s.tapped, buckets: s.fills, best_chain: s.bestChain });
    sfx.gameOver();
    buzz([30, 60, 30]);
    const prog = progressStore.load();
    const best = Math.max(prog.best, s.score);
    progressStore.update({ rounds: prog.rounds + 1, hintSeen: true });
    for (const v of this.views.values()) v.wob = false;
    const rb = ribbon(this, W / 2, this.gy + GRID_H / 2, "Time's up!", 380).setDepth(80).setScale(0.3);
    this.tweens.add({ targets: rb, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.cameras.main.shake(160, 0.003);
    const data: OverData = { score: s.score, best, buckets: s.fills, pieces: s.popped };
    this.time.delayedCall(1300, () => this.scene.start('over', data));
  }
}
