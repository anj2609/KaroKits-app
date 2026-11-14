/**
 * Bounce Court sound set: every sound is synthesised with Web Audio at play time.
 * No audio files, no libraries. Follows the "Sound mood" section of the style card
 * (`styles/street-court-hivis.md`): rubber on concrete, steel rim clang, net brush,
 * arena-horn buzzer, square-wave combo blips, a quiet 90 bpm loop.
 *
 * Mix (relative, before the master compressor):
 *   master 0.8 -> sfx bus 1.0 (one-shots peak 0.1..0.8)
 *             -> music bus 0.28 (loop elements peak 0.05..0.9, so roughly -12 dB under SFX)
 *
 * Voice policy: at most {@link MAX_VOICES} one-shots alive at once. Ordinary sounds
 * stop at MAX_VOICES - 2, so the important cues (miss, new best, whistle) always have
 * room. Each event also has a short per-event cooldown, so calling a method every
 * frame cannot pile up nodes. Nodes are only created when an event fires, never per frame.
 *
 * Headless / no Web Audio: every method is a safe no-op.
 */

/** Hard cap on simultaneous SFX voices. */
const MAX_VOICES = 12;
/** Voices left free for important cues (miss, newBest, whistle). */
const RESERVED_VOICES = 2;

const LEVEL_MASTER = 0.8;
const LEVEL_SFX = 1.0;
const LEVEL_MUSIC = 0.28;

const BPM = 90;
const STEP_SEC = 60 / BPM / 4; // one 16th note
const STEPS = 32; // two bars
const LOOKAHEAD_SEC = 0.12;
const TICK_MS = 25;
const SWING_SEC = 0.022;

const SILENT = 0.0001;

/** Two-bar progression: Am7 then Fmaj7 (bass note, pad voicing in Hz). */
const CHORDS: ReadonlyArray<{ readonly bass: number; readonly pad: readonly number[] }> = [
  { bass: 110.0, pad: [220.0, 261.63, 329.63, 392.0] },
  { bass: 87.31, pad: [174.61, 220.0, 261.63, 329.63] },
];

/** Kick placement per bar (16th-note steps), boom-bap feel. */
const KICKS: ReadonlyArray<readonly number[]> = [
  [0, 10],
  [0, 7, 10],
];

interface Rig {
  master: GainNode;
  sfx: GainNode;
  music: GainNode;
  noise: AudioBuffer;
}

interface Voice {
  ctx: AudioContext;
  out: AudioNode;
  noise: AudioBuffer;
  t: number;
}

function clamp01(v: number): number {
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
}

/** Small random pitch factor (+-range) so repeated hits do not sound identical. */
function vary(range: number): number {
  return 1 + (Math.random() * 2 - 1) * range;
}

function findAudioCtor(): typeof AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** Gain envelope: silent -> linear attack to peak -> exponential decay to silent. */
function env(
  ctx: AudioContext,
  dest: AudioNode,
  t: number,
  attack: number,
  peak: number,
  decay: number,
): GainNode {
  const g = ctx.createGain();
  const p = Math.max(peak, SILENT * 2);
  g.gain.setValueAtTime(SILENT, t);
  g.gain.linearRampToValueAtTime(p, t + attack);
  g.gain.exponentialRampToValueAtTime(SILENT, t + attack + decay);
  g.connect(dest);
  return g;
}

function osc(
  ctx: AudioContext,
  type: OscillatorType,
  freq: number,
  t: number,
  dur: number,
  dest: AudioNode,
): OscillatorNode {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.connect(dest);
  o.start(t);
  o.stop(t + dur);
  return o;
}

function noise(
  ctx: AudioContext,
  buf: AudioBuffer,
  t: number,
  dur: number,
  dest: AudioNode,
): AudioBufferSourceNode {
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.connect(dest);
  const offset = Math.random() * Math.max(0, buf.duration - dur - 0.01);
  src.start(t, offset);
  src.stop(t + dur);
  return src;
}

function filter(
  ctx: AudioContext,
  type: BiquadFilterType,
  freq: number,
  q: number,
  dest: AudioNode,
): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.connect(dest);
  return f;
}

/**
 * The game's sound player. Create one instance and share it between scenes.
 *
 * Call {@link Sound.unlock} from the first pointer-down (and it is harmless to call
 * on every tap). Until then, and wherever Web Audio is missing, everything is silent.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private rig: Rig | null = null;
  private failed = false;
  private unlocked = false;
  private voices = 0;
  private sfxOn = true;
  private musicOn = true;
  private muted = false;
  private musicWanted = false;
  private gate: GainNode | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private nextStepTime = 0;
  private step = 0;
  private readonly lastAt = new Map<string, number>();

  /** True once an AudioContext exists and is running (after a user gesture). */
  get ready(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  // ---------------------------------------------------------------- control

  /**
   * Create (first call) and resume the AudioContext. Call from a user gesture
   * (pointerdown). Safe to call repeatedly; does nothing while muted by the hub.
   */
  unlock(): void {
    if (!this.ensure()) return;
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.muted && ctx.state !== 'running') {
      void ctx.resume().catch(() => undefined);
    }
    if (!this.unlocked) {
      this.unlocked = true;
      // iOS WebView: playing a silent buffer inside the gesture opens the output.
      try {
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
        src.connect(ctx.destination);
        src.start();
      } catch {
        // Ignore: some engines refuse before resume settles; resume alone suffices there.
      }
    }
    this.syncMusic();
  }

  /** Sound-effects setting (Settings screen). Off silences all one-shots. */
  setSfx(on: boolean): void {
    this.sfxOn = on;
    const ctx = this.ctx;
    const rig = this.rig;
    if (ctx && rig) rig.sfx.gain.setTargetAtTime(on ? LEVEL_SFX : 0, ctx.currentTime, 0.02);
  }

  /** Music setting (Settings screen). Off stops the loop; on resumes it if it was started. */
  setMusic(on: boolean): void {
    this.musicOn = on;
    this.syncMusic();
  }

  /**
   * Hub pause / resume: `mute(true)` silences everything at once and suspends the
   * AudioContext (the music scheduler idles); `mute(false)` resumes and fades back in.
   */
  mute(on: boolean): void {
    this.muted = on;
    const ctx = this.ctx;
    const rig = this.rig;
    if (!ctx || !rig) return;
    const now = ctx.currentTime;
    rig.master.gain.cancelScheduledValues(now);
    if (on) {
      rig.master.gain.setValueAtTime(0, now);
      void ctx.suspend().catch(() => undefined);
    } else {
      rig.master.gain.setValueAtTime(0, now);
      rig.master.gain.setTargetAtTime(LEVEL_MASTER, now, 0.05);
      if (this.unlocked) void ctx.resume().catch(() => undefined);
    }
  }

  /** Start the background loop (if the music setting is on). Safe before unlock. */
  startMusic(): void {
    this.musicWanted = true;
    this.syncMusic();
  }

  /** Stop the background loop with a short fade. */
  stopMusic(): void {
    this.musicWanted = false;
    this.syncMusic();
  }

  /** Stop everything and close the AudioContext. A later unlock() starts afresh. */
  dispose(): void {
    this.musicWanted = false;
    this.syncMusic();
    const ctx = this.ctx;
    this.ctx = null;
    this.rig = null;
    this.unlocked = false;
    this.voices = 0;
    if (ctx) void ctx.close().catch(() => undefined);
  }

  // ---------------------------------------------------------------- SFX

  /** Ball hits the floor. `strength` 0..1 (impact speed); near 0 plays nothing. */
  bounce(strength = 1): void {
    const s = clamp01(strength);
    if (s < 0.03) return;
    const v = this.voice('bounce', 0.045, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const p = vary(0.03);
    const body = env(ctx, out, t, 0.003, 0.25 + 0.55 * s, 0.11);
    const o = osc(ctx, 'sine', 120 * p, t, 0.13, body);
    o.frequency.exponentialRampToValueAtTime(55 * p, t + 0.11);
    // Octave layer so the thud still reads on small phone speakers.
    const harm = env(ctx, out, t, 0.003, 0.05 + 0.1 * s, 0.08);
    const h = osc(ctx, 'triangle', 240 * p, t, 0.1, harm);
    h.frequency.exponentialRampToValueAtTime(110 * p, t + 0.08);
    const click = filter(ctx, 'lowpass', 2000, 0.7, env(ctx, out, t, 0.001, 0.12 + 0.3 * s, 0.015));
    noise(ctx, v.noise, t, 0.02, click);
    this.hold(o);
  }

  /** Ball hits the rim. `strength` 0..1. Steel clang with slight vibrato. */
  rim(strength = 1): void {
    const s = clamp01(strength);
    if (s < 0.03) return;
    const v = this.voice('rim', 0.06, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const p = vary(0.02);
    const g = env(ctx, out, t, 0.002, 0.08 + 0.14 * s, 0.28);
    const a = osc(ctx, 'triangle', 620 * p, t, 0.32, g);
    const b = osc(ctx, 'triangle', 931 * p, t, 0.32, g);
    a.detune.value = -5;
    b.detune.value = 5;
    const depth = ctx.createGain();
    depth.gain.value = 6;
    depth.connect(a.frequency);
    depth.connect(b.frequency);
    osc(ctx, 'sine', 7, t, 0.32, depth);
    this.hold(a);
  }

  /** Ball hits the backboard: a dull, woody thump. */
  board(): void {
    const v = this.voice('board', 0.06, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const p = vary(0.03);
    const body = env(ctx, out, t, 0.003, 0.5, 0.09);
    const o = osc(ctx, 'sine', 180 * p, t, 0.11, body);
    o.frequency.exponentialRampToValueAtTime(80 * p, t + 0.09);
    const knock = filter(ctx, 'lowpass', 900, 0.8, env(ctx, out, t, 0.002, 0.3, 0.04));
    noise(ctx, v.noise, t, 0.05, knock);
    this.hold(o);
  }

  /** Clean basket (no rim): band-passed noise sweeping 6 -> 3 kHz, soft attack. */
  swish(): void {
    const v = this.voice('swish', 0.15, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const g = env(ctx, out, t, 0.04, 0.45, 0.18);
    const bp = filter(ctx, 'bandpass', 6000, 1.5, g);
    bp.frequency.setValueAtTime(6000, t);
    bp.frequency.exponentialRampToValueAtTime(3000, t + 0.22);
    this.hold(noise(ctx, v.noise, t, 0.24, bp));
  }

  /** Ball passes through the net: short noise brush plus a low thump. */
  net(): void {
    const v = this.voice('net', 0.08, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const brush = filter(ctx, 'bandpass', 2500, 0.8, env(ctx, out, t, 0.005, 0.3, 0.11));
    const n = noise(ctx, v.noise, t, 0.12, brush);
    const thump = env(ctx, out, t, 0.003, 0.45, 0.075);
    osc(ctx, 'sine', 90, t, 0.09, thump);
    osc(ctx, 'triangle', 180, t, 0.07, env(ctx, out, t, 0.003, 0.06, 0.05));
    this.hold(n);
  }

  /** A basket counts: two-note scoreboard stamp (pairs with net() or swish()). */
  basket(): void {
    const v = this.voice('basket', 0.1, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const lp = filter(ctx, 'lowpass', 3000, 0.7, out);
    osc(ctx, 'square', 660, t, 0.07, env(ctx, lp, t, 0.002, 0.12, 0.06));
    const last = osc(ctx, 'square', 990, t + 0.06, 0.1, env(ctx, lp, t + 0.06, 0.002, 0.12, 0.09));
    this.hold(last);
  }

  /**
   * Combo step blip: square wave from 440 Hz, rising one semitone per `step`
   * (0 = 440 Hz; clamped to 0..24, i.e. two octaves).
   */
  combo(step: number): void {
    const v = this.voice('combo', 0.03, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const n = Number.isFinite(step) ? Math.max(0, Math.min(24, Math.floor(step))) : 0;
    const f = 440 * Math.pow(2, n / 12);
    const lp = filter(ctx, 'lowpass', 4000, 0.7, env(ctx, out, t, 0.002, 0.13, 0.068));
    this.hold(osc(ctx, 'square', f, t, 0.075, lp));
  }

  /** "On fire" streak: rising noise whoosh with a low swell. */
  fire(): void {
    const v = this.voice('fire', 0.5, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const g = env(ctx, out, t, 0.12, 0.35, 0.38);
    const bp = filter(ctx, 'bandpass', 300, 1.2, g);
    bp.frequency.setValueAtTime(300, t);
    bp.frequency.exponentialRampToValueAtTime(2800, t + 0.42);
    const n = noise(ctx, v.noise, t, 0.52, bp);
    const swell = env(ctx, out, t, 0.15, 0.22, 0.3);
    const o = osc(ctx, 'sine', 70, t, 0.47, swell);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.4);
    this.hold(n);
  }

  /** Miss / game over: 110 Hz sawtooth arena horn through a 900 Hz low-pass, 550 ms. */
  miss(): void {
    const v = this.voice('miss', 0.3, true);
    if (!v) return;
    const { ctx, out, t } = v;
    const g = ctx.createGain();
    g.gain.setValueAtTime(SILENT, t);
    g.gain.linearRampToValueAtTime(0.3, t + 0.012);
    g.gain.setValueAtTime(0.3, t + 0.45);
    g.gain.exponentialRampToValueAtTime(SILENT, t + 0.55);
    g.connect(out);
    const lp = filter(ctx, 'lowpass', 900, 1, g);
    const a = osc(ctx, 'sawtooth', 110, t, 0.56, lp);
    const b = osc(ctx, 'sawtooth', 110, t, 0.56, lp);
    b.detune.value = 12;
    this.hold(a);
  }

  /** UI press: a short, dry mechanical tick. */
  tap(): void {
    const v = this.voice('tap', 0.03, false);
    if (!v) return;
    const { ctx, out, t } = v;
    const o = osc(ctx, 'triangle', 1600, t, 0.04, env(ctx, out, t, 0.001, 0.16, 0.035));
    o.frequency.exponentialRampToValueAtTime(800, t + 0.035);
    this.hold(o);
  }

  /** New best score: rising four-note arpeggio with a spray-can hiss. */
  newBest(): void {
    const v = this.voice('newBest', 1, true);
    if (!v) return;
    const { ctx, out, t } = v;
    const lp = filter(ctx, 'lowpass', 3500, 0.7, out);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    let last: OscillatorNode | null = null;
    for (let i = 0; i < notes.length; i++) {
      const at = t + i * 0.08;
      const decay = i === notes.length - 1 ? 0.3 : 0.11;
      const f = notes[i] ?? 523.25;
      last = osc(ctx, 'square', f, at, decay + 0.01, env(ctx, lp, at, 0.002, 0.1, decay));
    }
    const hiss = filter(ctx, 'highpass', 4000, 0.7, env(ctx, out, t + 0.05, 0.05, 0.08, 0.3));
    noise(ctx, v.noise, t + 0.05, 0.36, hiss);
    if (last) this.hold(last);
  }

  /** Start cue: referee pea-whistle trill, about 0.4 s. */
  whistle(): void {
    const v = this.voice('whistle', 0.5, true);
    if (!v) return;
    const { ctx, out, t } = v;
    const g = ctx.createGain();
    g.gain.setValueAtTime(SILENT, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.015);
    g.gain.setValueAtTime(0.18, t + 0.3);
    g.gain.exponentialRampToValueAtTime(SILENT, t + 0.38);
    g.connect(out);
    const o = osc(ctx, 'sine', 2900, t, 0.39, g);
    const depth = ctx.createGain();
    depth.gain.value = 120;
    depth.connect(o.frequency);
    osc(ctx, 'sine', 28, t, 0.39, depth);
    const breath = filter(ctx, 'bandpass', 2900, 4, env(ctx, out, t, 0.02, 0.06, 0.34));
    noise(ctx, v.noise, t, 0.38, breath);
    this.hold(o);
  }

  // ---------------------------------------------------------------- internals

  private ensure(): boolean {
    if (this.ctx) return true;
    if (this.failed) return false;
    const Ctor = findAudioCtor();
    if (!Ctor) {
      this.failed = true;
      return false;
    }
    try {
      const ctx = new Ctor();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.knee.value = 6;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : LEVEL_MASTER;
      const sfx = ctx.createGain();
      sfx.gain.value = this.sfxOn ? LEVEL_SFX : 0;
      const music = ctx.createGain();
      music.gain.value = LEVEL_MUSIC;
      sfx.connect(master);
      music.connect(master);
      master.connect(comp);
      comp.connect(ctx.destination);
      const len = Math.floor(ctx.sampleRate);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.ctx = ctx;
      this.rig = { master, sfx, music, noise: buf };
      return true;
    } catch {
      this.failed = true;
      return false;
    }
  }

  /** Admit a one-shot: checks setting, mute, running context, voice cap and cooldown. */
  private voice(key: string, cooldown: number, important: boolean): Voice | null {
    if (!this.sfxOn || this.muted) return null;
    const ctx = this.ctx;
    const rig = this.rig;
    if (!ctx || !rig || ctx.state !== 'running') return null;
    const cap = important ? MAX_VOICES : MAX_VOICES - RESERVED_VOICES;
    if (this.voices >= cap) return null;
    const now = ctx.currentTime;
    const last = this.lastAt.get(key);
    if (last !== undefined && now - last < cooldown) return null;
    this.lastAt.set(key, now);
    return { ctx, out: rig.sfx, noise: rig.noise, t: now + 0.002 };
  }

  /** Count a voice until `node` (the sound's last-ending source) finishes. */
  private hold(node: AudioScheduledSourceNode): void {
    this.voices++;
    node.onended = () => {
      this.voices = Math.max(0, this.voices - 1);
    };
  }

  /** Start or stop the look-ahead scheduler to match the music flags. */
  private syncMusic(): void {
    const ctx = this.ctx;
    const rig = this.rig;
    const should = this.musicWanted && this.musicOn && ctx !== null && rig !== null;
    if (should && ctx && rig && this.timer === null) {
      const gate = ctx.createGain();
      gate.gain.value = 1;
      gate.connect(rig.music);
      this.gate = gate;
      this.step = 0;
      this.nextStepTime = ctx.currentTime + 0.06;
      this.timer = setInterval(() => this.tick(), TICK_MS);
    } else if (!should && this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
      const gate = this.gate;
      this.gate = null;
      if (gate && ctx) gate.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    // After throttling (background tab), skip ahead instead of firing a burst.
    if (this.nextStepTime < now - 0.25) this.nextStepTime = now + 0.05;
    while (this.nextStepTime < now + LOOKAHEAD_SEC) {
      this.scheduleStep(this.step, this.nextStepTime);
      this.nextStepTime += STEP_SEC;
      this.step = (this.step + 1) % STEPS;
    }
  }

  private scheduleStep(step: number, t: number): void {
    const ctx = this.ctx;
    const rig = this.rig;
    const out = this.gate;
    if (!ctx || !rig || !out) return;
    const bar = step >= 16 ? 1 : 0;
    const s = step % 16;
    const chord = CHORDS[bar];
    const kicks = KICKS[bar];
    if (!chord || !kicks) return;

    if (kicks.includes(s)) this.kick(ctx, out, t);
    if (s === 4 || s === 12) this.snare(ctx, rig.noise, out, t);
    if (s % 2 === 0) {
      const off = s % 4 === 2;
      this.hat(ctx, rig.noise, out, off ? t + SWING_SEC : t, off ? 0.1 : 0.16);
    }
    if (s === 0) {
      this.bass(ctx, out, chord.bass, t, STEP_SEC * 7);
      this.pad(ctx, out, chord.pad, t, STEP_SEC * 16);
    } else if (s === 10) {
      this.bass(ctx, out, chord.bass, t, STEP_SEC * 4);
    }
  }

  private kick(ctx: AudioContext, out: AudioNode, t: number): void {
    const o = osc(ctx, 'sine', 110, t, 0.2, env(ctx, out, t, 0.002, 0.9, 0.18));
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
  }

  private snare(ctx: AudioContext, buf: AudioBuffer, out: AudioNode, t: number): void {
    const hp = filter(ctx, 'highpass', 1200, 0.7, env(ctx, out, t, 0.002, 0.35, 0.13));
    noise(ctx, buf, t, 0.15, hp);
    osc(ctx, 'triangle', 190, t, 0.08, env(ctx, out, t, 0.002, 0.15, 0.07));
  }

  private hat(ctx: AudioContext, buf: AudioBuffer, out: AudioNode, t: number, level: number): void {
    const hp = filter(ctx, 'highpass', 6000, 0.7, env(ctx, out, t, 0.001, level, 0.035));
    noise(ctx, buf, t, 0.045, hp);
  }

  private bass(ctx: AudioContext, out: AudioNode, freq: number, t: number, dur: number): void {
    osc(ctx, 'sine', freq, t, dur + 0.02, env(ctx, out, t, 0.01, 0.5, dur));
    // Octave-up triangle so the bass line survives phone speakers.
    osc(ctx, 'triangle', freq * 2, t, dur + 0.02, env(ctx, out, t, 0.01, 0.08, dur));
  }

  private pad(ctx: AudioContext, out: AudioNode, notes: readonly number[], t: number, dur: number): void {
    const g = ctx.createGain();
    g.gain.setValueAtTime(SILENT, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.35);
    g.gain.setValueAtTime(0.05, t + dur * 0.7);
    g.gain.exponentialRampToValueAtTime(SILENT, t + dur);
    g.connect(out);
    const lp = filter(ctx, 'lowpass', 900, 0.7, g);
    for (let i = 0; i < notes.length; i++) {
      const f = notes[i];
      if (f === undefined) continue;
      const o = osc(ctx, 'triangle', f, t, dur + 0.02, lp);
      o.detune.value = i % 2 === 0 ? -6 : 6;
    }
  }
}
