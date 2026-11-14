// Lantern Slash presentation FX (story 005). Art source: design/art/art-bible.md §1-4 and
// design/assets/specs/lantern-slash-assets.md ASSET-010 (identity rings), ASSET-011 (blade trail),
// ASSET-012 (slash, sparks, blast). Every texture is baked once on a canvas (house rules §6:
// Graphics.fillGradientStyle with per-corner alpha draws nothing in Phaser 4). Everything here is
// pooled: update() moves, tints and hides existing images and never allocates.
import * as Phaser from 'phaser';
import { burst } from '../kit/juice';
import type { LanternType } from './rules';

// ---- Art-bible colours (§4) ---------------------------------------------------------------------
const TYPE_HEX: Record<LanternType, string> = { red: '#FF6B5B', teal: '#2EC4B6', gold: '#F7B733', violet: '#A77BFF' };
const INK = '#120C24';
const DANGER_RED = '#E0202A';
const CHARCOAL = '#1E1A1C';
const CREAM = 0xfff3dc, GOLD = 0xffd34d, EMBER = 0xff7a1f;

/** Identity layer, BACK (ASSET-010): a soft halo drawn behind the ad-able sprite at ring_glow_scale x
 *  slot, so its colour shows past the corners of any square ad (a square at slot reaches 0.707 slot). */
export const RING_KEY: Record<LanternType | 'koi' | 'hazard', string> = {
  red: 'ring_red', teal: 'ring_teal', gold: 'ring_gold', violet: 'ring_violet', koi: 'ring_koi', hazard: 'ring_hazard',
};
/** Identity layer, FRONT (story 007): the type's shape as a thick ink-edged coloured frame, drawn OVER
 *  the ad-able sprite at ring_rim_scale x slot, so no ad picture can hide it (art bible §1: identity
 *  lives in the frame). The hazard has none: the firecracker is not ad-able. */
export const RIM_KEY: Record<LanternType | 'koi', string> = {
  red: 'rim_red', teal: 'rim_teal', gold: 'rim_gold', violet: 'rim_violet', koi: 'rim_koi',
};
/** Identity canvas size (256 x 256; drawn at ring_glow_scale / ring_rim_scale x slot). */
export const RING_PX = 256;
const TRAIL_KEY = 'ls_trail';
const STAR_KEY = 'ls_starburst';

/** Presentation tuning (data/config.json via config.ts). */
export interface FxTuning {
  trailSamples: number; trailLifeMs: number; trailWidthTip: number; trailWidthTail: number; trailComboMul: number;
  slashMs: number; particlesMax: number;
}

// ---- Texture baking -----------------------------------------------------------------------------

type Ctx = CanvasRenderingContext2D;
const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

function bake(scene: Phaser.Scene, key: string, w: number, h: number, draw: (ctx: Ctx) => void): void {
  if (scene.textures.exists(key)) return; // a later art pass may load a file under the same key
  const tex = scene.textures.createCanvas(key, w, h)!;
  draw(tex.getContext());
  tex.refresh();
}

/** Shape scale inside the back (glow) canvas: leaves room for the soft halo around the shape. */
const GLOW_K = 0.8;
/** Shape scale inside the front (rim) canvas: leaves room for the thick ink-edged stroke. */
const RIM_K = 0.9;

/** Traces a type's identity shape (art bible §3), at scale k about the canvas centre. */
function shapePath(ctx: Ctx, kind: LanternType, k: number) {
  const c = RING_PX / 2;
  ctx.beginPath();
  if (kind === 'red') {                                   // smooth circle
    ctx.arc(c, c, 116 * k, 0, Math.PI * 2);
  } else if (kind === 'teal') {                           // tall capsule ~1:1.5
    const w = 156 * k, h = 234 * k;
    ctx.roundRect(c - w / 2, c - h / 2, w, h, w / 2);
  } else if (kind === 'gold') {                           // rounded diamond (radius >= 18 % of side)
    const r = 118 * k, pts = [c, c - r, c + r, c, c, c + r, c - r, c], rr = 32 * k;
    ctx.moveTo((pts[0] + pts[6]) / 2, (pts[1] + pts[7]) / 2);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      ctx.arcTo(pts[2 * i], pts[2 * i + 1], pts[2 * j], pts[2 * j + 1], rr);
    }
  } else {                                                // violet: scalloped five round lobes
    for (let i = 0; i <= 180; i++) {
      const a = (i / 180) * Math.PI * 2 - Math.PI / 2, r = (98 + 18 * Math.cos(5 * (a + Math.PI / 2))) * k;
      if (i === 0) ctx.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r); else ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
  }
  ctx.closePath();
}

/** Teal's two rib ticks, near the capsule's top and bottom. */
function ribs(ctx: Ctx, k: number, ink: number, col: number) {
  const c = RING_PX / 2, h = 234 * k;
  ctx.lineCap = 'round';
  for (const y of [c - h / 2 + 36 * k, c + h / 2 - 36 * k]) {
    ctx.beginPath(); ctx.moveTo(c - 34 * k, y); ctx.lineTo(c + 34 * k, y);
    ctx.strokeStyle = INK; ctx.lineWidth = ink; ctx.stroke();
    ctx.strokeStyle = TYPE_HEX.teal; ctx.lineWidth = col; ctx.stroke();
  }
}

/** Front rim stroke along the current path: thick ink edge, type colour, thin light core. */
function rimStroke(ctx: Ctx, hex: string) {
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 22; ctx.stroke();
  ctx.strokeStyle = hex; ctx.lineWidth = 13; ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3; ctx.stroke();
}

/** Bakes the identity layers (ASSET-010, story 007 revision): per type a back glow and a front rim. */
function bakeRings(scene: Phaser.Scene): void {
  const c = RING_PX / 2;
  for (const t of ['red', 'teal', 'gold', 'violet'] as const) {
    const hex = TYPE_HEX[t];
    bake(scene, RING_KEY[t], RING_PX, RING_PX, ctx => {   // soft coloured halo + tinted disc
      shapePath(ctx, t, GLOW_K);
      ctx.shadowColor = hex; ctx.shadowBlur = 26;
      ctx.fillStyle = rgba(hex, 0.55); ctx.fill(); ctx.fill();
      ctx.shadowBlur = 0;
    });
    bake(scene, RIM_KEY[t], RING_PX, RING_PX, ctx => {    // the frame, drawn over the picture
      shapePath(ctx, t, RIM_K); rimStroke(ctx, hex);
      if (t === 'teal') ribs(ctx, RIM_K, 18, 10);
    });
  }
  bake(scene, RING_KEY.koi, RING_PX, RING_PX, ctx => {   // 12-ray white-gold sunburst (rotates in play)
    const g = ctx.createRadialGradient(c, c, 10, c, c, c);
    g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(255,227,138,0.8)'); g.addColorStop(1, 'rgba(255,227,138,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2, r = i % 2 === 0 ? c : 70;
      ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
    }
    ctx.closePath(); ctx.fill();
  });
  bake(scene, RIM_KEY.koi, RING_PX, RING_PX, ctx => {    // white-gold ring with 12 short rays, over the picture
    const r = 96;
    ctx.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(c + Math.cos(a) * r, c + Math.sin(a) * r); ctx.lineTo(c + Math.cos(a) * (r + 24), c + Math.sin(a) * (r + 24));
      ctx.strokeStyle = INK; ctx.lineWidth = 16; ctx.stroke();
      ctx.strokeStyle = '#FFE38A'; ctx.lineWidth = 8; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(c, c, r, 0, Math.PI * 2); rimStroke(ctx, '#FFE38A');
  });
  bake(scene, RING_KEY.hazard, RING_PX, RING_PX, ctx => { // red-black jagged ring of 8 spikes, no glow
    const k = GLOW_K;
    const star = (outer: number, inner: number) => {
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const r = (i % 2 === 0 ? outer : inner) * k, a = (i / 16) * Math.PI * 2 - Math.PI / 2;
        ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      ctx.closePath();
    };
    ctx.lineJoin = 'miter';
    star(150, 96); ctx.fillStyle = CHARCOAL; ctx.fill();
    star(134, 92); ctx.fillStyle = DANGER_RED; ctx.fill();
    ctx.beginPath(); ctx.arc(c, c, 94 * k, 0, Math.PI * 2); ctx.fillStyle = CHARCOAL; ctx.fill();
    ctx.beginPath(); ctx.arc(c, c, 84 * k, 0, Math.PI * 2); ctx.fillStyle = 'rgba(30,26,28,0.55)'; ctx.fill();
  });
}

/** Bakes the identity layers, the trail stroke and the blast starburst (once per game). */
export function bakeFxTextures(scene: Phaser.Scene): void {
  const c = RING_PX / 2;
  bakeRings(scene);
  bake(scene, TRAIL_KEY, 64, 32, ctx => {   // soft white bar, rounded ends; tinted per segment
    const g = ctx.createLinearGradient(0, 0, 0, 32);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.3, 'rgba(255,255,255,0.9)');
    g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(0.7, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath(); ctx.roundRect(0, 0, 64, 32, 16); ctx.fillStyle = g; ctx.fill();
  });
  bake(scene, STAR_KEY, RING_PX, RING_PX, ctx => { // blast: red-black starburst, white core
    const ray = (outer: number, inner: number, n: number, rot: number) => {
      ctx.beginPath();
      for (let i = 0; i < n * 2; i++) {
        const r = i % 2 === 0 ? outer : inner, a = (i / (n * 2)) * Math.PI * 2 + rot;
        ctx.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      ctx.closePath();
    };
    ray(128, 40, 12, 0); ctx.fillStyle = CHARCOAL; ctx.fill();
    ray(112, 36, 12, 0.13); ctx.fillStyle = DANGER_RED; ctx.fill();
    const g = ctx.createRadialGradient(c, c, 0, c, c, 62);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,243,220,0.95)'); g.addColorStop(1, 'rgba(255,243,220,0)');
    ctx.beginPath(); ctx.arc(c, c, 62, 0, Math.PI * 2); ctx.fillStyle = g; ctx.fill();
  });
}

// ---- Colour helpers (no allocation) -------------------------------------------------------------

function lerpColor(a: number, b: number, t: number): number {
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return ((r & 255) << 16) | ((g & 255) << 8) | (bl & 255);
}

/** The blade gradient (§4): cream at the tip -> gold -> ember at the tail (u = 0 tip, 1 tail). */
export function bladeColor(u: number): number {
  if (u < 0.4) return lerpColor(CREAM, GOLD, u / 0.4);
  if (u < 0.8) return lerpColor(GOLD, EMBER, (u - 0.4) / 0.4);
  return EMBER;
}

// ---- Fx -----------------------------------------------------------------------------------------

/** The scene's FX layer: blade trail, slash lines, blast starburst and the particle budget. */
export class Fx {
  // Trail: ring buffer of pointer samples, and one core + one glow image per segment.
  private xs: Float32Array; private ys: Float32Array; private ts: Float64Array;
  private head = 0; private count = 0;
  private core: Phaser.GameObjects.Image[] = [];
  private glow: Phaser.GameObjects.Image[] = [];
  // Slash lines (pool) and their birth times on the scene clock.
  private slashes: Phaser.GameObjects.Image[] = [];
  private slashBorn: Float64Array;
  private slashLen: Float32Array;
  private star: Phaser.GameObjects.Image;
  // Particle budget: expiry time and count of each live burst (scene clock).
  private pUntil = new Float64Array(64);
  private pCount = new Int16Array(64);

  constructor(private scene: Phaser.Scene, private t: FxTuning, depth: { fx: number; trail: number; blast: number }) {
    bakeFxTextures(scene);
    const n = t.trailSamples;
    this.xs = new Float32Array(n); this.ys = new Float32Array(n); this.ts = new Float64Array(n);
    const add = Phaser.BlendModes.ADD;
    for (let i = 0; i < n - 1; i++) {
      this.glow.push(scene.add.image(0, 0, TRAIL_KEY).setBlendMode(add).setDepth(depth.trail).setVisible(false));
    }
    for (let i = 0; i < n - 1; i++) {
      this.core.push(scene.add.image(0, 0, TRAIL_KEY).setBlendMode(add).setDepth(depth.trail + 1).setVisible(false));
    }
    const slashPool = 8;
    this.slashBorn = new Float64Array(slashPool).fill(-1);
    this.slashLen = new Float32Array(slashPool);
    for (let i = 0; i < slashPool; i++) {
      this.slashes.push(scene.add.image(0, 0, TRAIL_KEY).setTint(CREAM).setBlendMode(add).setDepth(depth.fx).setVisible(false));
    }
    this.star = scene.add.image(0, 0, STAR_KEY).setDepth(depth.blast).setVisible(false);
  }

  // ---- Blade trail (ASSET-011) ----

  /** A new stroke: the trail restarts at the finger. */
  trailBegin(x: number, y: number, ms: number): void { this.count = 0; this.trailPush(x, y, ms); }

  /** One pointer sample (newest at head). */
  trailPush(x: number, y: number, ms: number): void {
    const n = this.t.trailSamples;
    this.head = (this.head + 1) % n;
    this.xs[this.head] = x; this.ys[this.head] = y; this.ts[this.head] = ms;
    if (this.count < n) this.count++;
  }

  /** Lays the ribbon over the live samples: width tip->tail, the blade gradient, faded by age. */
  private drawTrail(nowMs: number, widthMul: number): void {
    const n = this.t.trailSamples, life = this.t.trailLifeMs, segs = n - 1;
    let seg = 0;
    for (let k = 0; k < this.count - 1 && seg < segs; k++) {
      const a = (this.head - k + n) % n, b = (a - 1 + n) % n;
      const age = nowMs - this.ts[b];
      if (age >= life) break;
      const dx = this.xs[a] - this.xs[b], dy = this.ys[a] - this.ys[b];
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len < 0.5) continue;
      const u = segs > 1 ? k / (segs - 1) : 0;                   // 0 at the tip, 1 at the tail
      const w = (this.t.trailWidthTip + (this.t.trailWidthTail - this.t.trailWidthTip) * u) * widthMul;
      const fade = (1 - u) * (1 - age / life);
      const mx = (this.xs[a] + this.xs[b]) / 2, my = (this.ys[a] + this.ys[b]) / 2, rot = Math.atan2(dy, dx);
      const color = bladeColor(u);
      // The texture's soft edge is ~40 % of its height, so the bar is drawn 1.6x the core width.
      this.core[seg].setPosition(mx, my).setRotation(rot).setDisplaySize(len + w, w * 1.6)
        .setTint(color).setAlpha(Math.min(1, fade * 1.2)).setVisible(true);
      this.glow[seg].setPosition(mx, my).setRotation(rot).setDisplaySize(len + w * 2, w * 3.2)
        .setTint(u < 0.4 ? GOLD : EMBER).setAlpha(fade * 0.35).setVisible(true);
      seg++;
    }
    for (; seg < segs; seg++) { this.core[seg].setVisible(false); this.glow[seg].setVisible(false); }
  }

  // ---- Slash line (ASSET-012) ----

  /** A bright cream slash across the cut point along the stroke; grows in 40 ms, fades by slash_ms. */
  slash(x: number, y: number, dx: number, dy: number, length: number): void {
    let i = 0, oldest = 0;
    for (; i < this.slashes.length; i++) {
      if (this.slashBorn[i] < 0) break;
      if (this.slashBorn[i] < this.slashBorn[oldest]) oldest = i;
    }
    if (i === this.slashes.length) i = oldest;
    this.slashBorn[i] = this.scene.time.now;
    this.slashLen[i] = length;
    this.slashes[i].setPosition(x, y).setRotation(Math.atan2(dy, dx)).setDisplaySize(length * 0.4, 10).setAlpha(1).setVisible(true);
  }

  private drawSlashes(now: number): void {
    for (let i = 0; i < this.slashes.length; i++) {
      const born = this.slashBorn[i];
      if (born < 0) continue;
      const age = now - born;
      if (age >= this.t.slashMs) { this.slashBorn[i] = -1; this.slashes[i].setVisible(false); continue; }
      const grow = Math.min(1, age / 40), k = 1 - grow;
      const s = 1 - k * k * 0.6;                                // ease-out 0.4 -> 1 of the length
      this.slashes[i].setDisplaySize(this.slashLen[i] * s, 10).setAlpha(1 - age / this.t.slashMs);
    }
  }

  // ---- Firecracker blast ----

  /** The red-black starburst with a white core: swells out (ease-out) and fades. */
  blast(x: number, y: number, slot: number): void {
    const st = this.star, base = slot / RING_PX;
    this.scene.tweens.killTweensOf(st);
    st.setPosition(x, y).setScale(base * 0.5).setAlpha(1).setAngle(0).setVisible(true);
    this.scene.tweens.add({ targets: st, scale: base * 2.4, angle: 20, duration: 320, ease: 'Cubic.easeOut' });
    this.scene.tweens.add({ targets: st, alpha: 0, delay: 220, duration: 520, ease: 'Quad.easeOut', onComplete: () => st.setVisible(false) });
  }

  // ---- Particles (kit burst, capped) ----

  /** Particles alive now, by the budget's own book-keeping (each burst lives life + 100 ms). */
  liveParticles(): number {
    const now = this.scene.time.now;
    let live = 0;
    for (let i = 0; i < this.pUntil.length; i++) if (this.pUntil[i] > now) live += this.pCount[i];
    return live;
  }

  /** A kit `burst`, clamped so no more than particles_max are alive at once. Returns the count spawned. */
  burst(x: number, y: number, opts: Parameters<typeof burst>[3] & { count: number }): number {
    const now = this.scene.time.now;
    const count = Math.min(opts.count, this.t.particlesMax - this.liveParticles());
    if (count <= 0) return 0;
    let slot = -1;
    for (let i = 0; i < this.pUntil.length; i++) if (this.pUntil[i] <= now) { slot = i; break; }
    if (slot < 0) return 0;
    this.pUntil[slot] = now + (opts.life ?? 600) + 100;
    this.pCount[slot] = count;
    burst(this.scene, x, y, { ...opts, count });
    return count;
  }

  /** Per frame: trail and slashes (no allocation). `nowMs` is the stroke's sample clock. */
  update(nowMs: number, widthMul: number): void {
    this.drawTrail(nowMs, widthMul);
    this.drawSlashes(this.scene.time.now);
  }
}
