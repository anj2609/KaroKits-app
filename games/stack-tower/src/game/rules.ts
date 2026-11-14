// Stack Tower rules: plain TypeScript, no Phaser, so Vitest runs them in Node.
// Positions are in game px along x; a block is its left edge `x` and width `w`.
// The formulas are written down in design/game-brief.md; tuning comes from data/config.json.

/** Seeded random in [0, 1): gameplay never calls Math.random (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A block's horizontal extent: left edge and width, in game px. */
export interface Span { x: number; w: number }

/** The tuning values the rules read (a subset of data/config.json). */
export interface Tuning {
  startWidth: number;
  perfectTolerance: number;
  perfectGrow: number;
  perfectsToGrow: number;
  speedStart: number;
  speedPerBlock: number;
  speedMax: number;
  perfectBonus: number;
  /** Overlap (px) below which a drop is a miss. */
  minOverlap: number;
}

/** What a drop did. `placed` is the block that stays on the tower; `cut` is the piece that falls. */
export type DropResult =
  | { kind: 'miss'; cut: Span }
  | { kind: 'perfect'; placed: Span; cut: null; combo: number; grew: boolean }
  | { kind: 'cut'; placed: Span; cut: Span; combo: 0 };

/** Overlap in px of two spans (0 or less when they do not touch). */
export function overlap(a: Span, b: Span): number {
  return Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
}

/**
 * Drops `cur` onto `below`.
 * - Overlap under `minOverlap` px: a miss (the whole block falls).
 * - Centres within the perfect tolerance: snaps onto `below`, the combo rises, and every
 *   `perfectsToGrow` perfects in a row the block grows by `perfectGrow` (capped at `startWidth`),
 *   staying centred over `below`.
 * - Otherwise: the overhang is cut off and falls; the combo resets.
 */
export function drop(below: Span, cur: Span, combo: number, t: Tuning): DropResult {
  const o = overlap(below, cur);
  if (o < t.minOverlap) return { kind: 'miss', cut: { ...cur } };
  if (Math.abs(cur.x + cur.w / 2 - (below.x + below.w / 2)) <= t.perfectTolerance) {
    const c = combo + 1;
    let placed: Span = { x: below.x + below.w / 2 - cur.w / 2, w: cur.w };
    let grew = false;
    if (c % t.perfectsToGrow === 0 && cur.w < t.startWidth) {
      const w = Math.min(t.startWidth, cur.w + t.perfectGrow);
      placed = { x: below.x + below.w / 2 - w / 2, w };
      grew = true;
    }
    return { kind: 'perfect', placed, cut: null, combo: c, grew };
  }
  const left = Math.max(below.x, cur.x);
  const placed: Span = { x: left, w: o };
  const cut: Span = cur.x < below.x ? { x: cur.x, w: cur.w - o } : { x: left + o, w: cur.w - o };
  return { kind: 'cut', placed, cut, combo: 0 };
}

/** Points for a drop: 1 per block placed, 1 + `perfectBonus` for a perfect, 0 for a miss. */
export function points(r: DropResult, t: Tuning): number {
  if (r.kind === 'miss') return 0;
  return r.kind === 'perfect' ? 1 + t.perfectBonus : 1;
}

/** Slide speed (px/s) of the block after `placed` blocks are on the tower. */
export function speed(placed: number, t: Tuning): number {
  return Math.min(t.speedMax, t.speedStart + t.speedPerBlock * placed);
}

/**
 * Moves the sliding block's left edge by `v * dt`, bouncing between `minX` and `maxX`.
 * Returns the new left edge and direction (+1 right, -1 left).
 */
export function slide(x: number, dir: number, v: number, dt: number, minX: number, maxX: number): { x: number; dir: number } {
  let nx = x + dir * v * dt, nd = dir;
  // At most a couple of bounces per frame; a loop keeps it exact for long frames.
  for (let i = 0; i < 4 && (nx < minX || nx > maxX); i++) {
    if (nx > maxX) { nx = 2 * maxX - nx; nd = -1; }
    else if (nx < minX) { nx = 2 * minX - nx; nd = 1; }
  }
  return { x: Math.min(maxX, Math.max(minX, nx)), dir: nd };
}

/** A sky colour stop: from `height` blocks up, the sky's top and bottom colours. */
export interface SkyStop { height: number; top: string; bottom: string }

const hex = (s: string) => parseInt(s.replace('#', ''), 16);
function lerpColor(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}

/** The sky's top and bottom colours (0xrrggbb) at a tower height, blended between stops. */
export function skyAt(height: number, stops: SkyStop[]): { top: number; bottom: number } {
  const s = [...stops].sort((a, b) => a.height - b.height);
  if (height <= s[0].height) return { top: hex(s[0].top), bottom: hex(s[0].bottom) };
  for (let i = 1; i < s.length; i++) {
    if (height <= s[i].height) {
      const k = (height - s[i - 1].height) / (s[i].height - s[i - 1].height);
      return { top: lerpColor(hex(s[i - 1].top), hex(s[i].top), k), bottom: lerpColor(hex(s[i - 1].bottom), hex(s[i].bottom), k) };
    }
  }
  const l = s[s.length - 1];
  return { top: hex(l.top), bottom: hex(l.bottom) };
}

/**
 * The centred part of a skin texture to show for a block `w` wide when the full block is
 * `full` wide: the skin is cropped, never squashed, so a brand keeps its shape.
 */
export function cropFor(w: number, full: number, texW: number): { x: number; w: number } {
  const cw = Math.max(1, Math.min(texW, (w / full) * texW));
  return { x: (texW - cw) / 2, w: cw };
}

/** Camera zoom that fits a tower `towerPx` tall (plus `margin`) into a view `viewPx` tall. */
export function fitZoom(towerPx: number, viewPx: number, margin: number, minZoom = 0.2): number {
  return Math.max(minZoom, Math.min(1, viewPx / (towerPx + margin)));
}
