// Drive-In Convoy play scene: the lot grid, tap / bump, convoys, the exit road with its lights, HUD,
// drops flying to the HUD, first-play hint, pause. Rules live in rules.ts; this scene drives them from
// its own clock (`this.clock`, advanced in update and frozen while paused). Tweens are visual only.
import * as Phaser from 'phaser';
import { H, W, isBrandPicture, adEvent, levelStart, levelEnd } from '../kit';
import { seedFrom } from '../hook';
import {
  CAR_SPEED, CELL, DROP_FLY_MS, QUEUE_SLOTS, ROAD_SLIDE_MS, SHAKE_CONVOY, SLOT_GAP, SLOT_SIZE, BUMP_MS,
} from './config';
import {
  type Car, type Convoy, type Dir, type Game, arrive, carAt, groupClear, groupOf, hintCar, makeLevel,
  newGame, tap, tick,
} from './rules';
import {
  C, EDGE, HEX, MOTION, SIZE, bigScreen, bindHubAudio, buzz, bulbs, carColor, chip, drawChevron, drawPlateMark, flicker,
  iconButton, label, marquee, nightLot, pauseOverlay, rewardDisc, scoreText, sfx, shade, startMusic, tubeRect,
  type PauseOverlay,
} from './style';
import { hintSeen, markHintSeen, recordResult, selectedLevel } from './progress';

interface CarView {
  car: Car; c: Phaser.GameObjects.Container; img: Phaser.GameObjects.Image;
  chev: Phaser.GameObjects.Graphics; ring: Phaser.GameObjects.Graphics; trail: Phaser.GameObjects.Graphics;
  base: number;
}

const ANGLE: Record<Dir, number> = { right: 0, down: 90, left: 180, up: 270 };
const VEC: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export interface PlayState {
  score: number; level: number; status: string; reason: string | null; paused: boolean;
  timeLeft: number; queue: number[]; queueLen: number; moving: number; carsLeft: number; stars: number;
  taps: number; biggest: number; hint: number | null;
  cars: { id: number; col: number; row: number; dir: Dir; color: number; x: number; y: number; clear: boolean; group: number }[];
}

export class Play extends Phaser.Scene {
  state!: PlayState;
  private g!: Game;
  private level = 1;
  private clock = 0;
  private playedMs = 0;
  private paused = false;
  private ended = false;
  private pauseUi: PauseOverlay | null = null;
  private timers: { at: number; fn: () => void }[] = [];
  private views = new Map<number, CarView>();
  private convoyViews = new Map<number, CarView[]>();
  private tokens = new Map<number, Phaser.GameObjects.Container>();
  private s = 1;
  private lotX = 0; private lotY = 0;
  private roadX0 = 0; private roadY = 0;
  private links!: Phaser.GameObjects.Graphics;
  private drainBar!: Phaser.GameObjects.Graphics;
  private timerBar!: Phaser.GameObjects.Graphics;
  private roadLights!: ReturnType<typeof bulbs>;
  private timeText!: Phaser.GameObjects.Text;
  private scoreTxt!: Phaser.GameObjects.Text;
  private shownScore = 0;
  private screenBox!: Phaser.GameObjects.Container;
  private hintObj: Phaser.GameObjects.Container | null = null;
  private dirty = true;
  private onHubPause = () => this.openPause();

  constructor() { super('play'); }

  create(data?: { level?: number }): void {
    this.level = data?.level ?? selectedLevel();
    this.g = newGame(makeLevel(this.level, seedFrom(1)));
    this.clock = 0; this.playedMs = 0; this.paused = false; this.ended = false; this.pauseUi = null;
    this.timers = []; this.views.clear(); this.convoyViews.clear(); this.tokens.clear(); this.shownScore = 0; this.dirty = true;
    this.hintObj = null;
    const { cols, rows } = this.g.def;

    nightLot(this, { bays: false });

    // ---- layout from H
    const hudBottom = 152;
    const roadTop = H - EDGE - SLOT_SIZE;
    this.roadY = roadTop + SLOT_SIZE / 2;
    this.roadX0 = W / 2 - (QUEUE_SLOTS * SLOT_SIZE + (QUEUE_SLOTS - 1) * SLOT_GAP) / 2 + SLOT_SIZE / 2;
    const r0 = hudBottom + 4;
    const R = roadTop - 38 - r0;
    const GAP = 8, MIN_TOTAL = 150;   // smallest big screen (ws 160) incl. legs
    const lotFull = rows * CELL;
    const s = Math.max(0.3, Math.min(1, (R - MIN_TOTAL - GAP) / lotFull, (W - 48) / (cols * CELL)));
    this.s = s;
    const lotH = lotFull * s, lotW = cols * CELL * s;
    const left = R - lotH - GAP;
    const ws = Phaser.Math.Clamp(Math.round((left - 62) * 1.5 + 28), 160, 380);
    const inner = ws - 28, sh = Math.round(inner * 2 / 3) + 28;
    const total = sh + 34;
    const top = r0 + Math.max(0, left - total) / 2;
    this.lotX = (W - lotW) / 2;
    this.lotY = top + total + GAP;

    // ---- big screen with the poster
    const bs = bigScreen(this, W / 2, top + sh / 2, ws, 'poster', C.cyan);
    this.screenBox = bs.box;
    bs.box.setDepth(2);
    chip(this, W / 2, top + sh, 170, `LEVEL ${this.level}`, C.cyan, 40).setDepth(3);
    flicker(this, [bs.poster]);
    adEvent('poster', 'served');

    // ---- lot floor with painted bay lines
    const floor = this.add.graphics().setDepth(1);
    floor.fillStyle(C.screen, 0.32).fillRoundedRect(this.lotX - 6, this.lotY - 6, lotW + 12, lotH + 12, 14);
    floor.lineStyle(2, C.stall, 0.7);
    for (let i = 0; i <= cols; i++) floor.lineBetween(this.lotX + i * CELL * s, this.lotY, this.lotX + i * CELL * s, this.lotY + lotH);
    for (let j = 0; j <= rows; j++) floor.lineBetween(this.lotX, this.lotY + j * CELL * s, this.lotX + lotW, this.lotY + j * CELL * s);
    tubeRect(floor, W / 2, this.lotY + lotH / 2, lotW + 12, lotH + 12, 14, C.stall, 3);

    // ---- exit road
    const road = this.add.graphics().setDepth(1);
    const rx = W / 2 - (QUEUE_SLOTS * SLOT_SIZE + (QUEUE_SLOTS - 1) * SLOT_GAP) / 2;
    road.fillStyle(C.screen, 0.4).fillRoundedRect(rx - 10, roadTop - 8, QUEUE_SLOTS * (SLOT_SIZE + SLOT_GAP) + 12, SLOT_SIZE + 16, 16);
    for (let i = 0; i < QUEUE_SLOTS; i++) {
      road.lineStyle(3, C.stall, 1).strokeRoundedRect(this.slotX(i) - SLOT_SIZE / 2, roadTop, SLOT_SIZE, SLOT_SIZE, 14);
    }
    this.roadLights = bulbs(this, W / 2, roadTop - 22, QUEUE_SLOTS, 10, 14).setDepth(3);
    this.drainBar = this.add.graphics().setDepth(4);
    this.links = this.add.graphics().setDepth(15);

    // ---- cars
    for (const car of this.g.cars) this.views.set(car.id, this.buildCar(car));
    this.drawLinks();

    // ---- HUD (inside 24 units of every edge)
    label(this, EDGE, 44, `LEVEL ${this.level}`, { size: SIZE.label, color: HEX.cyan, originX: 0 }).setDepth(100);
    this.scoreTxt = scoreText(this, EDGE, 94, 0, 48).setDepth(100);
    this.timeText = label(this, W / 2, 68, '60', { size: 56, glow: HEX.cream }).setDepth(100);
    this.timerBar = this.add.graphics().setDepth(100);
    iconButton(this, W - EDGE - 44, EDGE + 44, 'pause', 'pause', () => this.openPause(), { size: 88 }).setDepth(100);

    // ---- input, pause, audio
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointer(p));
    this.game.events.on('hub-pause', this.onHubPause);
    this.events.once('shutdown', () => {
      this.game.events.off('hub-pause', this.onHubPause);
      this.tweens.killAll();
      if (!this.ended) this.finish('quit');
    });
    bindHubAudio(this);
    startMusic();

    if (this.level === 1 && !hintSeen()) this.showHint();
    levelStart(this.level);
    this.sync();
  }

  /** Back opens the pause overlay; with it open, Back resumes. */
  onBack(): boolean {
    if (this.ended) return true;
    if (this.paused) this.closePause(); else this.openPause();
    return true;
  }

  // ------------------------------------------------------------------ layout helpers
  private slotX(i: number): number { return this.roadX0 + (QUEUE_SLOTS - 1 - i) * (SLOT_SIZE + SLOT_GAP); }
  private cellX(col: number): number { return this.lotX + (col + 0.5) * CELL * this.s; }
  private cellY(row: number): number { return this.lotY + (row + 0.5) * CELL * this.s; }
  private later(ms: number, fn: () => void): void { this.timers.push({ at: this.clock + ms, fn }); }

  // ------------------------------------------------------------------ building
  private buildCar(car: Car): CarView {
    const cc = carColor(car.color);
    const brand = isBrandPicture('car');
    const c = this.add.container(this.cellX(car.col), this.cellY(car.row)).setScale(this.s).setDepth(10);
    const [dx, dy] = VEC[car.dir];
    const trail = this.add.graphics();
    trail.lineStyle(6, cc.color, 0.55);
    for (const o of [-16, 16]) trail.lineBetween(-dx * 52 - dy * o, -dy * 52 + dx * o, -dx * 120 - dy * o, -dy * 120 + dx * o);
    trail.setAlpha(0);
    const plate = this.add.graphics();
    plate.fillStyle(cc.color, 0.16).fillRoundedRect(-58, -58, 116, 116, 26);                 // glow in the colour
    plate.fillStyle(brand ? shade(cc.color, 0.55) : cc.body, 1).fillRoundedRect(-50, -50, 100, 100, 20); // bay plate
    if (!brand) plate.lineStyle(4, cc.color, 1).strokeRoundedRect(-50, -50, 100, 100, 20);
    drawPlateMark(plate, cc.mark, -33, -33, 16, cc.color);
    const img = this.add.image(0, 0, 'car').setDisplaySize(96, 96).setAngle(ANGLE[car.dir]);
    if (!brand) img.setTint(cc.color);
    const chev = this.add.graphics();
    drawChevron(chev, dx * 40, dy * 40, 20, Math.atan2(dy, dx), C.cream, 5);
    const ring = this.add.graphics();
    if (!brand) tubeRect(ring, 0, 0, 108, 108, 22, C.lime, 5);
    ring.setAlpha(0);
    c.add([trail, plate, img, chev, ring]);
    return { car, c, img, chev, ring, trail, base: img.scaleX };
  }

  private makeToken(convoy: Convoy, x: number, y: number): Phaser.GameObjects.Container {
    const cc = carColor(convoy.color);
    const brand = isBrandPicture('car');
    const g = this.add.graphics();
    g.fillStyle(cc.color, 0.16).fillRoundedRect(-54, -54, 108, 108, 22);
    g.fillStyle(brand ? shade(cc.color, 0.55) : cc.body, 1).fillRoundedRect(-SLOT_SIZE / 2, -SLOT_SIZE / 2, SLOT_SIZE, SLOT_SIZE, 18);
    if (!brand) g.lineStyle(4, cc.color, 1).strokeRoundedRect(-SLOT_SIZE / 2, -SLOT_SIZE / 2, SLOT_SIZE, SLOT_SIZE, 18);
    drawPlateMark(g, cc.mark, -31, -31, 14, cc.color);
    const img = this.add.image(0, 0, 'car').setDisplaySize(88, 88);
    if (!brand) img.setTint(cc.color);
    const kids: Phaser.GameObjects.GameObject[] = [g, img];
    if (convoy.size >= 2) {
      const b = this.add.graphics();
      b.fillStyle(C.lime, 1).fillRoundedRect(4, 18, 44, 30, 10);
      kids.push(b, label(this, 26, 33, `x${convoy.size}`, { size: 24, color: HEX.ink }));
    }
    return this.add.container(x, y, kids).setDepth(20);
  }

  private drawLinks(): void {
    const g = this.links.clear();
    const cs = CELL * this.s;
    for (const a of this.g.cars) {
      for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
        const b = carAt(this.g.cars, a.col + dx, a.row + dy);
        if (!b || b.color !== a.color || b.dir !== a.dir) continue;
        const mx = (this.cellX(a.col) + this.cellX(b.col)) / 2, my = (this.cellY(a.row) + this.cellY(b.row)) / 2;
        const h = 22 * this.s;
        g.lineStyle(Math.max(4, 8 * this.s), C.lime, 0.25).lineBetween(mx + dy * 0 - dy * h * 0, my, mx, my);
        const px = dy * h, py = dx * h;
        g.lineStyle(Math.max(4, 8 * this.s), C.lime, 1).lineBetween(mx - px, my - py, mx + px, my + py);
        void cs;
      }
    }
  }

  // ------------------------------------------------------------------ input
  private onPointer(p: Phaser.Input.Pointer): void {
    if (this.paused || this.ended || this.g.status !== 'playing') return;
    const cs = CELL * this.s;
    const col = Math.floor((p.x - this.lotX) / cs), row = Math.floor((p.y - this.lotY) / cs);
    if (col < 0 || row < 0 || col >= this.g.def.cols || row >= this.g.def.rows) return;
    const car = carAt(this.g.cars, col, row);
    if (car) this.tapCar(car.id);
  }

  /** Tap a car by id (also what the checks' bot calls). */
  tapCar(id: number): void {
    if (this.paused || this.ended || this.g.status !== 'playing') return;
    if (this.hintObj) { this.hintObj.destroy(); this.hintObj = null; markHintSeen(); }
    const r = tap(this.g, id);
    if (r.kind === 'none') return;
    this.dirty = true;
    if (r.kind === 'bump') {
      sfx.blocked(); buzz(15);
      for (const bid of r.ids) {
        const v = this.views.get(bid);
        if (!v) continue;
        this.tweens.killTweensOf(v.c);
        const x0 = this.cellX(v.car.col);
        v.c.x = x0;
        this.tweens.add({ targets: v.c, x: x0 + MOTION.bump.px * this.s, duration: BUMP_MS / 6, yoyo: true, repeat: 2, onComplete: () => { v.c.x = x0; } });
      }
      return;
    }
    // ---- the group leaves
    const { convoy, cars, exit, reward } = r;
    const n = cars.length;
    const views: CarView[] = [];
    cars.forEach(c => { const v = this.views.get(c.id); if (v) { views.push(v); this.views.delete(c.id); } });
    this.convoyViews.set(convoy.id, views);
    const order = views.map((_, i) => i).sort((a, b) => exit[a] - exit[b]);
    let maxEnd = 0;
    order.forEach((i, k) => {
      const v = views[i], delay = k * MOTION.convoyStagger;
      const dur = Math.max(220, (exit[i] * CELL / CAR_SPEED) * 1000 * 1.3);
      maxEnd = Math.max(maxEnd, delay + dur);
      this.sendOut(v, delay, dur, exit[i], convoy);
      adEvent('car', 'served');
    });
    this.later(maxEnd + ROAD_SLIDE_MS, () => this.onArrive(convoy));
    this.drawLinks();
    sfx.carOut(); buzz(n >= 2 ? 30 : 15);
    let cx = 0, cy = 0;
    cars.forEach(c => { cx += this.cellX(c.col); cy += this.cellY(c.row); });
    cx /= n; cy /= n;
    this.popText(cx, cy, `+${r.points}`, HEX.amber, 52);
    if (n >= 2) {
      sfx.convoy(n);
      this.tweens.add({ targets: this.screenBox, alpha: 0.55, duration: 70, yoyo: true, repeat: 2, onComplete: () => this.screenBox.setAlpha(1) });
      views.forEach((v, i) => {
        this.tweens.add({ targets: v.ring, alpha: 1, duration: 80, delay: i * MOTION.convoyStagger, yoyo: true });
      });
      this.spawnDrop('popcorn', cx, cy, 0, C.amber, 72, reward.popcorn);
    }
    if (n >= 3) {
      this.spawnDrop('coin', cx, cy, 56, C.amber, 78, reward.coin);
      this.popText(cx, cy - 64 * this.s, `CONVOY x${n}`, HEX.lime, 64, true);
    }
    if (n >= SHAKE_CONVOY) this.cameras.main.shake(120, 0.006);
    this.sync();
  }

  private sendOut(v: CarView, delay: number, dur: number, exitCells: number, convoy: Convoy): void {
    const [dx, dy] = VEC[v.car.dir];
    const dist = exitCells * CELL * this.s;
    v.c.setDepth(30);
    this.tweens.add({ targets: v.img, scaleX: v.base * 0.9, scaleY: v.base * 0.9, duration: 70, yoyo: true });
    this.tweens.add({ targets: v.trail, alpha: 1, duration: 120, delay });
    this.tweens.add({
      targets: v.c, x: v.c.x + dx * dist, y: v.c.y + dy * dist, duration: dur, delay, ease: MOTION.carOut.ease,
      onComplete: () => {
        if (!v.c.active) return;
        const ahead = this.g.moving.filter(m => m.id < convoy.id).length;
        const slot = Math.min(QUEUE_SLOTS - 1, this.g.queue.length + ahead);
        this.tweens.add({ targets: v.c, x: this.slotX(slot), y: this.roadY, scale: SLOT_SIZE / 100, duration: ROAD_SLIDE_MS, ease: 'Cubic.easeOut' });
        this.tweens.add({ targets: v.img, angle: 0, duration: ROAD_SLIDE_MS });
        this.tweens.add({ targets: [v.chev, v.trail], alpha: 0, duration: ROAD_SLIDE_MS });
      },
    });
  }

  private popText(x: number, y: number, text: string, color: string, size: number, script = false): void {
    const t = script ? marquee(this, x, y, text, size, color) : label(this, x, y, text, { size, color, glow: color });
    t.setDepth(200).setScale(0.6).setX(Phaser.Math.Clamp(x, 170, W - 170));
    this.tweens.add({ targets: t, scale: 1, duration: MOTION.callout.ms, ease: MOTION.callout.ease });
    this.tweens.add({ targets: t, y: y - 70, alpha: 0, delay: 500, duration: 600, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  private spawnDrop(key: 'popcorn' | 'coin', cx: number, cy: number, dx: number, accent: number, size: number, worth: number): void {
    const d = rewardDisc(this, cx + dx * this.s, cy - 110, key, size, accent).setDepth(150);
    const img = d.getData('image') as Phaser.GameObjects.Image;
    this.tweens.add({ targets: d, y: cy - 16, duration: 520, ease: 'Bounce.easeOut' });
    if (key === 'coin') this.tweens.add({ targets: img, scaleX: img.scaleX * 0.25, duration: 260, yoyo: true, repeat: -1 });
    const tx = EDGE + 190, ty = 94;
    this.later(DROP_FLY_MS, () => {
      if (!d.active) return;
      this.tweens.killTweensOf(d);
      this.tweens.add({ targets: d, x: tx, y: ty, scale: 0.45, duration: 420, ease: 'Cubic.easeIn' });
    });
    this.later(DROP_FLY_MS + 420, () => {
      d.destroy();
      adEvent(key, 'collected');
      if (key === 'coin') sfx.coin(); else sfx.popcorn();
      this.popText(tx + 70, ty + 40, `+${worth}`, HEX.cream, 32);
      this.tweens.add({ targets: this.scoreTxt, scale: 1.2, duration: 90, yoyo: true });
    });
  }

  // ------------------------------------------------------------------ the road
  private onArrive(convoy: Convoy): void {
    const views = this.convoyViews.get(convoy.id) ?? [];
    this.convoyViews.delete(convoy.id);
    const lead = views[0];
    const px = lead ? lead.c.x : this.slotX(0), py = lead ? lead.c.y : this.roadY;
    const r = arrive(this.g, convoy.id);
    views.forEach(v => { this.tweens.killTweensOf(v.c); this.tweens.killTweensOf(v.img); v.c.destroy(); });
    this.dirty = true;
    if (r.kind === 'none') return;
    if (r.kind === 'jam') {
      sfx.jam(); buzz([60, 40, 60]);
      this.cameras.main.flash(250, 255, 61, 129);
      this.cameras.main.shake(260, 0.01);
      this.finish('lose');
      return;
    }
    const tok = this.makeToken(convoy, px, py);
    this.tokens.set(convoy.id, tok);
    this.tweens.add({ targets: tok, x: this.slotX(r.slot), y: this.roadY, duration: 120, ease: 'Cubic.easeOut' });
    if (r.kind === 'win') this.finish('win');
    this.sync();
  }

  private layoutRoad(): void {
    this.g.queue.forEach((cv, i) => {
      const t = this.tokens.get(cv.id);
      if (t && t.x !== this.slotX(i)) this.tweens.add({ targets: t, x: this.slotX(i), duration: 220, ease: 'Cubic.easeOut' });
    });
  }

  // ------------------------------------------------------------------ round end
  private finish(result: 'win' | 'lose' | 'quit'): void {
    if (this.ended) return;
    this.ended = true;
    const g = this.g;
    levelEnd(this.level, result, g.score, this.playedMs, g.taps);
    if (result === 'quit') return;
    const won = result === 'win';
    const rec = recordResult(this.level, won, g.score, g.stars);
    this.sync();
    if (won) {
      sfx.win(); buzz([30, 30, 60]);
      this.popText(W / 2, this.lotY + 80, 'Lot cleared!', HEX.lime, 84, true);
      if (g.bonus > 0) this.popText(W / 2, this.lotY + 170, `Time bonus +${g.bonus}`, HEX.amber, 40);
    } else {
      if (g.reason === 'time') sfx.fail();
      this.popText(W / 2, this.lotY + 80, g.reason === 'jam' ? 'Road jam!' : "Time's up!", HEX.rose, 84, true);
    }
    const data = { score: g.score, best: rec.best, won, stars: g.stars, reason: g.reason === 'time' ? 'time' : 'jam', level: this.level };
    this.later(won ? 1500 : 1200, () => this.scene.start('over', data));
  }

  // ------------------------------------------------------------------ pause
  private frozen: Phaser.Tweens.Tween[] = [];
  private openPause(): void {
    if (this.paused || this.ended) return;
    this.paused = true;
    this.state.paused = true;
    // freeze only the game's own tweens; the overlay's fade-in is created afterwards and keeps running
    this.frozen = this.tweens.getTweens();
    this.frozen.forEach(t => t.pause());
    this.pauseUi = pauseOverlay(this, { onResume: () => this.resume(), onHome: () => this.goHome() });
  }
  private closePause(): void { this.pauseUi?.close(); this.resume(); }
  private resume(): void {
    if (!this.paused) return;
    this.paused = false; this.pauseUi = null;
    this.state.paused = false;
    this.frozen.forEach(t => { if (t.isPaused()) t.resume(); });
    this.frozen = [];
  }
  private goHome(): void {
    this.finish('quit');
    this.scene.start('title');
  }

  // ------------------------------------------------------------------ first-play hint
  private showHint(): void {
    const id = hintCar(this.g);
    const v = id !== null ? this.views.get(id) : undefined;
    if (!v) return;
    const f = this.add.graphics();
    f.fillStyle(C.cream, 1).fillRoundedRect(-9, -4, 18, 46, 9).fillCircle(0, 50, 22);
    f.lineStyle(3, C.ink, 1).strokeRoundedRect(-9, -4, 18, 46, 9);
    const lab = label(this, 0, 110, 'Tap a car', { size: SIZE.body, color: HEX.lime, glow: HEX.lime });
    const c = this.add.container(v.c.x + 8, v.c.y + 18, [f, lab]).setDepth(180);
    this.tweens.add({ targets: f, y: 14, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.hintObj = c;
  }

  // ------------------------------------------------------------------ frame
  update(_time: number, delta: number): void {
    if (this.paused) return;
    const dt = Math.min(delta, 100);
    this.clock += dt;
    const g = this.g;
    if (!this.ended && g.status === 'playing') {
      this.playedMs += dt;
      const r = tick(g, dt);
      for (const cv of r.drained) {
        const t = this.tokens.get(cv.id);
        this.tokens.delete(cv.id);
        if (t) this.tweens.add({ targets: t, x: W + 120, duration: 380, ease: 'Cubic.easeIn', onComplete: () => t.destroy() });
      }
      if (r.drained.length) this.layoutRoad();
      if (r.timeUp) this.finish('lose');
    }
    const due = this.timers.filter(t => t.at <= this.clock);
    if (due.length) {
      this.timers = this.timers.filter(t => t.at > this.clock);
      due.sort((a, b) => a.at - b.at).forEach(t => t.fn());
    }
    this.drawHud();
    this.sync();
  }

  private drawHud(): void {
    const g = this.g;
    if (this.shownScore < g.score) this.shownScore = Math.min(g.score, this.shownScore + Math.max(2, Math.ceil((g.score - this.shownScore) * 0.2)));
    this.scoreTxt.setText(String(this.shownScore));
    const secs = g.timeLeftMs / 1000;
    this.timeText.setText(String(Math.ceil(secs)));
    this.timeText.setColor(secs <= 10 ? HEX.rose : HEX.cream);
    const frac = g.timeLeftMs / (g.def.seconds * 1000);
    const col = frac > 0.5 ? C.lime : frac > 0.25 ? C.amber : C.rose;
    const bw = W - EDGE * 2;
    this.timerBar.clear();
    this.timerBar.fillStyle(C.screen, 1).fillRoundedRect(EDGE, 128, bw, 16, 8);
    if (frac > 0) this.timerBar.fillStyle(col, 1).fillRoundedRect(EDGE, 128, Math.max(16, bw * frac), 16, 8);
    const used = g.queue.length;
    this.roadLights.setLit(used, used >= 5 ? C.rose : C.lime);
    this.drainBar.clear();
    if (used > 0) {
      const p = Math.min(1, g.drainElapsed / g.def.drainMs);
      this.drainBar.fillStyle(C.cream, 0.9).fillRoundedRect(this.slotX(0) - SLOT_SIZE / 2 + 8, this.roadY + SLOT_SIZE / 2 - 12, (SLOT_SIZE - 16) * p, 6, 3);
    }
  }

  /** Public state for the checks and QA's bot. */
  private sync(): void {
    const g = this.g;
    const st = this.state ?? (this.state = {
      score: 0, level: this.level, status: 'playing', reason: null, paused: false, timeLeft: 60, queue: [], queueLen: 0,
      moving: 0, carsLeft: 0, stars: 0, taps: 0, biggest: 0, hint: null, cars: [],
    });
    st.score = g.score; st.level = this.level; st.status = g.status; st.reason = g.reason; st.paused = this.paused;
    st.timeLeft = Math.round(g.timeLeftMs / 100) / 10; st.queue = g.queue.map(c => c.size); st.queueLen = g.queue.length;
    st.moving = g.moving.length; st.carsLeft = g.cars.length; st.stars = g.stars; st.taps = g.taps; st.biggest = g.biggest;
    if (this.dirty) {
      this.dirty = false;
      st.hint = hintCar(g);
      st.cars = g.cars.map(c => {
        const grp = groupOf(g.cars, c.id);
        return {
          id: c.id, col: c.col, row: c.row, dir: c.dir, color: c.color, x: this.cellX(c.col), y: this.cellY(c.row),
          clear: groupClear(g.def, g.cars, grp), group: grp.length,
        };
      });
    }
  }
}
