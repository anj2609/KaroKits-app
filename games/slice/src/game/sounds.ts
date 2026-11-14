// Lantern Slash sounds (story 005). Presets are the sound-designer's, pasted verbatim from
// design/audio/sfx-spec.md "Presets"; events, rate limits and buzz values from its "Events" table.
// Everything plays through the kit's audio.define / audio.sfx (src/kit/audio.ts, not edited).
import { audio, kit } from '../kit/game';

/** Copied from the kit (not exported there): the pentatonic steps and a semitone shift. */
const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const semis = (b: number, n: number) => b * Math.pow(2, n / 12);

/** Registers the six `ls_*` presets once (define replaces by name, so a repeat is harmless). */
export function defineSounds(): void {
  audio.define('ls_slice', (s) => ({   // paper rip + soft chime climbing the pentatonic per cut
    noise: { dur: 0.08, vol: 0.18, from: 3200, to: 1100 },
    notes: [{ freq: semis(523, PENTA[Math.min(s, PENTA.length - 1)]), dur: 0.12, wave: 'sine', vol: 0.16, slide: 1.02 }] }));
  audio.define('ls_combo', (s) => {   // quick rising sparkle; root climbs 2 semitones per extra cut, capped
    const b = semis(587, Math.min(Math.max(s - 3, 0), 4) * 2);
    return { notes: [0, 4, 7, 12].map((x, i) => ({ freq: semis(b, x), dur: 0.14, wave: 'sine' as OscillatorType, vol: 0.14, delay: i * 0.05 })),
      noise: { dur: 0.1, vol: 0.05, from: 6000, to: 4000, delay: 0.15 } }; });
  audio.define('ls_koi', () => ({   // bright rare temple-bell chime, harmonic partials only
    notes: [{ freq: 1047, dur: 0.5, wave: 'sine', vol: 0.22 }, { freq: 1568, dur: 0.4, wave: 'sine', vol: 0.1, delay: 0.02 },
      { freq: 2093, dur: 0.3, wave: 'triangle', vol: 0.06, delay: 0.12 }, { freq: 1319, dur: 0.35, wave: 'sine', vol: 0.12, delay: 0.18 }],
    noise: { dur: 0.06, vol: 0.1, from: 3000, to: 1500 } }));
  audio.define('ls_miss', () => ({   // soft low paper thud, falling: "the light went out"
    notes: [{ freq: 196, dur: 0.22, wave: 'sine', vol: 0.3, slide: 0.6 }],
    noise: { dur: 0.12, vol: 0.08, from: 500, to: 150 } }));
  audio.define('ls_fuse', (s) => ({   // one hiss grain; step varies the band so the ticks read as crackle, not a buzz
    noise: { dur: 0.07, vol: 0.035, from: 3600 + (s % 3) * 250, to: 2600 } }));
  audio.define('ls_blast', () => ({   // muffled festival boom: noise crack falling to a low thump
    noise: { dur: 0.45, vol: 0.35, from: 1400, to: 120 },
    notes: [{ freq: 110, dur: 0.6, wave: 'sine', vol: 0.5, slide: 0.4 }, { freq: 70, dur: 0.8, wave: 'triangle', vol: 0.3, slide: 0.5, delay: 0.03 }] }));
}

/** Haptic patterns from the spec (arrays, so not in the scalar config format). */
const BUZZ_KOI = [15, 30, 15];
const BUZZ_BLAST = [60, 40, 120];

/** Rate limits and buzz lengths (data/config.json via config.ts). */
export interface SfxTuning {
  sfxSliceMinGapMs: number; sfxMissMinGapMs: number; comboSfxDelayMs: number;
  buzzSliceMs: number; buzzComboMs: number; buzzMissMs: number;
}

/**
 * The play scene's sound events, with the spec's rate limits. Times are the caller's game clock
 * (ms of unpaused play), so a pause never lets a burst of queued sounds through.
 * `delay` schedules the combo sparkle after the cut's slice (the scene's clock, so pause holds it).
 */
export class LanternSfx {
  private lastSlice = -Infinity;
  private lastMiss = -Infinity;
  private fuseTick = 0;

  constructor(private t: SfxTuning, private delay: (ms: number, fn: () => void) => void) {}

  /** A lantern cut: the n-th cut of this stroke (pitch climbs), silent inside the 40 ms window. */
  slice(n: number, nowMs: number): void {
    kit.buzz(this.t.buzzSliceMs);
    if (nowMs - this.lastSlice < this.t.sfxSliceMinGapMs) return;
    this.lastSlice = nowMs;
    audio.sfx('ls_slice', { step: n - 1 });
  }

  /** The combo reached or grew to n: the sparkle plays just after that cut's slice. */
  combo(n: number): void {
    kit.buzz(this.t.buzzComboMs);
    this.delay(this.t.comboSfxDelayMs, () => audio.sfx('ls_combo', { step: n }));
  }

  /** A koi cut (replaces the slice for that cut). */
  koi(): void { audio.sfx('ls_koi'); kit.buzz(BUZZ_KOI); }

  /** A lantern fell uncut; simultaneous misses make one thud. */
  miss(nowMs: number): void {
    kit.buzz(this.t.buzzMissMs);
    if (nowMs - this.lastMiss < this.t.sfxMissMinGapMs) return;
    this.lastMiss = nowMs;
    audio.sfx('ls_miss');
  }

  /** One grain of the fuse hiss (the scene's single ticker calls this every fuse_tick_ms). */
  fuse(): void { audio.sfx('ls_fuse', { step: this.fuseTick++ }); }

  /** A firecracker was cut (once per run). */
  blast(): void { audio.sfx('ls_blast'); kit.buzz(BUZZ_BLAST); }
}
