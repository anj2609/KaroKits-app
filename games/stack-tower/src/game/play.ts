// Stack Tower's play scene (design/game-brief.md §4–§6). A block slides above the tower; a tap
// drops it. The rules live in rules.ts; this file only draws, animates and plays sounds.
//
// Ad-able sprites (adforge/adforge-game.json): block_a/b/c skins (drawn at the startWidth x
// blockHeight slot and CROPPED, never squashed, when a block is narrower), billboard (on the
// building the tower stands on), background (the street scene at the foot of the tower).
// Readability survives any ad: each block has a coloured slab under its skin (slabColors).
import * as Phaser from 'phaser';
import { H, W, kit, audio } from '../kit/game';
import { burst, countTo, flash, floatText, pop, shake, squash } from '../kit/juice';
import { button, iconToggle, roundedPanel, text } from '../kit/ui';
import { adEvent, runEnd } from '../kit/adforge';
import cfg from '../../data/config.json';
import { cropFor, drop, fitZoom, points, skyAt, slide, speed, type Span, type Tuning } from './rules';

const T: Tuning = cfg;
const SKINS = ['block_a', 'block_b', 'block_c'];
const SLAB = cfg.slabColors.map(c => parseInt(c.slice(1), 16));
const INK = 0x1b1f3a;
const BH = cfg.blockHeight;
/** Height above its landing spot that the sliding block rides at; a tap drops it this far. */
const HOVER = 34;
const DROP_MS = 70;

/** One block on screen: a container with its coloured slab and its (cropped) skin. */
interface BlockView { c: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics; img: Phaser.GameObjects.Image; edge: Phaser.GameObjects.Graphics; t0: number; t1: number; skin: number }

const darken = (c: number, k: number) => {
  const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  return (Math.round(r * k) << 16) | (Math.round(g * k) << 8) | Math.round(b * k);
};

/** The play scene: key 'play'. `state` is what checks read through window.game.state. */
export class StackPlay extends Phaser.Scene {
  state = { score: 0, placed: 0, combo: 0, width: cfg.startWidth, over: false, paused: false };
  private top: Span = { x: 0, w: 0 };
  private cur: Span = { x: 0, w: 0 };
  private dir = 1;
  private moving!: BlockView;
  private tower: BlockView[] = [];
  private busy = false;
  private baseTop = 0;
  private groundY = 0;
  private bgTop = 0;
  private bgW = W;
  private bgFade!: Phaser.GameObjects.Graphics;
  private sky!: Phaser.GameObjects.Graphics;
  private skyCol = { top: 0, bottom: 0 };
  private stars: Phaser.GameObjects.Image[] = [];
  private hud!: Phaser.GameObjects.Container;
  private scoreText!: Phaser.GameObjects.Text;
  private runStart = 0;
  private tutorial: Phaser.GameObjects.Container | null = null;
  private pauseLayer: Phaser.GameObjects.Container | null = null;

  constructor() { super('play'); }

  create() {
    this.state = { score: 0, placed: 0, combo: 0, width: cfg.startWidth, over: false, paused: false };
    this.runStart = Date.now();
    this.tower = []; this.busy = false; this.dir = 1; this.stars = []; this.pauseLayer = null; this.tutorial = null;
    const cam = this.cameras.main;
    cam.setZoom(1).setScroll(0, 0);

    // Sky: fixed to the camera, recoloured as the tower climbs (skyStops).
    this.sky = this.add.graphics().setScrollFactor(0).setDepth(-100);
    this.skyCol = skyAt(0, cfg.skyStops);
    for (let i = 0; i < 46; i++) {
      // Star layout is decoration only; a fixed pattern keeps it the same every run.
      const x = (i * 157.3) % W, y = (i * 263.7) % (H * 0.8);
      this.stars.push(this.add.image(x, y, 'kit-dot').setScrollFactor(0).setDepth(-99).setScale(0.25 + (i % 3) * 0.12).setAlpha(0));
    }

    // The street at the foot of the tower: the ad-able background, cover-fit, bottom on the screen's bottom.
    const s = Math.max(W / 1080, H / 1920);
    const bgW = 1080 * s, bgH = 1920 * s;
    this.add.image(W / 2, H, 'background').setOrigin(0.5, 1).setDisplaySize(bgW, bgH).setDepth(-90);
    this.groundY = H - 100 * s;
    this.bgTop = H - bgH; this.bgW = bgW;
    // Beyond the background's edges (seen in the game-over zoom-out): a city skyline and the
    // street, drawn in code so the picture never ends in a hard rectangle.
    const city = this.add.graphics().setDepth(-95);
    for (let x = -W * 4, i = 0; x < W * 5; i++) {
      const bw = 70 + ((i * 37) % 60), bh = 160 + ((i * 89) % 260);
      city.fillStyle(i % 2 ? 0x34407a : 0x2a3366, 1); city.fillRect(x, this.groundY - bh, bw, bh + 4);
      x += bw + 4;
    }
    city.fillStyle(0x7ccf7a, 1); city.fillRect(-W * 4, this.groundY - 4, W * 9, 40);
    city.fillStyle(0x4a4f6e, 1); city.fillRect(-W * 4, this.groundY + 30, W * 9, H * 4);
    this.bgFade = this.add.graphics().setDepth(-89);
    this.drawSky();

    this.buildBuilding();

    // Block 0: the base plate on the roof. The first moving block lands on it.
    this.top = { x: W / 2 - cfg.startWidth / 2, w: cfg.startWidth };
    this.spawn();

    // HUD (fixed to the camera): score and pause.
    this.scoreText = text(this, W / 2, 120, '0', 96);
    const pause = iconToggle(this, W - 70, 80, 'pause', true, () => this.setPaused(true), kit.def.theme);
    this.hud = this.add.container(0, 0, [this.scoreText, pause]).setScrollFactor(0).setDepth(2000);
    this.scoreText.setScale(0.5).setAlpha(0);
    this.tweens.add({ targets: this.scoreText, scale: 1, alpha: 1, duration: 300, ease: 'Back.easeOut' });

    this.input.on('pointerdown', (_p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0) this.tap();
    });
    this.input.keyboard?.on('keydown-SPACE', () => this.tap());
    cam.fadeIn(220, 0, 0, 0);

    if (kit.firstPlay) this.showTutorial();
    // Dev server only (stripped from builds): lets a browser check drive the scene directly.
    if (import.meta.env.DEV) (window as unknown as { stackPlay: StackPlay }).stackPlay = this;
  }

  /** Dev/check helper: moves the sliding block so its centre is `dx` px from the top block's, then drops it. */
  debugDrop(dx: number): void {
    this.cur.x = this.top.x + this.top.w / 2 + dx - this.cur.w / 2;
    this.moving.c.x = this.cur.x + this.cur.w / 2;
    this.tap();
  }

  update(_t: number, deltaMs: number) {
    if (this.state.over || this.state.paused || this.busy) return;
    const dt = Math.min(0.05, deltaMs / 1000);
    const half = this.cur.w / 2;
    const r = slide(this.cur.x, this.dir, speed(this.state.placed, T), dt, W / 2 - cfg.slideRange - half, W / 2 + cfg.slideRange - half);
    this.cur.x = r.x; this.dir = r.dir;
    this.moving.c.x = this.cur.x + half;
  }

  // ---- the drop ------------------------------------------------------------------------------

  private tap(): void {
    if (this.state.over || this.state.paused || this.busy) return;
    this.busy = true;
    if (this.tutorial) {
      const t = this.tutorial; this.tutorial = null; kit.markTutorialSeen();
      this.tweens.add({ targets: t, alpha: 0, duration: 200, onComplete: () => t.destroy() });
    }
    const landY = this.blockY(this.state.placed);
    this.tweens.add({ targets: this.moving.c, y: landY, duration: DROP_MS, ease: 'Quad.easeIn', onComplete: () => this.resolve() });
  }

  private resolve(): void {
    const below = this.top, cur = { ...this.cur };
    const r = drop(below, cur, this.state.combo, T);
    const v = this.moving, landY = this.blockY(this.state.placed);
    const slab = SLAB[v.skin % SLAB.length];

    if (r.kind === 'miss') {
      this.state.over = true;
      this.fall(v, cur, cur.x + cur.w / 2 < below.x + below.w / 2 ? -1 : 1);
      audio.sfx('fail'); shake(this, 0.012, 260); kit.buzz([40, 60, 80]);
      this.endRun();
      return;
    }

    // Split what stays from what falls, in the skin's own texture coordinates.
    const texAt = (x: number) => v.t0 + ((x - cur.x) / cur.w) * (v.t1 - v.t0);
    if (r.kind === 'cut') {
      const piece = this.makeBlock(v.skin);
      this.setBlock(piece, r.cut, landY, texAt(r.cut.x), texAt(r.cut.x + r.cut.w));
      this.fall(piece, r.cut, r.cut.x < r.placed.x ? -1 : 1);
      this.setBlock(v, r.placed, landY, texAt(r.placed.x), texAt(r.placed.x + r.placed.w));
      const edge = r.cut.x < r.placed.x ? r.placed.x : r.placed.x + r.placed.w;
      burst(this, edge, landY, { color: [slab, 0xffffff], count: 16, speed: 360, texture: 'kit-px', scale: 2.2 });
      audio.sfx('cut'); audio.sfx('drop', { step: this.state.placed });
      squash(this, v.c, 0.1); shake(this, 0.004, 110); kit.buzz(18);
    } else {
      if (r.grew) {
        const crop = cropFor(r.placed.w, cfg.startWidth, v.img.frame.width);
        this.setBlock(v, r.placed, landY, crop.x, crop.x + crop.w);
        this.time.delayedCall(140, () => {
          audio.sfx('grow');
          floatText(this, r.placed.x + r.placed.w / 2, landY - 120, 'WIDER!', { size: 40, color: '#5ee6ff' });
        });
        burst(this, r.placed.x, landY, { color: [0x5ee6ff, 0xffffff], count: 12, texture: 'kit-spark', speed: 300 });
        burst(this, r.placed.x + r.placed.w, landY, { color: [0x5ee6ff, 0xffffff], count: 12, texture: 'kit-spark', speed: 300 });
      } else {
        this.setBlock(v, r.placed, landY, v.t0, v.t1);
      }
      const cx = r.placed.x + r.placed.w / 2;
      audio.sfx('perfect', { step: r.combo - 1 });
      flash(this, 0xffffff, 0.22, 140); shake(this, 0.003, 90);
      squash(this, v.c, 0.14); kit.buzz(25);
      burst(this, cx, landY - BH / 2, { color: [kit.def.theme.accent, 0xffffff, slab], count: 22, texture: 'kit-spark', speed: 420, gravity: 300 });
      this.perfectRing(cx, landY, r.placed.w);
      floatText(this, cx, landY - 70, r.combo > 1 ? `PERFECT x${r.combo}` : 'PERFECT', { size: 52, color: '#ffd23f' });
    }

    // Score, the new top, the next block.
    const before = this.state.score;
    this.state.score += points(r, T);
    countTo(this, this.scoreText, before, this.state.score);
    this.state.combo = r.combo;
    this.top = r.placed;
    this.state.width = r.placed.w;
    this.tower.push(v);
    this.state.placed++;
    adEvent(SKINS[v.skin % SKINS.length], 'stacked');
    this.spawn();
    this.follow();
    this.busy = false;
  }

  /** A falling piece: drops off the tower spinning, then is destroyed. */
  private fall(v: BlockView, span: Span, side: number): void {
    v.c.setDepth(5);
    const ms = Math.sqrt((2 * H * 1.2) / cfg.offcutGravity) * 1000;
    this.tweens.add({ targets: v.c, y: v.c.y + H * 1.2, duration: ms, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: v.c, x: v.c.x + side * (60 + span.w * 0.6), angle: side * cfg.offcutSpin * (ms / 1000),
      duration: ms, ease: 'Linear', onComplete: () => v.c.destroy() });
    this.tweens.add({ targets: v.c, alpha: 0, delay: ms * 0.6, duration: ms * 0.4 });
  }

  /** A gold outline that swells off a perfectly placed block. */
  private perfectRing(cx: number, y: number, w: number): void {
    const g = this.add.graphics({ x: cx, y }).setDepth(4);
    g.lineStyle(6, 0xffd23f, 1); g.strokeRoundedRect(-w / 2 - 6, -BH / 2 - 6, w + 12, BH + 12, 16);
    this.tweens.add({ targets: g, scaleX: 1.12, scaleY: 1.4, alpha: 0, duration: 380, ease: 'Quad.easeOut', onComplete: () => g.destroy() });
  }

  // ---- blocks --------------------------------------------------------------------------------

  /** World y of the centre of the block at tower index n (0 = first block on the base). */
  private blockY(n: number): number { return this.baseTop - BH / 2 - n * BH; }

  private makeBlock(skin: number): BlockView {
    const key = SKINS[skin % SKINS.length];
    const g = this.add.graphics();
    const img = this.add.image(0, 0, key).setOrigin(0, 0.5);
    const edge = this.add.graphics();
    const c = this.add.container(0, 0, [g, img, edge]).setDepth(10);
    return { c, g, img, edge, t0: 0, t1: img.frame.width, skin };
  }

  /**
   * Shows `v` as the block `span` with its centre at world y `y`, showing the skin's texture
   * columns t0..t1. The skin is drawn at the full slot (startWidth x blockHeight) and cropped.
   */
  private setBlock(v: BlockView, span: Span, y: number, t0: number, t1: number): void {
    const w = span.w, col = SLAB[v.skin % SLAB.length];
    v.t0 = t0; v.t1 = t1;
    v.c.setPosition(span.x + w / 2, y);
    const g = v.g; g.clear();
    g.fillStyle(0x000000, 0.18); g.fillRoundedRect(-w / 2 + 4, -BH / 2 + 8, w, BH + cfg.slabLip, 12);
    g.fillStyle(darken(col, 0.7), 1); g.fillRoundedRect(-w / 2, -BH / 2 + cfg.slabLip, w, BH, 12);
    g.fillStyle(col, 1); g.fillRoundedRect(-w / 2, -BH / 2, w, BH, 12);
    // The outline is drawn ABOVE the skin, so a block's edges read whatever ad covers its face.
    v.edge.clear();
    v.edge.lineStyle(3, INK, 0.45); v.edge.strokeRoundedRect(-w / 2, -BH / 2, w, BH + cfg.slabLip, 12);
    v.edge.lineStyle(3, col, 1); v.edge.strokeRoundedRect(-w / 2 + 3, -BH / 2 + 3, w - 6, BH - 6, 10);
    const img = v.img, texW = img.frame.width, texH = img.frame.height;
    img.setDisplaySize(cfg.startWidth, BH);
    const sx = cfg.startWidth / texW;
    img.setCrop(t0, 0, Math.max(0.5, t1 - t0), texH);
    img.setPosition(-w / 2 - t0 * sx, 0);
  }

  /** The next sliding block, from the left or the right in turn, one hover above its landing spot. */
  private spawn(): void {
    const n = this.state.placed, w = this.top.w;
    const fromLeft = n % 2 === 0;
    this.dir = fromLeft ? 1 : -1;
    this.cur = { x: W / 2 + (fromLeft ? -cfg.slideRange : cfg.slideRange) - w / 2, w };
    const v = this.makeBlock(n);
    const crop = cropFor(w, cfg.startWidth, v.img.frame.width);
    this.setBlock(v, this.cur, this.blockY(n) - HOVER, crop.x, crop.x + crop.w);
    v.c.setAlpha(0).setDepth(20);
    this.tweens.add({ targets: v.c, alpha: 1, duration: 140, ease: 'Quad.easeOut' });
    this.moving = v;
  }

  // ---- world ---------------------------------------------------------------------------------

  /** The building the tower stands on, with the billboard on its face. Drawn in code, not ad-able. */
  private buildBuilding(): void {
    const bw = Math.max(cfg.billboard.width + 120, cfg.startWidth + 70), bh = cfg.billboard.height + 150;
    const roof = this.groundY - bh, x0 = W / 2 - bw / 2;
    const g = this.add.graphics().setDepth(-50);
    g.fillStyle(0x000000, 0.2); g.fillRect(x0 + 10, roof + 10, bw, bh);
    g.fillStyle(0x34407a, 1); g.fillRect(x0, roof, bw, bh);
    g.fillStyle(0x2a3366, 1); g.fillRect(x0, roof + bh - 70, bw, 70);
    g.fillStyle(0x4a5aa0, 1); g.fillRect(x0 - 10, roof - 4, bw + 20, 18);
    // door and windows
    g.fillStyle(0xffd27a, 1); g.fillRoundedRect(W / 2 - 34, roof + bh - 62, 68, 62, { tl: 14, tr: 14, bl: 0, br: 0 });
    for (const wx of [x0 + 26, x0 + bw - 56]) for (let wy = roof + 40; wy < roof + bh - 90; wy += 54) {
      g.fillStyle(0xffe6a8, 0.9); g.fillRoundedRect(wx, wy, 30, 34, 5);
    }
    // the billboard: a frame drawn in code, the ad-able picture inside at the 3:2 slot
    const by = roof + 30 + cfg.billboard.height / 2;
    g.fillStyle(INK, 1); g.fillRoundedRect(W / 2 - cfg.billboard.width / 2 - 10, by - cfg.billboard.height / 2 - 10, cfg.billboard.width + 20, cfg.billboard.height + 20, 14);
    this.add.image(W / 2, by, 'billboard').setDisplaySize(cfg.billboard.width, cfg.billboard.height).setDepth(-49);
    // base plate on the roof
    const p = this.add.graphics().setDepth(-48);
    p.fillStyle(INK, 1); p.fillRoundedRect(W / 2 - cfg.startWidth / 2 - 14, roof - 30, cfg.startWidth + 28, 30, 8);
    p.fillStyle(0xffffff, 0.15); p.fillRoundedRect(W / 2 - cfg.startWidth / 2 - 8, roof - 26, cfg.startWidth + 16, 8, 4);
    this.baseTop = roof - 30;
  }

  private drawSky(): void {
    const cam = this.cameras.main, z = cam.zoom;
    const w = W / z + 160, h = H / z + 160; // a margin, so a camera shake never shows an edge
    this.sky.clear();
    this.sky.fillGradientStyle(this.skyCol.top, this.skyCol.top, this.skyCol.bottom, this.skyCol.bottom, 1);
    this.sky.fillRect(W / 2 - w / 2, H / 2 - h / 2, w, h);
    // Past the gradient's edges (zoom-out, shake) the camera shows the sky's top colour.
    cam.setBackgroundColor(this.skyCol.top);
    // The background's top edge melts into the sky.
    // ...in the colour the sky has where that edge is on screen right now (the camera zooms about its centre).
    const edgeY = (this.bgTop - cam.scrollY - H / 2) * z + H / 2;
    const k = Phaser.Math.Clamp((edgeY - (H / 2 - (h * z) / 2)) / (h * z), 0, 1);
    const b = lerp(this.skyCol.top, this.skyCol.bottom, k), fh = (H - this.bgTop) * 0.35;
    this.bgFade.clear();
    // Stacked strips rather than a per-corner-alpha gradient, which did not draw its alpha here.
    const strips = 48;
    for (let i = 0; i < strips; i++) {
      this.bgFade.fillStyle(b, Math.pow(1 - i / strips, 1.6));
      this.bgFade.fillRect(W / 2 - this.bgW / 2, this.bgTop - 2 + (i * fh) / strips, this.bgW, fh / strips + 1);
    }
    // stars fade in at night: brightness from how dark the sky's top is
    const tc = this.skyCol.top, lum = (((tc >> 16) & 255) + ((tc >> 8) & 255) + (tc & 255)) / 765;
    const a = Phaser.Math.Clamp((0.3 - lum) / 0.22, 0, 1);
    for (const s of this.stars) s.setAlpha(a * 0.85);
  }

  /** Moves the camera so the sliding block rides at cameraTopRatio of the screen, and blends the sky. */
  private follow(): void {
    const cam = this.cameras.main;
    const target = Math.min(0, this.blockY(this.state.placed) - HOVER - cfg.cameraTopRatio * H);
    this.tweens.add({ targets: cam, scrollY: target, duration: cfg.cameraFollowMs, ease: 'Cubic.easeOut' });
    const from = { ...this.skyCol }, to = skyAt(this.state.placed, cfg.skyStops);
    {
      // Runs even when the colours hold, so the background's fade follows the camera.
      const o = { k: 0 };
      this.tweens.add({ targets: o, k: 1, duration: cfg.cameraFollowMs, onUpdate: () => {
        this.skyCol = { top: lerp(from.top, to.top, o.k), bottom: lerp(from.bottom, to.bottom, o.k) };
        this.drawSky();
      } });
    }
    // blocks far below the view are not drawn
    const limit = target + H * 2.5;
    for (const b of this.tower) b.c.setVisible(b.c.y < limit);
  }

  /** The run is over: zoom out to the whole tower, hold, then the kit's game-over overlay. */
  private endRun(): void {
    runEnd(this.state.score, Date.now() - this.runStart, 'missed');
    for (const b of this.tower) b.c.setVisible(true);
    const cam = this.cameras.main;
    const topY = this.blockY(this.state.placed - 1) - BH / 2;
    const towerPx = H - topY;
    const z = fitZoom(towerPx, H * cfg.zoomFitRatio, 0, 0.1);
    this.tweens.add({ targets: this.hud, alpha: 0, duration: 200 });
    this.time.delayedCall(250, () => {
      audio.sfx('whoosh');
      cam.pan(W / 2, z < 1 ? (topY + H) / 2 : H / 2 + cam.scrollY, cfg.zoomOutMs, 'Cubic.easeInOut');
      cam.zoomTo(z, cfg.zoomOutMs, 'Cubic.easeInOut', false, () => this.drawSky());
    });
    this.time.delayedCall(250 + cfg.zoomOutMs + cfg.overHoldMs, () => kit.gameOver(this, this.state.score));
  }

  // ---- tutorial and pause --------------------------------------------------------------------

  private showTutorial(): void {
    const y = H * 0.3;
    const ring = this.add.circle(W / 2, y, 44, 0xffffff, 0).setStrokeStyle(6, 0xffffff, 0.9);
    const dot = this.add.circle(W / 2, y, 18, 0xffffff, 0.95);
    const label = text(this, W / 2, y + 96, kit.def.howTo, 40);
    this.tutorial = this.add.container(0, 0, [ring, dot, label]).setScrollFactor(0).setDepth(1500);
    this.tweens.add({ targets: ring, scale: 1.6, alpha: 0, duration: 900, repeat: -1, ease: 'Quad.easeOut' });
    this.tweens.add({ targets: dot, scale: 0.75, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  private setPaused(on: boolean): void {
    if (this.state.over || on === this.state.paused) return;
    this.state.paused = on;
    if (on) {
      this.tweens.pauseAll();
      const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x0b0e24, 0.6).setInteractive();
      const panel = roundedPanel(this, W / 2, H / 2, 500, 460, 0xffffff, 1, 40);
      const title = text(this, W / 2, H / 2 - 150, 'PAUSED', 64, kit.def.theme.ink, '#00000000');
      const resume = button(this, W / 2, H / 2 - 10, 'RESUME', () => this.setPaused(false), { fill: kit.def.theme.primary, edge: kit.def.theme.primaryDark, w: 380, h: 110, size: 46 });
      // Resume and Home the same size (hub-rules: equal pause buttons), main and secondary colours
      const home = button(this, W / 2, H / 2 + 125, 'HOME', () => kit.home(this), { fill: 0xb7bdd8, edge: 0x8a90b8, w: 380, h: 110, size: 46 });
      this.pauseLayer = this.add.container(0, 0, [dim, panel, title, resume, home]).setScrollFactor(0).setDepth(5000);
      pop(this, title);
    } else {
      this.pauseLayer?.destroy(); this.pauseLayer = null;
      this.tweens.resumeAll();
    }
  }
}

/** Blends two 0xrrggbb colours. */
function lerp(a: number, b: number, k: number): number {
  const m = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}
