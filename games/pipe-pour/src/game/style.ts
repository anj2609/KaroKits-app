// Pipe Pour's own look and sound, from styles/cozy-cafe-flat.md. Nothing here is shared with
// other games: palette, type, chunky café buttons, round icon buttons, stars, and a small
// Web Audio sound set (wooden tock, pour, jingle).
import * as Phaser from 'phaser';

export const C = {
  cream: 0xfbf3e6, latte: 0xf1e0c5, walnut: 0x6b4a33, walnutD: 0x4a3222,
  terra: 0xe59a4b, terraD: 0xb86e2a, terraL: 0xedaf6e, groove: 0x7a4e2c,
  water: 0x4fb3d9, waterL: 0xa6e3f7, sage: 0x8db48e, sageD: 0x5f8a61, sageL: 0xa9c9aa,
  gold: 0xf4c04e, goldD: 0xc99526, ink: 0x3b2a1e,
};
export const HEX = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
export const FONT = '"Nunito", "Arial Rounded MT Bold", "Varela Round", "Segoe UI", system-ui, sans-serif';

export function label(scene: Phaser.Scene, x: number, y: number, s: string, size: number, color = C.walnut, stroke?: number) {
  return scene.add.text(x, y, s, {
    fontFamily: FONT, fontSize: `${size}px`, fontStyle: '900', color: HEX(color),
    stroke: stroke !== undefined ? HEX(stroke) : undefined, strokeThickness: stroke !== undefined ? Math.round(size / 7) : 0,
    align: 'center',
  }).setOrigin(0.5);
}

/** A chunky café block: flat face, darker bottom edge, soft top highlight. */
export function block(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, face: number, edge: number, shine: number, r: number, down = false) {
  const e = Math.max(4, Math.round(h * 0.08));
  g.fillStyle(edge, 1); g.fillRoundedRect(x, y + e, w, h - e, r);
  g.fillStyle(face, 1); g.fillRoundedRect(x, y + (down ? e : 0), w, h - e, r);
  g.fillStyle(shine, 1); g.fillRoundedRect(x + r * 0.45, y + (down ? e : 0) + e * 0.6, w - r * 0.9, (h - e) * 0.34, r * 0.6);
}

/** The main café button: face sinks onto its edge when pressed. */
export function cafeButton(scene: Phaser.Scene, x: number, y: number, text: string, onTap: () => void,
  o: { w?: number; h?: number; face?: number; edge?: number; shine?: number; size?: number; color?: number } = {}) {
  const w = o.w ?? 360, h = o.h ?? 112, face = o.face ?? C.sage, edge = o.edge ?? C.sageD, shine = o.shine ?? C.sageL;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const t = label(scene, 0, -6, text, o.size ?? 46, o.color ?? C.cream);
  const draw = (down: boolean) => { g.clear(); block(g, -w / 2, -h / 2, w, h, face, edge, shine, h * 0.3, down); t.y = down ? 0 : -6; };
  draw(false);
  c.add([g, t]).setSize(w, h).setInteractive({ useHandCursor: true });
  let pressed = false;
  c.on('pointerdown', () => { pressed = true; draw(true); sfx.tap(); });
  c.on('pointerout', () => { if (pressed) { pressed = false; draw(false); } });
  c.on('pointerup', () => { if (!pressed) return; pressed = false; draw(false); onTap(); });
  return c;
}

export type Glyph = 'home' | 'levels' | 'restart' | 'hint' | 'sound' | 'mute' | 'back' | 'pause';

export function drawGlyph(g: Phaser.GameObjects.Graphics, glyph: Glyph, color: number, s = 1) {
  g.fillStyle(color, 1); g.lineStyle(7 * s, color, 1);
  const L = (a: number, b: number, c: number, d: number) => g.lineBetween(a * s, b * s, c * s, d * s);
  if (glyph === 'home') { g.fillTriangle(-22 * s, -2 * s, 0, -22 * s, 22 * s, -2 * s); g.fillRoundedRect(-15 * s, -4 * s, 30 * s, 22 * s, 4 * s); }
  if (glyph === 'levels') { for (const [x, y] of [[-14, -14], [6, -14], [-14, 6], [6, 6]]) g.fillRoundedRect(x * s, y * s, 10 * s, 10 * s, 3 * s); }
  if (glyph === 'restart') { g.beginPath(); g.arc(0, 0, 15 * s, Phaser.Math.DegToRad(-60), Phaser.Math.DegToRad(250)); g.strokePath(); g.fillTriangle(6 * s, -24 * s, 16 * s, -10 * s, 0, -8 * s); }
  if (glyph === 'hint') { g.fillCircle(0, -5 * s, 14 * s); g.fillRoundedRect(-7 * s, 8 * s, 14 * s, 10 * s, 3 * s); }
  if (glyph === 'sound' || glyph === 'mute') {
    g.fillRect(-20 * s, -8 * s, 11 * s, 16 * s); g.fillTriangle(-10 * s, -8 * s, 4 * s, -20 * s, 4 * s, 20 * s); g.fillTriangle(-10 * s, 8 * s, 4 * s, -20 * s, 4 * s, 20 * s);
    if (glyph === 'sound') { g.beginPath(); g.arc(6 * s, 0, 13 * s, -0.9, 0.9); g.strokePath(); } else { L(10, -10, 24, 10); L(24, -10, 10, 10); }
  }
  if (glyph === 'back') { L(8, -16, -8, 0); L(-8, 0, 8, 16); }
  if (glyph === 'pause') { g.fillRoundedRect(-14 * s, -16 * s, 10 * s, 32 * s, 3 * s); g.fillRoundedRect(4 * s, -16 * s, 10 * s, 32 * s, 3 * s); }
}

/** A round icon button: terracotta (or given) disc with a cream glyph. */
export function iconButton(scene: Phaser.Scene, x: number, y: number, glyph: Glyph, onTap: () => void,
  o: { face?: number; edge?: number; r?: number } = {}) {
  const r = o.r ?? 44, face = o.face ?? C.terra, edge = o.edge ?? C.terraD;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics(), ic = scene.add.graphics();
  const draw = (down: boolean) => {
    g.clear(); g.fillStyle(edge, 1); g.fillCircle(0, 6, r); g.fillStyle(face, 1); g.fillCircle(0, down ? 6 : 0, r);
    ic.y = down ? 6 : 0;
  };
  draw(false); drawGlyph(ic, glyph, C.cream);
  c.add([g, ic]).setSize(r * 2, r * 2).setInteractive({ useHandCursor: true });
  let pressed = false;
  c.on('pointerdown', () => { pressed = true; draw(true); sfx.tap(); });
  c.on('pointerout', () => { if (pressed) { pressed = false; draw(false); } });
  c.on('pointerup', () => { if (!pressed) return; pressed = false; draw(false); onTap(); });
  (c as unknown as { setGlyph(gl: Glyph): void }).setGlyph = (gl: Glyph) => { ic.clear(); drawGlyph(ic, gl, C.cream); };
  return c;
}

/** A five-point star, gold with a darker rim; `filled` false draws an empty socket. */
export function star(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, filled: boolean) {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.48 : r;
    pts.push(new Phaser.Math.Vector2(x + Math.cos(a) * rr, y + Math.sin(a) * rr));
  }
  g.fillStyle(filled ? C.goldD : C.walnutD, filled ? 1 : 0.25);
  g.fillPoints(pts.map(p => new Phaser.Math.Vector2(p.x, p.y + r * 0.12)), true);
  g.fillStyle(filled ? C.gold : C.walnut, filled ? 1 : 0.22);
  g.fillPoints(pts, true);
}

// ---- Sound: wooden tocks, a pour, a warm jingle -------------------------------------------------
class Sfx {
  private ac: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  on = true;
  unlock() {
    if (!this.ac) {
      const ac = new AudioContext(); this.ac = ac;
      this.out = ac.createGain(); this.out.gain.value = 0.7; this.out.connect(ac.destination);
      const n = ac.sampleRate; this.noise = ac.createBuffer(1, n, ac.sampleRate);
      const d = this.noise.getChannelData(0); let x = 12345;
      for (let i = 0; i < n; i++) { x = (x * 1103515245 + 12345) >>> 0; d[i] = (x / 4294967296) * 2 - 1; } // texture only
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
  }
  private tone(freq: number, dur: number, type: OscillatorType, vol: number, delay = 0, slide = 1) {
    const ac = this.ac; if (!ac || !this.out || !this.on) return;
    const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (slide !== 1) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out); o.start(t); o.stop(t + dur + 0.02);
  }
  private hiss(dur: number, vol: number, from: number, to: number, delay = 0, q = 1.4) {
    const ac = this.ac; if (!ac || !this.out || !this.on || !this.noise) return;
    const t = ac.currentTime + delay, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = q;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.out); s.start(t, (delay * 7.3) % 0.4); s.stop(t + dur + 0.02);
  }
  tap() { this.tone(880, 0.04, 'sine', 0.12); }
  tock(step = 0) { this.tone(260 + (step % 5) * 18, 0.09, 'triangle', 0.32, 0, 0.7); this.hiss(0.03, 0.18, 3000, 1500); }
  bump() { this.tone(140, 0.08, 'sine', 0.2, 0, 0.8); }
  pour(seconds: number) { for (let i = 0; i < Math.ceil(seconds / 0.25); i++) this.hiss(0.3, 0.09, 900 - i * 20, 500, i * 0.25, 3); }
  plop() { this.tone(520, 0.12, 'sine', 0.3, 0, 1.6); }
  starPop(i: number) { this.tone([659, 784, 988][i] ?? 988, 0.18, 'triangle', 0.28); }
  jingle() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.22, i * 0.11)); }
}
export const sfx = new Sfx();
