// Popcorn Panic's own look and sound, from the style card "Marquee Velvet Gloss":
// a warm cinema lobby (deep velvet, marquee bulbs, a hot pan), glossy candy kernels, cream fluff,
// wide geometric caps, gold pill buttons with bulb dots, scalloped ticket panels, Web Audio sounds.
// Everything here is visual or audible only; no game logic.
import * as Phaser from 'phaser';
import { Store, exitToHub, inHub, vibrate } from '../kit';

// ---------------------------------------------------------------- palette

export const C = {
  velvet: 0x4a0e1c,
  velvetDeep: 0x2a0711,
  plum: 0x5e1f4a,
  plumLight: 0x7a3364,
  ember: 0x7a2a12,
  emberHot: 0xe8501e,
  gold: 0xffc83d,
  goldDark: 0xc98f1a,
  bulbOff: 0x8a5a2b,
  cream: 0xfff1d6,
  butter: 0xf2c14e,
  orange: 0xf28c28,
  red: 0xe5243b,
  white: 0xffffff,
  black: 0x000000,
} as const;

/** The same colours as CSS strings, for Text styles. */
export const HEX = {
  velvet: '#4A0E1C',
  velvetDeep: '#2A0711',
  plum: '#5E1F4A',
  ember: '#7A2A12',
  emberHot: '#E8501E',
  gold: '#FFC83D',
  bulbOff: '#8A5A2B',
  cream: '#FFF1D6',
  butter: '#F2C14E',
  red: '#E5243B',
} as const;

export type KernelColor = 'red' | 'gold' | 'blue' | 'green';
export type MarkShape = 'circle' | 'diamond' | 'square' | 'triangle';

/** Per kernel colour: sprite key, body, glint, and the colour-blind shape of its plate. */
export const KERNELS: Record<KernelColor, { key: string; body: number; glint: number; dark: number; mark: MarkShape }> = {
  red: { key: 'kernel_red', body: 0xe5243b, glint: 0xff9aa5, dark: 0x8c1020, mark: 'circle' },
  gold: { key: 'kernel_gold', body: 0xffb020, glint: 0xffe49a, dark: 0x9a6200, mark: 'diamond' },
  blue: { key: 'kernel_blue', body: 0x2f7bff, glint: 0xa9cbff, dark: 0x163f8f, mark: 'square' },
  green: { key: 'kernel_green', body: 0x2fbf71, glint: 0xb2f0ce, dark: 0x13683b, mark: 'triangle' },
};

/** Layout constants every screen uses. */
export const EDGE = 24;
export const TOUCH = 88;

/** Linear blend of two 0xRRGGBB colours. */
export function mixColor(a: number, b: number, t: number): number {
  const k = Math.max(0, Math.min(1, t));
  const ch = (s: number) => {
    const ca = (a >> s) & 255;
    const cb = (b >> s) & 255;
    return Math.round(ca + (cb - ca) * k) << s;
  };
  return ch(16) | ch(8) | ch(0);
}

/** Heat glow colour: cream at 0, orange at 0.5, red from 0.8. */
export function heatColor(heat: number): number {
  if (heat <= 0.5) return mixColor(C.cream, C.orange, heat / 0.5);
  if (heat <= 0.8) return mixColor(C.orange, C.red, (heat - 0.5) / 0.3);
  return C.red;
}

/** Heat ring colour (card): gold growing to red. */
export function heatRingColor(heat: number): number {
  return mixColor(C.gold, C.red, heat);
}

// ---------------------------------------------------------------- type

export const FONT = '"Futura", "Century Gothic", "Avenir Next", "Trebuchet MS", sans-serif';

export type LabelKind = 'logo' | 'title' | 'score' | 'big' | 'label' | 'body' | 'small' | 'combo' | 'button' | 'buttonSecondary';

const KINDS: Record<LabelKind, { size: number; color: string; spacing: number; stroke?: number }> = {
  logo: { size: 72, color: HEX.gold, spacing: 6, stroke: 8 },
  title: { size: 34, color: HEX.gold, spacing: 5 },
  score: { size: 44, color: HEX.gold, spacing: 2 },
  big: { size: 64, color: HEX.cream, spacing: 2 },
  label: { size: 18, color: HEX.cream, spacing: 3 },
  body: { size: 20, color: HEX.cream, spacing: 1 },
  small: { size: 16, color: HEX.cream, spacing: 2 },
  combo: { size: 28, color: HEX.gold, spacing: 2, stroke: 5 },
  button: { size: 30, color: HEX.velvetDeep, spacing: 4 },
  buttonSecondary: { size: 26, color: HEX.cream, spacing: 4 },
};

export interface LabelOpts {
  size?: number;
  color?: string;
  spacing?: number;
  stroke?: number;
  strokeColor?: string;
  align?: 'left' | 'center' | 'right';
  wrap?: number;
  originX?: number;
  originY?: number;
}

/** A text in the game's face (bold wide caps for every kind except body). Origin centre by default. */
export function label(scene: Phaser.Scene, x: number, y: number, text: string, kind: LabelKind = 'label', opts: LabelOpts = {}): Phaser.GameObjects.Text {
  const k = KINDS[kind];
  const stroke = opts.stroke ?? k.stroke ?? 0;
  const style: Phaser.Types.GameObjects.Text.TextStyle = {
    fontFamily: FONT,
    fontSize: `${opts.size ?? k.size}px`,
    fontStyle: 'bold',
    color: opts.color ?? k.color,
    align: opts.align ?? 'center',
  };
  if (stroke > 0) {
    style.stroke = opts.strokeColor ?? HEX.velvetDeep;
    style.strokeThickness = stroke;
  }
  if (opts.wrap) style.wordWrap = { width: opts.wrap, useAdvancedWrap: true };
  const shown = kind === 'body' ? text : text.toUpperCase();
  const t = scene.add.text(x, y, shown, style);
  t.setLetterSpacing(opts.spacing ?? k.spacing);
  t.setOrigin(opts.originX ?? 0.5, opts.originY ?? 0.5);
  return t;
}

/** Score-style number formatting (1,234). */
export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** A floating text that rises and fades (visual only, e.g. "+125", "CHAIN x3"). */
export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, color: string = HEX.gold, size = 28): Phaser.GameObjects.Text {
  const t = label(scene, x, y, text, 'combo', { color, size });
  t.setDepth(50).setScale(0.6);
  scene.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: t, y: y - 70, alpha: 0, delay: 360, duration: 520, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  return t;
}

// ---------------------------------------------------------------- saved settings and progress

export interface Settings { sound: boolean; music: boolean; vibration: boolean }
export type SettingKey = keyof Settings;

export const settingsStore = new Store<Settings>('popcorn-panic:settings', { sound: true, music: true, vibration: true });

export interface Progress { best: number; hintSeen: boolean; rounds: number }
export const progressStore = new Store<Progress>('popcorn-panic:progress', { best: 0, hintSeen: false, rounds: 0 });

let settingsCache: Settings | null = null;
export function getSettings(): Settings {
  if (!settingsCache) settingsCache = settingsStore.load();
  return settingsCache;
}

export function setSetting(key: SettingKey, on: boolean): Settings {
  settingsCache = settingsStore.update({ [key]: on } as Partial<Settings>);
  if (key === 'music') { if (on) sfx.startMusic(); else sfx.stopMusic(); }
  if (key === 'sound' && on) sfx.tap();
  if (key === 'vibration' && on) buzz(30);
  return settingsCache;
}

export function toggleSetting(key: SettingKey): boolean {
  const on = !getSettings()[key];
  setSetting(key, on);
  return on;
}

/** Vibrate if the player allows it. */
export function buzz(ms: number | number[]): void {
  if (getSettings().vibration) vibrate(ms);
}

// ---------------------------------------------------------------- sound (Web Audio)

const PENTA = [0, 2, 4, 7, 9];
/** Frequency ratio of pentatonic step k (0, 1, 2 ...), rising through octaves. */
function pentaRatio(k: number): number {
  const s = Math.max(0, Math.floor(k));
  const semis = PENTA[s % 5] + 12 * Math.floor(s / 5);
  return Math.pow(2, Math.min(semis, 30) / 12);
}

type Wave = OscillatorType;

class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicNext = 0;
  private musicStep = 0;
  private wantMusic = false;
  private bound = new WeakSet<object>();

  /** Creates or resumes the audio context; call from a user gesture (buttons do). */
  unlock(): void {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.8;
        this.master.connect(this.ctx.destination);
        this.sfxBus = this.ctx.createGain();
        this.sfxBus.gain.value = 0.9;
        this.sfxBus.connect(this.master);
        this.musicBus = this.ctx.createGain();
        this.musicBus.gain.value = 0.5;
        this.musicBus.connect(this.master);
        const len = Math.floor(this.ctx.sampleRate * 1);
        this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = this.noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      if (this.wantMusic) this.startMusic();
    } catch { /* no audio */ }
  }

  /** Stop all sound while the hub app is in the background; resume on return. Call once per game. */
  bind(game: Phaser.Game): void {
    if (this.bound.has(game)) return;
    this.bound.add(game);
    game.events.on('hub-pause', () => this.suspend());
    game.events.on('hub-resume', () => this.resume());
    const once = () => { this.unlock(); window.removeEventListener('pointerdown', once); };
    window.addEventListener('pointerdown', once);
  }

  suspend(): void { try { if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend(); } catch { /* ignore */ } }
  resume(): void { try { if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume(); } catch { /* ignore */ } }

  private ready(): AudioContext | null {
    if (!getSettings().sound) return null;
    if (!this.ctx) this.unlock();
    return this.ctx && this.ctx.state !== 'closed' ? this.ctx : null;
  }

  private tone(wave: Wave, f0: number, f1: number, dur: number, vol: number, delay = 0, bus?: GainNode | null, lowpass?: number): void {
    const ctx = bus ? this.ctx : this.ready();
    const out = bus ?? this.sfxBus;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = wave;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lowpass;
      o.connect(f);
      node = f;
    }
    node.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private noise(dur: number, vol: number, delay = 0, filter: BiquadFilterType = 'bandpass', freq = 2500): void {
    const ctx = this.ready();
    if (!ctx || !this.sfxBus || !this.noiseBuf) return;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  /** UI tap: a short bright click. */
  tap(): void {
    this.tone('triangle', 760, 980, 0.04, 0.18);
    this.noise(0.02, 0.06, 0, 'highpass', 4000);
  }

  /** Player pop of a group; `chain` = link in the chain (0 for a plain tap), rising one pentatonic step each. */
  pop(chain = 0): void {
    const r = pentaRatio(chain);
    this.tone('triangle', 520 * r, 900 * r, 0.08, 0.32);
    this.noise(0.03, 0.22, 0, 'bandpass', 3200);
  }

  /** A kernel that overheated and popped by itself: duller and quieter. */
  autoPop(): void {
    this.tone('square', 300, 150, 0.1, 0.09, 0, null, 1400);
    this.noise(0.05, 0.08, 0, 'lowpass', 900);
  }

  /** A chain link fires (step 2, 3 ...): a rising two-note blip on top of the pop. */
  chain(step: number): void {
    const r = pentaRatio(step + 2);
    this.tone('triangle', 660 * r, 660 * r, 0.07, 0.2);
    this.tone('sine', 990 * r, 990 * r, 0.09, 0.14, 0.06);
  }

  /** One piece lands in the bucket: a soft plink (pitch nudges up with group size). */
  plink(groupSize = 1): void {
    const f = 660 * (1 + Math.min(groupSize, 12) * 0.02);
    this.tone('sine', f, f, 0.06, 0.12);
  }

  /** Bucket full and pays out: a bright rising arpeggio and butter shimmer. */
  fill(): void {
    [660, 880, 1046, 1320].forEach((f, i) => this.tone('sine', f, f, 0.14, 0.2, i * 0.07));
    this.noise(0.3, 0.06, 0.1, 'highpass', 6000);
  }

  /** Combo bonus (drink can): three triangle notes plus can fizz. */
  combo(): void {
    [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.09, 0.24, i * 0.09));
    this.noise(0.15, 0.12, 0.27, 'highpass', 5000);
  }

  /** Wave ticket: a filtered sawtooth bell decaying 400 ms. */
  ticket(): void {
    this.tone('sawtooth', 880, 870, 0.4, 0.14, 0, null, 2200);
    this.tone('sine', 1760, 1760, 0.25, 0.06);
  }

  /** Coin lands. */
  coin(): void {
    this.tone('square', 988, 988, 0.06, 0.08, 0, null, 3000);
    this.tone('square', 1319, 1319, 0.12, 0.08, 0.06, null, 3000);
  }

  /** Star lands. */
  star(): void {
    [1046, 1318, 1568, 2093].forEach((f, i) => this.tone('triangle', f, f, 0.08, 0.12, i * 0.04));
  }

  /** Timer tick (last seconds); `urgent` is higher and louder. */
  tick(urgent = false): void {
    this.tone('square', urgent ? 1400 : 1100, urgent ? 1300 : 1000, 0.025, urgent ? 0.1 : 0.05, 0, null, 3500);
  }

  /** A good thing (generic): a short chime. */
  success(): void {
    this.tone('triangle', 784, 784, 0.08, 0.2);
    this.tone('triangle', 1046, 1046, 0.14, 0.2, 0.08);
  }

  /** Not allowed (lone kernel tapped): a low soft thud, no penalty feel. */
  fail(): void {
    this.tone('sine', 190, 130, 0.09, 0.22);
  }

  /** New best / round celebration: a little marquee fanfare. */
  win(): void {
    [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, i === 3 ? 0.4 : 0.12, 0.22, i * 0.11));
    this.tone('sine', 523, 523, 0.5, 0.1, 0.33);
  }

  /** The round ends: sine glide 392 to 196 Hz, 500 ms. */
  gameOver(): void {
    this.tone('sine', 392, 196, 0.5, 0.3);
    this.tone('triangle', 196, 98, 0.5, 0.08);
  }

  // ---- ambient loop: a soft lobby organ pad with bulb-chime twinkles, scheduled ahead

  startMusic(): void {
    this.wantMusic = true;
    if (!getSettings().music || !this.ctx || this.musicTimer !== null) return;
    this.musicNext = this.ctx.currentTime + 0.1;
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 200);
    this.scheduleMusic();
  }

  stopMusic(): void {
    this.wantMusic = false;
    if (this.musicTimer !== null) { window.clearInterval(this.musicTimer); this.musicTimer = null; }
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus || ctx.state !== 'running') return;
    if (this.musicNext < ctx.currentTime) this.musicNext = ctx.currentTime + 0.05;
    // Fmaj7, Dm7, Gm7, C7 (2 s each), eighth-note twinkles from the F pentatonic
    const chords = [[174.6, 220, 261.6, 329.6], [146.8, 220, 261.6, 349.2], [196, 233.1, 293.7, 349.2], [130.8, 196, 233.1, 329.6]];
    const twinkle = [698.5, 784, 880, 1046.5, 1174.7];
    const beat = 0.5;
    while (this.musicNext < ctx.currentTime + 0.6) {
      const t0 = this.musicNext - ctx.currentTime;
      const s = this.musicStep;
      if (s % 4 === 0) {
        const ch = chords[Math.floor(s / 4) % chords.length];
        ch.forEach((f, i) => this.padNote(f, t0, 2.1, i === 0 ? 0.05 : 0.03));
      }
      if (s % 2 === 1 || Math.random() < 0.25) {
        const f = twinkle[(s * 3 + Math.floor(s / 4)) % twinkle.length];
        this.tone('sine', f, f, 0.35, 0.025, t0, bus);
      }
      this.musicStep = (s + 1) % 16;
      this.musicNext += beat;
    }
  }

  private padNote(f: number, delay: number, dur: number, vol: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const t = ctx.currentTime + delay;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1200;
    lp.connect(g);
    g.connect(bus);
    for (const det of [-6, 6]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }
}

/** The game's one sound set. `sfx.bind(this.game)` once (Boot), `sfx.startMusic()` on the title. */
export const sfx = new Sfx();

// ---------------------------------------------------------------- geometry helpers

export interface Pt { x: number; y: number }

/** Points spaced about `spacing` apart along a rounded rectangle's outline. */
export function roundRectPoints(x: number, y: number, w: number, h: number, r: number, spacing: number): Pt[] {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  const sw = w - 2 * rr;
  const sh = h - 2 * rr;
  const arc = (Math.PI * rr) / 2;
  const segs: Array<{ len: number; at: (u: number) => Pt }> = [
    { len: sw, at: (u) => ({ x: x + rr + sw * u, y }) },
    { len: arc, at: (u) => polar(x + w - rr, y + rr, rr, -Math.PI / 2 + (u * Math.PI) / 2) },
    { len: sh, at: (u) => ({ x: x + w, y: y + rr + sh * u }) },
    { len: arc, at: (u) => polar(x + w - rr, y + h - rr, rr, (u * Math.PI) / 2) },
    { len: sw, at: (u) => ({ x: x + w - rr - sw * u, y: y + h }) },
    { len: arc, at: (u) => polar(x + rr, y + h - rr, rr, Math.PI / 2 + (u * Math.PI) / 2) },
    { len: sh, at: (u) => ({ x, y: y + h - rr - sh * u }) },
    { len: arc, at: (u) => polar(x + rr, y + rr, rr, Math.PI + (u * Math.PI) / 2) },
  ];
  const total = segs.reduce((a, s) => a + s.len, 0);
  const n = Math.max(4, Math.round(total / spacing));
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    let d = (i * total) / n;
    for (const s of segs) {
      if (d <= s.len || s === segs[segs.length - 1]) { pts.push(s.at(s.len > 0 ? Math.min(1, d / s.len) : 0)); break; }
      d -= s.len;
    }
  }
  return pts;
}

function polar(cx: number, cy: number, r: number, a: number): Pt {
  return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
}

/** Points spaced along a straight row (for the HUD timer's bulb row and similar). */
export function rowPoints(x0: number, x1: number, y: number, n: number): Pt[] {
  if (n <= 1) return [{ x: (x0 + x1) / 2, y }];
  return Array.from({ length: n }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / (n - 1), y }));
}

// ---------------------------------------------------------------- marquee bulbs

/** A set of marquee bulbs (10-unit circles, gold lit / brown off) with a left-to-right chase. */
export class Bulbs extends Phaser.GameObjects.Graphics {
  private pts: Pt[];
  private radius: number;
  private chaseAt = -1;
  private chaseEv: Phaser.Time.TimerEvent | null = null;
  private litMask: boolean[] | null = null;
  /** 1 normal; 2+ brighter halo (combo tiers); 0.4 dimmed (pressed). */
  level = 1;

  constructor(scene: Phaser.Scene, pts: Pt[], radius = 5) {
    super(scene);
    this.pts = pts;
    this.radius = radius;
    scene.add.existing(this);
    this.redraw();
  }

  get count(): number { return this.pts.length; }

  /** Set exactly which bulbs are lit (e.g. the timer row); null = all lit. */
  setLit(mask: boolean[] | null): this { this.litMask = mask; this.redraw(); return this; }

  /** Light the first `n` bulbs only. */
  setLitCount(n: number): this { return this.setLit(this.pts.map((_, i) => i < n)); }

  setLevel(level: number): this { this.level = level; this.redraw(); return this; }

  /** Chase: every third bulb dark, moving one place each `stepMs` (visual only). */
  chase(stepMs = 120): this {
    this.stopChase();
    this.chaseAt = 0;
    this.chaseEv = this.scene.time.addEvent({
      delay: stepMs,
      loop: true,
      callback: () => {
        if (!this.active) { this.stopChase(); return; }
        this.chaseAt = (this.chaseAt + 1) % 3;
        this.redraw();
      },
    });
    this.redraw();
    return this;
  }

  stopChase(): this {
    this.chaseEv?.remove(false);
    this.chaseEv = null;
    this.chaseAt = -1;
    if (this.active) this.redraw();
    return this;
  }

  redraw(): void {
    this.clear();
    const r = this.radius;
    this.pts.forEach((p, i) => {
      let on = this.litMask ? !!this.litMask[i] : true;
      if (on && this.chaseAt >= 0 && (i + 3 - this.chaseAt) % 3 === 0) on = false;
      if (on) {
        const halo = this.level >= 2 ? 0.45 : this.level >= 1 ? 0.25 : 0.1;
        this.fillStyle(C.gold, halo * Math.min(1, this.level));
        this.fillCircle(p.x, p.y, r * (this.level >= 2 ? 2.4 : 1.9));
        this.fillStyle(this.level < 1 ? C.goldDark : C.gold, 1);
        this.fillCircle(p.x, p.y, r);
        this.fillStyle(C.white, 0.7);
        this.fillCircle(p.x - r * 0.3, p.y - r * 0.3, r * 0.35);
      } else {
        this.fillStyle(C.bulbOff, 1);
        this.fillCircle(p.x, p.y, r);
        this.fillStyle(C.velvetDeep, 0.35);
        this.fillCircle(p.x + r * 0.2, p.y + r * 0.2, r * 0.6);
      }
    });
  }

  override destroy(fromScene?: boolean): void {
    this.chaseEv?.remove(false);
    this.chaseEv = null;
    super.destroy(fromScene);
  }
}

// ---------------------------------------------------------------- icons

export type IconName = 'back' | 'pause' | 'play' | 'home' | 'retry' | 'sound' | 'music' | 'vibration' | 'close';

/** Draws a 40-unit icon centred on (x, y) into `g`. `off` adds a slash. */
export function drawIcon(g: Phaser.GameObjects.Graphics, name: IconName, x: number, y: number, color: number, s = 40, off = false): void {
  const u = s / 40;
  g.fillStyle(color, 1);
  g.lineStyle(5 * u, color, 1);
  switch (name) {
    case 'back':
      g.fillTriangle(x - 16 * u, y, x - 2 * u, y - 14 * u, x - 2 * u, y + 14 * u);
      g.fillRoundedRect(x - 4 * u, y - 5 * u, 20 * u, 10 * u, 3 * u);
      break;
    case 'pause':
      g.fillRoundedRect(x - 13 * u, y - 15 * u, 9 * u, 30 * u, 3 * u);
      g.fillRoundedRect(x + 4 * u, y - 15 * u, 9 * u, 30 * u, 3 * u);
      break;
    case 'play':
      g.fillTriangle(x - 10 * u, y - 16 * u, x - 10 * u, y + 16 * u, x + 16 * u, y);
      break;
    case 'home':
      g.fillTriangle(x - 18 * u, y - 2 * u, x, y - 18 * u, x + 18 * u, y - 2 * u);
      g.fillRect(x - 12 * u, y - 3 * u, 24 * u, 18 * u);
      break;
    case 'retry': {
      g.beginPath();
      g.arc(x, y, 13 * u, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(230), false);
      g.strokePath();
      const a = polar(x, y, 13 * u, Phaser.Math.DegToRad(-60));
      g.fillTriangle(a.x - 8 * u, a.y - 6 * u, a.x + 6 * u, a.y - 8 * u, a.x + 2 * u, a.y + 7 * u);
      break;
    }
    case 'sound':
      g.fillRect(x - 17 * u, y - 6 * u, 9 * u, 12 * u);
      g.fillTriangle(x - 10 * u, y, x + 2 * u, y - 14 * u, x + 2 * u, y + 14 * u);
      g.lineStyle(3.5 * u, color, 1);
      g.beginPath(); g.arc(x + 4 * u, y, 8 * u, -0.9, 0.9, false); g.strokePath();
      g.beginPath(); g.arc(x + 4 * u, y, 15 * u, -0.9, 0.9, false); g.strokePath();
      break;
    case 'music':
      g.fillEllipse(x - 8 * u, y + 11 * u, 14 * u, 10 * u);
      g.fillEllipse(x + 10 * u, y + 7 * u, 14 * u, 10 * u);
      g.fillRect(x - 3 * u, y - 15 * u, 4 * u, 26 * u);
      g.fillRect(x + 15 * u, y - 19 * u, 4 * u, 26 * u);
      g.fillTriangle(x - 3 * u, y - 15 * u, x + 19 * u, y - 19 * u, x + 19 * u, y - 11 * u);
      g.fillTriangle(x - 3 * u, y - 15 * u, x - 3 * u, y - 7 * u, x + 19 * u, y - 11 * u);
      break;
    case 'vibration':
      g.lineStyle(4 * u, color, 1);
      g.strokeRoundedRect(x - 8 * u, y - 15 * u, 16 * u, 30 * u, 4 * u);
      g.lineStyle(3 * u, color, 1);
      for (const sx of [-1, 1]) {
        g.beginPath();
        g.moveTo(x + sx * 13 * u, y - 9 * u);
        g.lineTo(x + sx * 17 * u, y - 4 * u);
        g.lineTo(x + sx * 13 * u, y + 1 * u);
        g.lineTo(x + sx * 17 * u, y + 6 * u);
        g.lineTo(x + sx * 13 * u, y + 11 * u);
        g.strokePath();
      }
      break;
    case 'close':
      g.lineStyle(6 * u, color, 1);
      g.lineBetween(x - 12 * u, y - 12 * u, x + 12 * u, y + 12 * u);
      g.lineBetween(x + 12 * u, y - 12 * u, x - 12 * u, y + 12 * u);
      break;
  }
  if (off) {
    g.lineStyle(9 * u, C.velvetDeep, 1);
    g.lineBetween(x - 17 * u, y - 17 * u, x + 17 * u, y + 17 * u);
    g.lineStyle(5 * u, C.red, 1);
    g.lineBetween(x - 17 * u, y - 17 * u, x + 17 * u, y + 17 * u);
  }
}

// ---------------------------------------------------------------- buttons

export type ButtonKind = 'main' | 'secondary' | 'icon' | 'iconGold';

export interface ButtonOpts {
  kind?: ButtonKind;
  w?: number;
  h?: number;
  icon?: IconName;
  fontSize?: number;
  /** Play the tap sound (default true). */
  sound?: boolean;
}

/**
 * A pill (main: marquee gold with bulb dots, dark text; secondary: carpet plum, cream text) or a
 * round 88-unit icon button. Press dims the bulbs and drops the face 3 units; fires on release.
 * The hit area is never smaller than 88 x 88.
 */
export class Button extends Phaser.GameObjects.Container {
  readonly kind: ButtonKind;
  readonly bw: number;
  readonly bh: number;
  private g: Phaser.GameObjects.Graphics;
  private iconG: Phaser.GameObjects.Graphics | null = null;
  private text: Phaser.GameObjects.Text | null = null;
  private icon: IconName | undefined;
  private pressed = false;
  private enabled = true;
  private struck = false;
  private onTap: () => void;
  private sound: boolean;

  constructor(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, opts: ButtonOpts = {}) {
    super(scene, x, y);
    this.kind = opts.kind ?? 'main';
    const round = this.kind === 'icon' || this.kind === 'iconGold';
    this.bw = opts.w ?? (round ? TOUCH : this.kind === 'main' ? 400 : 340);
    this.bh = opts.h ?? (round ? TOUCH : this.kind === 'main' ? 100 : 88);
    this.onTap = onTap;
    this.sound = opts.sound ?? true;
    this.icon = opts.icon;
    this.g = scene.add.graphics();
    this.add(this.g);
    if (this.icon) {
      this.iconG = scene.add.graphics();
      this.add(this.iconG);
    }
    if (text) {
      const kind: LabelKind = this.kind === 'secondary' ? 'buttonSecondary' : 'button';
      this.text = label(scene, 0, 0, text, kind, opts.fontSize ? { size: opts.fontSize } : {});
      if (this.kind === 'icon' || this.kind === 'secondary') this.text.setColor(HEX.cream);
      this.add(this.text);
    }
    this.setSize(Math.max(TOUCH, this.bw), Math.max(TOUCH, this.bh));
    this.setInteractive();
    this.on('pointerdown', () => { if (this.enabled) { this.pressed = true; this.draw(); } });
    this.on('pointerout', () => { if (this.pressed) { this.pressed = false; this.draw(); } });
    this.on('pointerup', () => {
      if (!this.pressed || !this.enabled) return;
      this.pressed = false;
      this.draw();
      sfx.unlock();
      if (this.sound) sfx.tap();
      buzz(12);
      this.onTap();
    });
    this.draw();
    scene.add.existing(this);
  }

  setLabel(text: string): this { this.text?.setText(text.toUpperCase()); return this; }
  setIcon(icon: IconName): this { this.icon = icon; this.draw(); return this; }
  /** Shows the icon struck through (a setting turned off). */
  setOff(off: boolean): this { this.struck = off; this.draw(); return this; }
  setEnabled(on: boolean): this { this.enabled = on; this.pressed = false; this.setAlpha(on ? 1 : 0.45); this.draw(); return this; }
  setOnTap(fn: () => void): this { this.onTap = fn; return this; }

  private draw(): void {
    const g = this.g;
    const w = this.bw;
    const h = this.bh;
    const drop = this.pressed ? 3 : 0;
    const round = this.kind === 'icon' || this.kind === 'iconGold';
    const gold = this.kind === 'main' || this.kind === 'iconGold';
    const face = gold ? C.gold : C.plum;
    const under = gold ? C.goldDark : C.velvetDeep;
    g.clear();
    if (round) {
      const r = Math.min(w, h) / 2 - 2;
      g.fillStyle(C.black, 0.3);
      g.fillCircle(0, 6, r);
      g.fillStyle(under, 1);
      g.fillCircle(0, 3, r);
      g.fillStyle(this.struck ? mixColor(face, C.velvetDeep, 0.35) : face, 1);
      g.fillCircle(0, drop, r);
      g.lineStyle(3, gold ? C.cream : C.gold, gold ? 0.5 : 0.85);
      g.strokeCircle(0, drop, r - 4);
      g.fillStyle(C.white, 0.18);
      g.fillEllipse(-r * 0.3, drop - r * 0.45, r * 0.9, r * 0.45);
    } else {
      const r = h / 2;
      g.fillStyle(C.black, 0.3);
      g.fillRoundedRect(-w / 2, -h / 2 + 7, w, h, r);
      g.fillStyle(under, 1);
      g.fillRoundedRect(-w / 2, -h / 2 + 3, w, h, r);
      g.fillStyle(face, 1);
      g.fillRoundedRect(-w / 2, -h / 2 + drop, w, h, r);
      g.fillStyle(C.white, gold ? 0.22 : 0.1);
      g.fillRoundedRect(-w / 2 + 18, -h / 2 + drop + 8, w - 36, h * 0.28, h * 0.14);
      // bulb dots around the edge
      const pts = roundRectPoints(-w / 2 + 9, -h / 2 + drop + 9, w - 18, h - 18, r - 9, 18);
      const dotOn = gold ? C.cream : C.gold;
      const dotOff = gold ? C.goldDark : C.bulbOff;
      for (const p of pts) {
        g.fillStyle(this.pressed ? dotOff : dotOn, this.pressed ? 0.8 : 0.95);
        g.fillCircle(p.x, p.y, 2.5);
      }
    }
    if (this.iconG && this.icon) {
      this.iconG.clear();
      const col = gold ? C.velvetDeep : C.cream;
      const ix = this.text ? -w / 2 + h * 0.62 : 0;
      drawIcon(this.iconG, this.icon, ix, drop, col, round ? 40 : 36, this.struck);
    }
    if (this.text) {
      this.text.x = this.icon && !round ? h * 0.25 : 0;
      this.text.y = drop - 1;
    }
  }
}

/** The main gold action button (e.g. PLAY, RESUME). */
export function mainButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, opts: Omit<ButtonOpts, 'kind'> = {}): Button {
  return new Button(scene, x, y, text, onTap, { ...opts, kind: 'main' });
}

/** The quiet plum button (HOME, RESTART). */
export function secondaryButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void, opts: Omit<ButtonOpts, 'kind'> = {}): Button {
  return new Button(scene, x, y, text, onTap, { ...opts, kind: 'secondary' });
}

/** A round 88-unit icon button (plum, or gold with `gold`). */
export function iconButton(scene: Phaser.Scene, x: number, y: number, icon: IconName, onTap: () => void, gold = false): Button {
  return new Button(scene, x, y, '', onTap, { kind: gold ? 'iconGold' : 'icon', icon });
}

/** An icon button bound to a saved setting (sound / music / vibration): struck through when off. */
export function settingToggle(scene: Phaser.Scene, x: number, y: number, key: SettingKey): Button {
  const icon: IconName = key === 'sound' ? 'sound' : key === 'music' ? 'music' : 'vibration';
  const b = iconButton(scene, x, y, icon, () => { b.setOff(!toggleSetting(key)); });
  b.setOff(!getSettings()[key]);
  b.setName(`toggle-${key}`);
  return b;
}

/** The back-to-hub button, top left (only inside the hub). Returns null outside it. */
export function hubBackButton(scene: Phaser.Scene): Button | null {
  if (!inHub()) return null;
  const b = iconButton(scene, EDGE + TOUCH / 2, EDGE + TOUCH / 2, 'back', () => exitToHub());
  b.setName('hub-back').setDepth(100);
  return b;
}

// ---------------------------------------------------------------- panels

export interface PanelOpts {
  /** Where the perforated stub line and side notches sit, as a fraction of the height (default 0.72). */
  stubAt?: number;
  /** Draw a bulb ring along the top and bottom (default true). */
  bulbs?: boolean;
  fill?: number;
  fillAlpha?: number;
}

/** Outline of a ticket: scalloped top, semicircle notches left and right, rounded bottom corners. */
export function ticketShape(x: number, y: number, w: number, h: number, stubAt = 0.72): Phaser.Math.Vector2[] {
  const V = (px: number, py: number) => new Phaser.Math.Vector2(px, py);
  const pts: Phaser.Math.Vector2[] = [];
  const x1 = x + w;
  const y1 = y + h;
  const ym = y + h * stubAt;
  const notch = 22;
  const corner = 20;
  const nScallop = Math.max(4, Math.round(w / 56));
  const sw = w / nScallop;
  const sr = sw / 2;
  // top: shallow scallops bulging upward
  for (let i = 0; i < nScallop; i++) {
    const cx = x + sw * i + sr;
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI - (k / 8) * Math.PI;
      pts.push(V(cx + Math.cos(a) * sr, y - Math.sin(a) * sr * 0.45));
    }
  }
  // right side with an inward notch
  pts.push(V(x1, ym - notch));
  for (let k = 1; k < 12; k++) {
    const a = -Math.PI / 2 + (k / 12) * Math.PI;
    pts.push(V(x1 - Math.cos(a) * notch, ym + Math.sin(a) * notch));
  }
  pts.push(V(x1, ym + notch));
  // bottom right corner
  for (let k = 0; k <= 6; k++) {
    const a = (k / 6) * (Math.PI / 2);
    pts.push(V(x1 - corner + Math.cos(a) * corner, y1 - corner + Math.sin(a) * corner));
  }
  // bottom left corner
  for (let k = 0; k <= 6; k++) {
    const a = Math.PI / 2 + (k / 6) * (Math.PI / 2);
    pts.push(V(x + corner + Math.cos(a) * corner, y1 - corner + Math.sin(a) * corner));
  }
  // left side with an inward notch
  pts.push(V(x, ym + notch));
  for (let k = 1; k < 12; k++) {
    const a = Math.PI / 2 - (k / 12) * Math.PI;
    pts.push(V(x + Math.cos(a) * notch, ym + Math.sin(a) * notch));
  }
  pts.push(V(x, ym - notch));
  return pts;
}

/**
 * A velvet-deep ticket panel centred on (x, y): scalloped top, side notches, a perforated stub line,
 * a gold rim and a marquee bulb row top and bottom. Add your content to it (local coordinates).
 */
export class TicketPanel extends Phaser.GameObjects.Container {
  readonly pw: number;
  readonly ph: number;
  readonly bulbs: Bulbs | null;
  /** Local y of the stub line (put the footer buttons or the stub's numbers below it). */
  readonly stubY: number;

  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}) {
    super(scene, x, y);
    this.pw = w;
    this.ph = h;
    const stubAt = opts.stubAt ?? 0.72;
    const left = -w / 2;
    const top = -h / 2;
    this.stubY = top + h * stubAt;
    const g = scene.add.graphics();
    const shape = ticketShape(left, top, w, h, stubAt);
    g.fillStyle(C.black, 0.35);
    g.fillPoints(shape.map((p) => new Phaser.Math.Vector2(p.x, p.y + 10)), true);
    g.fillStyle(opts.fill ?? C.velvetDeep, opts.fillAlpha ?? 1);
    g.fillPoints(shape, true);
    g.lineStyle(4, C.gold, 0.9);
    g.strokePoints(shape, true);
    g.lineStyle(2, C.gold, 0.25);
    g.strokeRoundedRect(left + 18, top + 22, w - 36, h - 40, 14);
    // perforation
    g.fillStyle(C.gold, 0.45);
    for (let px = left + 34; px < left + w - 30; px += 16) g.fillRect(px, this.stubY - 1.5, 8, 3);
    this.add(g);
    if (opts.bulbs ?? true) {
      const n = Math.max(4, Math.floor((w - 80) / 24));
      const topRow = rowPoints(left + 40, left + w - 40, top + 22, n + 1);
      const botRow = rowPoints(left + 40, left + w - 40, top + h - 18, n + 1);
      this.bulbs = new Bulbs(scene, [...topRow, ...botRow], 5);
      this.add(this.bulbs);
    } else {
      this.bulbs = null;
    }
    scene.add.existing(this);
  }
}

export function ticketPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, opts: PanelOpts = {}): TicketPanel {
  return new TicketPanel(scene, x, y, w, h, opts);
}

/** The HUD marquee strip: a velvet-deep rounded rect with a bulb ring every 24 units. */
export class Marquee extends Phaser.GameObjects.Container {
  readonly bulbs: Bulbs;
  constructor(scene: Phaser.Scene, x: number, y: number, w: number, h: number) {
    super(scene, x, y);
    const g = scene.add.graphics();
    g.fillStyle(C.black, 0.3);
    g.fillRoundedRect(-w / 2, -h / 2 + 6, w, h, 22);
    g.fillStyle(C.velvetDeep, 1);
    g.fillRoundedRect(-w / 2, -h / 2, w, h, 22);
    g.lineStyle(3, C.gold, 0.8);
    g.strokeRoundedRect(-w / 2, -h / 2, w, h, 22);
    this.add(g);
    this.bulbs = new Bulbs(scene, roundRectPoints(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 14, 24), 4);
    this.add(this.bulbs);
    scene.add.existing(this);
  }
}

/** A gold ribbon banner with notched tails and dark text (e.g. "SHOW TIME!"). Text is drawn, not an image. */
export function ribbon(scene: Phaser.Scene, x: number, y: number, text: string, w = 420): Phaser.GameObjects.Container {
  const h = 64;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const tail = 46;
  for (const s of [-1, 1]) {
    const ox = s * (w / 2 - 10);
    g.fillStyle(C.goldDark, 1);
    g.fillPoints([
      new Phaser.Math.Vector2(ox, -h / 2 + 12),
      new Phaser.Math.Vector2(ox + s * tail, -h / 2 + 12),
      new Phaser.Math.Vector2(ox + s * (tail - 16), 12),
      new Phaser.Math.Vector2(ox + s * tail, h / 2 + 12),
      new Phaser.Math.Vector2(ox, h / 2 + 12),
    ], true);
  }
  g.fillStyle(C.black, 0.25);
  g.fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 10);
  g.fillStyle(C.gold, 1);
  g.fillRoundedRect(-w / 2, -h / 2, w, h, 10);
  g.fillStyle(C.white, 0.2);
  g.fillRoundedRect(-w / 2 + 12, -h / 2 + 6, w - 24, 14, 7);
  c.add(g);
  c.add(label(scene, 0, 1, text, 'button', { size: 32, spacing: 5 }));
  return c;
}

// ---------------------------------------------------------------- reward marks and play marks

/** A gold star polygon (outer radius r). */
export function drawStar(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number = C.gold, alpha = 1, points = 5): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < points * 2; i++) {
    const rr = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
  }
  g.fillStyle(color, alpha);
  g.fillPoints(pts, true);
}

/** The 1-to-3 star rating on the result card (HUD, not ad sprites): `n` of `of` lit, popping in. */
export function resultStars(scene: Phaser.Scene, x: number, y: number, n: number, of = 3, size = 34): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const gap = size * 2.4;
  for (let i = 0; i < of; i++) {
    const g = scene.add.graphics();
    const lit = i < n;
    const big = i === 1 ? 1.2 : 1;
    const sx = (i - (of - 1) / 2) * gap;
    const sy = i === 1 ? -size * 0.3 : 0;
    drawStar(g, 0, 4, size * big, C.black, 0.3);
    drawStar(g, 0, 0, size * big, lit ? C.gold : C.bulbOff, 1);
    if (lit) drawStar(g, -size * 0.15 * big, -size * 0.15 * big, size * 0.4 * big, C.white, 0.35);
    g.setPosition(sx, sy);
    c.add(g);
    if (lit) {
      g.setScale(0);
      scene.tweens.add({ targets: g, scale: 1, delay: 200 + i * 180, duration: 260, ease: 'Back.easeOut' });
    }
  }
  return c;
}

/** The colour-blind plate behind a kernel: its colour in its own shape (circle, diamond, square, triangle). */
export function drawKernelPlate(g: Phaser.GameObjects.Graphics, color: KernelColor, x: number, y: number, d = 88, alpha = 1): void {
  const k = KERNELS[color];
  drawMark(g, k.mark, x, y + 3, d, k.dark, alpha);
  drawMark(g, k.mark, x, y, d, k.body, alpha * 0.9);
  drawMark(g, k.mark, x, y, d * 0.8, k.dark, alpha * 0.35);
}

/** A small shape badge of a kernel colour (cream rim, coloured fill), e.g. for a corner mark or the hint. */
export function drawKernelMark(g: Phaser.GameObjects.Graphics, color: KernelColor, x: number, y: number, size = 22): void {
  const k = KERNELS[color];
  drawMark(g, k.mark, x, y, size + 6, C.velvetDeep, 1);
  drawMark(g, k.mark, x, y, size + 2, C.cream, 1);
  drawMark(g, k.mark, x, y, size - 3, k.body, 1);
}

/** One of the four mark shapes, size d across, centred on (x, y). */
export function drawMark(g: Phaser.GameObjects.Graphics, shape: MarkShape, x: number, y: number, d: number, color: number, alpha = 1): void {
  const r = d / 2;
  g.fillStyle(color, alpha);
  switch (shape) {
    case 'circle': g.fillCircle(x, y, r); break;
    case 'square': g.fillRoundedRect(x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.25); break;
    case 'diamond':
      g.fillPoints([new Phaser.Math.Vector2(x, y - r * 1.08), new Phaser.Math.Vector2(x + r * 1.08, y), new Phaser.Math.Vector2(x, y + r * 1.08), new Phaser.Math.Vector2(x - r * 1.08, y)], true);
      break;
    case 'triangle':
      g.fillTriangle(x, y - r * 1.1, x + r * 1.1, y + r * 0.85, x - r * 1.1, y + r * 0.85);
      break;
  }
}

/** A popcorn burst: 3 to 5 overlapping cream puffs with warm butter shading. */
export function drawFluff(g: Phaser.GameObjects.Graphics, x: number, y: number, r = 16, seed = 0): void {
  const n = 3 + (Math.abs(Math.floor(seed)) % 3);
  const offs: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed * 1.7;
    offs.push({ x: Math.cos(a) * r * 0.55, y: Math.sin(a) * r * 0.5 });
  }
  g.fillStyle(C.butter, 1);
  for (const o of offs) g.fillCircle(x + o.x + r * 0.12, y + o.y + r * 0.15, r * 0.62);
  g.fillStyle(C.cream, 1);
  for (const o of offs) g.fillCircle(x + o.x, y + o.y, r * 0.58);
  g.fillCircle(x, y, r * 0.55);
  g.fillStyle(C.white, 0.7);
  g.fillCircle(x - r * 0.2, y - r * 0.25, r * 0.2);
}

/** A small flame icon (first-play hint on a hot kernel). */
export function drawFlame(g: Phaser.GameObjects.Graphics, x: number, y: number, s = 28): void {
  const u = s / 28;
  g.fillStyle(C.emberHot, 1);
  g.fillCircle(x, y + 5 * u, 9 * u);
  g.fillTriangle(x - 9 * u, y + 4 * u, x + 9 * u, y + 4 * u, x + 1 * u, y - 16 * u);
  g.fillStyle(C.gold, 1);
  g.fillCircle(x, y + 7 * u, 5 * u);
  g.fillTriangle(x - 5 * u, y + 6 * u, x + 5 * u, y + 6 * u, x + 1 * u, y - 6 * u);
}

/** A cream pointing hand (first-play hint); fingertip at (x, y). */
export function drawHand(g: Phaser.GameObjects.Graphics, x: number, y: number, s = 64): void {
  const u = s / 64;
  const draw = (col: number, a: number, o: number) => {
    g.fillStyle(col, a);
    g.fillRoundedRect(x - 7 * u + o, y + o, 14 * u, 34 * u, 7 * u);
    g.fillRoundedRect(x - 10 * u + o, y + 22 * u + o, 36 * u, 34 * u, 12 * u);
    g.fillRoundedRect(x + 6 * u + o, y + 16 * u + o, 11 * u, 20 * u, 5 * u);
    g.fillRoundedRect(x + 16 * u + o, y + 19 * u + o, 11 * u, 18 * u, 5 * u);
    g.fillRoundedRect(x - 20 * u + o, y + 30 * u + o, 16 * u, 10 * u, 5 * u);
  };
  draw(C.velvetDeep, 0.6, 4 * u);
  draw(C.cream, 1, 0);
}

// ---------------------------------------------------------------- backdrop

/**
 * The lobby backdrop for any screen (the game's own art, never an ad slot): velvet page, curtain
 * folds left and right, a scalloped valance, a plum carpet band at the bottom and a soft vignette.
 */
export function drawLobby(scene: Phaser.Scene, w: number, h: number, opts: { carpet?: boolean; valance?: boolean } = {}): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics().setDepth(-100);
  g.fillStyle(C.velvet, 1);
  g.fillRect(0, 0, w, h);
  // curtain folds
  const fold = 22;
  for (const side of [0, 1]) {
    for (let i = 0; i < 4; i++) {
      const fx = side === 0 ? i * fold : w - (i + 1) * fold;
      g.fillStyle(i % 2 === 0 ? C.velvetDeep : 0x5c1424, i % 2 === 0 ? 0.55 : 0.6);
      g.fillRect(fx, 0, fold, h);
    }
    g.fillStyle(C.white, 0.05);
    g.fillRect(side === 0 ? fold * 1.3 : w - fold * 2.7, 0, 5, h);
  }
  if (opts.carpet ?? true) {
    const ch = Math.round(h * 0.11);
    g.fillStyle(C.plum, 1);
    g.fillRect(0, h - ch, w, ch);
    g.fillStyle(C.velvetDeep, 0.35);
    for (let px = -40; px < w + 40; px += 60) g.fillTriangle(px, h, px + 30, h - ch * 0.5, px + 60, h);
    g.fillStyle(C.gold, 0.5);
    g.fillRect(0, h - ch, w, 3);
  }
  if (opts.valance ?? true) {
    g.fillStyle(C.velvetDeep, 1);
    g.fillRect(0, 0, w, 14);
    const n = 12;
    const sw = w / n;
    for (let i = 0; i < n; i++) g.fillCircle(sw * i + sw / 2, 14, sw / 2);
    g.fillStyle(C.gold, 0.6);
    for (let i = 0; i < n; i++) g.fillCircle(sw * i + sw / 2, 14 + sw / 2 - 2, 3);
  }
  // vignette
  for (let i = 0; i < 6; i++) {
    g.fillStyle(C.velvetDeep, 0.08);
    const m = i * 16;
    g.fillRect(0, 0, w, 40 - m / 4 + 20);
    g.fillRect(0, h - 40, w, 40 - i * 5);
    g.fillRect(0, 0, 30 - i * 4, h);
    g.fillRect(w - 30 + i * 4, 0, 30 - i * 4, h);
  }
  return g;
}

/** A velvet-deep dimmer over everything (pause), 80% by default. */
export function dimmer(scene: Phaser.Scene, w: number, h: number, alpha = 0.8): Phaser.GameObjects.Rectangle {
  return scene.add.rectangle(w / 2, h / 2, w, h, C.velvetDeep, alpha).setInteractive();
}
