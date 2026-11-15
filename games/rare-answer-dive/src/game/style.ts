// Rare Answer Dive: the game's whole look and sound, from the style card "Abyss Porthole Glow"
// (D:/AdForge/studio/styles/abyss-porthole-glow.md). Cold navy water, everything friendly is a light.
// Screens import from here: palette, type, buttons, panels, reward marks, backdrop, sounds, settings.
//
// Quick map (all sizes in game units, W = 720, H from the phone):
//   C / HEX               palette as numbers (Graphics) and CSS strings (Text)
//   FONT, SIZE, EASE      type stacks, type sizes, motion eases
//   label, fitText        text helpers
//   mainButton            yellow pill (default 440 x 116), name it with opts.name
//   secondaryButton       Deep pill with cyan outline, same default size as mainButton
//   iconButton            96 round button with a drawn glyph (pause, home, back, help, close, play, retry)
//   toggleButton          96 round sound / music / vibe toggle bound to the saved settings
//   togglesRow            the three toggles as one row of equal round buttons
//   backToHubButton       top-left back-to-hub button (only when inHub())
//   pauseOverlay          scrim + porthole panel with equal Resume / Home + toggles row
//   panel, porthole       glass slab and round porthole panels
//   glow, gemGlow         3-layer additive glow (draw behind lights, gems, bubbles)
//   diamondMark, rareTag, newBestRibbon, LifeRing   reward and HUD marks
//   addBackdrop, setBackdropDepth, waterColour      the baked water gradient
//   sfx, startMusic, stopMusic, setMusicDepth, attachAudio, buzz   Web Audio + vibration
//   settings, setSetting, toggleSetting, records    saved settings and best depth (kit Store)
import * as Phaser from 'phaser';
import { H, W, Store, exitToHub, inHub, vibrate } from '../kit';

// ---------------------------------------------------------------- palette
/** Palette as numbers for Graphics fills. */
export const C = {
  shallows: 0x1b6fa8, // top of water at depth 0
  deep: 0x0a2a5e, // mid water, panel faces
  abyss: 0x040b1f, // bottom water, scrims
  yellow: 0xffd23f, // sub body, main button face, hub colour
  shade: 0xc98f00, // sub underside, pressed button, rim shadow
  cyan: 0x4fe3e0, // bubble glow, correct ring, sonar, links
  violet: 0xb58cff, // rare-answer glow and RARE tag
  coral: 0xff6b5a, // wrong tap, lost life, danger
  mint: 0x6ef2b0, // correct flash, NEW BEST
  foam: 0xeaf6ff, // text on dark
  mist: 0x8fb4d6, // labels, depth numbers
  ink: 0x06142e, // text on yellow / cyan
  white: 0xffffff,
} as const;
export type Colour = keyof typeof C;

/** Palette as CSS strings for Text styles. */
export const HEX: Record<Colour, string> = Object.fromEntries(
  Object.entries(C).map(([k, v]) => [k, '#' + v.toString(16).padStart(6, '0')]),
) as Record<Colour, string>;

/** Keep text and buttons this far from every edge. */
export const EDGE = 24;

// ---------------------------------------------------------------- type and motion
export const FONT = {
  display: '"Trebuchet MS", "Segoe UI", "Noto Sans", Roboto, system-ui, sans-serif',
  mono: '"Consolas", "Courier New", "Droid Sans Mono", monospace',
} as const;

export const SIZE = { title: 96, prompt: 44, answer: 30, answerMin: 22, score: 72, depth: 32, button: 40, body: 32, small: 24 } as const;

/** Viscous, slow motion. `ui` for menus (220 ms), `pop` only for the correct pop and gem reveal. */
export const EASE = { drift: 'Sine.easeInOut', ui: 'Cubic.easeOut', pop: 'Back.easeOut' } as const;
export const UI_MS = 220;

export interface LabelOpts {
  size?: number;
  color?: Colour | string;
  font?: 'display' | 'mono';
  align?: 'left' | 'center' | 'right';
  /** Wrap width (word wrap). */
  wrap?: number;
  originX?: number;
  originY?: number;
}

/** A text in the game's type: display (sentence case, +0.5 tracking) or mono (gauges, numbers). */
export function label(scene: Phaser.Scene, x: number, y: number, text: string, opts: LabelOpts = {}): Phaser.GameObjects.Text {
  const font = opts.font ?? 'display';
  const col = opts.color ?? 'foam';
  const color = col in HEX ? HEX[col as Colour] : col;
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT[font],
    fontSize: `${opts.size ?? SIZE.body}px`,
    fontStyle: 'bold',
    color,
    align: opts.align ?? 'center',
    wordWrap: opts.wrap ? { width: opts.wrap, useAdvancedWrap: true } : undefined,
  });
  t.setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  if (font === 'display') t.setLetterSpacing(0.5);
  return t;
}

/** Shrink a text's font (down to `min` px) until it fits `maxW` (and `maxH` if given). */
export function fitText(t: Phaser.GameObjects.Text, maxW: number, min: number = SIZE.answerMin, maxH?: number): Phaser.GameObjects.Text {
  let size = parseInt(String(t.style.fontSize), 10) || SIZE.body;
  while (size > min && (t.width > maxW || (maxH !== undefined && t.height > maxH))) {
    size -= 2;
    t.setFontSize(size);
  }
  return t;
}

// ---------------------------------------------------------------- glow and marks
/** The card's glow: 3 stacked fills (alpha .10/.18/.35 at 1.6x/1.25x/1.0x r). Use an ADD-blend Graphics. */
export function glow(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number, strength = 1): void {
  g.fillStyle(color, 0.1 * strength).fillCircle(x, y, r * 1.6);
  g.fillStyle(color, 0.18 * strength).fillCircle(x, y, r * 1.25);
  g.fillStyle(color, 0.35 * strength).fillCircle(x, y, r);
}

/** A new additive Graphics holding one glow (lights, bubbles). Put it behind the sprite. */
export function glowAt(scene: Phaser.Scene, x: number, y: number, r: number, color: number, strength = 1): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.setBlendMode(Phaser.BlendModes.ADD);
  glow(g, 0, 0, r, color, strength);
  return g;
}

/** The gem's 3-layer cyan / violet glow (draw behind the gem sprite, never on it). */
export function gemGlow(scene: Phaser.Scene, x: number, y: number, r: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.setBlendMode(Phaser.BlendModes.ADD);
  g.fillStyle(C.violet, 0.1).fillCircle(0, 0, r * 1.6);
  g.fillStyle(C.cyan, 0.18).fillCircle(0, 0, r * 1.25);
  g.fillStyle(C.violet, 0.3).fillCircle(0, 0, r);
  return g;
}

/** The tiny rare diamond (filled rhombus with a light facet). `s` is its half height. */
export function diamondMark(g: Phaser.GameObjects.Graphics, x: number, y: number, s: number, color: number = C.violet): void {
  const w = s * 0.75;
  g.fillStyle(color, 1).fillPoints([
    new Phaser.Math.Vector2(x, y - s), new Phaser.Math.Vector2(x + w, y),
    new Phaser.Math.Vector2(x, y + s), new Phaser.Math.Vector2(x - w, y),
  ], true);
  g.fillStyle(C.white, 0.45).fillTriangle(x, y - s, x - w, y, x - w * 0.2, y - s * 0.1);
}

/** "RARE" tag: violet pill, ink text, diamond. Shown only after a rare tap. */
export function rareTag(scene: Phaser.Scene, x: number, y: number, text = 'Rare'): Phaser.GameObjects.Container {
  const t = label(scene, 14, 0, text, { size: SIZE.small, color: 'ink' });
  const w = t.width + 64;
  const h = 44;
  const g = scene.add.graphics();
  g.setBlendMode(Phaser.BlendModes.ADD);
  glow(g, 0, 0, h * 0.8, C.violet, 0.6);
  const face = scene.add.graphics();
  face.fillStyle(C.violet, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  diamondMark(face, -w / 2 + 24, 0, 12, C.ink);
  return scene.add.container(x, y, [g, face, t]);
}

/** "New best!" mint ribbon with notched ends; the words are drawn on top by the game. */
export function newBestRibbon(scene: Phaser.Scene, x: number, y: number, text = 'New best!'): Phaser.GameObjects.Container {
  const t = label(scene, 0, 0, text, { size: 34, color: 'ink' });
  const w = Math.max(280, t.width + 90);
  const h = 64;
  const g = scene.add.graphics();
  const n = 18;
  g.fillStyle(0x3fb886, 1);
  g.fillPoints([
    new Phaser.Math.Vector2(-w / 2 - 26, -h / 2 + 10), new Phaser.Math.Vector2(-w / 2 + 10, -h / 2 + 10),
    new Phaser.Math.Vector2(-w / 2 + 10, h / 2 + 10), new Phaser.Math.Vector2(-w / 2 - 26, h / 2 + 10),
    new Phaser.Math.Vector2(-w / 2 - 26 + n, 10),
  ], true);
  g.fillPoints([
    new Phaser.Math.Vector2(w / 2 + 26, -h / 2 + 10), new Phaser.Math.Vector2(w / 2 - 10, -h / 2 + 10),
    new Phaser.Math.Vector2(w / 2 - 10, h / 2 + 10), new Phaser.Math.Vector2(w / 2 + 26, h / 2 + 10),
    new Phaser.Math.Vector2(w / 2 + 26 - n, 10),
  ], true);
  g.fillStyle(C.mint, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
  g.fillStyle(C.white, 0.25).fillRoundedRect(-w / 2 + 10, -h / 2 + 6, w - 20, 10, 5);
  return scene.add.container(x, y, [g, t]);
}

/** A HUD life: a small porthole ring (cyan); broken = coral with a crack line. */
export class LifeRing extends Phaser.GameObjects.Container {
  private g: Phaser.GameObjects.Graphics;
  broken = false;
  constructor(scene: Phaser.Scene, x: number, y: number, readonly r = 22) {
    super(scene, x, y);
    this.g = scene.add.graphics();
    this.add(this.g);
    scene.add.existing(this);
    this.draw();
  }
  setBroken(broken: boolean): this { this.broken = broken; this.draw(); return this; }
  private draw(): void {
    const { g, r } = this;
    const col = this.broken ? C.coral : C.cyan;
    g.clear();
    g.fillStyle(C.abyss, 0.6).fillCircle(0, 0, r);
    g.lineStyle(6, col, 1).strokeCircle(0, 0, r);
    g.lineStyle(2, C.white, 0.35).beginPath().arc(0, 0, r - 8, Math.PI * 1.1, Math.PI * 1.6).strokePath();
    if (this.broken) {
      g.lineStyle(3, col, 1).beginPath();
      g.moveTo(-r * 0.5, -r * 0.6); g.lineTo(-r * 0.05, -r * 0.1); g.lineTo(-r * 0.25, r * 0.15); g.lineTo(r * 0.45, r * 0.6);
      g.strokePath();
    } else {
      g.fillStyle(C.cyan, 0.25).fillCircle(0, 0, r - 6);
    }
  }
}

// ---------------------------------------------------------------- panels
export interface PanelOpts { alpha?: number; radius?: number; rim?: boolean }

/** A glass slab: Deep at 85%, 4 px Deep rim, 2 px cyan inner line at 40%, 28 rounded. Centred on x, y. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): Phaser.GameObjects.Graphics {
  const r = Math.min(opts.radius ?? 28, w / 2, h / 2);
  const g = scene.add.graphics({ x, y });
  g.fillStyle(C.deep, opts.alpha ?? 0.85).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  if (opts.rim !== false) g.lineStyle(4, C.deep, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, r);
  g.lineStyle(2, C.cyan, 0.4).strokeRoundedRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12, Math.max(0, r - 6));
  g.fillStyle(C.white, 0.05).fillRoundedRect(-w / 2 + 14, -h / 2 + 10, w - 28, Math.min(40, h / 4), Math.max(0, r - 12));
  return g;
}

/** A round porthole panel: brass (sub shade) rim, Deep glass, cyan inner line, shine arc on top. */
export function porthole(scene: Phaser.Scene, x: number, y: number, r: number, glassAlpha = 0.9): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(C.shade, 1).fillCircle(0, 0, r);
  g.fillStyle(C.yellow, 0.35).fillCircle(0, -3, r - 4);
  g.fillStyle(C.shade, 1).fillCircle(0, 0, r - 10);
  g.fillStyle(C.deep, glassAlpha).fillCircle(0, 0, r - 18);
  g.lineStyle(2, C.cyan, 0.4).strokeCircle(0, 0, r - 26);
  // rivets
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.fillStyle(C.yellow, 0.8).fillCircle(Math.cos(a) * (r - 9), Math.sin(a) * (r - 9), 3);
  }
  g.lineStyle(6, C.white, 0.08).beginPath().arc(0, 0, r - 40, Math.PI * 1.15, Math.PI * 1.75).strokePath();
  return g;
}

// ---------------------------------------------------------------- buttons
export interface ButtonOpts {
  /** Name for the checks (set on the interactive hit zone). */
  name?: string;
  w?: number;
  h?: number;
  size?: number;
  /** Silence the default ui click. */
  silent?: boolean;
}

/** Default main / secondary size (card: 440 x 116). */
export const BTN = { w: 440, h: 116 } as const;
/** Pause overlay and game-over pair size: Resume / Home, Retry / Home (brief: 320 x 96). */
export const PAIR_BTN = { w: 320, h: 96 } as const;
/** Round icon button diameter. */
export const ICON = 96;

type Kind = 'main' | 'secondary';

/**
 * A pill button (a Container). `hit` is the interactive Zone carrying the name; `onTap` fires on release
 * inside the button. Press: main face slides down 6 px in 70 ms onto its shade layer; secondary dims.
 */
export class PillButton extends Phaser.GameObjects.Container {
  readonly hit: Phaser.GameObjects.Zone;
  readonly text: Phaser.GameObjects.Text;
  private face: Phaser.GameObjects.Container;
  private pressed = false;
  private enabled = true;
  constructor(scene: Phaser.Scene, x: number, y: number, txt: string, onTap: () => void, readonly kind: Kind, opts: ButtonOpts = {}) {
    super(scene, x, y);
    const w = opts.w ?? BTN.w;
    const h = opts.h ?? BTN.h;
    const r = h / 2;
    const base = scene.add.graphics();
    const faceG = scene.add.graphics();
    if (kind === 'main') {
      base.fillStyle(C.shade, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, r);
      faceG.fillStyle(C.yellow, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
      faceG.fillStyle(C.white, 0.28).fillRoundedRect(-w / 2 + r * 0.5, -h / 2 + 8, w - r, h * 0.22, h * 0.11);
    } else {
      base.fillStyle(C.abyss, 0.5).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, r);
      faceG.fillStyle(C.deep, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
      faceG.lineStyle(3, C.cyan, 1).strokeRoundedRect(-w / 2 + 1.5, -h / 2 + 1.5, w - 3, h - 3, r - 1.5);
      faceG.fillStyle(C.white, 0.07).fillRoundedRect(-w / 2 + r * 0.5, -h / 2 + 8, w - r, h * 0.22, h * 0.11);
    }
    this.text = label(scene, 0, -2, txt, { size: opts.size ?? SIZE.button, color: kind === 'main' ? 'ink' : 'foam' });
    fitText(this.text, w - 48, 24);
    this.face = scene.add.container(0, 0, [faceG, this.text]);
    this.hit = scene.add.zone(0, 0, Math.max(w, 88), Math.max(h + 6, 88));
    if (opts.name) this.hit.setName(opts.name);
    this.add([base, this.face, this.hit]);
    this.setSize(w, h);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on('pointerdown', () => { if (this.enabled) this.press(true); });
    this.hit.on('pointerout', () => this.press(false));
    this.hit.on('pointerup', () => {
      if (!this.pressed || !this.enabled) return;
      this.press(false);
      if (!opts.silent) sfx.ui();
      onTap();
    });
    scene.add.existing(this);
  }
  setLabel(t: string): this { this.text.setText(t); return this; }
  setEnabled(on: boolean): this { this.enabled = on; this.setAlpha(on ? 1 : 0.5); return this; }
  private press(on: boolean): void {
    if (this.pressed === on) return;
    this.pressed = on;
    this.scene.tweens.killTweensOf(this.face);
    if (this.kind === 'main') {
      this.scene.tweens.add({ targets: this.face, y: on ? 6 : 0, duration: 70, ease: EASE.ui });
    } else {
      this.scene.tweens.add({ targets: this.face, y: on ? 4 : 0, alpha: on ? 0.8 : 1, duration: 70, ease: EASE.ui });
    }
  }
}

/** Yellow main pill (Play, Resume, Retry, Got it). Default 440 x 116; pass PAIR_BTN for pairs. */
export function mainButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, opts: ButtonOpts = {}): PillButton {
  return new PillButton(scene, x, y, text, onTap, 'main', opts);
}

/** Deep pill with cyan outline (Home, Back). Same default size as mainButton. */
export function secondaryButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, opts: ButtonOpts = {}): PillButton {
  return new PillButton(scene, x, y, text, onTap, 'secondary', opts);
}

export type Glyph = 'pause' | 'home' | 'back' | 'help' | 'close' | 'play' | 'retry' | 'sound' | 'music' | 'vibe';

/** Draw a glyph in foam lines centred at 0,0, sized for a 96 button (s = scale). */
export function drawGlyph(g: Phaser.GameObjects.Graphics, glyph: Glyph, color: number = C.foam, s = 1): void {
  const V = (x: number, y: number) => new Phaser.Math.Vector2(x * s, y * s);
  g.lineStyle(5 * s, color, 1);
  g.fillStyle(color, 1);
  switch (glyph) {
    case 'pause':
      g.fillRoundedRect(-14 * s, -16 * s, 9 * s, 32 * s, 3 * s);
      g.fillRoundedRect(5 * s, -16 * s, 9 * s, 32 * s, 3 * s);
      break;
    case 'home':
      g.strokePoints([V(-18, -2), V(0, -18), V(18, -2)], false);
      g.strokePoints([V(-12, -6), V(-12, 16), V(12, 16), V(12, -6)], false);
      g.fillRect(-4 * s, 4 * s, 8 * s, 12 * s);
      break;
    case 'back':
      g.strokePoints([V(4, -16), V(-12, 0), V(4, 16)], false);
      g.lineBetween(-12 * s, 0, 16 * s, 0);
      break;
    case 'close':
      g.lineBetween(-13 * s, -13 * s, 13 * s, 13 * s);
      g.lineBetween(13 * s, -13 * s, -13 * s, 13 * s);
      break;
    case 'play':
      g.fillTriangle(-10 * s, -16 * s, -10 * s, 16 * s, 16 * s, 0);
      break;
    case 'retry':
      g.beginPath().arc(0, 0, 15 * s, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(240)).strokePath();
      g.fillTriangle(5 * s, -22 * s, 16 * s, -10 * s, 3 * s, -6 * s);
      break;
    case 'help':
      g.beginPath().arc(0, -7 * s, 10 * s, Math.PI * 1.05, Math.PI * 2.35).strokePath();
      g.lineBetween(3 * s, 2 * s, 0, 8 * s);
      g.fillCircle(0, 17 * s, 3.5 * s);
      break;
    case 'sound':
      g.fillPoints([V(-18, -6), V(-10, -6), V(0, -15), V(0, 15), V(-10, 6), V(-18, 6)], true);
      g.lineStyle(4 * s, color, 1);
      g.beginPath().arc(2 * s, 0, 9 * s, -0.9, 0.9).strokePath();
      g.beginPath().arc(2 * s, 0, 17 * s, -0.9, 0.9).strokePath();
      break;
    case 'music':
      g.fillEllipse(-10 * s, 12 * s, 13 * s, 10 * s);
      g.fillEllipse(10 * s, 8 * s, 13 * s, 10 * s);
      g.lineStyle(4 * s, color, 1);
      g.lineBetween(-4.5 * s, 12 * s, -4.5 * s, -14 * s);
      g.lineBetween(15.5 * s, 8 * s, 15.5 * s, -18 * s);
      g.lineStyle(7 * s, color, 1);
      g.lineBetween(-4.5 * s, -13 * s, 15.5 * s, -17 * s);
      break;
    case 'vibe':
      g.lineStyle(4 * s, color, 1);
      g.strokeRoundedRect(-9 * s, -17 * s, 18 * s, 34 * s, 4 * s);
      g.fillRect(-3 * s, 11 * s, 6 * s, 2 * s);
      g.strokePoints([V(-16, -8), V(-20, -3), V(-16, 2), V(-20, 7)], false);
      g.strokePoints([V(16, -8), V(20, -3), V(16, 2), V(20, 7)], false);
      break;
  }
}

/**
 * Round icon button (a Container): Deep circle, cyan ring, foam glyph. Default 96 across; hit area at
 * least 96. Press scales down. Name it with opts.name (e.g. 'help', 'pause', 'hub').
 */
export class IconButton extends Phaser.GameObjects.Container {
  readonly hit: Phaser.GameObjects.Zone;
  protected glyphG: Phaser.GameObjects.Graphics;
  protected ring: Phaser.GameObjects.Graphics;
  private pressed = false;
  constructor(scene: Phaser.Scene, x: number, y: number, protected glyph: Glyph, onTap: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    const d = opts.w ?? ICON;
    this.ring = scene.add.graphics();
    this.glyphG = scene.add.graphics();
    this.hit = scene.add.zone(0, 0, Math.max(d, 96), Math.max(d, 96));
    if (opts.name) this.hit.setName(opts.name);
    this.add([this.ring, this.glyphG, this.hit]);
    this.setSize(d, d);
    this.drawFace(d, true);
    this.hit.setInteractive({ useHandCursor: true });
    this.hit.on('pointerdown', () => this.press(true));
    this.hit.on('pointerout', () => this.press(false));
    this.hit.on('pointerup', () => {
      if (!this.pressed) return;
      this.press(false);
      if (!opts.silent) sfx.ui();
      onTap();
    });
    scene.add.existing(this);
  }
  protected drawFace(d: number, on: boolean): void {
    const r = d / 2;
    this.ring.clear();
    this.ring.fillStyle(C.abyss, 0.45).fillCircle(0, 4, r);
    this.ring.fillStyle(C.deep, 1).fillCircle(0, 0, r);
    this.ring.lineStyle(3, C.cyan, on ? 1 : 0.4).strokeCircle(0, 0, r - 1.5);
    this.ring.lineStyle(3, C.white, 0.1).beginPath().arc(0, 0, r - 10, Math.PI * 1.15, Math.PI * 1.75).strokePath();
    this.glyphG.clear();
    drawGlyph(this.glyphG, this.glyph, C.foam, d / ICON);
    this.glyphG.setAlpha(on ? 1 : 0.45);
  }
  private press(on: boolean): void {
    if (this.pressed === on) return;
    this.pressed = on;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({ targets: this, scale: on ? 0.92 : 1, duration: 70, ease: EASE.ui });
  }
}

/** A round icon button. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, glyph: Glyph, onTap: () => void, opts: ButtonOpts = {}): IconButton {
  return new IconButton(scene, x, y, glyph, onTap, opts);
}

// ---------------------------------------------------------------- settings and records (kit Store)
export interface Settings { sound: boolean; music: boolean; vibe: boolean }
export type SettingKey = keyof Settings;
const settingsStore = new Store<Settings>('rare-answer-dive.settings', { sound: true, music: true, vibe: true });
let current: Settings = settingsStore.load();

/** The saved sound / music / vibration settings. */
export function settings(): Readonly<Settings> { return current; }

/** Change one setting and save it (music starts / stops right away). */
export function setSetting(key: SettingKey, on: boolean): void {
  current = settingsStore.update({ [key]: on } as Partial<Settings>);
  if (key === 'music') { if (on) startMusic(); else stopMusic(); }
  if (key === 'vibe' && on) buzz(20);
}

export function toggleSetting(key: SettingKey): boolean { setSetting(key, !current[key]); return current[key]; }

/** Best depth record. `records.load().best`, `records.update({ best })`. */
export const records = new Store<{ best: number; dives: number }>('rare-answer-dive.records', { best: 0, dives: 0 });

/** Vibrate if the player allows it. */
export function buzz(ms: number | number[]): void { if (current.vibe) vibrate(ms); }

// ---------------------------------------------------------------- toggles, back to hub, pause overlay
const GLYPH_OF: Record<SettingKey, Glyph> = { sound: 'sound', music: 'music', vibe: 'vibe' };

/** A round toggle bound to a saved setting (named 'sound' / 'music' / 'vibe'); off = dim with a coral slash. */
export class ToggleButton extends IconButton {
  private slash: Phaser.GameObjects.Graphics;
  constructor(scene: Phaser.Scene, x: number, y: number, readonly key: SettingKey, d = ICON) {
    super(scene, x, y, GLYPH_OF[key], () => { toggleSetting(key); this.refresh(); }, { name: key, w: d });
    this.slash = scene.add.graphics();
    this.addAt(this.slash, 2);
    this.refresh();
  }
  refresh(): this {
    const on = settings()[this.key];
    const d = this.width;
    this.drawFace(d, on);
    this.slash.clear();
    if (!on) {
      const k = d * 0.26;
      this.slash.lineStyle(6, C.deep, 1).lineBetween(-k, -k, k, k);
      this.slash.lineStyle(4, C.coral, 1).lineBetween(-k, -k, k, k);
    }
    return this;
  }
}

export function toggleButton(scene: Phaser.Scene, x: number, y: number, key: SettingKey, d = ICON): ToggleButton {
  return new ToggleButton(scene, x, y, key, d);
}

/** Sound, music, vibration: one row of equal round buttons centred on cx (width 3d + 2 gap). */
export function togglesRow(scene: Phaser.Scene, cx: number, y: number, d = ICON, gap = 28): Phaser.GameObjects.Container {
  const step = d + gap;
  const row = scene.add.container(cx, y);
  (['sound', 'music', 'vibe'] as SettingKey[]).forEach((k, i) => row.add(toggleButton(scene, (i - 1) * step, 0, k, d)));
  return row;
}

/** The title's back-to-hub button, top left inside the 24 edge (named 'hub'); null outside the hub. */
export function backToHubButton(scene: Phaser.Scene): IconButton | null {
  if (!inHub()) return null;
  return iconButton(scene, EDGE + ICON / 2, EDGE + ICON / 2, 'back', () => exitToHub(), { name: 'hub' });
}

export interface PauseOverlay {
  root: Phaser.GameObjects.Container;
  resume: PillButton;
  home: PillButton;
  /** Remove the overlay (does not call onResume). */
  close(): void;
}

/**
 * The pause overlay: abyss scrim at 80% (swallows taps), a porthole-ring panel with "Paused", Resume
 * (main, named 'resume') and Home (secondary, named 'home') at the SAME size (PAIR_BTN), and the three
 * toggles as one row of equal round buttons. Sits at depth 1000, fixed to the camera. Fits H 1000+.
 * The play scene wires Back: open -> pauseOverlay(...); Back while open -> its own resume.
 */
export function pauseOverlay(scene: Phaser.Scene, opts: { onResume: () => void; onHome: () => void; title?: string }): PauseOverlay {
  const cx = W / 2;
  const cy = H / 2;
  const root = scene.add.container(0, 0).setDepth(1000).setScrollFactor(0);
  const scrim = scene.add.rectangle(cx, cy, W, H, C.abyss, 0.8).setInteractive();
  const r = Math.min(300, (H - EDGE * 2) / 2, (W - EDGE * 2) / 2);
  const ring = porthole(scene, cx, cy, r, 0.95);
  const title = label(scene, cx, cy - r * 0.6, opts.title ?? 'Paused', { size: 52 });
  let done = false;
  const close = () => { if (done) return; done = true; root.destroy(); };
  const resume = mainButton(scene, cx, cy - r * 0.22, 'Resume', () => { close(); opts.onResume(); }, { ...PAIR_BTN, name: 'resume' });
  const home = secondaryButton(scene, cx, cy + r * 0.17, 'Home', () => { close(); opts.onHome(); }, { ...PAIR_BTN, name: 'home' });
  const toggles = togglesRow(scene, cx, cy + r * 0.56, 88, 24);
  root.add([scrim, ring, title, resume, home, toggles]);
  root.setAlpha(0);
  scene.tweens.add({ targets: root, alpha: 1, duration: UI_MS, ease: EASE.ui });
  return { root, resume, home, close };
}

// ---------------------------------------------------------------- backdrop
const WATER_KEY = 'style-water';

/** Water colour at depth t (0 = surface, 1 = abyss), for tints and fog. */
export function waterColour(t: number): number {
  const k = Phaser.Math.Clamp(t, 0, 1);
  const lerp = (a: number, b: number, u: number) => {
    const ca = Phaser.Display.Color.IntegerToColor(a);
    const cb = Phaser.Display.Color.IntegerToColor(b);
    const o = Phaser.Display.Color.Interpolate.ColorWithColor(ca, cb, 100, Math.round(u * 100));
    return Phaser.Display.Color.GetColor(o.r, o.g, o.b);
  };
  return k < 0.4 ? lerp(C.shallows, C.deep, k / 0.4) : lerp(C.deep, C.abyss, (k - 0.4) / 0.6);
}

/** Bake the 3-stop water gradient (Shallows, Deep, Abyss) once into a canvas texture. */
export function bakeWater(scene: Phaser.Scene): string {
  if (scene.textures.exists(WATER_KEY)) return WATER_KEY;
  const tex = scene.textures.createCanvas(WATER_KEY, 4, 1024);
  if (!tex) return WATER_KEY;
  const ctx = tex.getContext();
  const grad = ctx.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, HEX.shallows);
  grad.addColorStop(0.4, HEX.deep);
  grad.addColorStop(1, HEX.abyss);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 4, 1024);
  tex.refresh();
  return WATER_KEY;
}

/**
 * The game's backdrop: the baked water gradient stretched to W x 3H (behind everything, depth -100)
 * with soft light shafts at 4%. Scroll it darker with setBackdropDepth(img, t). `t` starts at 0.
 */
export function addBackdrop(scene: Phaser.Scene, t = 0): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, bakeWater(scene)).setOrigin(0, 0).setDisplaySize(W, H * 3).setDepth(-100).setScrollFactor(0);
  setBackdropDepth(img, t);
  const shafts = scene.add.graphics().setDepth(-99).setScrollFactor(0).setBlendMode(Phaser.BlendModes.ADD);
  shafts.fillStyle(C.foam, 0.04);
  for (const [x0, w0] of [[120, 70], [330, 110], [560, 80]] as const) {
    shafts.fillPoints([
      new Phaser.Math.Vector2(x0, -10), new Phaser.Math.Vector2(x0 + w0, -10),
      new Phaser.Math.Vector2(x0 + w0 * 2.2 - 60, H * 0.75), new Phaser.Math.Vector2(x0 - 60, H * 0.75),
    ], true);
  }
  scene.tweens.add({ targets: shafts, x: 24, alpha: 0.6, duration: 5200, yoyo: true, repeat: -1, ease: EASE.drift });
  img.setData('shafts', shafts);
  return img;
}

/** Scroll the backdrop to depth t (0 surface .. 1 abyss); pass `ms` to glide (visual only). */
export function setBackdropDepth(img: Phaser.GameObjects.Image, t: number, ms = 0): void {
  const y = -Phaser.Math.Clamp(t, 0, 1) * H * 2;
  const shafts = img.getData('shafts') as Phaser.GameObjects.Graphics | undefined;
  const fade = 1 - Phaser.Math.Clamp(t * 1.6, 0, 1);
  if (ms > 0) {
    img.scene.tweens.add({ targets: img, y, duration: ms, ease: EASE.drift });
    if (shafts) img.scene.tweens.add({ targets: shafts, scaleY: 1, alpha: fade, duration: ms });
  } else {
    img.y = y;
    if (shafts) shafts.alpha = fade;
  }
}

// ---------------------------------------------------------------- Web Audio
type Ctor = typeof AudioContext;
let ac: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let hubPaused = false;

function ctx(): AudioContext | null {
  if (!ac) {
    const A: Ctor | undefined = window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext;
    if (!A) return null;
    try { ac = new A(); } catch { return null; }
    sfxBus = ac.createGain();
    sfxBus.gain.value = 0.55;
    sfxBus.connect(ac.destination);
    const unlock = () => { if (ac && ac.state === 'suspended' && !hubPaused) void ac.resume().catch(() => undefined); };
    window.addEventListener('pointerdown', unlock, true);
    window.addEventListener('keydown', unlock, true);
    document.addEventListener('visibilitychange', () => {
      if (!ac) return;
      if (document.hidden) void ac.suspend().catch(() => undefined);
      else if (!hubPaused) void ac.resume().catch(() => undefined);
    });
  }
  if (ac.state === 'suspended' && !hubPaused && !document.hidden) void ac.resume().catch(() => undefined);
  return ac;
}

function noise(a: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

interface ToneOpts { at?: number; attack?: number; vibrato?: [number, number]; out?: AudioNode; exp?: boolean }

/** One shaped oscillator: f0 -> f1 glide over dur seconds. */
function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, o: ToneOpts = {}): void {
  const a = ctx();
  if (!a || !sfxBus || !current.sound) return;
  const t = a.currentTime + (o.at ?? 0);
  const osc = a.createOscillator();
  const g = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const atk = o.attack ?? 0.008;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (o.vibrato) {
    const lfo = a.createOscillator();
    const lg = a.createGain();
    lfo.frequency.value = o.vibrato[0];
    lg.gain.value = o.vibrato[1];
    lfo.connect(lg).connect(osc.frequency);
    lfo.start(t); lfo.stop(t + dur + 0.05);
  }
  osc.connect(g).connect(o.out ?? sfxBus);
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

/** A lowpassed echo send (delay seconds, feedback) that dies away; returns the input node. */
function echo(a: AudioContext, delay: number, fb: number, cutoff: number, life: number): AudioNode {
  const input = a.createGain();
  const d = a.createDelay(1);
  const f = a.createBiquadFilter();
  const g = a.createGain();
  d.delayTime.value = delay;
  f.type = 'lowpass'; f.frequency.value = cutoff;
  g.gain.value = fb;
  input.connect(sfxBus!);
  input.connect(d); d.connect(f); f.connect(g); g.connect(d); f.connect(sfxBus!);
  window.setTimeout(() => { try { input.disconnect(); g.disconnect(); f.disconnect(); d.disconnect(); } catch { /* gone */ } }, life * 1000);
  return input;
}

/** Filtered noise burst (bubbles, whoosh). */
function hiss(dur: number, vol: number, f0: number, f1: number, at = 0, q = 1): void {
  const a = ctx();
  if (!a || !sfxBus || !current.sound) return;
  const t = a.currentTime + at;
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const f = a.createBiquadFilter();
  f.type = 'bandpass'; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t);
  f.frequency.exponentialRampToValueAtTime(f1, t + dur);
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + dur * 0.2);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(sfxBus);
  src.start(t, Math.random()); src.stop(t + dur + 0.05);
}

/**
 * The game's sounds (all respect the Sound setting; call from taps, the context unlocks on first touch).
 *   pop    correct answer: sine 520 -> 880 glide + 1200 Hz blip
 *   rare   rare answer: triangle arpeggio E5 G#5 B5 E6 with lowpassed echo, then the dive boom
 *   wrong  decoy: sine 300 -> 140 with 7 Hz vibrato, quiet
 *   dive   the sub sinking: 110 Hz sub-boom + low water whoosh
 *   gem    treasure collected: bright triangle chime with echo and bubble fizz
 *   ping   sonar ping for a new prompt: 1000 Hz with a 180 ms delay tap
 *   over   game over: sawtooth 180 -> 70 through a closing lowpass
 *   ui     soft menu click (buttons play it by themselves)
 * Aliases for the generic set: tap = ui, success = pop, fail = wrong, win = rare.
 */
export const sfx = {
  pop(): void {
    tone('sine', 520, 880, 0.14, 0.32, { attack: 0.02 });
    tone('sine', 1200, 1200, 0.03, 0.18, { attack: 0.002 });
    hiss(0.08, 0.08, 2400, 900, 0, 3);
  },
  rare(): void {
    const a = ctx();
    if (!a || !current.sound) return;
    const out = echo(a, 0.25, 0.35, 1800, 2.5);
    [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, { at: i * 0.07, attack: 0.006, out }));
    tone('sine', 110, 82, 0.4, 0.5, { at: 0.3, attack: 0.03 });
  },
  wrong(): void {
    tone('sine', 300, 140, 0.26, 0.22, { attack: 0.01, vibrato: [7, 14] });
    hiss(0.12, 0.06, 900, 300, 0, 2);
  },
  dive(): void {
    tone('sine', 110, 70, 0.4, 0.45, { attack: 0.03 });
    hiss(0.6, 0.07, 600, 160, 0, 1.2);
  },
  gem(): void {
    const a = ctx();
    if (!a || !current.sound) return;
    const out = echo(a, 0.18, 0.3, 3000, 2);
    [987.77, 1318.51, 1975.53].forEach((f, i) => tone('triangle', f, f, 0.3, 0.18, { at: i * 0.06, out }));
    tone('sine', 2637, 2637, 0.25, 0.06, { at: 0.18, out });
    hiss(0.25, 0.05, 3000, 6000, 0.05, 4);
  },
  ping(): void {
    const a = ctx();
    if (!a || !current.sound) return;
    const out = echo(a, 0.18, 0.3, 2200, 2);
    tone('sine', 1000, 1000, 0.6, 0.16, { attack: 0.004, out });
  },
  over(): void {
    const a = ctx();
    if (!a || !sfxBus || !current.sound) return;
    const t = a.currentTime;
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(800, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.7);
    f.connect(sfxBus);
    tone('sawtooth', 180, 70, 0.7, 0.22, { attack: 0.02, out: f });
    window.setTimeout(() => { try { f.disconnect(); } catch { /* gone */ } }, 1200);
  },
  ui(): void {
    tone('sine', 880, 700, 0.05, 0.14, { attack: 0.003 });
  },
  tap(): void { sfx.ui(); },
  success(): void { sfx.pop(); },
  fail(): void { sfx.wrong(); },
  win(): void { sfx.rare(); },
};

// ---- music: slow 76 bpm pad, two detuned triangles per note, A minor to F, filtered-noise water bed.
interface Music { out: GainNode; filter: BiquadFilterNode; oscs: OscillatorNode[]; stops: AudioScheduledSourceNode[]; timer: number; next: number; chord: number }
let music: Music | null = null;
const CHORDS = [[110, 130.81, 164.81], [87.31, 110, 130.81]]; // Am, F
const BAR = (60 / 76) * 8; // two bars of 4 per chord
let depthCutoff = 1800;

/** Start the ambient loop (no-op if Music is off or it already plays). Safe before the first touch. */
export function startMusic(): void {
  if (music || !current.music) return;
  const a = ctx();
  if (!a) return;
  const out = a.createGain();
  out.gain.setValueAtTime(0.0001, a.currentTime);
  out.gain.linearRampToValueAtTime(1, a.currentTime + 2.5);
  const filter = a.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = depthCutoff;
  filter.connect(out).connect(a.destination);
  const pad = a.createGain();
  pad.gain.value = 0.035;
  pad.connect(filter);
  const oscs: OscillatorNode[] = [];
  for (let n = 0; n < 3; n++) {
    for (const det of [-7, 7]) {
      const o = a.createOscillator();
      o.type = 'triangle';
      o.detune.value = det;
      o.frequency.value = CHORDS[0][n];
      o.connect(pad);
      o.start();
      oscs.push(o);
    }
  }
  // slow swell on the pad
  const lfo = a.createOscillator();
  const lg = a.createGain();
  lfo.frequency.value = 76 / 60 / 8;
  lg.gain.value = 0.012;
  lfo.connect(lg).connect(pad.gain);
  lfo.start();
  // water bed
  const src = a.createBufferSource();
  src.buffer = noise(a); src.loop = true;
  const nf = a.createBiquadFilter();
  nf.type = 'lowpass'; nf.frequency.value = 420;
  const wave = a.createOscillator();
  const wg = a.createGain();
  wave.frequency.value = 0.09; wg.gain.value = 180;
  wave.connect(wg).connect(nf.frequency);
  const ng = a.createGain();
  ng.gain.value = 0.022;
  src.connect(nf).connect(ng).connect(filter);
  src.start(); wave.start();
  music = { out, filter, oscs, stops: [...oscs, lfo, src, wave], timer: 0, next: a.currentTime + BAR, chord: 0 };
  const m = music;
  m.timer = window.setInterval(() => {
    if (!ac) return;
    while (m.next < ac.currentTime + 1) {
      m.chord = (m.chord + 1) % CHORDS.length;
      const ch = CHORDS[m.chord];
      m.oscs.forEach((o, i) => o.frequency.setTargetAtTime(ch[Math.floor(i / 2)], m.next, 0.35));
      m.next += BAR;
    }
  }, 400);
}

/** Fade the ambient loop out and free it. */
export function stopMusic(): void {
  const m = music;
  if (!m || !ac) { music = null; return; }
  music = null;
  window.clearInterval(m.timer);
  const t = ac.currentTime;
  m.out.gain.cancelScheduledValues(t);
  m.out.gain.setValueAtTime(m.out.gain.value, t);
  m.out.gain.linearRampToValueAtTime(0.0001, t + 0.6);
  m.stops.forEach((s) => { try { s.stop(t + 0.7); } catch { /* stopped */ } });
  window.setTimeout(() => { try { m.out.disconnect(); } catch { /* gone */ } }, 900);
}

/** Deeper = darker music: lowpass from 1800 Hz at 0 m to 350 Hz at 1500 m. */
export function setMusicDepth(metres: number): void {
  const k = Phaser.Math.Clamp(metres / 1500, 0, 1);
  depthCutoff = 1800 * Math.pow(350 / 1800, k);
  if (music && ac) music.filter.frequency.setTargetAtTime(depthCutoff, ac.currentTime, 0.4);
}

const attached = new WeakSet<Phaser.Game>();
/**
 * Call once from any scene's create (title does it): silences all Web Audio on the kit's 'hub-pause'
 * and brings it back on 'hub-resume', and starts the music if it is on.
 */
export function attachAudio(scene: Phaser.Scene): void {
  const game = scene.game;
  if (!attached.has(game)) {
    attached.add(game);
    game.events.on('hub-pause', () => { hubPaused = true; if (ac) void ac.suspend().catch(() => undefined); });
    game.events.on('hub-resume', () => { hubPaused = false; if (ac) void ac.resume().catch(() => undefined); });
  }
  startMusic();
}
