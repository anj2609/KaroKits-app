# Lantern Slash: SFX spec (story 005)

Palette: warm, papery, festive. Soft sine/triangle chimes, band-passed noise as paper rips, a muffled low boom. No `square` or `sawtooth` anywhere (they read harsh). All sounds go through kit `audio.sfx` / `audio.define` (`src/kit/audio.ts`, not edited). Register the presets once in `src/game/sounds.ts` before the play scene starts. New names are prefixed `ls_` so they never overwrite a kit built-in (`define` replaces by name).

Kit facts that shape this spec:
- A preset is `{ notes?: Note[]; noise?: {...} }`: any number of notes, **one** noise burst (band-pass, fixed Q 1.2, `from`→`to` Hz, instant attack, exponential fade). Every `vol` must be > 0 (exponential ramps).
- **No looping sound.** The noise buffer is 0.5 s and is never looped, so `dur` above ~0.5 s on noise is cut short. The fuse hiss is therefore a re-triggered tick (below).
- **No stop / no handle.** A sound once started plays out; keep tails short so a blast or pause is not smeared.
- `PENTA` and `semis` are not exported: copy them into `sounds.ts`: `PENTA = [0,2,4,7,9,12,14,16,19,21,24]`, `semis = (b, n) => b * Math.pow(2, n / 12)`.
- Master gain 0.8; music bus ~0.09, so every SFX below sits above the music.

## Events

| Event | Call | Source | Loudness (1 = loudest) | Rate limit | `kit.buzz` |
|---|---|---|---|---|---|
| Lantern cut | `audio.sfx('ls_slice', { step: n - 1 })`, `n` = cut count in this stroke | new | 4 (mid) | min 40 ms between plays; cuts inside the window are scored but silent | 12 |
| Combo reached / grows | `audio.sfx('ls_combo', { step: n })` when `n` hits 3 and on each further cut | new | 3 | once per cut that raises `n`; plays 30 ms after that cut's `ls_slice` | 20 |
| Koi cut | `audio.sfx('ls_koi')` (replaces `ls_slice` for that cut) | new | 2 | none needed (rare, ≥ 15 s apart) | [15, 30, 15] |
| Lantern missed | `audio.sfx('ls_miss')` | new | 3 | min 150 ms (simultaneous misses = one thud) | 40 |
| Fuse hiss | `audio.sfx('ls_fuse', { step: tick++ })` | new (loop fallback) | 6 (quietest, under music arp) | one global ticker every 90 ms while ≥ 1 uncut firecracker is on screen, whatever the count; stops on blast, pause, game over | none |
| Firecracker cut | `audio.sfx('ls_blast')` | new | 1 (loudest) | once per run | [60, 40, 120] |
| Buttons | kit plays `tap` / `ui` itself | kit | 5 | kit | none |
| New best | kit plays `best` + its own buzz on the Over overlay | kit | 2 | kit | kit |
| Music | kit music, toggled by the title's music button | kit | bed | kit | none |

## Presets (paste into `src/game/sounds.ts`)

```ts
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
```

## Notes for the programmer and audio-director

- **Conflict with the brief:** `design/game-brief.md` (Firecracker cut) and the asset spec say the blast plays kit `fail`. `fail` uses a `sawtooth`, which breaks "never harsh"; this spec uses `ls_blast` instead. Audio-director to confirm; the brief's line should then be updated by its owner.
- The current `play.ts` calls kit `slice`, `drop` and `fail` (lines ~279-304); story 005 replaces them with `ls_slice`, `ls_miss`, `ls_blast`.
- Fuse fallback: drive the 90 ms ticker from the scene clock (no allocation per tick), not `setInterval`, so pause stops it. A true loop would need a kit change (loop flag + stop handle), logged per KIT.md.
- Rate limits and buzz values are tuning: put them in `data/config.json` (`sfx_slice_min_gap_ms` 40, `fuse_tick_ms` 90, `sfx_miss_min_gap_ms` 150).
