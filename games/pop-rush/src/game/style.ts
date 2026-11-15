// Pop Rush style module (style card: Riso Party Print). The ONLY place screens get colours, fonts,
// buttons, panels, confetti and sounds. Flat spot inks on paper, every object printed twice with a
// misprint copy offset +6 right / +4 down. No gradients (Phaser 4 fillGradientStyle is unreliable,
// and the card forbids them anyway), no strokes on text other than the misprint copy.
import * as Phaser from 'phaser';
import { Store, vibrate } from '../kit';

// ---------------------------------------------------------------------------------------------
// Palette
// ---------------------------------------------------------------------------------------------

/** Spot-ink palette from the style card, as Phaser hex numbers. `*Deep` shades marked derived are not on the card. */
export const INK = {
  paper: 0xfbf4e4,
  sky: 0xbfe3e0,
  teal: 0x00897b,
  tealDeep: 0x005f56,
  grape: 0x5b3f8f,
  /** Derived (not on the card): misprint copy of grape objects. */
  grapeDeep: 0x3b2760,
  tangerine: 0xff7a33,
  mint: 0x86d6b9,
  brick: 0xd9412f,
  gold: 0xf5b700,
  goldDeep: 0xb98500,
  ink: 0x2a2140,
  success: 0x2f9e5b,
} as const;

/** Name of one palette entry. */
export type InkName = keyof typeof INK;

/** Convert a hex number to a CSS colour string ('#rrggbb'). */
export function css(color: number): string {
  return '#' + color.toString(16).padStart(6, '0');
}

/** The same palette as CSS strings, for Text styles. */
export const INK_CSS: { readonly [K in InkName]: string } = Object.fromEntries(
  Object.entries(INK).map(([k, v]) => [k, css(v)]),
) as { [K in InkName]: string };

/** The five ordinary balloon ring colours, in the card's order: teal, grape, tangerine, mint, brick red. */
export const RING_COLORS: readonly number[] = [INK.teal, INK.grape, INK.tangerine, INK.mint, INK.brick];

/** Misprint (darker) copy of each ring colour, same order as RING_COLORS. Teal/grape from the card, the rest derived. */
export const RING_DEEP: readonly number[] = [INK.tealDeep, INK.grapeDeep, 0xb84f17, 0x4f9c80, 0x962a1e];

/** Gold ink for the golden balloon, halo, "+5", stars and the New best stamp. */
export const GOLD = { main: INK.gold, deep: INK.goldDeep, css: INK_CSS.gold, deepCss: INK_CSS.goldDeep } as const;

/** The misprint offset in px (+6 right, +4 down). */
export const MISPRINT = { x: 6, y: 4 } as const;

/** Card sizes in px: title 112, score 96, heading 52, button 40, body 28. */
export const TEXT_SIZE = { title: 112, score: 96, heading: 52, button: 40, body: 28 } as const;

// ---------------------------------------------------------------------------------------------
// Type
// ---------------------------------------------------------------------------------------------

/** Heavy serif display stack (offline only; Android WebView resolves `serif` to Noto Serif Bold). Weight 900. */
export const FONT_DISPLAY = '"Rockwell Extra Bold", Rockwell, Georgia, "Noto Serif", "Droid Serif", serif';
/** Body / numbers stack (offline only). Weight 700. */
export const FONT_NUM = '"Trebuchet MS", "Segoe UI", Roboto, system-ui, sans-serif';

/** Options for `label`. */
export interface LabelOpts {
  /** Font size in px (see TEXT_SIZE). */
  size: number;
  /** CSS colour; default ink. */
  color?: string;
  /** 'display' (serif, default) or 'num' (sans, numbers/body). */
  font?: 'display' | 'num';
  /** Origin, default 0.5. A number sets both axes. */
  origin?: number | { x: number; y: number };
  /** Print an offset copy behind (title, score). */
  misprint?: boolean;
  /** Colour of the misprint copy; default teal deep. */
  misprintColor?: string;
  /** Misprint offset; default 5/4 (the card's text offset). */
  misprintOffset?: { x: number; y: number };
}

function textStyle(size: number, color: string, font: 'display' | 'num'): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: font === 'display' ? FONT_DISPLAY : FONT_NUM,
    fontSize: `${size}px`,
    fontStyle: font === 'display' ? '900' : 'bold',
    color,
    padding: { x: 4, y: 4 },
  };
}

function makeText(scene: Phaser.Scene, x: number, y: number, text: string, o: LabelOpts): Phaser.GameObjects.Text {
  const font = o.font ?? 'display';
  const t = scene.add.text(x, y, text, textStyle(o.size, o.color ?? INK_CSS.ink, font));
  const ox = typeof o.origin === 'number' ? o.origin : o.origin?.x ?? 0.5;
  const oy = typeof o.origin === 'number' ? o.origin : o.origin?.y ?? 0.5;
  t.setOrigin(ox, oy);
  if (font === 'display') t.setLetterSpacing(1);
  return t;
}

/** A text with its misprint copy behind. Use `setText` / `setColors` instead of touching children. */
export class MisprintText extends Phaser.GameObjects.Container {
  /** The crisp front text. */
  readonly main: Phaser.GameObjects.Text;
  /** The offset copy behind. */
  readonly copy: Phaser.GameObjects.Text;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, o: LabelOpts) {
    super(scene, x, y);
    const off = o.misprintOffset ?? { x: 5, y: 4 };
    this.copy = makeText(scene, off.x, off.y, text, { ...o, color: o.misprintColor ?? INK_CSS.tealDeep });
    this.main = makeText(scene, 0, 0, text, o);
    this.add([this.copy, this.main]);
    scene.add.existing(this);
  }

  /** Change both copies' text. */
  setText(text: string): this {
    this.main.setText(text);
    this.copy.setText(text);
    return this;
  }

  /** Change front and (optionally) misprint colours (CSS strings). */
  setColors(main: string, copy?: string): this {
    this.main.setColor(main);
    if (copy) this.copy.setColor(copy);
    return this;
  }

  /** Nudge the misprint offset (the title's +-1 px breathing). */
  setOffset(x: number, y: number): this {
    this.copy.setPosition(x, y);
    return this;
  }
}

/**
 * A text in the card's type. With `misprint: true` returns a MisprintText container (offset copy behind),
 * otherwise a plain Text. Sentence case is the caller's job (pass localised strings).
 */
export function label(scene: Phaser.Scene, x: number, y: number, text: string, opts: LabelOpts & { misprint: true }): MisprintText;
export function label(scene: Phaser.Scene, x: number, y: number, text: string, opts: LabelOpts & { misprint?: false }): Phaser.GameObjects.Text;
export function label(scene: Phaser.Scene, x: number, y: number, text: string, opts: LabelOpts): MisprintText | Phaser.GameObjects.Text;
export function label(scene: Phaser.Scene, x: number, y: number, text: string, opts: LabelOpts): MisprintText | Phaser.GameObjects.Text {
  return opts.misprint ? new MisprintText(scene, x, y, text, opts) : makeText(scene, x, y, text, opts);
}

// ---------------------------------------------------------------------------------------------
// Drawing helpers
// ---------------------------------------------------------------------------------------------

/** Which pass of a misprint draw is running. */
export type PrintLayer = 'misprint' | 'main';

/**
 * The card's "draw twice" rule: calls `drawFn` first for the misprint copy at (+offset), then for the
 * main shape at (0, 0). `drawFn` picks its colours from `layer` and adds dx/dy to its coordinates.
 */
export function drawMisprint(
  g: Phaser.GameObjects.Graphics,
  drawFn: (g: Phaser.GameObjects.Graphics, dx: number, dy: number, layer: PrintLayer) => void,
  offset: { x: number; y: number } = MISPRINT,
): void {
  drawFn(g, offset.x, offset.y, 'misprint');
  drawFn(g, 0, 0, 'main');
}

/** Points of a ticket shape centred on (0, 0): zigzag (pinking-shears) top edge, 10 px rounded lower corners. */
export function ticketPoints(w: number, h: number, tooth = 22, depth = 12): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  const l = -w / 2, r = w / 2, t = -h / 2, b = h / 2, c = 10;
  const n = Math.max(2, Math.round(w / tooth));
  const step = w / n;
  for (let i = 0; i <= n; i++) {
    pts.push(new Phaser.Math.Vector2(l + i * step, t + depth));
    if (i < n) pts.push(new Phaser.Math.Vector2(l + i * step + step / 2, t));
  }
  // right side down, rounded bottom-right corner
  for (let a = 0; a <= 4; a++) {
    const ang = (a / 4) * (Math.PI / 2);
    pts.push(new Phaser.Math.Vector2(r - c + Math.cos(ang) * c, b - c + Math.sin(ang) * c));
  }
  for (let a = 0; a <= 4; a++) {
    const ang = Math.PI / 2 + (a / 4) * (Math.PI / 2);
    pts.push(new Phaser.Math.Vector2(l + c + Math.cos(ang) * c, b - c + Math.sin(ang) * c));
  }
  return pts;
}

function offsetPoints(pts: Phaser.Math.Vector2[], dx: number, dy: number): Phaser.Math.Vector2[] {
  return pts.map((p) => new Phaser.Math.Vector2(p.x + dx, p.y + dy));
}

// ---------------------------------------------------------------------------------------------
// Paper grain
// ---------------------------------------------------------------------------------------------

/** Texture key of the paper grain tile. */
export const GRAIN_KEY = 'grain';

/**
 * Makes the 256 px 1-bit paper grain tile (6% ink pixels) once under the 'grain' key. Call from boot.
 * Deterministic (fixed seed), never per frame.
 */
export function makeGrain(scene: Phaser.Scene): void {
  if (scene.textures.exists(GRAIN_KEY)) return;
  const size = 256;
  const tex = scene.textures.createCanvas(GRAIN_KEY, size, size);
  if (!tex) return;
  const ctx = tex.getContext();
  const img = ctx.createImageData(size, size);
  let seed = 0x5eed1234;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < size * size; i++) {
    if (rnd() < 0.06) {
      img.data[i * 4] = 0x2a;
      img.data[i * 4 + 1] = 0x21;
      img.data[i * 4 + 2] = 0x40;
      img.data[i * 4 + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
}

/** A grain overlay (TileSprite of the 'grain' tile) covering w x h centred on (x, y). Makes the tile if needed. */
export function grainOverlay(scene: Phaser.Scene, x: number, y: number, w: number, h: number, alpha = 0.22): Phaser.GameObjects.TileSprite {
  makeGrain(scene);
  return scene.add.tileSprite(x, y, w, h, GRAIN_KEY).setAlpha(alpha);
}

// ---------------------------------------------------------------------------------------------
// Buttons
// ---------------------------------------------------------------------------------------------

/** Glyphs an icon button can show. */
export type IconName = 'pause' | 'sound' | 'music' | 'home' | 'retry' | 'play' | 'vibrate';

/** What every button factory returns. */
export interface UIButton {
  /** The root container (position, depth, add to other containers through this). */
  readonly container: Phaser.GameObjects.Container;
  /** Enable or grey out (no input) the button. */
  setEnabled(on: boolean): UIButton;
  /** Swap the glyph (icon buttons); `struck` draws a red strike, e.g. sound off. No-op on text buttons. */
  setIcon(icon: IconName, struck?: boolean): UIButton;
  /** Change the label (text buttons). No-op on icon buttons. */
  setText(text: string): UIButton;
  /** Destroy the button and its tweens. */
  destroy(): void;
}

/** Card sizes: main 420 x 112, secondary 300 x 96, icon 96 x 96 (all >= 88 logical px). */
export const BUTTON_SIZE = { main: { w: 420, h: 112 }, secondary: { w: 300, h: 96 }, icon: { w: 96, h: 96 } } as const;

interface ButtonParts {
  w: number;
  h: number;
  /** Draws the misprint copy at its offset. */
  drawBack(g: Phaser.GameObjects.Graphics): void;
  /** Draws the face at (0, 0). */
  drawFace(g: Phaser.GameObjects.Graphics): void;
}

function buildButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  parts: ButtonParts,
  content: Phaser.GameObjects.GameObject[],
  onTap: () => void,
  hooks: { setIcon?: (i: IconName, s: boolean) => void; setText?: (t: string) => void } = {},
): UIButton {
  const root = scene.add.container(x, y);
  const back = scene.add.graphics();
  parts.drawBack(back);
  const face = scene.add.container(0, 0);
  const faceG = scene.add.graphics();
  parts.drawFace(faceG);
  face.add([faceG, ...content]);
  root.add([back, face]);
  const hitW = Math.max(88, parts.w + MISPRINT.x);
  const hitH = Math.max(88, parts.h + MISPRINT.y);
  root.setSize(hitW, hitH);
  root.setInteractive({ useHandCursor: true });

  let pressed = false;
  let enabled = true;
  const release = (fire: boolean) => {
    if (!pressed) return;
    pressed = false;
    scene.tweens.killTweensOf(face);
    scene.tweens.add({ targets: face, x: 0, y: 0, duration: 90, ease: 'Sine.easeOut' });
    if (fire) onTap();
  };
  root.on('pointerdown', () => {
    if (!enabled) return;
    sound.unlock();
    pressed = true;
    sound.button();
    scene.tweens.killTweensOf(face);
    scene.tweens.killTweensOf(root);
    root.setScale(1);
    // misprint closes: the face slides onto its offset copy
    scene.tweens.add({ targets: face, x: MISPRINT.x, y: MISPRINT.y, duration: 70, ease: 'Cubic.easeOut' });
    // scale pop 1.0 -> 1.1 -> 1.0 in ~120 ms
    scene.tweens.add({ targets: root, scale: 1.1, duration: 60, ease: 'Sine.easeOut', yoyo: true });
  });
  root.on('pointerup', () => release(enabled));
  root.on('pointerout', () => release(false));

  const api: UIButton = {
    container: root,
    setEnabled(on: boolean) {
      enabled = on;
      root.setAlpha(on ? 1 : 0.45);
      if (on) root.setInteractive({ useHandCursor: true });
      else { root.disableInteractive(); release(false); }
      return api;
    },
    setIcon(icon: IconName, struck = false) { hooks.setIcon?.(icon, struck); return api; },
    setText(text: string) { hooks.setText?.(text); return api; },
    destroy() {
      scene.tweens.killTweensOf(face);
      scene.tweens.killTweensOf(root);
      root.destroy();
    },
  };
  root.once(Phaser.GameObjects.Events.DESTROY, () => { scene.tweens.killTweensOf(face); scene.tweens.killTweensOf(root); });
  return api;
}

/** Main action: teal pill 420 x 112, 4 px ink outline, teal-deep misprint 6/4, paper serif label 40 px. */
export function mainButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void): UIButton {
  const { w, h } = BUTTON_SIZE.main;
  const r = h / 2;
  const txt = makeText(scene, 0, -2, text, { size: TEXT_SIZE.button, color: INK_CSS.paper });
  return buildButton(scene, x, y, {
    w, h,
    drawBack(g) {
      g.fillStyle(INK.tealDeep, 1).fillRoundedRect(-w / 2 + MISPRINT.x, -h / 2 + MISPRINT.y, w, h, r);
    },
    drawFace(g) {
      g.fillStyle(INK.teal, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
      g.lineStyle(4, INK.ink, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
    },
  }, [txt], onTap, { setText: (t) => txt.setText(t) });
}

/** Secondary action: paper face 300 x 96 (or `size`, e.g. the main size beside a main button in the pause
 *  ticket), 14 px corners, grape 4 px outline, grape label, grape misprint. */
export function secondaryButton(
  scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void,
  size: { readonly w: number; readonly h: number } = BUTTON_SIZE.secondary,
): UIButton {
  const { w, h } = size;
  const txt = makeText(scene, 0, -2, text, { size: TEXT_SIZE.button, color: INK_CSS.grape });
  return buildButton(scene, x, y, {
    w, h,
    drawBack(g) {
      g.fillStyle(INK.grape, 1).fillRoundedRect(-w / 2 + MISPRINT.x, -h / 2 + MISPRINT.y, w, h, 14);
    },
    drawFace(g) {
      g.fillStyle(INK.paper, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
      g.lineStyle(4, INK.grape, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, 14);
    },
  }, [txt], onTap, { setText: (t) => txt.setText(t) });
}

/** Draw an icon glyph in ink lines centred on (0, 0), about 48 px across. `struck` adds a brick-red strike. */
export function drawIcon(g: Phaser.GameObjects.Graphics, icon: IconName, struck = false, color: number = INK.ink): void {
  g.clear();
  g.lineStyle(6, color, 1);
  g.fillStyle(color, 1);
  switch (icon) {
    case 'pause':
      g.fillRoundedRect(-15, -20, 10, 40, 3);
      g.fillRoundedRect(5, -20, 10, 40, 3);
      break;
    case 'play':
      g.fillTriangle(-11, -21, 21, 0, -11, 21);
      break;
    case 'sound':
      g.fillRect(-22, -8, 10, 16);
      g.fillTriangle(-14, 0, 2, -20, 2, 20);
      g.beginPath(); g.arc(4, 0, 10, -0.9, 0.9); g.strokePath();
      g.beginPath(); g.arc(4, 0, 20, -0.9, 0.9); g.strokePath();
      break;
    case 'music':
      g.fillEllipse(-10, 14, 18, 13);
      g.fillEllipse(14, 9, 18, 13);
      g.lineBetween(-2, 14, -2, -18);
      g.lineBetween(22, 9, 22, -22);
      g.lineStyle(8, color, 1).lineBetween(-2, -18, 22, -23);
      break;
    case 'home':
      g.beginPath(); g.moveTo(-24, -1); g.lineTo(0, -22); g.lineTo(24, -1); g.strokePath();
      g.strokeRect(-15, -4, 30, 25);
      g.fillRect(-5, 7, 10, 14);
      break;
    case 'retry':
      g.beginPath(); g.arc(0, 2, 17, -Math.PI * 0.35, Math.PI * 1.4); g.strokePath();
      g.fillTriangle(6, -24, 22, -14, 6, -4);
      break;
    case 'vibrate':
      g.lineStyle(5, color, 1).strokeRoundedRect(-10, -20, 20, 40, 5);
      g.fillRect(-4, 12, 8, 4);
      g.lineBetween(-18, -10, -18, 10);
      g.lineBetween(18, -10, 18, 10);
      g.lineBetween(-25, -5, -25, 5);
      g.lineBetween(25, -5, 25, 5);
      break;
  }
  if (struck) {
    g.lineStyle(10, INK.paper, 1).lineBetween(-26, -26, 26, 26);
    g.lineStyle(6, INK.brick, 1).lineBetween(-26, -26, 26, 26);
  }
}

/** Icon button: 96 px paper circle, ink outline, ink-deep misprint, glyph in ink lines; press closes the misprint. */
export function iconButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  icon: IconName,
  onTap: () => void,
  opts: { struck?: boolean } = {},
): UIButton {
  const { w, h } = BUTTON_SIZE.icon;
  const r = w / 2;
  const glyph = scene.add.graphics();
  drawIcon(glyph, icon, opts.struck ?? false);
  return buildButton(scene, x, y, {
    w, h,
    drawBack(g) { g.fillStyle(INK.ink, 1).fillCircle(MISPRINT.x, MISPRINT.y, r); },
    drawFace(g) {
      g.fillStyle(INK.paper, 1).fillCircle(0, 0, r);
      g.lineStyle(4, INK.ink, 1).strokeCircle(0, 0, r - 2);
    },
  }, [glyph], onTap, { setIcon: (i, s) => drawIcon(glyph, i, s) });
}

// ---------------------------------------------------------------------------------------------
// Panels
// ---------------------------------------------------------------------------------------------

/**
 * A paper ticket panel w x h centred on (x, y): zigzag top edge, 10 px lower corners, 4 px ink outline,
 * grape misprint, grain overlay. Add content to the returned container (coordinates relative to centre).
 */
export function ticketPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Container {
  const root = scene.add.container(x, y);
  const pts = ticketPoints(w, h);
  const g = scene.add.graphics();
  g.fillStyle(INK.grape, 1).fillPoints(offsetPoints(pts, MISPRINT.x, MISPRINT.y), true, true);
  g.fillStyle(INK.paper, 1).fillPoints(pts, true, true);
  const grain = grainOverlay(scene, 0, 8, w - 16, h - 32, 0.18);
  const outline = scene.add.graphics();
  outline.lineStyle(4, INK.ink, 1).strokePoints(pts, true, true);
  root.add([g, grain, outline]);
  root.setSize(w, h);
  return root;
}

// ---------------------------------------------------------------------------------------------
// Balloon frame (drawn AROUND the ad-able `balloon` sprite, never behind it)
// ---------------------------------------------------------------------------------------------

/** Options for drawBalloonFrame. */
export interface BalloonFrameOpts {
  /** Golden balloon: adds the dashed gold starburst halo outside the ring and uses gold ink. */
  golden: boolean;
  /** Ring radius in px (default 110). */
  ringRadius?: number;
  /** Ring stroke width in px (default 12). */
  ringWidth?: number;
  /** Halo rotation in radians (animate slowly for golden). */
  haloAngle?: number;
  /** String sway phase in radians (the string trails the sway). */
  swayPhase?: number;
  /** String length below the knot, px (default 90). */
  stringLength?: number;
  /** A brand's own balloon picture fills the sprite (its own shape and knot): no ring or knot is drawn over or
   *  around it, only the string (from its bottom, bodyRadius below the centre) and the golden halo. */
  brand?: boolean;
  /** Half the drawn balloon's size, px: where a brand balloon's string starts. */
  bodyRadius?: number;
}

/**
 * Draws (does not clear) the balloon frame centred on (x, y): misprint copy of the ring, an ink-outlined
 * coloured ring enclosing the sprite, the knot triangle under the ring and a wavy ink string below
 * y + ringRadius. Golden: gold ring + dashed starburst halo. No allocations (safe to redraw per frame).
 */
export function drawBalloonFrame(g: Phaser.GameObjects.Graphics, x: number, y: number, colorIndex: number, opts: BalloonFrameOpts): void {
  const R = opts.ringRadius ?? 110;
  const rw = opts.ringWidth ?? 12;
  const i = ((colorIndex % RING_COLORS.length) + RING_COLORS.length) % RING_COLORS.length;
  const col = opts.golden ? GOLD.main : RING_COLORS[i]!;
  const deep = opts.golden ? GOLD.deep : RING_DEEP[i]!;
  const knotTop = opts.brand ? y + (opts.bodyRadius ?? R) - 20 : y + R + rw / 2 - 2;
  const phase = opts.swayPhase ?? 0;
  const len = opts.stringLength ?? 90;

  if (opts.golden) {
    const rot = opts.haloAngle ?? 0;
    const spikes = 16;
    g.lineStyle(6, GOLD.deep, 1);
    for (let s = 0; s < spikes; s++) {
      const a = rot + (s / spikes) * Math.PI * 2;
      const r0 = R + rw / 2 + 12;
      const r1 = r0 + (s % 2 === 0 ? 30 : 18);
      const cx = Math.cos(a), sy = Math.sin(a);
      // dashed: two short dashes per spike
      const mid = r0 + (r1 - r0) * 0.45;
      g.lineBetween(x + cx * r0, y + sy * r0, x + cx * mid, y + sy * mid);
      g.lineBetween(x + cx * (mid + 6), y + sy * (mid + 6), x + cx * r1, y + sy * r1);
    }
  }

  // string (ink, wavy), drawn first so the knot sits over it
  g.lineStyle(4, INK.ink, 1);
  const segs = 10;
  let px = x, py = knotTop + 18;
  for (let s = 1; s <= segs; s++) {
    const t = s / segs;
    const nx = x + Math.sin(phase + t * Math.PI * 2.2) * 7 * t;
    const ny = knotTop + 18 + t * len;
    g.lineBetween(px, py, nx, ny);
    px = nx; py = ny;
  }

  if (opts.brand) return;

  // misprint copy of ring + knot
  g.lineStyle(rw, deep, 1).strokeCircle(x + MISPRINT.x, y + MISPRINT.y, R);
  g.fillStyle(deep, 1).fillTriangle(x - 12 + MISPRINT.x, knotTop + 18 + MISPRINT.y, x + 12 + MISPRINT.x, knotTop + 18 + MISPRINT.y, x + MISPRINT.x, knotTop + MISPRINT.y);

  // main ring: ink outline (4 px each side) then colour
  g.lineStyle(rw + 8, INK.ink, 1).strokeCircle(x, y, R);
  g.lineStyle(rw, col, 1).strokeCircle(x, y, R);

  // knot
  g.fillStyle(col, 1).fillTriangle(x - 12, knotTop + 18, x + 12, knotTop + 18, x, knotTop);
  g.lineStyle(4, INK.ink, 1).strokeTriangle(x - 12, knotTop + 18, x + 12, knotTop + 18, x, knotTop);
}

// ---------------------------------------------------------------------------------------------
// Life marks
// ---------------------------------------------------------------------------------------------

/** A HUD life: a little teal balloon-knot mark; lost = a red "x" print that wobbles in. */
export class LifeMark extends Phaser.GameObjects.Container {
  private readonly g: Phaser.GameObjects.Graphics;
  private lost = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.g = scene.add.graphics();
    this.add(this.g);
    this.setSize(44, 52);
    scene.add.existing(this);
    this.redraw();
  }

  /** Whether this life is spent. */
  get isLost(): boolean { return this.lost; }

  /** Flip to the red "x" (with a wobble) or back to the teal mark. */
  setLost(lost: boolean): this {
    if (lost === this.lost) return this;
    this.lost = lost;
    this.redraw();
    this.scene.tweens.killTweensOf(this);
    this.setAngle(0).setScale(1);
    if (lost) {
      this.setScale(1.3);
      this.scene.tweens.add({ targets: this, scale: 1, duration: 220, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: this, angle: { from: -14, to: 0 }, duration: 260, ease: 'Sine.easeInOut' });
    }
    return this;
  }

  private redraw(): void {
    const g = this.g;
    g.clear();
    if (this.lost) {
      g.lineStyle(9, INK.brick, 0.55).lineBetween(-12 + 3, -12 + 2, 12 + 3, 12 + 2).lineBetween(12 + 3, -12 + 2, -12 + 3, 12 + 2);
      g.lineStyle(7, INK.brick, 1).lineBetween(-12, -12, 12, 12).lineBetween(12, -12, -12, 12);
      return;
    }
    g.fillStyle(INK.tealDeep, 1).fillCircle(3, -6 + 2, 15);
    g.fillStyle(INK.teal, 1).fillCircle(0, -6, 15);
    g.lineStyle(4, INK.ink, 1).strokeCircle(0, -6, 15);
    g.fillStyle(INK.teal, 1).fillTriangle(-6, 18, 6, 18, 0, 9);
    g.lineStyle(3, INK.ink, 1).strokeTriangle(-6, 18, 6, 18, 0, 9);
  }
}

/** Create a life mark at (x, y). */
export function lifeMark(scene: Phaser.Scene, x: number, y: number): LifeMark {
  return new LifeMark(scene, x, y);
}

// ---------------------------------------------------------------------------------------------
// Confetti (pooled)
// ---------------------------------------------------------------------------------------------

/** Pooled confetti scraps and ink-splash rings. */
export interface Confetti {
  /** Throw `count` scraps (default 12) from (x, y) in the ring colour plus tangerine/gold/ink accents. colorIndex -1 = gold. */
  burst(x: number, y: number, colorIndex: number, count?: number): void;
  /** An ink-splash ring that expands and fades in 200 ms. colorIndex -1 = gold. */
  splash(x: number, y: number, colorIndex: number, radius?: number): void;
  /** Set the depth of all pooled objects. */
  setDepth(d: number): void;
  /** Destroy the pool. */
  destroy(): void;
}

/**
 * Creates a confetti pool of `max` scraps (Rectangles) and 8 splash rings. No object is created per burst;
 * scraps are reused round-robin. Tweens are visual only.
 */
export function createConfetti(scene: Phaser.Scene, max = 80): Confetti {
  const scraps: Phaser.GameObjects.Rectangle[] = [];
  for (let i = 0; i < max; i++) scraps.push(scene.add.rectangle(0, 0, 12, 7, INK.tangerine).setVisible(false).setDepth(50));
  const rings: Phaser.GameObjects.Arc[] = [];
  for (let i = 0; i < 8; i++) {
    const a = scene.add.circle(0, 0, 100);
    a.setFillStyle();
    a.setStrokeStyle(8, INK.teal, 1).setVisible(false).setDepth(49);
    rings.push(a);
  }
  let next = 0, nextRing = 0;
  const accents = [INK.tangerine, INK.gold, INK.ink, INK.grape];
  const colorOf = (ci: number) => (ci < 0 ? GOLD.main : RING_COLORS[((ci % 5) + 5) % 5]!);

  return {
    burst(x, y, colorIndex, count = 12) {
      const main = colorOf(colorIndex);
      for (let i = 0; i < count; i++) {
        const s = scraps[next]!;
        next = (next + 1) % scraps.length;
        scene.tweens.killTweensOf(s);
        const color = i % 3 === 2 ? accents[i % accents.length]! : main;
        const ang = Math.random() * Math.PI * 2;
        const dist = 50 + Math.random() * 90;
        s.setFillStyle(color, 1).setPosition(x, y).setAngle(Math.random() * 360).setAlpha(1).setScale(1).setVisible(true);
        scene.tweens.add({
          targets: s,
          x: x + Math.cos(ang) * dist,
          y: y + Math.sin(ang) * dist * 0.7 + 70 + Math.random() * 60,
          angle: s.angle + (Math.random() < 0.5 ? -1 : 1) * (240 + Math.random() * 300),
          scaleY: 0.3,
          alpha: 0,
          duration: 620 + Math.random() * 260,
          ease: 'Cubic.easeOut',
          onComplete: () => { s.setVisible(false); },
        });
      }
    },
    splash(x, y, colorIndex, radius = 110) {
      const a = rings[nextRing]!;
      nextRing = (nextRing + 1) % rings.length;
      scene.tweens.killTweensOf(a);
      a.setRadius(radius).setStrokeStyle(8, colorOf(colorIndex), 1).setPosition(x, y).setScale(0.9).setAlpha(0.9).setVisible(true);
      scene.tweens.add({
        targets: a, scale: 1.45, alpha: 0, duration: 200, ease: 'Cubic.easeOut',
        onComplete: () => { a.setVisible(false); },
      });
    },
    setDepth(d) {
      for (const s of scraps) s.setDepth(d);
      for (const r of rings) r.setDepth(d - 0.1);
    },
    destroy() {
      for (const s of scraps) { scene.tweens.killTweensOf(s); s.destroy(); }
      for (const r of rings) { scene.tweens.killTweensOf(r); r.destroy(); }
    },
  };
}

// ---------------------------------------------------------------------------------------------
// Sound (Web Audio synth)
// ---------------------------------------------------------------------------------------------

const MAX_VOICES = 8;
const BASE_BPM = 112;
// I-V-vi-IV in C: C, G, Am, F (one bar each), pluck tones per chord
const CHORDS: readonly (readonly number[])[] = [
  [261.63, 329.63, 392.0, 523.25],
  [196.0, 246.94, 293.66, 392.0],
  [220.0, 261.63, 329.63, 440.0],
  [174.61, 220.0, 261.63, 349.23],
];
const PLUCK_PATTERN = [0, 2, 1, 3, 2, 1, 3, 2];

/**
 * Web Audio synth for every sound in the game. The AudioContext is created lazily on the first user
 * gesture (pointerdown / keydown, or `unlock()`), and resumed on later taps. SFX are capped at 8
 * voices; music is a look-ahead scheduler (112 bpm plucks, kick on 1 and 3, clap on 2 and 4).
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private delayIn: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voices = 0;
  private sfxOn = true;
  private musicOn = true;
  private musicWanted = false;
  private tempo = 1;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextTime = 0;
  private step = 0;
  private hubPaused = false;

  constructor() {
    if (typeof window !== 'undefined') {
      const onGesture = () => this.unlock();
      window.addEventListener('pointerdown', onGesture, { passive: true });
      window.addEventListener('keydown', onGesture);
    }
  }

  /** Create (first call) or resume the AudioContext. Safe to call on every tap. */
  unlock(): void {
    if (this.hubPaused) return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      try { this.ctx = new Ctor(); } catch { return; }
      const ctx = this.ctx;
      const master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = this.sfxOn ? 1 : 0;
      this.sfxBus.connect(master);
      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = this.musicOn ? 0.35 : 0;
      this.musicBus.connect(master);
      // light delay for the golden arpeggio
      this.delayIn = ctx.createGain();
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.12;
      const fb = ctx.createGain();
      fb.gain.value = 0.3;
      this.delayIn.connect(delay);
      delay.connect(fb);
      fb.connect(delay);
      delay.connect(this.sfxBus);
      const len = Math.floor(ctx.sampleRate * 0.5);
      this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      if (this.musicWanted) this.startScheduler();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
  }

  /** Turn sound effects on or off. */
  setSfxOn(on: boolean): void {
    this.sfxOn = on;
    if (this.sfxBus && this.ctx) this.sfxBus.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  /** Turn music on or off (remembers whether music was started). */
  setMusicOn(on: boolean): void {
    this.musicOn = on;
    if (this.musicBus && this.ctx) this.musicBus.gain.setTargetAtTime(on ? 0.35 : 0, this.ctx.currentTime, 0.05);
    if (on && this.musicWanted) this.startScheduler();
    if (!on) this.stopScheduler();
  }

  /** Whether sound effects are on. */
  get isSfxOn(): boolean { return this.sfxOn; }
  /** Whether music is on. */
  get isMusicOn(): boolean { return this.musicOn; }

  /** Hub pause: stop everything (AudioContext suspended, scheduler stopped). */
  suspend(): void {
    this.hubPaused = true;
    this.stopScheduler();
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend().catch(() => undefined);
  }

  /** Hub resume: resume the context and the music if it was playing. */
  resume(): void {
    this.hubPaused = false;
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume().catch(() => undefined);
    if (this.musicWanted && this.musicOn) this.startScheduler();
  }

  /** Start the music loop (plays once the context exists and music is on). */
  startMusic(): void {
    this.musicWanted = true;
    this.step = 0;
    if (this.musicOn) this.startScheduler();
  }

  /** Stop the music loop. */
  stopMusic(): void {
    this.musicWanted = false;
    this.stopScheduler();
  }

  /** Music tempo multiplier (1 = 112 bpm). The card steps +4 bpm per 15 s: mult = (112 + 4n) / 112. */
  setMusicTempo(mult: number): void {
    this.tempo = Math.max(0.5, Math.min(2, mult));
  }

  /** Balloon pop: 20 ms high-passed noise + sine 900 to 300 Hz in 60 ms, pitch +-8% random times `pitchVariant`. */
  pop(pitchVariant = 1): void {
    const t = this.begin(0.09);
    if (t < 0) return;
    const ctx = this.ctx!;
    const p = pitchVariant * (0.92 + Math.random() * 0.16);
    this.noiseBurst(t, 0.02, 'highpass', 1500, 0.5);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(900 * p, t);
    o.frequency.exponentialRampToValueAtTime(300 * p, t + 0.06);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    o.connect(g).connect(this.sfxBus!);
    o.start(t);
    o.stop(t + 0.08);
  }

  /** Golden pop: the pop plus a triangle arpeggio C6-E6-G6-C7, 50 ms each, through a light 120 ms delay. */
  golden(): void {
    this.pop(1.1);
    const t = this.begin(0.5);
    if (t < 0) return;
    const ctx = this.ctx!;
    const notes = [1046.5, 1318.51, 1567.98, 2093.0];
    for (let i = 0; i < notes.length; i++) {
      const st = t + 0.04 + i * 0.05;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.value = notes[i]!;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.linearRampToValueAtTime(0.28, st + 0.005);
      g.gain.exponentialRampToValueAtTime(0.001, st + 0.09);
      o.connect(g);
      g.connect(this.sfxBus!);
      g.connect(this.delayIn!);
      o.start(st);
      o.stop(st + 0.1);
    }
  }

  /** Miss: soft slide whistle down, sine 700 to 250 Hz over 350 ms with 6 Hz vibrato. */
  miss(): void {
    const t = this.begin(0.4);
    if (t < 0) return;
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(700, t);
    o.frequency.exponentialRampToValueAtTime(250, t + 0.35);
    lfo.frequency.value = 6;
    lfoG.gain.value = 18;
    lfo.connect(lfoG).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.37);
    o.connect(g).connect(this.sfxBus!);
    o.start(t); lfo.start(t);
    o.stop(t + 0.38); lfo.stop(t + 0.38);
  }

  /** Game over: party-horn deflate, sawtooth 220 to 110 Hz over 600 ms, low-pass closing from 1.2 kHz. */
  gameOver(): void {
    const t = this.begin(0.65);
    if (t < 0) return;
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(110, t + 0.6);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(1200, t);
    f.frequency.exponentialRampToValueAtTime(250, t + 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.25, t + 0.04);
    g.gain.setValueAtTime(0.25, t + 0.45);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
    o.connect(f).connect(g).connect(this.sfxBus!);
    o.start(t);
    o.stop(t + 0.64);
  }

  /** Button: paper tick, 12 ms band-passed noise at 3 kHz + 8 ms sine at 1.2 kHz. */
  button(): void {
    const t = this.begin(0.03);
    if (t < 0) return;
    const ctx = this.ctx!;
    this.noiseBurst(t, 0.012, 'bandpass', 3000, 0.45);
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = 1200;
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.008);
    o.connect(g).connect(this.sfxBus!);
    o.start(t);
    o.stop(t + 0.01);
  }

  /** Reserve a voice for `dur` seconds; returns the start time or -1 when muted, not unlocked or at the cap. */
  private begin(dur: number): number {
    if (!this.ctx || !this.sfxOn || this.hubPaused || this.voices >= MAX_VOICES) return -1;
    this.voices++;
    setTimeout(() => { this.voices = Math.max(0, this.voices - 1); }, dur * 1000 + 20);
    return this.ctx.currentTime + 0.005;
  }

  private noiseBurst(t: number, dur: number, type: BiquadFilterType, freq: number, gain: number, bus?: AudioNode): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(bus ?? this.sfxBus!);
    src.start(t, Math.random() * 0.3);
    src.stop(t + dur + 0.01);
  }

  private startScheduler(): void {
    if (this.timer || !this.ctx || this.hubPaused) return;
    this.nextTime = this.ctx.currentTime + 0.06;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  private stopScheduler(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    const eighth = 60 / (BASE_BPM * this.tempo) / 2;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += eighth;
      this.step = (this.step + 1) % 32;
    }
  }

  private playStep(step: number, t: number): void {
    const ctx = this.ctx!;
    const bus = this.musicBus!;
    const bar = Math.floor(step / 8);
    const inBar = step % 8;
    const chord = CHORDS[bar]!;
    // pluck (triangle, short decay)
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = chord[PLUCK_PATTERN[inBar]!]!;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.32, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + 0.24);
    if (inBar === 0 || inBar === 4) {
      // soft kick on 1 and 3
      const k = ctx.createOscillator();
      const kg = ctx.createGain();
      k.frequency.setValueAtTime(130, t);
      k.frequency.exponentialRampToValueAtTime(45, t + 0.14);
      kg.gain.setValueAtTime(0.6, t);
      kg.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      k.connect(kg).connect(bus);
      k.start(t);
      k.stop(t + 0.17);
    } else if (inBar === 2 || inBar === 6) {
      // hand clap on 2 and 4
      this.noiseBurst(t, 0.06, 'bandpass', 1500, 0.5, bus);
    }
  }
}

/** The game's one Sound instance. Hook hub pause/resume to `sound.suspend()` / `sound.resume()`. */
export const sound = new Sound();

// ---------------------------------------------------------------------------------------------
// Save (through the kit's Store)
// ---------------------------------------------------------------------------------------------

/** Everything Pop Rush saves. */
export interface SaveData {
  best: number;
  tutorialSeen: boolean;
  sfx: boolean;
  music: boolean;
  vibration: boolean;
}

/** Defaults for a first run. */
export const SAVE_DEFAULTS: SaveData = { best: 0, tutorialSeen: false, sfx: true, music: true, vibration: true };

/** The kit store under key 'pop-rush'. */
export const SETTINGS = new Store<SaveData>('pop-rush', SAVE_DEFAULTS);

/** Read the save (defaults filled in; never throws). */
export function loadSave(): SaveData {
  return SETTINGS.load();
}

/** Merge `p` into the save, write it and return the result. */
export function saveSave(p: Partial<SaveData>): SaveData {
  return SETTINGS.update(p);
}

/** Apply saved sound settings to the `sound` singleton (call once at boot). */
export function applySoundSettings(s: SaveData = loadSave()): void {
  sound.setSfxOn(s.sfx);
  sound.setMusicOn(s.music);
}

/** Vibrate for `ms` if the player has vibration on. */
export function buzz(ms: number | number[]): void {
  if (loadSave().vibration) vibrate(ms);
}
