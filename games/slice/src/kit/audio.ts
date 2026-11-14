// KIT CORE. Sound and music, synthesised with Web Audio: no sound files to ship, license or load,
// and every game gets a consistent, soft "casual" palette. A game calls audio.sfx('drop'),
// audio.sfx('perfect', { step: combo }) etc.; it can add its own presets with audio.define().
// The context starts on the first touch (browsers block sound before a gesture).

type Wave = OscillatorType;
interface Note { freq: number; dur: number; wave?: Wave; vol?: number; slide?: number; delay?: number }
interface Preset { notes?: Note[]; noise?: { dur: number; vol?: number; from?: number; to?: number; delay?: number } }

const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const semis = (base: number, n: number) => base * Math.pow(2, n / 12);

const PRESETS: Record<string, (step: number) => Preset> = {
  tap: () => ({ notes: [{ freq: 660, dur: 0.06, wave: 'triangle', vol: 0.25 }] }),
  ui: () => ({ notes: [{ freq: 520, dur: 0.05, wave: 'sine', vol: 0.3 }, { freq: 780, dur: 0.08, wave: 'sine', vol: 0.25, delay: 0.04 }] }),
  drop: (s) => ({ notes: [{ freq: semis(220, PENTA[s % PENTA.length]), dur: 0.12, wave: 'triangle', vol: 0.35, slide: 0.8 }],
    noise: { dur: 0.05, vol: 0.12, from: 2400, to: 600 } }),
  perfect: (s) => ({ notes: [
    { freq: semis(440, PENTA[Math.min(s, PENTA.length - 1)]), dur: 0.16, wave: 'sine', vol: 0.35 },
    { freq: semis(880, PENTA[Math.min(s, PENTA.length - 1)]), dur: 0.22, wave: 'sine', vol: 0.18, delay: 0.05 }] }),
  cut: () => ({ noise: { dur: 0.12, vol: 0.22, from: 5000, to: 900 } }),
  slice: (s) => ({ noise: { dur: 0.09, vol: 0.25, from: 7000 + s * 400, to: 2000 },
    notes: [{ freq: 900 + s * 60, dur: 0.07, wave: 'square', vol: 0.06, slide: 1.4 }] }),
  whoosh: () => ({ noise: { dur: 0.18, vol: 0.1, from: 600, to: 2400 } }),
  grow: () => ({ notes: [{ freq: 520, dur: 0.1, wave: 'sine', vol: 0.3 }, { freq: 660, dur: 0.1, wave: 'sine', vol: 0.3, delay: 0.08 },
    { freq: 880, dur: 0.18, wave: 'sine', vol: 0.3, delay: 0.16 }] }),
  fail: () => ({ notes: [{ freq: 300, dur: 0.35, wave: 'sawtooth', vol: 0.12, slide: 0.5 }], noise: { dur: 0.25, vol: 0.15, from: 900, to: 200 } }),
  best: () => ({ notes: [0, 4, 7, 12, 16].map((n, i) => ({ freq: semis(523, n), dur: 0.2, wave: 'triangle' as Wave, vol: 0.25, delay: i * 0.09 })) }),
};

class Audio {
  private ac: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicNext = 0;
  soundOn = true;
  musicOn = true;

  /** Call from the first pointer/key event. */
  unlock(): void {
    if (!this.ac) {
      const ac = window.GAME_AUDIO ?? new AudioContext();
      this.ac = ac;
      this.master = ac.createGain(); this.master.gain.value = 0.8; this.master.connect(ac.destination);
      this.musicGain = ac.createGain(); this.musicGain.gain.value = 0.0; this.musicGain.connect(this.master);
      const len = Math.floor(ac.sampleRate * 0.5);
      this.noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; // audio texture only, not gameplay
    }
    if (this.ac.state === 'suspended') void this.ac.resume();
    if (this.musicOn) this.startMusic();
  }
  suspend(): void { if (this.ac?.state === 'running') void this.ac.suspend(); }
  resume(): void { if (this.ac?.state === 'suspended') void this.ac.resume(); }

  define(name: string, preset: (step: number) => Preset): void { PRESETS[name] = preset; }

  sfx(name: string, opts: { step?: number } = {}): void {
    const ac = this.ac, out = this.master;
    if (!ac || !out || !this.soundOn || ac.state !== 'running') return;
    const p = PRESETS[name]?.(opts.step ?? 0);
    if (!p) return;
    const t0 = ac.currentTime + 0.005;
    for (const n of p.notes ?? []) {
      const o = ac.createOscillator(), g = ac.createGain(), t = t0 + (n.delay ?? 0);
      o.type = n.wave ?? 'sine';
      o.frequency.setValueAtTime(n.freq, t);
      if (n.slide) o.frequency.exponentialRampToValueAtTime(n.freq * n.slide, t + n.dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(n.vol ?? 0.3, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + n.dur);
      o.connect(g).connect(out); o.start(t); o.stop(t + n.dur + 0.02);
    }
    if (p.noise && this.noiseBuf) {
      const nz = p.noise, t = t0 + (nz.delay ?? 0);
      const src = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      src.buffer = this.noiseBuf; f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(nz.from ?? 2000, t);
      f.frequency.exponentialRampToValueAtTime(nz.to ?? 800, t + nz.dur);
      g.gain.setValueAtTime(nz.vol ?? 0.2, t); g.gain.exponentialRampToValueAtTime(0.0001, t + nz.dur);
      src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + nz.dur + 0.02);
    }
  }

  setSound(on: boolean): void { this.soundOn = on; }
  setMusic(on: boolean): void {
    this.musicOn = on;
    if (on) this.startMusic(); else this.stopMusic();
  }

  /** A soft looping pentatonic arpeggio over a slow bass, scheduled ahead on the audio clock. */
  private startMusic(): void {
    const ac = this.ac, mg = this.musicGain;
    if (!ac || !mg || this.musicTimer !== null) return;
    mg.gain.cancelScheduledValues(ac.currentTime);
    mg.gain.setTargetAtTime(0.09, ac.currentTime, 0.8);
    this.musicNext = ac.currentTime + 0.1;
    const beat = 0.24, chords = [0, -3, 5, 3]; // I vi IV iii-ish around C
    const tick = () => {
      while (this.musicNext < ac.currentTime + 0.6) {
        const s = this.musicStep++, chord = chords[Math.floor(s / 16) % chords.length];
        const arp = [0, 4, 7, 12, 7, 4][s % 6] + chord;
        this.musicNote(semis(392, arp), beat * 0.9, 'triangle', 0.5, this.musicNext);
        if (s % 8 === 0) this.musicNote(semis(98, chord), beat * 7, 'sine', 0.9, this.musicNext);
        this.musicNext += beat;
      }
    };
    tick();
    this.musicTimer = window.setInterval(tick, 150);
  }
  private musicNote(freq: number, dur: number, wave: Wave, vol: number, t: number): void {
    const ac = this.ac!, o = ac.createOscillator(), g = ac.createGain();
    o.type = wave; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.musicGain!); o.start(t); o.stop(t + dur + 0.05);
  }
  private stopMusic(): void {
    if (this.musicTimer !== null) { clearInterval(this.musicTimer); this.musicTimer = null; }
    if (this.ac && this.musicGain) this.musicGain.gain.setTargetAtTime(0, this.ac.currentTime, 0.2);
  }
}

declare global { interface Window { GAME_AUDIO?: AudioContext } }

export const audio = new Audio();
