/**
 * Bounce Court UI style module: "Street Court Hi-Vis"
 * (style card: game-studio/styles/street-court-hivis.md).
 *
 * Every screen takes its colours, type, buttons, panels and UI motion from here
 * and invents none. Everything is drawn with Phaser Graphics/Text: no gradients,
 * no gloss, no blue, no `Back` easing. Logic-free: nothing here reads or owns
 * game state. No sound here (see `sound.ts`); callers trigger sounds from `onTap`.
 *
 * Text passed in by callers should come from the game's string table; the only
 * literal default here is the `newBestTag` text, which callers may override.
 */
import * as Phaser from 'phaser';

// ---------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------

/** Palette as 0xRRGGBB numbers, named by the style card's roles. */
export const PAL = {
  /** Page, panels, text on yellow. */
  asphalt: 0x111111,
  /** Cards, court floor, secondary button faces. */
  concrete: 0x262624,
  /** Wall blocks, disabled, stencil shadows, tape. */
  concreteMid: 0x5e5d58,
  /** Body text, court lines, backboard frame. */
  chalk: 0xf2f0e8,
  /** Main action, title, score, ball ring. The only big bright colour. */
  yellow: 0xffe814,
  /** Yellow button bottom edge, pressed face. */
  yellowDeep: 0xc9b400,
  /** Ball placeholder, combo heat level 2. */
  orange: 0xf25a1d,
  /** Hoop rim, danger, MISS stamp, combo heat max. */
  rimRed: 0xff3b1f,
  /** SWISH callout, new best. */
  green: 0x7cff4f,
  /** Net strings / swish trail; use with alpha NET_ALPHA. */
  net: 0xffffff,
  /** Mural drips, halftone dots, floor wear. */
  stencil: 0x3a3936,
} as const;

/** Alpha for `PAL.net` (net white at 85%). */
export const NET_ALPHA = 0.85;

/** Palette role names. */
export type PalKey = keyof typeof PAL;

/** Same palette as CSS strings ('#RRGGBB'), for Text styles. */
export const CSS: { readonly [K in PalKey]: string } = Object.fromEntries(
  Object.entries(PAL).map(([k, v]) => [k, '#' + v.toString(16).padStart(6, '0')]),
) as { [K in PalKey]: string };

// ---------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------

/** Condensed caps font stack (all system faces). Weight 900. */
export const FONT =
  'Impact, Haettenschweiler, "Arial Narrow Bold", "sans-serif-condensed", "Roboto Condensed", "Arial Black", sans-serif';

/** Type sizes in px (720-wide canvas). */
export const SIZE = { title: 120, score: 140, heading: 56, button: 44, body: 28 } as const;

/** Squeeze applied to titles when the resolved face is wide (Arial Black). */
export const WIDE_SQUEEZE = 0.86;

let wideFace: boolean | undefined;

/**
 * True when the font stack resolved to a wide face (no condensed face present),
 * detected by comparing measured widths against plain Arial Black. Cached.
 */
export function isWideFace(): boolean {
  if (wideFace !== undefined) return wideFace;
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    if (!ctx) return (wideFace = false);
    const probe = 'BOUNCE COURT 0123';
    ctx.font = `900 100px ${FONT}`;
    const a = ctx.measureText(probe).width;
    ctx.font = '900 100px "Arial Black", sans-serif';
    const b = ctx.measureText(probe).width;
    wideFace = Math.abs(a - b) < 2;
  } catch {
    wideFace = false;
  }
  return wideFace;
}

/** Options for {@link label}. */
export interface LabelOpts {
  /**
   * What the text sits on. 'yellow' (or 'light') forces asphalt text; 'dark'
   * (default) gives chalk text. Ignored when `color` is given.
   */
  on?: 'dark' | 'yellow' | 'light';
  /** Explicit CSS colour. Never pass chalk for text on yellow. */
  color?: string;
  /** Asphalt stroke thickness in px (titles use 8). 0 = none. */
  stroke?: number;
  /** Stroke colour (default asphalt). */
  strokeColor?: string;
  /** Hard (no blur) shadow offset in px, e.g. 6 for titles. 0 = none. */
  shadow?: number;
  /** Shadow colour (default asphalt). */
  shadowColor?: string;
  /** Horizontal squeeze: a number, or `true` = WIDE_SQUEEZE only if the face is wide. */
  squeeze?: number | boolean;
  /** Letter spacing in px (default: slightly tight, -1). */
  spacing?: number;
  /** Origin (default 0.5, 0.5). */
  originX?: number;
  originY?: number;
  /** Rotation in degrees (callouts use -6). */
  angle?: number;
  /** Text alignment for multi-line text. */
  align?: 'left' | 'center' | 'right';
}

/**
 * Condensed ALL CAPS weight-900 text in the house rules: chalk on dark,
 * asphalt on yellow, optional asphalt stroke, hard offset shadow and squeeze.
 */
export function label(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  size: number,
  opts: LabelOpts = {},
): Phaser.GameObjects.Text {
  const color = opts.color ?? (opts.on === 'yellow' || opts.on === 'light' ? CSS.asphalt : CSS.chalk);
  const stroke = opts.stroke ?? 0;
  const t = scene.add.text(x, y, text.toUpperCase(), {
    fontFamily: FONT,
    fontStyle: '900',
    fontSize: `${Math.round(size)}px`,
    color,
    align: opts.align ?? 'center',
    padding: { left: 4, right: 4 + (opts.shadow ?? 0), top: 2, bottom: 2 + (opts.shadow ?? 0) },
  });
  if (stroke > 0) t.setStroke(opts.strokeColor ?? CSS.asphalt, stroke);
  if (opts.shadow) t.setShadow(opts.shadow, opts.shadow, opts.shadowColor ?? CSS.asphalt, 0, true, true);
  t.setLetterSpacing(opts.spacing ?? -1);
  t.setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  const sq = opts.squeeze === true ? (isWideFace() ? WIDE_SQUEEZE : 1) : typeof opts.squeeze === 'number' ? opts.squeeze : 1;
  if (sq !== 1) t.setScale(sq, 1);
  if (opts.angle) t.setAngle(opts.angle);
  return t;
}

/** Title text preset: 120 px yellow, 8 px asphalt stroke, 6/6 hard shadow, auto squeeze. */
export function title(scene: Phaser.Scene, x: number, y: number, text: string, size: number = SIZE.title): Phaser.GameObjects.Text {
  return label(scene, x, y, text, size, { color: CSS.yellow, stroke: 8, shadow: 6, squeeze: true, spacing: -2 });
}

// ---------------------------------------------------------------------------
// Motion
// ---------------------------------------------------------------------------

/** Easing names from the card. UI never overshoots (no Back / Elastic / Bounce). */
export const EASE = {
  /** Default UI arrival. */
  out: 'Quart.easeOut',
  /** Harder, faster arrival (stamps, wipes). */
  hard: 'Expo.easeOut',
  /** Tap pop (house rule), not springy. */
  pop: 'Quad.easeOut',
  /** Leaving. */
  in: 'Quart.easeIn',
} as const;

/** Durations in ms from the card. */
export const DUR = {
  press: 60,
  pop: 120,
  stamp: 90,
  shake: 80,
  slide: 160,
  wipeOut: 120,
  countUp: 300,
} as const;

/** Motion preference. `reduced` defaults to the OS setting; a settings screen may override it. */
export const MOTION = {
  reduced: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches,
};

/** Anything with position, scale and alpha (Text, Image, Container, ...). */
export type Movable = Phaser.GameObjects.GameObject & {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  setScale(x?: number, y?: number): unknown;
  setPosition(x?: number, y?: number): unknown;
  setX(v?: number): unknown;
  setAlpha(v?: number): unknown;
};

/**
 * Stamp-in arrival: scale 1.25 -> 1.0 in 90 ms (Expo out) then a 3 px, 80 ms
 * horizontal shake. Respects `MOTION.reduced` (plain 90 ms fade instead).
 * Keeps the target's current scale as its rest scale.
 */
export function stamp(scene: Phaser.Scene, target: Movable, opts: { delay?: number; shake?: number } = {}): void {
  scene.tweens.killTweensOf(target);
  const sx = target.scaleX;
  const sy = target.scaleY;
  const bx = target.x;
  const delay = opts.delay ?? 0;
  if (MOTION.reduced) {
    target.setAlpha(0);
    scene.tweens.add({ targets: target, alpha: 1, duration: DUR.stamp, delay, ease: EASE.out });
    return;
  }
  target.setScale(sx * 1.25, sy * 1.25);
  target.setAlpha(0);
  scene.tweens.add({
    targets: target,
    scaleX: sx,
    scaleY: sy,
    alpha: 1,
    duration: DUR.stamp,
    delay,
    ease: EASE.hard,
    onComplete: () => {
      const amp = opts.shake ?? 3;
      if (amp <= 0) return;
      scene.tweens.add({
        targets: target,
        x: bx + amp,
        duration: DUR.shake / 4,
        yoyo: true,
        repeat: 1,
        ease: EASE.pop,
        onComplete: () => target.setX(bx),
      });
    },
  });
}

/**
 * Slanted wipe: the target slides in from off-screen along the 8-degree slant
 * (horizontal travel with a matching vertical drop), 160 ms Quart out.
 */
export function slideIn(
  scene: Phaser.Scene,
  target: Movable,
  from: 'left' | 'right' = 'right',
  opts: { delay?: number; distance?: number } = {},
): void {
  scene.tweens.killTweensOf(target);
  const bx = target.x;
  const by = target.y;
  if (MOTION.reduced) {
    target.setAlpha(0);
    scene.tweens.add({ targets: target, alpha: 1, duration: DUR.slide, delay: opts.delay ?? 0, ease: EASE.out });
    return;
  }
  const d = (opts.distance ?? scene.scale.width) * (from === 'left' ? -1 : 1);
  target.setPosition(bx + d, by - d * SKEW_K);
  scene.tweens.add({ targets: target, x: bx, y: by, duration: DUR.slide, delay: opts.delay ?? 0, ease: EASE.out });
}

/** Slanted wipe out (120 ms Quart in); optional destroy at the end. */
export function slideOut(
  scene: Phaser.Scene,
  target: Movable,
  to: 'left' | 'right' = 'left',
  opts: { destroy?: boolean; onDone?: () => void } = {},
): void {
  scene.tweens.killTweensOf(target);
  const d = scene.scale.width * (to === 'left' ? -1 : 1);
  scene.tweens.add({
    targets: target,
    x: target.x + d,
    y: target.y - d * SKEW_K,
    duration: DUR.wipeOut,
    ease: EASE.in,
    onComplete: () => {
      opts.onDone?.();
      if (opts.destroy) target.destroy();
    },
  });
}

/** House tap pop: scale x1.1 and back in 120 ms total (Quad), relative to rest scale. */
export function tapPop(scene: Phaser.Scene, target: Movable, restX = 1, restY = 1): void {
  if (MOTION.reduced) return;
  target.setScale(restX, restY);
  scene.tweens.add({
    targets: target,
    scaleX: restX * 1.1,
    scaleY: restY * 1.1,
    duration: DUR.pop / 2,
    yoyo: true,
    ease: EASE.pop,
    onComplete: () => target.setScale(restX, restY),
  });
}

// ---------------------------------------------------------------------------
// Geometry helpers
// ---------------------------------------------------------------------------

/** Main skew angle in degrees (buttons, slabs). */
export const SKEW = 8;
/** Panel skew angle in degrees. */
export const PANEL_SKEW = 4;
const SKEW_K = Math.tan((SKEW * Math.PI) / 180);

type Pt = { x: number; y: number };
const asV = (p: Pt[]): Phaser.Math.Vector2[] => p as unknown as Phaser.Math.Vector2[];

/** Half the horizontal shift of a skewed shape of height h. */
export function skewDx(h: number, deg: number = SKEW): number {
  return (Math.tan((deg * Math.PI) / 180) * h) / 2;
}

/**
 * Corner points of a parallelogram centred on (x, y): top edge shifted right,
 * bottom edge shifted left (a forward slash).
 */
export function paraPoints(x: number, y: number, w: number, h: number, deg: number = SKEW): Pt[] {
  const dx = skewDx(h, deg);
  return [
    { x: x - w / 2 + dx, y: y - h / 2 },
    { x: x + w / 2 + dx, y: y - h / 2 },
    { x: x + w / 2 - dx, y: y + h / 2 },
    { x: x - w / 2 - dx, y: y + h / 2 },
  ];
}

/** Options for {@link slab}. */
export interface SlabOpts {
  /** Skew in degrees (default 8). */
  skew?: number;
  /** Outline thickness (default 6). 0 = none. */
  outline?: number;
  /** Outline colour (default asphalt). */
  outlineColor?: number;
  /** Block shadow offset, right and down (default 8). 0 = none. */
  shadow?: number;
  /** Shadow colour (default asphalt). */
  shadowColor?: number;
  /** Fill alpha (default 1). */
  alpha?: number;
  /** Bottom edge band (e.g. yellowDeep on yellow buttons). */
  bottomEdge?: { color: number; height: number };
}

/**
 * A skewed parallelogram "sticker": solid offset block shadow, thick outline
 * (drawn as a larger shape behind the face so corners stay crisp), flat fill.
 * (x, y) is the centre; w, h the face size. Corners are sharp (card: 0-4 px).
 */
export function slab(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, fill: number, opts: SlabOpts = {}): void {
  const deg = opts.skew ?? SKEW;
  const o = opts.outline ?? 6;
  const s = opts.shadow ?? 8;
  if (s > 0) {
    g.fillStyle(opts.shadowColor ?? PAL.asphalt, 1);
    g.fillPoints(asV(paraPoints(x + s, y + s, w + o * 2, h + o * 2, deg)), true);
  }
  if (o > 0) {
    g.fillStyle(opts.outlineColor ?? PAL.asphalt, 1);
    g.fillPoints(asV(paraPoints(x, y, w + o * 2, h + o * 2, deg)), true);
  }
  g.fillStyle(fill, opts.alpha ?? 1);
  g.fillPoints(asV(paraPoints(x, y, w, h, deg)), true);
  if (opts.bottomEdge) {
    const k = Math.tan((deg * Math.PI) / 180);
    const eh = opts.bottomEdge.height;
    const cy = y + h / 2 - eh / 2;
    // same slant line as the parent face: shift by distance from parent centre
    const shift = -(cy - y) * k;
    g.fillStyle(opts.bottomEdge.color, 1);
    g.fillPoints(asV(paraPoints(x + shift, cy, w, eh, deg)), true);
  }
}

/** A strip of tape (concrete mid), centred at (x, y), rotated `angle` degrees (default 45). */
export function tape(g: Phaser.GameObjects.Graphics, x: number, y: number, w = 96, h = 30, angle = 45, color: number = PAL.concreteMid): void {
  const a = (angle * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const pts = [
    [-w / 2, -h / 2],
    [w / 2, -h / 2],
    [w / 2, h / 2],
    [-w / 2, h / 2],
  ].map(([px, py]) => ({ x: x + px * c - py * s, y: y + px * s + py * c }));
  g.fillStyle(color, 0.92);
  g.fillPoints(asV(pts), true);
  // torn ends: small notches in asphalt-free lighter stencil lines
  g.lineStyle(2, PAL.stencil, 0.6);
  g.lineBetween(pts[0].x, pts[0].y, pts[3].x, pts[3].y);
  g.lineBetween(pts[1].x, pts[1].y, pts[2].x, pts[2].y);
}

/** Small deterministic hash -> [0, 1). */
function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Spray drips hanging off an edge: `count` (3-5) thin rects with round ends,
 * spread along [x, x + w] from baseline y. Deterministic per `seed`.
 */
export function drips(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  color: number,
  opts: { count?: number; maxLen?: number; width?: number; seed?: number } = {},
): void {
  const n = Phaser.Math.Clamp(opts.count ?? 4, 3, 5);
  const maxLen = opts.maxLen ?? 34;
  const dw = opts.width ?? 6;
  const seed = opts.seed ?? 1;
  g.fillStyle(color, 1);
  for (let i = 0; i < n; i++) {
    const fx = (i + 0.25 + hash01(seed * 13 + i) * 0.5) / n;
    const dx = x + fx * w;
    const len = maxLen * (0.35 + hash01(seed * 7 + i * 3) * 0.65);
    g.fillRect(dx - dw / 2, y, dw, len);
    g.fillCircle(dx, y + len, dw * 0.65);
  }
}

/**
 * Halftone dot field over the rect (x, y, w, h) (top-left origin). Dots shrink
 * across the field in `fade` direction.
 */
export function halftone(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: { spacing?: number; radius?: number; color?: number; alpha?: number; fade?: 'right' | 'left' | 'down' | 'up' | 'none' } = {},
): void {
  const sp = opts.spacing ?? 16;
  const r = opts.radius ?? 4;
  const fade = opts.fade ?? 'right';
  g.fillStyle(opts.color ?? PAL.stencil, opts.alpha ?? 1);
  let row = 0;
  for (let py = y + sp / 2; py < y + h; py += sp * 0.866, row++) {
    const off = row % 2 ? sp / 2 : 0;
    for (let px = x + sp / 2 + off; px < x + w; px += sp) {
      let t = 1;
      if (fade === 'right') t = 1 - (px - x) / w;
      else if (fade === 'left') t = (px - x) / w;
      else if (fade === 'down') t = 1 - (py - y) / h;
      else if (fade === 'up') t = (py - y) / h;
      const rr = r * (0.25 + 0.75 * t);
      if (rr > 0.6) g.fillCircle(px, py, rr);
    }
  }
}

/** Clip a polygon to minX <= x <= maxX (Sutherland-Hodgman, two half-planes). */
function clipX(poly: Pt[], minX: number, maxX: number): Pt[] {
  const clip = (pts: Pt[], inside: (p: Pt) => boolean, edgeX: number): Pt[] => {
    const out: Pt[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const ia = inside(a);
      const ib = inside(b);
      if (ia) out.push(a);
      if (ia !== ib) {
        const t = (edgeX - a.x) / (b.x - a.x);
        out.push({ x: edgeX, y: a.y + (b.y - a.y) * t });
      }
    }
    return out;
  };
  const p1 = clip(poly, (p) => p.x >= minX, minX);
  return p1.length ? clip(p1, (p) => p.x <= maxX, maxX) : p1;
}

/** Options for {@link hazard}. */
export interface HazardOpts {
  /** Stripe colour (default yellow). */
  a?: number;
  /** Gap colour (default asphalt). */
  b?: number;
  /** Stripe width in px measured horizontally (default 22; gap equal). */
  stripe?: number;
  /** Scroll offset in px (animate this to scroll). */
  offset?: number;
  /** Skew of the containing shape in degrees (default 8; 0 = plain rect). */
  skew?: number;
  /** Fraction 0..1 of the width to fill from the left (default 1). */
  fill?: number;
}

/**
 * Diagonal hazard stripes clipped exactly to a (skewed) bar centred on (x, y)
 * of size w x h. Stripes lean 45 degrees; `offset` scrolls them.
 */
export function hazard(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, opts: HazardOpts = {}): void {
  const sw = opts.stripe ?? 22;
  const period = sw * 2;
  const fillW = w * Phaser.Math.Clamp(opts.fill ?? 1, 0, 1);
  if (fillW <= 0) return;
  const k = Math.tan(((opts.skew ?? SKEW) * Math.PI) / 180);
  const left = x - w / 2;
  const top = y - h / 2;
  // unskewed local frame: u in [0, fillW], v in [0, h]; then skew: X = left + u + (h/2 - v) * k
  const toWorld = (p: Pt): Pt => ({ x: left + p.x + (h / 2 - p.y) * k, y: top + p.y });
  g.fillStyle(opts.b ?? PAL.asphalt, 1);
  g.fillPoints(asV([{ x: 0, y: 0 }, { x: fillW, y: 0 }, { x: fillW, y: h }, { x: 0, y: h }].map(toWorld)), true);
  g.fillStyle(opts.a ?? PAL.yellow, 1);
  const off = (((opts.offset ?? 0) % period) + period) % period;
  for (let s = -h - period + off; s < fillW + period; s += period) {
    // 45-degree stripe: at v = 0 spans [s + h, s + h + sw], at v = h spans [s, s + sw]
    const poly = clipX(
      [
        { x: s + h, y: 0 },
        { x: s + h + sw, y: 0 },
        { x: s + sw, y: h },
        { x: s, y: h },
      ],
      0,
      fillW,
    );
    if (poly.length >= 3) g.fillPoints(asV(poly.map(toWorld)), true);
  }
}

// ---------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------

/** Card touch-target sizes (720-wide canvas). */
export const BUTTON = {
  main: { w: 440, h: 112 },
  secondary: { w: 300, h: 96 },
  icon: { w: 96, h: 96 },
} as const;

/** Icon glyph names for {@link iconButton}. */
export type IconName = 'pause' | 'play' | 'home' | 'retry' | 'sound' | 'music' | 'vibrate' | 'settings' | 'close';

type ButtonKind = 'main' | 'secondary' | 'icon';

/**
 * A stamped button. Face slides onto its block shadow on press (6/6 px, 60 ms,
 * Quart out) and back on release; `onTap` fires on pointerup inside, followed
 * by the house tap pop. Hit area covers the whole skewed face and is at least
 * the card's size for its kind.
 */
export class StyleButton extends Phaser.GameObjects.Container {
  /** Static block shadow. */
  readonly shadowG: Phaser.GameObjects.Graphics;
  /** Face layer (graphics + label/glyph) that moves when pressed. */
  readonly face: Phaser.GameObjects.Container;
  /** Face graphics, redrawn per state. */
  readonly faceG: Phaser.GameObjects.Graphics;
  /** Text label (main/secondary) or undefined. */
  readonly text?: Phaser.GameObjects.Text;
  /** Glyph graphics (icon buttons) or undefined. */
  readonly glyph?: Phaser.GameObjects.Graphics;
  /** Icon name for icon buttons. */
  readonly icon?: IconName;

  private _enabled = true;
  private _toggled = true;
  private pressed = false;
  private readonly kind: ButtonKind;
  private readonly bw: number;
  private readonly bh: number;
  private readonly onTap: () => void;

  constructor(
    scene: Phaser.Scene, x: number, y: number, kind: ButtonKind, onTap: () => void, text?: string, icon?: IconName,
    size?: { readonly w: number; readonly h: number },
  ) {
    super(scene, x, y);
    this.kind = kind;
    this.bw = size?.w ?? BUTTON[kind].w;
    this.bh = size?.h ?? BUTTON[kind].h;
    this.onTap = onTap;
    this.icon = icon;

    this.shadowG = scene.add.graphics();
    this.faceG = scene.add.graphics();
    this.face = scene.add.container(0, 0, [this.faceG]);
    this.add([this.shadowG, this.face]);

    if (text !== undefined) {
      this.text = label(scene, 0, -2, text, kind === 'main' ? SIZE.button : SIZE.button - 6, {
        on: kind === 'main' ? 'yellow' : 'dark',
        squeeze: true,
        spacing: 0,
      });
      this.face.add(this.text);
    }
    if (icon) {
      this.glyph = scene.add.graphics();
      this.face.add(this.glyph);
    }

    const skewPad = kind === 'icon' ? 0 : skewDx(this.bh) * 2;
    this.setSize(this.bw + skewPad + 12, this.bh + 12);
    this.setInteractive({ useHandCursor: true });
    this.on('pointerdown', this.handleDown, this);
    this.on('pointerup', this.handleUp, this);
    this.on('pointerout', this.handleOut, this);

    this.redraw();
    scene.add.existing(this);
  }

  /** Whether the button accepts taps. Disabled buttons draw in concrete mid. */
  get enabled(): boolean {
    return this._enabled;
  }
  set enabled(v: boolean) {
    this.setEnabled(v);
  }

  /** Enable/disable taps (chainable). */
  setEnabled(v: boolean): this {
    if (this._enabled === v) return this;
    this._enabled = v;
    if (!v) this.release();
    if (this.input) this.input.cursor = v ? 'pointer' : 'default';
    this.redraw();
    return this;
  }

  /** On/off state for sound/music/vibrate icons (true = on). Other buttons ignore it visually. */
  get toggled(): boolean {
    return this._toggled;
  }
  set toggled(v: boolean) {
    this.setToggled(v);
  }

  /** Set the on/off state (chainable). Does not fire `onTap`. */
  setToggled(v: boolean): this {
    this._toggled = v;
    this.redraw();
    return this;
  }

  /** Change the label text (main/secondary). */
  setLabel(t: string): this {
    this.text?.setText(t.toUpperCase());
    return this;
  }

  private handleDown(): void {
    if (!this._enabled) return;
    this.pressed = true;
    this.redraw();
    this.scene.tweens.killTweensOf(this.face);
    const d = this.kind === 'main' || this.kind === 'secondary' ? 6 : 5;
    this.scene.tweens.add({ targets: this.face, x: d, y: d, duration: DUR.press, ease: EASE.out });
  }

  private handleUp(): void {
    if (!this.pressed || !this._enabled) return;
    this.release();
    tapPop(this.scene, this);
    this.onTap();
  }

  private handleOut(): void {
    this.release();
  }

  private release(): void {
    if (!this.pressed) return;
    this.pressed = false;
    this.redraw();
    if (!this.scene) return;
    this.scene.tweens.killTweensOf(this.face);
    this.scene.tweens.add({ targets: this.face, x: 0, y: 0, duration: DUR.press, ease: EASE.out });
  }

  private redraw(): void {
    const g = this.faceG;
    const sg = this.shadowG;
    g.clear();
    sg.clear();
    const w = this.bw;
    const h = this.bh;
    const on = this._enabled;
    if (this.kind === 'main') {
      sg.fillStyle(PAL.asphalt, 1);
      sg.fillPoints(asV(paraPoints(8, 8, w + 12, h + 12)), true);
      const face = !on ? PAL.concreteMid : this.pressed ? PAL.yellowDeep : PAL.yellow;
      slab(g, 0, 0, w, h, face, { shadow: 0, outline: 6, bottomEdge: on && !this.pressed ? { color: PAL.yellowDeep, height: 10 } : undefined });
      this.text?.setColor(CSS.asphalt);
    } else if (this.kind === 'secondary') {
      sg.fillStyle(PAL.asphalt, 1);
      sg.fillPoints(asV(paraPoints(8, 8, w + 8, h + 8)), true);
      slab(g, 0, 0, w, h, this.pressed ? PAL.stencil : PAL.concrete, { shadow: 0, outline: 4, outlineColor: on ? PAL.chalk : PAL.concreteMid });
      this.text?.setColor(on ? CSS.chalk : CSS.concreteMid);
    } else {
      sg.fillStyle(PAL.asphalt, 1);
      sg.fillRect(-w / 2 + 6, -h / 2 + 6, w, h);
      g.fillStyle(on ? PAL.yellow : PAL.concreteMid, 1);
      g.fillRect(-w / 2, -h / 2, w, h);
      g.fillStyle(this.pressed ? PAL.concrete : PAL.asphalt, 1);
      g.fillRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);
      if (this.glyph && this.icon) {
        const togglable = this.icon === 'sound' || this.icon === 'music' || this.icon === 'vibrate';
        const off = togglable && !this._toggled;
        drawIcon(this.glyph, this.icon, on && !off ? PAL.chalk : PAL.concreteMid, off);
      }
    }
  }
}

/**
 * Draw an icon glyph centred on (0, 0) in a ~48 px box, from thick lines.
 * `off` adds a rim-red slash (and, for sound, swaps the waves for an X).
 */
export function drawIcon(g: Phaser.GameObjects.Graphics, icon: IconName, color: number = PAL.chalk, off = false): void {
  g.clear();
  g.fillStyle(color, 1);
  g.lineStyle(6, color, 1);
  switch (icon) {
    case 'pause':
      g.fillRect(-16, -20, 11, 40);
      g.fillRect(5, -20, 11, 40);
      break;
    case 'play':
      g.fillTriangle(-13, -22, -13, 22, 21, 0);
      break;
    case 'home':
      g.strokePoints(asV([{ x: -24, y: 0 }, { x: 0, y: -22 }, { x: 24, y: 0 }]), false);
      g.fillRect(-16, -2, 32, 24);
      g.fillStyle(PAL.asphalt, 1);
      g.fillRect(-5, 8, 10, 14);
      break;
    case 'retry': {
      g.beginPath();
      g.arc(0, 2, 17, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(230), false);
      g.strokePath();
      // arrowhead at the arc's start (top right)
      const ax = Math.cos(Phaser.Math.DegToRad(-60)) * 17;
      const ay = 2 + Math.sin(Phaser.Math.DegToRad(-60)) * 17;
      g.fillTriangle(ax - 12, ay - 6, ax + 8, ay - 10, ax + 2, ay + 10);
      break;
    }
    case 'sound':
      g.fillRect(-22, -8, 10, 16);
      g.fillTriangle(-14, -8, 0, -20, 0, 20);
      g.fillTriangle(-14, -8, -14, 8, 0, 20);
      if (off) {
        g.lineStyle(5, PAL.rimRed, 1);
        g.lineBetween(7, -9, 23, 9);
        g.lineBetween(23, -9, 7, 9);
      } else {
        g.beginPath();
        g.arc(2, 0, 10, -0.9, 0.9, false);
        g.strokePath();
        g.beginPath();
        g.arc(2, 0, 20, -0.9, 0.9, false);
        g.strokePath();
      }
      break;
    case 'music':
      g.fillRect(-12, -18, 5, 30);
      g.fillRect(12, -22, 5, 30);
      g.fillPoints(asV([{ x: -12, y: -18 }, { x: 17, y: -24 }, { x: 17, y: -16 }, { x: -12, y: -10 }]), true);
      g.fillEllipse(-15, 14, 16, 12);
      g.fillEllipse(9, 9, 16, 12);
      break;
    case 'vibrate':
      g.lineStyle(5, color, 1);
      g.strokeRect(-10, -20, 20, 40);
      g.fillRect(-3, 12, 6, 4);
      g.strokePoints(asV([{ x: -18, y: -10 }, { x: -23, y: -4 }, { x: -18, y: 2 }, { x: -23, y: 8 }]), false);
      g.strokePoints(asV([{ x: 18, y: -10 }, { x: 23, y: -4 }, { x: 18, y: 2 }, { x: 23, y: 8 }]), false);
      break;
    case 'settings': {
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const tw = 6;
        const pts = [
          { x: c * 14 - s * tw, y: s * 14 + c * tw },
          { x: c * 24 - s * tw, y: s * 24 + c * tw },
          { x: c * 24 + s * tw, y: s * 24 - c * tw },
          { x: c * 14 + s * tw, y: s * 14 - c * tw },
        ];
        g.fillPoints(asV(pts), true);
      }
      g.fillCircle(0, 0, 17);
      g.fillStyle(PAL.asphalt, 1);
      g.fillCircle(0, 0, 7);
      break;
    }
    case 'close':
      g.lineStyle(8, color, 1);
      g.lineBetween(-16, -16, 16, 16);
      g.lineBetween(16, -16, -16, 16);
      break;
  }
  if (off && icon !== 'sound') {
    g.lineStyle(6, PAL.asphalt, 1);
    g.lineBetween(-24, 24, 24, -24);
    g.lineStyle(4, PAL.rimRed, 1);
    g.lineBetween(-24, 24, 24, -24);
  }
}

/** Main action button: yellow 440 x 112 parallelogram, asphalt outline/label, 8 px block shadow. */
export function mainButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void): StyleButton {
  return new StyleButton(scene, x, y, 'main', onTap, text);
}

/** Secondary button: night-concrete 300 x 96 parallelogram (or `size`, e.g. BUTTON.main beside a main button
 *  in the pause overlay), 4 px chalk outline, chalk label. */
export function secondaryButton(
  scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void,
  size?: { readonly w: number; readonly h: number },
): StyleButton {
  return new StyleButton(scene, x, y, 'secondary', onTap, text, undefined, size);
}

/**
 * Icon button: 96 px asphalt square, 4 px yellow outline, chalk glyph. For
 * 'sound' | 'music' | 'vibrate', use `setToggled(false)` to show the off state;
 * the caller flips it in `onTap` (the button holds no setting itself).
 */
export function iconButton(scene: Phaser.Scene, x: number, y: number, icon: IconName, onTap: () => void): StyleButton {
  return new StyleButton(scene, x, y, 'icon', onTap, undefined, icon);
}

// ---------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------

/** Options for {@link panel}. */
export interface PanelOpts {
  /** Card fill (default asphalt). */
  fill?: number;
  /** Skew in degrees (default 4). */
  skew?: number;
  /** Top rule colour (default yellow); null = none. */
  rule?: number | null;
  /** Top rule thickness (default 6). */
  ruleHeight?: number;
  /** Outline colour (default concrete mid so an asphalt card reads on asphalt). */
  outlineColor?: number;
  /** Outline thickness (default 6). */
  outline?: number;
  /** Block shadow offset (default 8). */
  shadow?: number;
  /** Tape strips at the top corners (default true). */
  tape?: boolean;
  /** Spray drips off the bottom edge in this colour (default none). */
  drips?: number;
  /** Halftone field in the lower-right corner (default false). */
  halftone?: boolean;
}

/**
 * A taped poster card centred on (x, y): asphalt card skewed 4 degrees,
 * 6 px yellow top rule, two concrete tape strips at the top corners, block
 * shadow. Returns a Container; add content to it at local coordinates.
 */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.Container {
  const deg = opts.skew ?? PANEL_SKEW;
  const g = scene.add.graphics();
  slab(g, 0, 0, w, h, opts.fill ?? PAL.asphalt, {
    skew: deg,
    outline: opts.outline ?? 6,
    outlineColor: opts.outlineColor ?? PAL.concreteMid,
    shadow: opts.shadow ?? 8,
    shadowColor: PAL.asphalt,
  });
  if (opts.halftone) {
    halftone(g, w * 0.1, h * 0.1, w * 0.35, h * 0.35, { fade: 'left', alpha: 0.9 });
  }
  const rule = opts.rule === undefined ? PAL.yellow : opts.rule;
  if (rule !== null) {
    const rh = opts.ruleHeight ?? 6;
    const k = Math.tan((deg * Math.PI) / 180);
    const cy = -h / 2 + rh / 2;
    g.fillStyle(rule, 1);
    g.fillPoints(asV(paraPoints(-cy * k, cy, w, rh, deg)), true);
  }
  if (opts.drips !== undefined) {
    const dx = skewDx(h, deg);
    drips(g, -w / 2 - dx + 24, h / 2, w * 0.6, opts.drips, { seed: Math.round(w + h) });
  }
  if (opts.tape ?? true) {
    const dx = skewDx(h, deg);
    tape(g, -w / 2 + dx + 14, -h / 2 + 4, 96, 30, -45);
    tape(g, w / 2 + dx - 14, -h / 2 + 4, 96, 30, 45);
  }
  const c = scene.add.container(x, y, [g]);
  c.setSize(w, h);
  return c;
}

/**
 * Pause-style slash band: a yellow skewed band across the screen width at y,
 * with asphalt text. Returns a Container centred on (x, y).
 */
export function slashBand(scene: Phaser.Scene, x: number, y: number, w: number, h: number, text: string): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  slab(g, 0, 0, w, h, PAL.yellow, { outline: 6, shadow: 8, bottomEdge: { color: PAL.yellowDeep, height: 10 } });
  const t = label(scene, 0, -4, text, SIZE.heading + 24, { on: 'yellow', squeeze: true, spacing: -1 });
  return scene.add.container(x, y, [g, t]);
}

// ---------------------------------------------------------------------------
// Reward marks
// ---------------------------------------------------------------------------

/**
 * Spray-tag "NEW BEST" stamp: acid-green skewed slab with asphalt text, green
 * drips, rotated -6 degrees, stamped in. Returns the Container.
 */
export function newBestTag(scene: Phaser.Scene, x: number, y: number, text = 'NEW BEST'): Phaser.GameObjects.Container {
  const t = label(scene, 0, -2, text, SIZE.heading - 8, { color: CSS.asphalt, squeeze: true, spacing: 0 });
  const w = Math.max(220, t.displayWidth + 48);
  const h = 72;
  const g = scene.add.graphics();
  drips(g, -w / 2 + 10, h / 2 - 4, w - 30, PAL.green, { count: 4, maxLen: 30, width: 6, seed: 3 });
  slab(g, 0, 0, w, h, PAL.green, { outline: 5, shadow: 6 });
  const c = scene.add.container(x, y, [g, t]);
  c.setAngle(-6);
  stamp(scene, c);
  return c;
}

/** Options for {@link callout}. */
export interface CalloutOpts {
  /** Font size (default heading + 16). */
  size?: number;
  /** Hold time before leaving, ms (default 450). */
  hold?: number;
  /** Rise distance while leaving, px (default 50). */
  rise?: number;
  /** Keep on screen (no fade/destroy). */
  persist?: boolean;
  /** Stamp shake amplitude (default 3; swish uses 6). */
  shake?: number;
}

/**
 * Stamped callout text ("SWISH!", "ON FIRE", "+3"): fill colour, 8 px asphalt
 * stroke, hard 6/6 shadow, rotated -6 degrees. Stamps in, holds, rises and
 * fades, then destroys itself (unless `persist`).
 */
export function callout(
  scene: Phaser.Scene,
  x: number,
  y: number,
  text: string,
  colour: number = PAL.yellow,
  opts: CalloutOpts = {},
): Phaser.GameObjects.Text {
  const css = '#' + colour.toString(16).padStart(6, '0');
  const t = label(scene, x, y, text, opts.size ?? SIZE.heading + 16, {
    color: css,
    stroke: 8,
    shadow: 6,
    squeeze: true,
    angle: -6,
  });
  stamp(scene, t, { shake: opts.shake });
  if (!opts.persist) {
    scene.tweens.add({
      targets: t,
      y: y - (opts.rise ?? 50),
      alpha: 0,
      delay: DUR.stamp + DUR.shake + (opts.hold ?? 450),
      duration: 180,
      ease: EASE.in,
      onComplete: () => t.destroy(),
    });
  }
  return t;
}

// ---------------------------------------------------------------------------
// HUD pieces (purely visual)
// ---------------------------------------------------------------------------

/** Combo meter view returned by {@link comboMeter}. */
export interface ComboMeter {
  /** Root container (position/depth/visibility). */
  readonly root: Phaser.GameObjects.Container;
  /**
   * Show the meter state.
   * @param c fill fraction 0..1 (progress the game computed)
   * @param mult multiplier to print ("x2"); 1 or less shows no multiplier tag
   * @param maxed true at the top heat step (rim red)
   * Heat: yellow while mult <= 1, rubber orange when mult > 1, rim red when maxed.
   */
  set(c: number, mult: number, maxed: boolean): void;
  /** Remove the meter and its update listener. */
  destroy(): void;
}

/**
 * Slanted combo bar centred on (x, y): asphalt slab, track in night concrete,
 * fill of scrolling diagonal hazard stripes in the current heat colour, and an
 * "xN" tag at the right end. Stripes scroll in the scene's update (skipped when
 * `MOTION.reduced`).
 */
export function comboMeter(scene: Phaser.Scene, x: number, y: number, w: number, h: number): ComboMeter {
  const frame = scene.add.graphics();
  slab(frame, 0, 0, w + 8, h + 8, PAL.concrete, { outline: 6, shadow: 6 });
  const bar = scene.add.graphics();
  const tag = label(scene, w / 2 + 40, 0, '', SIZE.heading - 12, { color: CSS.yellow, stroke: 6, shadow: 4, angle: -6 });
  const root = scene.add.container(x, y, [frame, bar, tag]);

  let fill = 0;
  let heat: number = PAL.yellow;
  let lastMult = 1;
  let offset = 0;

  const draw = (): void => {
    bar.clear();
    if (fill > 0) hazard(bar, 0, 0, w, h, { a: heat, b: PAL.asphalt, stripe: Math.max(10, Math.round(h * 0.55)), offset, fill });
  };
  const onUpdate = (_t: number, dt: number): void => {
    if (fill <= 0 || MOTION.reduced) return;
    offset += dt * (heat === PAL.rimRed ? 0.12 : heat === PAL.orange ? 0.08 : 0.05);
    draw();
  };
  scene.events.on(Phaser.Scenes.Events.UPDATE, onUpdate);
  const cleanup = (): void => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, onUpdate);
  };
  root.once(Phaser.GameObjects.Events.DESTROY, cleanup);

  const meter: ComboMeter = {
    root,
    set(c, mult, maxed) {
      fill = Phaser.Math.Clamp(c, 0, 1);
      heat = maxed ? PAL.rimRed : mult > 1 ? PAL.orange : PAL.yellow;
      const m = Math.round(mult * 10) / 10;
      if (m > 1) {
        const css = '#' + heat.toString(16).padStart(6, '0');
        tag.setText('X' + m).setColor(css).setVisible(true);
        if (m !== lastMult) stamp(scene, tag);
      } else {
        tag.setVisible(false);
      }
      lastMult = m;
      draw();
    },
    destroy() {
      root.destroy();
    },
  };
  meter.set(0, 1, false);
  return meter;
}

/** Scoreboard view returned by {@link scoreboard}. */
export interface Scoreboard {
  /** Root container. */
  readonly root: Phaser.GameObjects.Container;
  /** The digits text. */
  readonly digits: Phaser.GameObjects.Text;
  /** Show a number (pops when it changes, box widens to fit). */
  set(n: number): void;
  /** Remove it. */
  destroy(): void;
}

/**
 * Big yellow scoreboard digits (140 px) in a black box with a concrete frame
 * and block shadow, centred on (x, y). Purely visual: `set(n)` only shows n.
 */
export function scoreboard(scene: Phaser.Scene, x: number, y: number, opts: { size?: number; minWidth?: number } = {}): Scoreboard {
  const size = opts.size ?? SIZE.score;
  const minW = opts.minWidth ?? 220;
  const box = scene.add.graphics();
  const digits = label(scene, 0, 0, '0', size, { color: CSS.yellow, spacing: 2, squeeze: true });
  const restX = digits.scaleX;
  const root = scene.add.container(x, y, [box, digits]);
  let shown = Number.NaN;
  let boxW = 0;
  const h = size * 1.0;

  const fit = (): void => {
    const need = Math.max(minW, Math.ceil(digits.displayWidth + 56));
    if (need === boxW) return;
    boxW = need;
    box.clear();
    slab(box, 0, 0, boxW, h, PAL.asphalt, { skew: 0, outline: 6, outlineColor: PAL.concreteMid, shadow: 8 });
    box.fillStyle(PAL.yellow, 1);
    box.fillRect(-boxW / 2, -h / 2, boxW, 6);
    // scoreboard brackets
    box.lineStyle(4, PAL.stencil, 1);
    box.lineBetween(-boxW / 2 + 12, -h / 2 + 18, -boxW / 2 + 12, h / 2 - 12);
    box.lineBetween(boxW / 2 - 12, -h / 2 + 18, boxW / 2 - 12, h / 2 - 12);
  };

  const sb: Scoreboard = {
    root,
    digits,
    set(n) {
      const v = Math.max(0, Math.floor(n));
      if (v === shown) return;
      const first = Number.isNaN(shown);
      shown = v;
      digits.setText(String(v));
      fit();
      if (!first) tapPop(scene, digits, restX, 1);
    },
    destroy() {
      root.destroy();
    },
  };
  sb.set(0);
  return sb;
}
