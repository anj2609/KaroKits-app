// Seaside Stall Glass: the look and sound of Stripe Bottle Sand Art (style card seaside-stall-glass).
// Palette, type, label helper, buttons with press states, enamel-sign panels, awning, reward marks
// (stars, coin ring), settings saved with the kit's Store, a small Web Audio sound set and the pause overlay.
import * as Phaser from 'phaser';
import { H, Store, W, vibrate } from '../kit';

// ---------------------------------------------------------------- palette
export const C = {
  sea: 0x1f5fa8,
  seaDeep: 0x143f73,
  sky: 0xcfeff3,
  white: 0xffffff,
  sun: 0xffc83d,
  wood: 0xb7a58f,
  woodDark: 0x7c6b58,
  ink: 0x1b2a3a,
  coral: 0xef5b45,
  success: 0x2e9c5a,
  mud: 0x7a6652,
} as const;

/** Same colours as CSS strings for Text styles. */
export const CSS = {
  sea: '#1F5FA8',
  seaDeep: '#143F73',
  sky: '#CFEFF3',
  white: '#FFFFFF',
  sun: '#FFC83D',
  wood: '#B7A58F',
  woodDark: '#7C6B58',
  ink: '#1B2A3A',
  coral: '#EF5B45',
  success: '#2E9C5A',
} as const;

/** The pourable sands (card set) with the stamp that backs up the hue. */
export type Stamp = 'dot' | 'bar' | 'wave' | 'check' | 'ring' | 'star' | 'none';
export const SANDS: { name: string; color: number; stamp: Stamp }[] = [
  { name: 'red', color: 0xe8452f, stamp: 'dot' },
  { name: 'amber', color: 0xf5a524, stamp: 'bar' },
  { name: 'lemon', color: 0xf4e04d, stamp: 'wave' },
  { name: 'green', color: 0x58b368, stamp: 'check' },
  { name: 'teal', color: 0x2fa8c9, stamp: 'ring' },
  { name: 'violet', color: 0x7a5bc4, stamp: 'star' },
  { name: 'cream', color: 0xf2e8d5, stamp: 'none' },
];

/** Draw a sand stamp (dot, bar, wave ...) centred on (x, y) into a Graphics, size = width of the mark. */
export function drawStamp(g: Phaser.GameObjects.Graphics, stamp: Stamp, x: number, y: number, size: number, color: number = C.ink, alpha = 0.85): void {
  const r = size / 2;
  g.fillStyle(color, alpha).lineStyle(Math.max(2, size / 8), color, alpha);
  switch (stamp) {
    case 'dot': g.fillCircle(x, y, r * 0.55); break;
    case 'bar': g.fillRoundedRect(x - r, y - r * 0.2, size, r * 0.4, r * 0.2); break;
    case 'wave': {
      g.beginPath();
      for (let i = 0; i <= 12; i++) {
        const px = x - r + (size * i) / 12;
        const py = y + Math.sin((i / 12) * Math.PI * 2) * r * 0.35;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.strokePath();
      break;
    }
    case 'check':
      g.beginPath().moveTo(x - r * 0.7, y).lineTo(x - r * 0.15, y + r * 0.55).lineTo(x + r * 0.75, y - r * 0.55).strokePath();
      break;
    case 'ring': g.strokeCircle(x, y, r * 0.55); break;
    case 'star': starPath(g, x, y, r * 0.8, r * 0.35); g.fillPath(); break;
    default: break;
  }
}

// ---------------------------------------------------------------- type
export const FONT_DISPLAY = '"Gill Sans", "Gill Sans MT", Candara, "Trebuchet MS", system-ui, sans-serif';
export const FONT_SCRIPT = '"Segoe Script", "Brush Script MT", cursive';
export const FONT_BODY = '"Trebuchet MS", "Segoe UI", Roboto, sans-serif';

export const SIZE = { title: 104, score: 84, heading: 52, button: 40, body: 28, script: 34 } as const;

export type LabelKind = 'display' | 'body' | 'script';
export interface LabelOpts {
  kind?: LabelKind;
  size?: number;
  color?: string;
  origin?: [number, number];
  /** 4 px sea-deep stroke, for the title only. */
  stroke?: boolean;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
}

/** One text helper for every screen: display = signwriter caps, body = numbers and lines, script = accent. */
export function label(scene: Phaser.Scene, x: number, y: number, text: string, o: LabelOpts = {}): Phaser.GameObjects.Text {
  const kind = o.kind ?? 'body';
  const display = kind === 'display';
  const t = scene.add.text(x, y, display ? text.toUpperCase() : text, {
    fontFamily: display ? FONT_DISPLAY : kind === 'script' ? FONT_SCRIPT : FONT_BODY,
    fontSize: `${o.size ?? (display ? SIZE.heading : kind === 'script' ? SIZE.script : SIZE.body)}px`,
    fontStyle: display ? '800' : kind === 'script' ? 'italic' : '700',
    color: o.color ?? CSS.ink,
    align: o.align ?? 'center',
    letterSpacing: display ? 3 : kind === 'script' ? 1 : 0,
    stroke: o.stroke ? CSS.seaDeep : undefined,
    strokeThickness: o.stroke ? 4 : 0,
    wordWrap: o.wrap ? { width: o.wrap } : undefined,
  } as Phaser.Types.GameObjects.Text.TextStyle);
  const [ox, oy] = o.origin ?? [0.5, 0.5];
  return t.setOrigin(ox, oy);
}

// ---------------------------------------------------------------- settings (saved)
export interface Settings { sound: boolean; music: boolean; vibration: boolean }
const settingsStore = new Store<Settings>('stripe-bottle-sand-art.settings', { sound: true, music: true, vibration: true });
let cached: Settings | null = null;

export const settings = (): Settings => (cached ??= settingsStore.load());

/** Flip one setting, save it, apply it to the audio; returns the new value. */
export function toggleSetting(key: keyof Settings): boolean {
  const s = settings();
  s[key] = !s[key];
  settingsStore.save(s);
  if (key === 'music') { if (s.music) sfx.musicStart(); else sfx.musicStop(); }
  if (key === 'sound' && !s.sound) sfx.pourStop();
  return s[key];
}

/** Vibrate only when the player allows it. */
export function buzz(ms: number | number[]): void {
  if (settings().vibration) vibrate(ms);
}

// ---------------------------------------------------------------- sound (Web Audio synth)
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicGain: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;

function ac(): AudioContext | null {
  if (!ctx) {
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.5;
      musicGain.connect(ctx.destination);
    } catch { return null; }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
  return ctx;
}

function noise(c: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate * 1, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, at = 0, dest?: AudioNode, lp?: number): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  let out: AudioNode = g;
  if (lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; g.connect(f); out = f; }
  out.connect(dest ?? master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function tick(freq: number, type: BiquadFilterType, dur: number, vol: number, at = 0): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + at;
  const s = c.createBufferSource();
  s.buffer = noise(c);
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(master);
  s.start(t);
  s.stop(t + dur + 0.02);
}

let pourSrc: AudioBufferSourceNode | null = null;
let pourGain: GainNode | null = null;
let pourFilter: BiquadFilterNode | null = null;
let musicTimer: number | null = null;
let musicNext = 0;
let musicStep = 0;

// Ukulele-ish plucks, 96 bpm, I-IV-V in C (eighth notes = 0.3125 s).
const CHORDS: number[][] = [
  [261.63, 329.63, 392.0, 329.63], // C
  [349.23, 440.0, 523.25, 440.0],  // F
  [392.0, 493.88, 587.33, 493.88], // G
  [261.63, 329.63, 392.0, 329.63], // C
];

function musicTick(): void {
  const c = ac();
  if (!c || !musicGain) return;
  if (musicNext < c.currentTime) musicNext = c.currentTime + 0.05;
  while (musicNext < c.currentTime + 0.4) {
    const bar = Math.floor(musicStep / 8) % CHORDS.length;
    const n = musicStep % 8;
    if (n % 2 === 0 || n === 7) {
      const f = CHORDS[bar][(n >> 1) % 4] * (n === 0 ? 0.5 : 1);
      const t = musicNext;
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
      o.connect(g); g.connect(musicGain);
      o.start(t); o.stop(t + 0.65);
    }
    musicNext += 0.3125;
    musicStep++;
  }
}

export const sfx = {
  /** Call from the first tap so the browser lets sound start. */
  unlock(): void { ac(); if (settings().music) sfx.musicStart(); },
  tap(): void {
    if (!settings().sound) return;
    tick(3000, 'bandpass', 0.012, 0.35);
    tone('sine', 1000, 1000, 0.008, 0.2);
  },
  /** Correct stripe: glass ting. */
  success(): void {
    if (!settings().sound) return;
    tone('sine', 1320, 1320, 0.35, 0.25);
    tone('sine', 1980, 1980, 0.35, 0.15);
  },
  /** Wrong colour. */
  fail(): void {
    if (!settings().sound) return;
    tone('triangle', 180, 110, 0.25, 0.4, 0, undefined, 800);
  },
  /** A layer lands. */
  land(): void {
    if (!settings().sound) return;
    tone('sine', 220, 160, 0.09, 0.4);
    tick(2000, 'highpass', 0.04, 0.2);
  },
  /** Bottle sold: cork pop then coin arpeggio C6 E6 G6. */
  win(): void {
    if (!settings().sound) return;
    tone('sine', 500, 150, 0.06, 0.4);
    [1046.5, 1318.5, 1568.0].forEach((f, i) => tone('triangle', f, f, 0.18, 0.25, 0.1 + i * 0.06));
  },
  pourStart(): void {
    if (!settings().sound || pourSrc) return;
    const c = ac();
    if (!c || !master) return;
    pourSrc = c.createBufferSource();
    pourSrc.buffer = noise(c);
    pourSrc.loop = true;
    pourFilter = c.createBiquadFilter();
    pourFilter.type = 'bandpass';
    pourFilter.frequency.value = 3000;
    pourFilter.Q.value = 0.8;
    pourGain = c.createGain();
    pourGain.gain.value = 0.15;
    pourSrc.connect(pourFilter); pourFilter.connect(pourGain); pourGain.connect(master);
    pourSrc.start();
  },
  /** 0..1 stream thickness opens the filter. */
  pourThickness(v: number): void {
    if (pourFilter) pourFilter.frequency.value = 1800 + 2200 * Math.max(0, Math.min(1, v));
  },
  pourStop(): void {
    try { pourSrc?.stop(); } catch { /* already stopped */ }
    pourSrc = null; pourFilter = null; pourGain = null;
  },
  musicStart(): void {
    if (musicTimer !== null || !settings().music) return;
    const c = ac();
    if (!c) return;
    musicNext = c.currentTime + 0.1;
    musicTimer = window.setInterval(musicTick, 120);
  },
  musicStop(): void {
    if (musicTimer !== null) { window.clearInterval(musicTimer); musicTimer = null; }
  },
};

// ---------------------------------------------------------------- shapes
function starPath(g: Phaser.GameObjects.Graphics, x: number, y: number, ro: number, ri: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? ro : ri;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.closePath();
}

/** Outline points of a rect whose top-left and bottom-right corners are cut `cut`, the others rounded `r`. */
function signPoints(w: number, h: number, cut: number, r: number): Phaser.Math.Vector2[] {
  const p: Phaser.Math.Vector2[] = [];
  const v = (x: number, y: number) => p.push(new Phaser.Math.Vector2(x, y));
  v(cut, 0);
  v(w - r, 0);
  for (let i = 1; i <= 4; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 8; v(w - r + Math.cos(a) * r, r + Math.sin(a) * r); }
  v(w, h - cut);
  v(w - cut, h);
  v(r, h);
  for (let i = 1; i <= 4; i++) { const a = Math.PI / 2 + (i * Math.PI) / 8; v(r + Math.cos(a) * r, h - r + Math.sin(a) * r); }
  v(0, cut);
  return p;
}

/** A filled star (reward mark for the 1 to 3 star rating, HUD). Returns a Graphics centred on x, y. */
export function starMark(scene: Phaser.Scene, x: number, y: number, r = 36, filled = true): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  starPath(g, 0, 0, r, r * 0.45);
  g.fillStyle(filled ? C.sun : C.sky, filled ? 1 : 0.6).fillPath();
  starPath(g, 0, 0, r, r * 0.45);
  g.lineStyle(Math.max(3, r / 10), C.ink, filled ? 1 : 0.45).strokePath();
  if (filled) {
    g.lineStyle(Math.max(2, r / 14), C.white, 0.9).beginPath()
      .arc(0, 0, r * 0.55, Math.PI * 1.15, Math.PI * 1.45).strokePath();
  }
  return g;
}

/** Row of three star marks centred on x; `n` filled. Returns the marks. */
export function starRow(scene: Phaser.Scene, x: number, y: number, n: number, r = 36, gap = 12): Phaser.GameObjects.Graphics[] {
  const step = r * 2 + gap;
  return [0, 1, 2].map((i) => starMark(scene, x + (i - 1) * step, y, r, i < n));
}

/**
 * Ring game-drawn around a coin ad sprite so any art reads as a coin: 6 px sun ring, ink inner edge,
 * white glint arc. `size` is the coin's drawn size. Put the coin sprite on top of it (ring is behind and around).
 */
export function coinRing(scene: Phaser.Scene, x: number, y: number, size: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  const r = size / 2;
  g.lineStyle(6, C.sun, 1).strokeCircle(0, 0, r);
  g.lineStyle(2, C.ink, 1).strokeCircle(0, 0, r - 4);
  g.lineStyle(3, C.white, 0.9).beginPath().arc(0, 0, r * 0.9, Math.PI * 1.1, Math.PI * 1.4).strokePath();
  return g;
}

/** Striped awning across the top (sea blue / white scallops), `depth` px of stripe plus scallops. */
export function awning(scene: Phaser.Scene, y = 0, stripeW = 60, depth = 24): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x: 0, y });
  const n = Math.ceil(W / stripeW);
  for (let i = 0; i < n; i++) {
    const col = i % 2 === 0 ? C.sea : C.white;
    g.fillStyle(col, 1).fillRect(i * stripeW, 0, stripeW, depth);
    g.fillCircle(i * stripeW + stripeW / 2, depth, stripeW / 2);
  }
  g.lineStyle(3, C.ink, 0.25).lineBetween(0, depth + stripeW / 2 + 1, 0, depth + stripeW / 2 + 1);
  return g;
}

/** Sky-wash backdrop with a driftwood counter strip at the bottom, for menu screens. */
export function stallBackdrop(scene: Phaser.Scene, counterH = 150): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics();
  g.fillGradientStyle(C.sky, C.sky, C.white, C.white, 1).fillRect(0, 0, W, H);
  g.fillStyle(C.wood, 1).fillRect(0, H - counterH, W, counterH);
  g.fillStyle(C.woodDark, 1).fillRect(0, H - counterH, W, 10);
  g.lineStyle(2, C.woodDark, 0.5);
  for (let i = 1; i < 4; i++) g.lineBetween(0, H - counterH + 10 + i * ((counterH - 10) / 4), W, H - counterH + 10 + i * ((counterH - 10) / 4));
  return g;
}

// ---------------------------------------------------------------- panels (enamel signs)
export interface PanelObj extends Phaser.GameObjects.Container {
  /** Local y of the first free line under the header band. */
  bodyTop: number;
}

/** Enamel sign centred on (x, y): sky face, 4 px ink outline, cut corners, four rivets, optional sea-deep header band. */
export function panel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, heading?: string): PanelObj {
  const c = scene.add.container(x, y) as PanelObj;
  const g = scene.add.graphics({ x: -w / 2, y: -h / 2 });
  const pts = signPoints(w, h, 12, 14);
  g.fillStyle(C.seaDeep, 0.25).fillPoints(pts.map((p) => new Phaser.Math.Vector2(p.x + 4, p.y + 8)), true);
  g.fillStyle(C.sky, 1).fillPoints(pts, true);
  const headH = heading ? 92 : 0;
  if (heading) {
    g.fillStyle(C.seaDeep, 1).fillPoints(signPoints(w, headH, 12, 14).map((p) => (p.y > headH - 20 ? new Phaser.Math.Vector2(p.x, headH) : p)), true);
  }
  g.lineStyle(4, C.ink, 1).strokePoints(pts, true, true);
  g.fillStyle(C.ink, 0.9);
  for (const [rx, ry] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) g.fillCircle(rx, ry, 5);
  g.fillStyle(C.white, 0.7);
  for (const [rx, ry] of [[26, 26], [w - 26, 26], [26, h - 26], [w - 26, h - 26]]) g.fillCircle(rx - 1.5, ry - 1.5, 1.8);
  c.add(g);
  if (heading) c.add(label(scene, 0, -h / 2 + headH / 2, heading, { kind: 'display', size: SIZE.heading, color: CSS.white }));
  c.bodyTop = -h / 2 + headH;
  return c;
}

// ---------------------------------------------------------------- buttons
export interface BtnOpts {
  w?: number;
  h?: number;
  name?: string;
  size?: number;
}

export const MAIN_SIZE = { w: 420, h: 112 } as const;
export const SECONDARY_SIZE = { w: 300, h: 96 } as const;
export const ICON_SIZE = 96;

function drawFace(g: Phaser.GameObjects.Graphics, w: number, h: number, face: number, lip: number, pressed: boolean): void {
  g.clear();
  const drop = pressed ? 6 : 0;
  const lipH = 8;
  const fh = h - lipH;
  // lip below
  g.fillStyle(lip, 1).fillRoundedRect(-w / 2, -h / 2 + lipH, w, fh, 28);
  g.lineStyle(4, C.ink, 1).strokeRoundedRect(-w / 2, -h / 2 + lipH, w, fh, 28);
  // face
  const y = -h / 2 + drop;
  g.fillStyle(face, 1).fillRoundedRect(-w / 2, y, w, fh, 28);
  g.lineStyle(4, C.ink, 1).strokeRoundedRect(-w / 2, y, w, fh, 28);
  g.lineStyle(3, C.white, 0.7).lineBetween(-w / 2 + 26, y + 7, w / 2 - 26, y + 7);
}

function makeButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, w: number, h: number,
  face: number, lip: number, textColor: string, o: BtnOpts): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  drawFace(g, w, h, face, lip, false);
  const t = label(scene, 0, -4, text, { kind: 'display', size: o.size ?? SIZE.button, color: textColor });
  c.add([g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  if (o.name) c.setName(o.name);
  let down = false;
  const press = (on: boolean) => { down = on; drawFace(g, w, h, face, lip, on); t.y = on ? 2 : -4; };
  c.on('pointerdown', () => { sfx.unlock(); press(true); });
  c.on('pointerout', () => { if (down) press(false); });
  c.on('pointerup', () => {
    if (!down) return;
    press(false);
    sfx.tap();
    onTap();
  });
  return c;
}

/** Main button: sea blue, white label. Default 420 x 112. */
export function mainButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, o: BtnOpts = {}): Phaser.GameObjects.Container {
  return makeButton(scene, x, y, text, onTap, o.w ?? MAIN_SIZE.w, o.h ?? MAIN_SIZE.h, C.sea, C.seaDeep, CSS.white, o);
}

/** Secondary button: sun yellow, ink label. Default 300 x 96. */
export function secondaryButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, o: BtnOpts = {}): Phaser.GameObjects.Container {
  return makeButton(scene, x, y, text, onTap, o.w ?? SECONDARY_SIZE.w, o.h ?? SECONDARY_SIZE.h, C.sun, 0xd9a21c, CSS.ink, o);
}

export type Glyph = 'pause' | 'sound' | 'music' | 'vibration' | 'home' | 'back' | 'help' | 'empty' | 'close';

export interface IconBtn extends Phaser.GameObjects.Container {
  /** For toggles: show on (normal) or off (slashed, dimmed). */
  setOn(on: boolean): void;
  /** Grey out / enable. */
  setEnabled(on: boolean): void;
}

function drawGlyph(g: Phaser.GameObjects.Graphics, glyph: Glyph): void {
  g.fillStyle(C.ink, 1).lineStyle(6, C.ink, 1);
  switch (glyph) {
    case 'pause':
      g.fillRoundedRect(-15, -17, 11, 34, 3).fillRoundedRect(4, -17, 11, 34, 3);
      break;
    case 'sound':
      g.fillPoints([new Phaser.Math.Vector2(-18, -8), new Phaser.Math.Vector2(-8, -8), new Phaser.Math.Vector2(4, -19),
        new Phaser.Math.Vector2(4, 19), new Phaser.Math.Vector2(-8, 8), new Phaser.Math.Vector2(-18, 8)], true);
      g.lineStyle(4, C.ink, 1);
      g.beginPath().arc(4, 0, 12, -0.9, 0.9).strokePath();
      g.beginPath().arc(4, 0, 21, -0.8, 0.8).strokePath();
      break;
    case 'music':
      g.fillCircle(-8, 14, 9);
      g.fillRect(-1, -20, 5, 34);
      g.fillPoints([new Phaser.Math.Vector2(4, -20), new Phaser.Math.Vector2(18, -12), new Phaser.Math.Vector2(18, -3),
        new Phaser.Math.Vector2(4, -10)], true);
      break;
    case 'vibration':
      g.fillStyle(C.ink, 0).lineStyle(5, C.ink, 1).strokeRoundedRect(-9, -17, 18, 34, 4);
      g.lineStyle(4, C.ink, 1);
      g.lineBetween(-17, -9, -17, 9).lineBetween(17, -9, 17, 9).lineBetween(-24, -4, -24, 4).lineBetween(24, -4, 24, 4);
      break;
    case 'home':
      g.fillPoints([new Phaser.Math.Vector2(0, -22), new Phaser.Math.Vector2(23, -2), new Phaser.Math.Vector2(-23, -2)], true);
      g.fillRect(-15, -3, 30, 22);
      g.fillStyle(C.wood, 1).fillRect(-4, 6, 8, 13);
      break;
    case 'back':
      g.beginPath().moveTo(8, -18).lineTo(-10, 0).lineTo(8, 18).strokePath();
      break;
    case 'close':
      g.lineBetween(-14, -14, 14, 14).lineBetween(14, -14, -14, 14);
      break;
    case 'empty':
      // a tipping bottle
      g.fillStyle(C.ink, 0).lineStyle(5, C.ink, 1);
      g.beginPath().moveTo(-20, -8).lineTo(-6, -8).lineTo(2, 4).lineTo(18, 14).lineTo(10, 24).lineTo(-12, 10).closePath().strokePath();
      g.fillStyle(C.ink, 1).fillCircle(-20, 8, 2.5).fillCircle(-22, 18, 2.5).fillCircle(-16, 24, 2.5);
      break;
    case 'help':
      break;
  }
}

/** Round driftwood icon button, 96 units by default, ink glyph, white rim arc, press drops 4 px. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, glyph: Glyph, onTap: () => void, o: BtnOpts = {}): IconBtn {
  const size = o.w ?? ICON_SIZE;
  const k = size / ICON_SIZE;
  const c = scene.add.container(x, y) as IconBtn;
  const disc = scene.add.graphics();
  const gl = scene.add.graphics();
  gl.setScale(k);
  const q = glyph === 'help' ? label(scene, 0, -2, '?', { kind: 'display', size: 52 * k, color: CSS.ink }) : null;
  const slash = scene.add.graphics();
  slash.lineStyle(7, C.coral, 1).lineBetween(-26 * k, 26 * k, 26 * k, -26 * k);
  slash.lineStyle(3, C.ink, 1).lineBetween(-26 * k + 6, 26 * k + 6, 26 * k + 6, -26 * k + 6).setVisible(false);
  const draw = (pressed: boolean, enabled: boolean) => {
    const r = size / 2;
    const d = pressed ? 4 : 0;
    disc.clear();
    disc.fillStyle(C.woodDark, 1).fillCircle(0, 5, r);
    disc.lineStyle(4, C.ink, 1).strokeCircle(0, 5, r);
    disc.fillStyle(enabled ? C.wood : 0xcfc6b9, 1).fillCircle(0, d, r);
    disc.lineStyle(4, C.ink, 1).strokeCircle(0, d, r);
    disc.lineStyle(4, C.white, 0.85).beginPath().arc(0, d, r - 8, Math.PI * 1.05, Math.PI * 1.45).strokePath();
    gl.y = d; slash.y = d; if (q) q.y = d - 2;
  };
  gl.clear();
  drawGlyph(gl, glyph);
  c.add(q ? [disc, q, slash] : [disc, gl, slash]);
  let enabled = true;
  let down = false;
  draw(false, true);
  c.setSize(size, size);
  c.setInteractive({ useHandCursor: true });
  if (o.name) c.setName(o.name);
  c.on('pointerdown', () => { if (!enabled) return; sfx.unlock(); down = true; draw(true, true); });
  c.on('pointerout', () => { if (down) { down = false; draw(false, enabled); } });
  c.on('pointerup', () => {
    if (!down) return;
    down = false;
    draw(false, enabled);
    sfx.tap();
    onTap();
  });
  c.setOn = (on: boolean) => { slash.setVisible(!on); gl.setAlpha(on ? 1 : 0.55); };
  c.setEnabled = (on: boolean) => { enabled = on; draw(false, on); gl.setAlpha(on ? 1 : 0.4); if (!on) c.disableInteractive(); else c.setInteractive({ useHandCursor: true }); };
  return c;
}

/** The three setting toggles as one row of equal round buttons centred on x. */
export function toggleRow(scene: Phaser.Scene, x: number, y: number, size = ICON_SIZE, gap = 36): IconBtn[] {
  const keys: { k: keyof Settings; g: Glyph }[] = [
    { k: 'sound', g: 'sound' }, { k: 'music', g: 'music' }, { k: 'vibration', g: 'vibration' },
  ];
  const step = size + gap;
  return keys.map(({ k, g }, i) => {
    const b: IconBtn = iconButton(scene, x + (i - 1) * step, y, g, () => { b.setOn(toggleSetting(k)); if (k === 'vibration' && settings().vibration) vibrate(30); }, { w: size, name: `toggle-${k}` });
    b.setOn(settings()[k]);
    return b;
  });
}

// ---------------------------------------------------------------- pause overlay
export interface PauseOpts {
  onResume: () => void;
  onHome: () => void;
  depth?: number;
}

/**
 * The pause overlay: sky-wash scrim 70%, enamel sign with Resume (main) and Home (secondary), the SAME 360 x 96,
 * and the sound / music / vibration row of equal round buttons below. Buttons are named `resume`, `home`.
 * Returns the container; destroy it to close. Laid out from H, everything inside 24 units of the edges.
 */
export function pauseOverlay(scene: Phaser.Scene, o: PauseOpts): Phaser.GameObjects.Container {
  const root = scene.add.container(0, 0).setDepth(o.depth ?? 1000);
  const scrim = scene.add.rectangle(W / 2, H / 2, W, H, C.sky, 0.7).setInteractive();
  root.add(scrim);
  const pw = 600;
  const ph = 540;
  const cy = H / 2;
  const sign = panel(scene, W / 2, cy, pw, ph, 'Paused');
  root.add(sign);
  const top = cy - ph / 2 + 92;
  const bw = 360;
  const bh = 96;
  const resume = mainButton(scene, W / 2, top + 36 + bh / 2, 'Resume', o.onResume, { w: bw, h: bh, name: 'resume' });
  const home = secondaryButton(scene, W / 2, top + 36 + bh + 28 + bh / 2, 'Home', o.onHome, { w: bw, h: bh, name: 'home' });
  const row = toggleRow(scene, W / 2, top + 36 + bh * 2 + 28 + 40 + ICON_SIZE / 2);
  root.add([resume, home, ...row]);
  return root;
}
