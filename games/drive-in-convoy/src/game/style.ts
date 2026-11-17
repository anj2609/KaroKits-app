// Drive-In Convoy's own look and sound, from the style card "Neon Drive-In Night"
// (studio/styles/neon-drive-in-night.md). Plum-black night lot, round neon tubes with a soft halo,
// lime main buttons, script marquee type, Web Audio synth sounds and a surf-rock loop.
// Everything is Phaser Graphics + Text; ad sprites are only ever drawn from their own textures.
//
// EXPORTS (shared by the title / howto / over scenes and the play scene)
//   Palette:  C (numbers), HEX (css strings), toHex, shade, CAR_COLORS, carColor(index|id), PlateMark, CarColor
//   Type:     FONT_MARQUEE, FONT_UI, SIZE, MOTION, EDGE (24), BUTTON, label(), marquee(), scoreText()
//   Neon:     tubeRect, tubeCircle, tubeLine, starPoints, drawPlateMark, drawChevron, drawIcon(IconName)
//   Buttons:  NeonButton, mainButton, secondaryButton (460x120), iconButton (100, or {text:'?'}),
//             roundButton; each names its hit zone via `name` (checks tap by that name)
//   Settings: getSettings, setSetting, toggleSetting, buzz(ms) (vibration-aware), toggleButton, toggleRow
//   Panels:   panel (stub option), scrim, ratingStars, ribbon ("New best"), chip, rewardDisc (popcorn/coin
//             ad sprite on a disc), bulbs (convoy meter), nightLot (backdrop), bigScreen (poster frame), flicker
//   Pause:    pauseOverlay(scene, { onResume, onHome, title?, depth?, toggles? }) -> { box, resume, home, close }
//   Sound:    sfx.{tap, carOut (engine start), convoy(n) (rising chime + horn), blocked (horn bump), popcorn,
//             coin, success, jam (buzzer), fail, over, win}; startMusic, stopMusic (soft synth loop),
//             pauseAudio, resumeAudio, bindHubAudio(scene)
import * as Phaser from 'phaser';
import { H, W, Store, isBrandPicture, vibrate } from '../kit';

// ---------------------------------------------------------------- palette
export const C = {
  night: 0x120b26,      // background asphalt, scrim base
  screen: 0x2a1a55,     // big screen frame fill, panel faces
  stall: 0x4a3a7a,      // painted bay lines, dividers (decor only)
  lime: 0xc6ff3d,       // primary: main button face, convoy ring, hub colour
  limeShade: 0x7fb000,  // button under-layer, pressed
  rose: 0xff3d81,       // car A, danger / blocked flash
  cyan: 0x35e6ff,       // car B, links, popcorn glint
  amber: 0xffb020,      // car C, coins, score digits
  violet: 0x9b6bff,     // car D, secondary button outline
  mint: 0xf4fff0,       // car E (double ring), highlights
  cream: 0xfff4e0,      // all text on dark
  ink: 0x140a2a,        // text on lime / amber / cyan
  violetShade: 0x2c1858, // secondary button under-layer
  dim: 0x8a7ab8,        // switched-off icons
} as const;

/** CSS strings of the palette (for Text styles). */
export const HEX = {
  night: '#120B26', screen: '#2A1A55', stall: '#4A3A7A', lime: '#C6FF3D', limeShade: '#7FB000',
  rose: '#FF3D81', cyan: '#35E6FF', amber: '#FFB020', violet: '#9B6BFF', mint: '#F4FFF0',
  cream: '#FFF4E0', ink: '#140A2A', dim: '#8A7AB8',
} as const;

export const toHex = (c: number): string => '#' + c.toString(16).padStart(6, '0');

/** Darken (f < 1) or lighten (f > 1) a colour. */
export function shade(c: number, f: number): number {
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(f <= 1 ? v * f : v + (255 - v) * (f - 1))));
  return (ch((c >> 16) & 255) << 16) | (ch((c >> 8) & 255) << 8) | ch(c & 255);
}

export type PlateMark = 'dot' | 'bar' | 'triangle' | 'ring' | 'star';
export interface CarColor { index: number; id: string; name: string; color: number; hex: string; body: number; mark: PlateMark; }

/** The 5 car colours (card A..E). Colour is always carried by ring + plate mark + arrow, never by the sprite. */
export const CAR_COLORS: readonly CarColor[] = [
  { index: 0, id: 'red', name: 'Neon rose', color: C.rose, hex: HEX.rose, body: shade(C.rose, 0.32), mark: 'dot' },
  { index: 1, id: 'blue', name: 'Neon cyan', color: C.cyan, hex: HEX.cyan, body: shade(C.cyan, 0.28), mark: 'bar' },
  { index: 2, id: 'yellow', name: 'Marquee amber', color: C.amber, hex: HEX.amber, body: shade(C.amber, 0.3), mark: 'triangle' },
  { index: 3, id: 'purple', name: 'Violet', color: C.violet, hex: HEX.violet, body: shade(C.violet, 0.32), mark: 'ring' },
  { index: 4, id: 'green', name: 'Mint white', color: C.mint, hex: HEX.mint, body: 0x2d4a3c, mark: 'star' },
];

/** A car colour by index (0..4, wraps) or by id ('red', 'blue', 'yellow', 'purple', 'green'). */
export function carColor(c: number | string): CarColor {
  if (typeof c === 'number') return CAR_COLORS[((c % 5) + 5) % 5];
  return CAR_COLORS.find((k) => k.id === c || k.name === c) ?? CAR_COLORS[0];
}

// ---------------------------------------------------------------- type & motion
export const FONT_MARQUEE = '"Brush Script MT", "Segoe Script", "Snell Roundhand", cursive';
export const FONT_UI = '"Arial Rounded MT Bold", "Trebuchet MS", "Segoe UI", Roboto, sans-serif';
export const SIZE = { title: 96, button: 40, score: 72, combo: 56, body: 32, label: 28 } as const;

export const MOTION = {
  carOut: { ease: 'Cubic.easeIn', ms: 350 },
  convoyStagger: 60,
  ui: { ease: 'Cubic.easeOut', ms: 200 },
  callout: { ease: 'Back.easeOut', ms: 320 },
  press: 70,
  bump: { px: 10, ms: 140 },
} as const;

/** Edge margin every text and button keeps (hub rule: 24). */
export const EDGE = 24;
export const BUTTON = { w: 460, h: 120, icon: 100, round: 100 } as const;

export interface LabelOpts {
  size?: number; color?: string; font?: 'ui' | 'marquee'; caps?: boolean; spacing?: number;
  glow?: string; align?: 'left' | 'center' | 'right'; wrap?: number; originX?: number; originY?: number;
}

/** UI text (rounded sans, bold) or marquee script. Origin centre by default. */
export function label(scene: Phaser.Scene, x: number, y: number, text: string, o: LabelOpts = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, o.caps ? text.toUpperCase() : text, {
    fontFamily: o.font === 'marquee' ? FONT_MARQUEE : FONT_UI,
    fontSize: `${o.size ?? SIZE.label}px`,
    fontStyle: 'bold',
    color: o.color ?? HEX.cream,
    align: o.align ?? 'center',
    wordWrap: o.wrap ? { width: o.wrap, useAdvancedWrap: true } : undefined,
    padding: { x: 6, y: 6 },
  }).setOrigin(o.originX ?? 0.5, o.originY ?? 0.5);
  if (o.spacing ?? (o.caps ? 2 : 0)) t.setLetterSpacing(o.spacing ?? 2);
  if (o.glow) t.setShadow(0, 0, o.glow, 18, true, true);
  return t;
}

/** The script marquee type with a neon glow: only the game name and "Convoy x3" call-outs. */
export function marquee(scene: Phaser.Scene, x: number, y: number, text: string, size: number = SIZE.title, color: string = HEX.lime): Phaser.GameObjects.Text {
  return label(scene, x, y, text, { font: 'marquee', size, color, glow: color });
}

/** Amber score digits (HUD), left aligned by default. */
export function scoreText(scene: Phaser.Scene, x: number, y: number, value: number | string, size: number = SIZE.score, originX = 0): Phaser.GameObjects.Text {
  return label(scene, x, y, String(value), { size, color: HEX.amber, glow: HEX.amber, originX });
}

// ---------------------------------------------------------------- neon tubes
/** Rounded-rect neon tube centred on (x, y): halo 14 px wider at 18% under a solid stroke. */
export function tubeRect(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, r: number, color: number, width = 6): void {
  g.lineStyle(width + 14, color, 0.18).strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
  g.lineStyle(width, color, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, r);
}

export function tubeCircle(g: Phaser.GameObjects.Graphics, x: number, y: number, radius: number, color: number, width = 6): void {
  g.lineStyle(width + 14, color, 0.18).strokeCircle(x, y, radius);
  g.lineStyle(width, color, 1).strokeCircle(x, y, radius);
}

export function tubeLine(g: Phaser.GameObjects.Graphics, x1: number, y1: number, x2: number, y2: number, color: number, width = 6): void {
  g.lineStyle(width + 14, color, 0.18).lineBetween(x1, y1, x2, y2);
  g.fillStyle(color, 0.18).fillCircle(x1, y1, (width + 14) / 2).fillCircle(x2, y2, (width + 14) / 2);
  g.lineStyle(width, color, 1).lineBetween(x1, y1, x2, y2);
  g.fillStyle(color, 1).fillCircle(x1, y1, width / 2).fillCircle(x2, y2, width / 2); // round caps
}

/** 5-point star polygon. */
export function starPoints(x: number, y: number, outer: number, inner = outer * 0.45): Phaser.Math.Vector2[] {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? inner : outer;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * r, y + Math.sin(a) * r));
  }
  return pts;
}

/** The colour-blind plate mark of a car colour (rose dot, cyan bar, amber triangle, violet ring, mint star). */
export function drawPlateMark(g: Phaser.GameObjects.Graphics, mark: PlateMark, x: number, y: number, s: number, color: number): void {
  g.fillStyle(color, 1);
  switch (mark) {
    case 'dot': g.fillCircle(x, y, s * 0.42); break;
    case 'bar': g.fillRoundedRect(x - s * 0.5, y - s * 0.18, s, s * 0.36, s * 0.16); break;
    case 'triangle': g.fillTriangle(x, y - s * 0.46, x + s * 0.5, y + s * 0.4, x - s * 0.5, y + s * 0.4); break;
    case 'ring': g.lineStyle(Math.max(3, s * 0.16), color, 1).strokeCircle(x, y, s * 0.36); break;
    case 'star': g.fillPoints(starPoints(x, y, s * 0.52), true); break;
  }
}

/** Roof / plate chevron pointing along `angle` (radians, 0 = right), centred on (x, y). */
export function drawChevron(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, angle: number, color: number = C.cream, width = 6): void {
  const c = Math.cos(angle), s = Math.sin(angle);
  const p = (dx: number, dy: number) => ({ x: x + dx * c - dy * s, y: y + dx * s + dy * c });
  const tip = p(size * 0.45, 0), a = p(-size * 0.35, -size * 0.55), b = p(-size * 0.35, size * 0.55);
  g.lineStyle(width, color, 1).lineBetween(a.x, a.y, tip.x, tip.y).lineBetween(b.x, b.y, tip.x, tip.y);
  g.fillStyle(color, 1).fillCircle(a.x, a.y, width / 2).fillCircle(b.x, b.y, width / 2).fillCircle(tip.x, tip.y, width / 2);
}

// ---------------------------------------------------------------- icons
export type IconName = 'pause' | 'play' | 'back' | 'home' | 'retry' | 'next' | 'levels' | 'close' | 'lock' | 'sound' | 'music' | 'vibration';

/** A cream line icon centred on (0, 0) in a box of `s`. */
export function drawIcon(g: Phaser.GameObjects.Graphics, icon: IconName, s: number, color: number = C.cream): void {
  const u = s / 100;
  g.fillStyle(color, 1).lineStyle(8 * u, color, 1);
  switch (icon) {
    case 'pause': g.fillRoundedRect(-22 * u, -26 * u, 15 * u, 52 * u, 6 * u).fillRoundedRect(7 * u, -26 * u, 15 * u, 52 * u, 6 * u); break;
    case 'play': g.fillTriangle(-16 * u, -28 * u, 28 * u, 0, -16 * u, 28 * u); break;
    case 'back': drawChevron(g, -4 * u, 0, 44 * u, Math.PI, color, 9 * u); break;
    case 'next': drawChevron(g, -8 * u, 0, 40 * u, 0, color, 9 * u); drawChevron(g, 14 * u, 0, 40 * u, 0, color, 9 * u); break;
    case 'close':
      g.lineBetween(-20 * u, -20 * u, 20 * u, 20 * u).lineBetween(20 * u, -20 * u, -20 * u, 20 * u); break;
    case 'home':
      g.fillTriangle(-32 * u, -2 * u, 0, -30 * u, 32 * u, -2 * u);
      g.fillRoundedRect(-22 * u, -4 * u, 44 * u, 32 * u, 4 * u);
      g.fillStyle(C.night, 1).fillRoundedRect(-7 * u, 8 * u, 14 * u, 20 * u, 3 * u); break;
    case 'retry':
      g.beginPath(); g.arc(0, 0, 24 * u, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(230), false); g.strokePath();
      g.fillTriangle(8 * u, -34 * u, 26 * u, -12 * u, 2 * u, -10 * u); break;
    case 'levels':
      for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.fillRoundedRect(dx * 15 * u - 11 * u, dy * 15 * u - 11 * u, 22 * u, 22 * u, 5 * u);
      break;
    case 'lock':
      g.lineStyle(7 * u, color, 1);
      g.beginPath(); g.arc(0, -8 * u, 14 * u, Math.PI, 0, false); g.strokePath();
      g.fillRoundedRect(-22 * u, -8 * u, 44 * u, 34 * u, 6 * u); break;
    case 'sound':
      g.fillRect(-30 * u, -11 * u, 14 * u, 22 * u);
      g.fillTriangle(-20 * u, -11 * u, -2 * u, -27 * u, -2 * u, 27 * u).fillTriangle(-20 * u, -11 * u, -20 * u, 11 * u, -2 * u, 27 * u);
      g.lineStyle(6 * u, color, 1);
      g.beginPath(); g.arc(2 * u, 0, 14 * u, -0.9, 0.9, false); g.strokePath();
      g.beginPath(); g.arc(2 * u, 0, 26 * u, -0.9, 0.9, false); g.strokePath(); break;
    case 'music':
      g.fillEllipse(-12 * u, 18 * u, 24 * u, 18 * u);
      g.fillRect(-3 * u, -28 * u, 7 * u, 46 * u);
      g.fillTriangle(4 * u, -28 * u, 24 * u, -14 * u, 4 * u, -8 * u); break;
    case 'vibration':
      g.lineStyle(6 * u, color, 1).strokeRoundedRect(-14 * u, -28 * u, 28 * u, 56 * u, 6 * u);
      g.lineBetween(-26 * u, -14 * u, -26 * u, 14 * u).lineBetween(26 * u, -14 * u, 26 * u, 14 * u);
      g.lineBetween(-36 * u, -8 * u, -36 * u, 8 * u).lineBetween(36 * u, -8 * u, 36 * u, 8 * u); break;
  }
}

// ---------------------------------------------------------------- buttons
export type ButtonKind = 'main' | 'secondary' | 'icon' | 'round';
export interface ButtonOpts {
  /** Name the checks tap it by (set on the interactive hit zone). */
  name: string;
  onTap: () => void;
  text?: string;
  icon?: IconName;
  /** Width / height (main + secondary; default 460 x 120) or size (icon + round; default 100). */
  w?: number; h?: number; size?: number;
  /** Tube colour of secondary / icon / round buttons (default violet). */
  accent?: number;
  /** Label size (default 40, caps). */
  textSize?: number;
  /** Play the tap sound on press (default true). */
  sound?: boolean;
}

/** One neon button: under-layer, a face that drops 6 px in 70 ms when pressed, a hit zone >= 88. */
export class NeonButton extends Phaser.GameObjects.Container {
  readonly hit: Phaser.GameObjects.Zone;
  readonly bw: number;
  readonly bh: number;
  private readonly under: Phaser.GameObjects.Graphics;
  private readonly face: Phaser.GameObjects.Container;
  private readonly skin: Phaser.GameObjects.Graphics;
  private readonly art: Phaser.GameObjects.Graphics;
  private text?: Phaser.GameObjects.Text;
  private down = false;
  private enabled = true;
  private dimmed = false;
  private accent: number;

  constructor(scene: Phaser.Scene, x: number, y: number, readonly kind: ButtonKind, private readonly opts: ButtonOpts) {
    super(scene, x, y);
    const round = kind === 'icon' || kind === 'round';
    this.bw = round ? opts.size ?? BUTTON.icon : opts.w ?? BUTTON.w;
    this.bh = round ? opts.size ?? BUTTON.icon : opts.h ?? BUTTON.h;
    this.accent = opts.accent ?? C.violet;
    this.under = scene.add.graphics();
    this.skin = scene.add.graphics();
    this.art = scene.add.graphics();
    this.face = scene.add.container(0, 0, [this.skin, this.art]);
    const txt = opts.text ?? (opts.icon ? undefined : '');
    if (txt !== undefined) {
      const big = kind === 'main' || kind === 'secondary';
      this.text = label(scene, 0, 0, txt, {
        size: opts.textSize ?? (big ? SIZE.button : Math.round(this.bh * 0.5)),
        caps: big, color: kind === 'main' ? HEX.ink : HEX.cream,
      });
      this.face.add(this.text);
    }
    this.hit = scene.add.zone(0, 0, Math.max(88, this.bw), Math.max(88, this.bh)).setName(opts.name);
    this.hit.setInteractive({ useHandCursor: true });
    this.add([this.under, this.face, this.hit]);
    this.redraw();
    this.hit.on('pointerdown', () => {
      if (!this.enabled) return;
      this.down = true;
      if (opts.sound !== false) sfx.tap();
      this.press(true);
    });
    this.hit.on('pointerout', () => { if (this.down) { this.down = false; this.press(false); } });
    this.hit.on('pointerup', () => {
      if (!this.down || !this.enabled) return;
      this.down = false;
      this.press(false);
      opts.onTap();
    });
    scene.add.existing(this);
  }

  private press(on: boolean): void {
    this.scene.tweens.killTweensOf(this.face);
    this.scene.tweens.add({ targets: this.face, y: on ? 6 : 0, duration: MOTION.press, ease: 'Cubic.easeOut' });
  }

  private redraw(): void {
    const { bw: w, bh: h, under: u, skin: g, art } = this;
    u.clear(); g.clear(); art.clear();
    const lit = this.dimmed ? C.stall : this.accent;
    switch (this.kind) {
      case 'main': {
        const r = Math.min(30, h / 3);
        u.fillStyle(C.limeShade, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, r);
        g.fillStyle(C.lime, 0.18).fillRoundedRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16, r + 8);
        g.fillStyle(C.lime, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
        g.fillStyle(0xe6ff9e, 0.7).fillRoundedRect(-w / 2 + 18, -h / 2 + 10, w - 36, 8, 4);
        break;
      }
      case 'secondary': {
        const r = Math.min(30, h / 3);
        u.fillStyle(C.violetShade, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, r);
        g.fillStyle(C.night, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
        tubeRect(g, 0, 0, w - 4, h - 4, r, lit, 4);
        break;
      }
      case 'icon': {
        u.fillStyle(C.violetShade, 1).fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 24);
        g.fillStyle(C.night, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 24);
        tubeRect(g, 0, 0, w - 4, h - 4, 24, lit, 4);
        break;
      }
      case 'round': {
        u.fillStyle(C.violetShade, 1).fillCircle(0, 6, w / 2);
        g.fillStyle(C.night, 1).fillCircle(0, 0, w / 2);
        tubeCircle(g, 0, 0, w / 2 - 3, lit, 4);
        break;
      }
    }
    if (this.opts.icon) {
      const ic = this.dimmed ? C.dim : this.kind === 'main' ? C.ink : C.cream;
      const s = this.kind === 'main' || this.kind === 'secondary' ? h * 0.7 : w * 0.72;
      drawIcon(art, this.opts.icon, s, ic);
      if (this.dimmed) art.lineStyle(7, C.rose, 1).lineBetween(-s * 0.4, s * 0.4, s * 0.4, -s * 0.4);
    }
    this.text?.setColor(this.dimmed ? HEX.dim : this.kind === 'main' ? HEX.ink : HEX.cream);
  }

  setLabel(text: string): this { this.text?.setText(this.kind === 'main' || this.kind === 'secondary' ? text.toUpperCase() : text); return this; }
  setAccent(color: number): this { this.accent = color; this.redraw(); return this; }
  /** Toggle look: off = stall-line tube, dimmed icon with a rose slash. */
  setOff(off: boolean): this { this.dimmed = off; this.redraw(); return this; }
  setEnabled(on: boolean): this {
    this.enabled = on;
    this.setAlpha(on ? 1 : 0.45);
    if (on) this.hit.setInteractive({ useHandCursor: true }); else this.hit.disableInteractive();
    return this;
  }
}

/** Lime main button, ink caps label (Play, Resume, Next, Again). */
export const mainButton = (scene: Phaser.Scene, x: number, y: number, text: string, name: string, onTap: () => void, o: Partial<ButtonOpts> = {}) =>
  new NeonButton(scene, x, y, 'main', { ...o, text, name, onTap });

/** Night-lot button with a violet tube, cream caps label (Home, Levels). */
export const secondaryButton = (scene: Phaser.Scene, x: number, y: number, text: string, name: string, onTap: () => void, o: Partial<ButtonOpts> = {}) =>
  new NeonButton(scene, x, y, 'secondary', { ...o, text, name, onTap });

/** 100 x 100 rounded-square icon button (pause, back-to-hub, help '?' with text). */
export const iconButton = (scene: Phaser.Scene, x: number, y: number, icon: IconName | { text: string }, name: string, onTap: () => void, o: Partial<ButtonOpts> = {}) =>
  new NeonButton(scene, x, y, 'icon', typeof icon === 'string' ? { ...o, icon, name, onTap } : { ...o, text: icon.text, name, onTap });

/** Round icon button (equal circles, used for the toggles). */
export const roundButton = (scene: Phaser.Scene, x: number, y: number, icon: IconName, name: string, onTap: () => void, o: Partial<ButtonOpts> = {}) =>
  new NeonButton(scene, x, y, 'round', { ...o, icon, name, onTap });

// ---------------------------------------------------------------- settings
export interface Settings { sound: boolean; music: boolean; vibration: boolean; }
export type SettingKey = keyof Settings;
const settingsStore = new Store<Settings>('drive-in-convoy.settings', { sound: true, music: true, vibration: true });
let current: Settings = settingsStore.load();

export const getSettings = (): Settings => ({ ...current });
export function setSetting(key: SettingKey, on: boolean): Settings {
  current = settingsStore.update({ [key]: on } as Partial<Settings>);
  if (key === 'music') { if (on) startMusic(); else stopMusic(); }
  return getSettings();
}
export const toggleSetting = (key: SettingKey): boolean => setSetting(key, !current[key])[key];

/** Vibrate if the player left vibration on. */
export function buzz(ms: number | number[] = 30): void { if (current.vibration) vibrate(ms); }

const TOGGLE_ICON: Record<SettingKey, IconName> = { sound: 'sound', music: 'music', vibration: 'vibration' };
const TOGGLE_ACCENT: Record<SettingKey, number> = { sound: C.cyan, music: C.amber, vibration: C.rose };

/** A round toggle for one setting, named 'sound' / 'music' / 'vibration'. */
export function toggleButton(scene: Phaser.Scene, x: number, y: number, key: SettingKey, size: number = BUTTON.round): NeonButton {
  const b: NeonButton = new NeonButton(scene, x, y, 'round', {
    name: key, icon: TOGGLE_ICON[key], accent: TOGGLE_ACCENT[key], size,
    onTap: () => { const on = toggleSetting(key); b.setOff(!on); if (key === 'vibration' && on) buzz(40); },
  });
  return b.setOff(!current[key]);
}

/** Sound / music / vibration as ONE row of equal round buttons, centred on (cx, y). */
export function toggleRow(scene: Phaser.Scene, cx: number, y: number, size: number = BUTTON.round, gap = 36, keys: SettingKey[] = ['sound', 'music', 'vibration']): Phaser.GameObjects.Container {
  const span = keys.length * size + (keys.length - 1) * gap;
  const row = scene.add.container(cx, y);
  keys.forEach((k, i) => row.add(toggleButton(scene, -span / 2 + size / 2 + i * (size + gap), 0, k, size)));
  return row;
}

// ---------------------------------------------------------------- panels & marks
export interface PanelOpts { accent?: number; stub?: boolean; fill?: number; radius?: number; }

/** Screen-glow panel with a 4 px tube outline + halo; `stub` cuts ticket-stub notches at the sides. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, o: PanelOpts = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const accent = o.accent ?? C.violet, r = o.radius ?? 24;
  g.fillStyle(o.fill ?? C.screen, 1).fillRoundedRect(-w / 2, -h / 2, w, h, r);
  tubeRect(g, 0, 0, w, h, r, accent, 4);
  if (o.stub) {
    const ny = -h / 2 + Math.min(h * 0.32, 150);
    for (const side of [-1, 1]) {
      const cx = side * w / 2;
      g.fillStyle(C.night, 1).fillCircle(cx, ny, 16 + 9);
      g.lineStyle(4 + 14, accent, 0.18);
      g.beginPath(); g.arc(cx, ny, 16, side < 0 ? -Math.PI / 2 : Math.PI / 2, side < 0 ? Math.PI / 2 : Math.PI * 1.5, false); g.strokePath();
      g.lineStyle(4, accent, 1);
      g.beginPath(); g.arc(cx, ny, 16, side < 0 ? -Math.PI / 2 : Math.PI / 2, side < 0 ? Math.PI / 2 : Math.PI * 1.5, false); g.strokePath();
    }
    // the stub's perforation: a dashed line between the notches
    g.lineStyle(3, C.stall, 1);
    for (let px = -w / 2 + 34; px < w / 2 - 34; px += 22) g.lineBetween(px, ny, px + 10, ny);
  }
  return g;
}

/** Full-screen Night-lot scrim (80%) that swallows taps. */
export function scrim(scene: Phaser.Scene, alpha = 0.8): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(W / 2, H / 2, W, H, C.night, alpha).setInteractive();
}

/** Result stars (HUD, not ad slots): `n` of `of` lit amber, the rest stall-line outlines. */
export function ratingStars(scene: Phaser.Scene, x: number, y: number, n: number, size = 56, of = 3, gap = 16): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const span = of * size + (of - 1) * gap;
  for (let i = 0; i < of; i++) {
    const sx = -span / 2 + size / 2 + i * (size + gap);
    const pts = starPoints(sx, 0, size / 2);
    if (i < n) {
      g.fillStyle(C.amber, 0.18).fillPoints(starPoints(sx, 0, size / 2 + 9), true);
      g.fillStyle(C.amber, 1).fillPoints(pts, true);
    } else {
      g.lineStyle(4, C.stall, 1).strokePoints(pts, true, true);
    }
  }
  return g;
}

/** Amber swallow-tail ribbon with an ink caps label ("New best"). */
export function ribbon(scene: Phaser.Scene, x: number, y: number, text = 'New best', w = 300, h = 60): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  const tail = 26;
  g.fillStyle(shade(C.amber, 0.6), 1)
    .fillTriangle(-w / 2 - tail, -h / 2 + 10, -w / 2 + 10, -h / 2 + 10, -w / 2 + 10, h / 2 + 10)
    .fillTriangle(-w / 2 - tail, -h / 2 + 10, -w / 2 - tail + 18, h / 4, -w / 2 - tail, h / 2 + 10)
    .fillTriangle(w / 2 + tail, -h / 2 + 10, w / 2 - 10, -h / 2 + 10, w / 2 - 10, h / 2 + 10)
    .fillTriangle(w / 2 + tail, -h / 2 + 10, w / 2 + tail - 18, h / 4, w / 2 + tail, h / 2 + 10);
  g.fillStyle(C.amber, 0.18).fillRoundedRect(-w / 2 - 8, -h / 2 - 8, w + 16, h + 16, 14);
  g.fillStyle(C.amber, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 8);
  return scene.add.container(x, y, [g, label(scene, 0, 0, text, { size: 30, caps: true, color: HEX.ink })]);
}

/** Ticket-stub chip (popcorn tally, best level): Screen glow, tube outline, two half-notches. */
export function chip(scene: Phaser.Scene, x: number, y: number, w: number, text: string, accent: number = C.cyan, h = 64): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(C.screen, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
  tubeRect(g, 0, 0, w, h, 14, accent, 3);
  g.fillStyle(C.night, 1).fillCircle(-w / 2, 0, 10).fillCircle(w / 2, 0, 10);
  const t = label(scene, 0, 0, text, { size: 28 });
  return scene.add.container(x, y, [g, t]).setData('text', t);
}

/**
 * An ad sprite (popcorn, coin) on a round Screen-glow disc with a thin tube ring, drawn from its own
 * texture at its slot size. The ring is dropped for a brand's own picture (the glow stays).
 */
export function rewardDisc(scene: Phaser.Scene, x: number, y: number, key: string, size = 96, accent: number = C.amber): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(accent, 0.16).fillCircle(0, 0, size * 0.62);
  g.fillStyle(C.screen, 1).fillCircle(0, 0, size * 0.54);
  if (!isBrandPicture(key)) tubeCircle(g, 0, 0, size * 0.54, accent, 3);
  const img = scene.add.image(0, 0, key).setDisplaySize(size * 0.86, size * 0.86);
  return scene.add.container(x, y, [g, img]).setData('image', img);
}

/** Convoy meter: `count` round bulbs that light lime. Call `.setLit(n)`. */
export function bulbs(scene: Phaser.Scene, x: number, y: number, count = 5, r = 14, gap = 18): Phaser.GameObjects.Graphics & { setLit(n: number, color?: number): void } {
  const g = scene.add.graphics({ x, y }) as Phaser.GameObjects.Graphics & { setLit(n: number, color?: number): void };
  const span = count * r * 2 + (count - 1) * gap;
  g.setLit = (n: number, color: number = C.lime) => {
    g.clear();
    for (let i = 0; i < count; i++) {
      const bx = -span / 2 + r + i * (r * 2 + gap);
      if (i < n) { g.fillStyle(color, 0.2).fillCircle(bx, 0, r + 8); g.fillStyle(color, 1).fillCircle(bx, 0, r); }
      else { g.fillStyle(C.night, 1).fillCircle(bx, 0, r); g.lineStyle(3, C.stall, 1).strokeCircle(bx, 0, r); }
    }
  };
  g.setLit(0);
  return g;
}

// ---------------------------------------------------------------- backdrop
/** Night lot: plum-black asphalt with a faint screen-glow sky, 2 px twinkling stars, faint bay lines low down. */
export function nightLot(scene: Phaser.Scene, o: { stars?: boolean; bays?: boolean } = {}): Phaser.GameObjects.Container {
  const g = scene.add.graphics();
  g.fillStyle(C.night, 1).fillRect(0, 0, W, H);
  for (let i = 0; i < 8; i++) g.fillStyle(C.screen, 0.09 * (1 - i / 8)).fillRect(0, i * H * 0.05, W, H * 0.05);
  const box = scene.add.container(0, 0, [g]);
  if (o.bays !== false) {
    const b = scene.add.graphics();
    b.lineStyle(4, C.stall, 0.35);
    const top = H * 0.78;
    for (let x = 60; x <= W - 60; x += 150) b.lineBetween(x, top, x, H - 40);
    for (let x = 40; x < W - 40; x += 48) b.lineBetween(x, top - 40, x + 24, top - 40);
    box.add(b);
  }
  if (o.stars !== false) {
    const rnd = new Phaser.Math.RandomDataGenerator(['drive-in-night']);
    for (let i = 0; i < 46; i++) {
      const s = scene.add.rectangle(rnd.between(EDGE, W - EDGE), rnd.between(EDGE, Math.round(H * 0.45)), 2, 2, i % 7 ? C.cream : C.cyan, rnd.realInRange(0.3, 0.9));
      box.add(s);
      if (i % 3 === 0) scene.tweens.add({ targets: s, alpha: 0.1, duration: rnd.between(900, 2200), yoyo: true, repeat: -1, delay: rnd.between(0, 2000) });
    }
  }
  return box;
}

/**
 * The big drive-in screen: a 3:2 Screen-glow frame on two short posts, tube outline, glow spill below,
 * holding the `poster` ad sprite at exactly its slot (inner) size. Centred on (x, y), `w` = outer width.
 */
export function bigScreen(scene: Phaser.Scene, x: number, y: number, w: number, posterKey = 'poster', accent: number = C.cyan): { box: Phaser.GameObjects.Container; poster: Phaser.GameObjects.Image; innerW: number; innerH: number } {
  const innerW = w - 28, innerH = Math.round(innerW * 2 / 3), h = innerH + 28;
  const g = scene.add.graphics();
  g.fillStyle(accent, 0.07).fillEllipse(0, h / 2 + 34, w * 1.1, 70); // glow spill on the lot
  g.fillStyle(C.stall, 1).fillRect(-w * 0.3 - 7, h / 2, 14, 34).fillRect(w * 0.3 - 7, h / 2, 14, 34);
  g.fillStyle(C.screen, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 20);
  tubeRect(g, 0, 0, w, h, 20, accent, 5);
  const poster = scene.add.image(0, 0, posterKey).setDisplaySize(innerW, innerH);
  const box = scene.add.container(x, y, [g, poster]);
  scene.tweens.add({ targets: poster, scale: poster.scale * 1.02, duration: 1500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return { box, poster, innerW, innerH };
}

/** Neon flicker: each target dips to 60% alpha for 80 ms at random 3 to 6 s intervals (max 6). */
export function flicker(scene: Phaser.Scene, targets: { alpha: number; active: boolean }[]): void {
  for (const t of targets.slice(0, 6)) {
    const base = t.alpha;
    const next = () => scene.time.delayedCall(Phaser.Math.Between(3000, 6000), () => {
      if (!t.active) return;
      t.alpha = base * 0.6;
      scene.time.delayedCall(80, () => { if (t.active) t.alpha = base; next(); });
    });
    next();
  }
}

// ---------------------------------------------------------------- pause overlay
export interface PauseOpts { onResume: () => void; onHome: () => void; title?: string; depth?: number; toggles?: boolean; }
export interface PauseOverlay { box: Phaser.GameObjects.Container; resume: NeonButton; home: NeonButton; close(): void; }

/**
 * The pause overlay: Night-lot scrim, a ticket-stub panel, "Intermission" in script, Resume (lime, named
 * 'resume'), sound / music / vibration as one row of equal round buttons, Home (secondary, named 'home').
 * Resume and Home are the SAME size (460 x 120). Resume closes the overlay, then calls onResume.
 * Fits 720 x 1000 and up (panel 620 tall, centred on H / 2).
 */
export function pauseOverlay(scene: Phaser.Scene, o: PauseOpts): PauseOverlay {
  const toggles = o.toggles !== false;
  const pw = 560, ph = toggles ? 640 : 500;
  const top = H / 2 - ph / 2;
  const box = scene.add.container(0, 0).setDepth(o.depth ?? 1000).setScrollFactor(0);
  box.add(scrim(scene));
  const card = scene.add.container(W / 2, H / 2);
  card.add(panel(scene, 0, 0, pw, ph, { accent: C.violet, stub: true }));
  const rel = (y: number) => y - H / 2;
  card.add(marquee(scene, 0, rel(top + 76), o.title ?? 'Intermission', 76, HEX.lime));
  let close = () => {};
  const resume = mainButton(scene, 0, rel(top + 236), 'Resume', 'resume', () => { close(); o.onResume(); });
  card.add(resume);
  let y = top + 236 + 60 + 44;
  if (toggles) { card.add(toggleRow(scene, 0, rel(y + 50))); y += 100 + 44; }
  const home = secondaryButton(scene, 0, rel(y + 60), 'Home', 'home', () => o.onHome());
  card.add(home);
  box.add(card);
  card.setScale(0.94).setAlpha(0);
  scene.tweens.add({ targets: card, scale: 1, alpha: 1, duration: MOTION.ui.ms, ease: MOTION.ui.ease });
  let closed = false;
  close = () => { if (!closed) { closed = true; box.destroy(); } };
  return { box, resume, home, close: () => close() };
}

// ---------------------------------------------------------------- sound (Web Audio synth)
type Wave = OscillatorType;
let ctx: AudioContext | null = null;
let sfxBus: GainNode | null = null;
let musicBus: GainNode | null = null;

function audio(): AudioContext | null {
  if (!ctx) {
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      const master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.55; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.16; musicBus.connect(master);
    } catch { ctx = null; return null; }
  }
  if (ctx.state === 'suspended' && !document.hidden) ctx.resume().catch(() => {});
  return ctx;
}

// Browsers start audio only after a gesture: unlock (and start the music) on the first touch.
if (typeof window !== 'undefined') {
  const unlock = () => {
    const a = audio();
    if (a && a.state !== 'suspended') { window.removeEventListener('pointerdown', unlock, true); window.removeEventListener('keydown', unlock, true); }
    if (current.music) startMusic();
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend().catch(() => {}); else ctx.resume().catch(() => {});
  });
}

/** Suspend / resume all game audio (e.g. on the kit's 'hub-pause' / 'hub-resume'). */
export function pauseAudio(): void { ctx?.suspend().catch(() => {}); }
export function resumeAudio(): void { if (ctx && !document.hidden) ctx.resume().catch(() => {}); }

interface ToneOpts { vol?: number; at?: number; lp?: number; lpEnd?: number; detune?: number; attack?: number; bus?: GainNode | null; }

function tone(type: Wave, f0: number, f1: number, dur: number, o: ToneOpts = {}): void {
  const a = audio();
  const bus = o.bus === undefined ? sfxBus : o.bus;
  if (!a || !bus) return;
  const t = a.currentTime + (o.at ?? 0);
  const osc = a.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  if (o.detune) osc.detune.value = o.detune;
  const g = a.createGain();
  const v = o.vol ?? 0.3, atk = o.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(v, t + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  let out: AudioNode = osc;
  if (o.lp) {
    const f = a.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(o.lp, t);
    if (o.lpEnd) f.frequency.exponentialRampToValueAtTime(o.lpEnd, t + dur);
    osc.connect(f); out = f;
  }
  out.connect(g); g.connect(bus);
  osc.start(t); osc.stop(t + dur + 0.05);
}

const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
const ARP = [72, 76, 79, 84, 88, 91, 96]; // C5 E5 G5 C6 E6 G6 C7

function play(fn: () => void): void { if (current.sound) fn(); }

/** The game's sound set. Every call respects the sound toggle. */
export const sfx = {
  /** Button / car tap. */
  tap: () => play(() => tone('triangle', 900, 700, 0.05, { vol: 0.16 })),
  /** A car pulls away: sawtooth 90 to 220 Hz, 260 ms, lowpass 700 Hz. */
  carOut: () => play(() => tone('sawtooth', 90, 220, 0.26, { vol: 0.14, lp: 700 })),
  /** Convoy of n: square arpeggio C5-E5-G5 plus one note per extra car, 70 ms each, then a 330 Hz horn. */
  convoy: (n = 3) => play(() => {
    const notes = Math.min(ARP.length, Math.max(3, n));
    for (let i = 0; i < notes; i++) tone('square', hz(ARP[i]), hz(ARP[i]), 0.09, { vol: 0.09, at: i * 0.07, lp: 3200 });
    tone('triangle', 330, 330, 0.2, { vol: 0.22, at: notes * 0.07 });
  }),
  /** Blocked: dull honk, square 160 Hz then 120 Hz, 90 ms each. */
  blocked: () => play(() => {
    tone('square', 160, 160, 0.09, { vol: 0.12, lp: 900 });
    tone('square', 120, 120, 0.09, { vol: 0.12, lp: 900, at: 0.09 });
  }),
  /** Popcorn blip: triangle 1320 Hz, 40 ms. */
  popcorn: () => play(() => tone('triangle', 1320, 1320, 0.04, { vol: 0.2 })),
  /** Coin: sine 988 to 1318 Hz, 120 ms. */
  coin: () => play(() => { tone('sine', 988, 988, 0.06, { vol: 0.22 }); tone('sine', 1318, 1318, 0.1, { vol: 0.22, at: 0.05 }); }),
  /** Generic success (a pair convoy, a level button). */
  success: () => play(() => { tone('square', hz(76), hz(76), 0.08, { vol: 0.08, lp: 3000 }); tone('square', hz(79), hz(79), 0.12, { vol: 0.08, lp: 3000, at: 0.07 }); }),
  /** Road jam: buzzer + horns. */
  jam: () => play(() => {
    tone('sawtooth', 110, 104, 0.45, { vol: 0.12, lp: 1200 });
    tone('square', 220, 220, 0.12, { vol: 0.08, lp: 1400, at: 0.05 });
    tone('square', 185, 185, 0.18, { vol: 0.08, lp: 1400, at: 0.2 });
  }),
  /** Generic fail (time's up): projector winding down, sawtooth 400 to 90 Hz, 700 ms, lowpass closing. */
  fail: () => play(() => tone('sawtooth', 400, 90, 0.7, { vol: 0.14, lp: 2400, lpEnd: 200 })),
  /** Game over (alias of fail). */
  over: () => play(() => tone('sawtooth', 400, 90, 0.7, { vol: 0.14, lp: 2400, lpEnd: 200 })),
  /** Lot cleared: a full arpeggio then a two-note horn. */
  win: () => play(() => {
    ARP.slice(0, 5).forEach((m, i) => tone('square', hz(m), hz(m), 0.12, { vol: 0.09, at: i * 0.08, lp: 3500 }));
    tone('triangle', 330, 330, 0.18, { vol: 0.22, at: 0.44 });
    tone('triangle', 440, 440, 0.32, { vol: 0.22, at: 0.62 });
  }),
};

// ---------------------------------------------------------------- music: 104 bpm surf-rock loop
const STEP = 60 / 104 / 2; // eighth notes
const LEAD = [
  64, 0, 67, 69, 71, 0, 69, 67, 64, 0, 67, 69, 71, 74, 71, 69,
  69, 0, 72, 74, 76, 0, 74, 72, 71, 0, 75, 0, 78, 76, 75, 71,
];
const BASS = [
  40, 0, 40, 47, 40, 0, 47, 0, 40, 0, 40, 47, 40, 0, 47, 0,
  45, 0, 45, 52, 45, 0, 52, 0, 47, 0, 47, 54, 47, 0, 54, 0,
];
let musicTimer: number | null = null;
let musicStep = 0;
let nextAt = 0;

function scheduleMusic(): void {
  const a = ctx;
  if (!a || !musicBus || a.state !== 'running') return;
  if (nextAt < a.currentTime - 0.1) nextAt = a.currentTime + 0.05;
  while (nextAt < a.currentTime + 0.35) {
    const at = nextAt - a.currentTime;
    const l = LEAD[musicStep % LEAD.length], b = BASS[musicStep % BASS.length];
    if (l) {
      tone('triangle', hz(l), hz(l), STEP * 0.95, { vol: 0.32, at, detune: -9, bus: musicBus, attack: 0.004 });
      tone('triangle', hz(l), hz(l), STEP * 0.95, { vol: 0.24, at, detune: 9, bus: musicBus, attack: 0.004 });
    }
    if (b) tone('sine', hz(b), hz(b), STEP * 1.6, { vol: 0.5, at, bus: musicBus, attack: 0.01 });
    musicStep++;
    nextAt += STEP;
  }
}

/** Start the ambient loop (only when music is on and audio is unlocked). */
export function startMusic(): void {
  if (!current.music || musicTimer !== null) return;
  const a = audio();
  if (!a) return;
  nextAt = a.currentTime + 0.1;
  musicTimer = window.setInterval(scheduleMusic, 120);
  scheduleMusic();
}

export function stopMusic(): void {
  if (musicTimer !== null) { window.clearInterval(musicTimer); musicTimer = null; }
}

/** Hook a scene's game into the kit's hub pause: audio stops with the app and comes back with it. */
export function bindHubAudio(scene: Phaser.Scene): void {
  const ev = scene.game.events;
  if (!ev.listeners("hub-pause").includes(pauseAudio)) {
    ev.on('hub-pause', pauseAudio);
    ev.on('hub-resume', resumeAudio);
  }
}
