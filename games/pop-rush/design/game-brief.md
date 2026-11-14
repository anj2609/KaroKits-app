# Pop Rush: game brief

**Id:** `pop-rush` · **Pitch:** pop the balloons before they float away: one tap, one point. A
one-thumb, endless arcade run of about 45 seconds, made for a spare minute in a queue.

**Style:** `D:/game-studio/styles/riso-party-print.md` (daytime party sky printed as a three-ink risograph poster: teal, grape, tangerine on warm paper, misprint offsets, heavy serif). Ring geometry in this brief (r 110, width 12) overrides the card's 0.72 ring. Constraints for the card: it must be
**daytime** (a bright party sky, candy colours) and look and feel unlike Lantern Slash (night
festival, slashing floating lanterns: dark, glowing, swipe) and Stack Tower (bright flat cartoon,
timing taps). So: not night, not flat-cartoon; the verb is a precise tap-pop, not a slash.

## Core loop
1. Balloons rise from below the bottom edge, swaying gently, faster and more often as the run goes on.
2. Tap a balloon: it pops (particles, pop sound, "+1" flies to the score). Golden balloon: "+5".
3. A balloon that floats off the top escapes: one life mark lost. Tapping empty sky costs nothing.
4. Third escape ends the run → Game Over shows score and best; one tap to retry.

## Fail state
3 escaped balloons. No timer; the run ends when the stream outpaces the thumb (~45 s for a decent player).

## Screens (three, all designed from the style card, none shared with other games)
- **Title:** game name, big Play button, best score, sound and music toggles.
- **Play:** HUD on top (score, best, 3 life marks); `top_banner` under the HUD; balloons over the sky.
  Pause overlay (Resume / Home) opens on the hub's `hub-pause` event and on hub pause/backButton.
  **First play only:** a pulsing hand over the first balloon (show, don't tell; see Rules 8).
- **Game Over:** score, best, a "New best!" callout when beaten, Retry, Home.

## Rules (pure TS module, no Phaser; tested with Vitest)
Coordinates: logical canvas **W = 720**, **H** from the phone shape (`H = round(720 × aspect)`,
clamped 1280 to 1560). y grows downward; balloons rise (y decreases). All knobs from `data/config.json`.

1. **State:** `{ balloons: Balloon[], score, misses, elapsed (s), spawnTimer (s), nextId, rngState,
   spawnsSinceGolden, tutorial: boolean, over: boolean }`.
   `Balloon = { id, x, baseX, y, speed (px/s, upward), kind: 'normal'|'golden', radius, colorIndex,
   swayPhase, age }`. `radius = balloon_hit_radius` for every balloon (from the slot, never pixels).
2. **RNG:** seeded mulberry32 in `rngState`; every random draw (x, colour, golden, sway phase, speed
   jitter) comes from it in a fixed order, so a seed replays exactly.
3. **Step(dt):** `dt = min(dt, max_step_dt)`. If `over`, do nothing. `elapsed += dt` (not in tutorial).
   For each balloon: `age += dt; y -= speed·dt; x = baseX + sway_amplitude·sin(swayPhase +
   2π·sway_frequency·age)`. Then escapes (5), then spawning (4).
4. **Spawning:** `spawnTimer -= dt`; when ≤ 0, spawn one balloon and `spawnTimer += interval(elapsed)`.
   - `interval(t) = clamp(spawn_interval_start − spawn_interval_slope·t, spawn_interval_min, spawn_interval_start)`
   - `riseSpeed(t) = clamp(rise_speed_start + rise_speed_slope·t, rise_speed_start, rise_speed_max)`
   - each balloon: `speed = riseSpeed(t) × (1 + rise_speed_jitter·(2r−1))`, golden × `golden_speed_mult`.
   - spawn at `y = H + radius`, `baseX` uniform in `[spawn_margin_x, W − spawn_margin_x]`, `colorIndex`
     uniform in `0..ring_color_count−1`, `swayPhase` uniform in `[0, 2π)`.
   - **Golden:** if `elapsed ≥ golden_min_elapsed`, no golden is on screen, and `spawnsSinceGolden ≥
     golden_min_gap`, the balloon is golden with chance `golden_chance`; forced golden when
     `spawnsSinceGolden ≥ golden_pity_spawns` (pity). Reset `spawnsSinceGolden` on a golden spawn.
5. **Escape:** a balloon whose bottom is above the top edge (`y + radius < 0`) is removed and
   `misses += 1`. When `misses ≥ misses_max`, `over = true` (balloons stop; no more spawns).
6. **Tap(px, py):** hit if `(px−x)² + (py−y)² ≤ radius²`. Of all hits, pop **only one**: the hit balloon whose centre is nearest the tap (tie → highest id)
   (highest draw order = highest `id`; newer balloons draw on top). Normal +`score_normal`, golden
   +`score_golden`; the balloon is removed; returns `{popped: id, kind, points} | null`. Taps on
   empty sky or while `over` do nothing. One tap pops at most one balloon.
   **Changed after playtest review:** of all hits, pop the one whose **centre is nearest the tap** (tie → highest `id`), not simply the top-most, so aiming at a golden behind a normal balloon pops the golden.
7. **Best score:** on `over`, `best = max(best, score)`, `newBest = score > previousBest`; saved in
   `localStorage` under the game's key, with the tutorial-seen flag.
8. **Tutorial (first play):** `tutorial = true`; spawn one normal balloon at `x = W/2`, it rises at
   `tutorial_speed` and stops at `y = H × tutorial_hover_y`; no other spawns, no escape, `elapsed`
   frozen. The hand pulses over it; when popped, `tutorial = false`, set the flag, run starts with
   `spawnTimer = first_spawn_delay`.

## Difficulty curve (written down; decent player ≈ 45 s, ≈ 55-60 points)
| Time | Interval | Rise speed | Spawns/s | Crossing time (H 1400) |
|---|---|---|---|---|
| 0 s | 1.20 s | 200 px/s | 0.83 | ~8.0 s |
| 15 s | 0.96 s | 290 px/s | 1.04 | ~5.5 s |
| 30 s | 0.72 s | 380 px/s | 1.39 | ~4.2 s |
| 45 s | 0.48 s | 470 px/s | 2.08 | ~3.4 s |
| 50 s+ | 0.40 s (floor) | 500 → 560 (cap at 60 s) | 2.50 | ~2.9 s |

Sawtooth feel from goldens (a 5-point treat every ~10-20 spawns) against a steady ramp. Spawns by
45 s ≈ (1/0.016)·ln(1.2/0.48) ≈ 57. Past ~50 s three misses come fast: a natural end, not a wall.

## Tuning knobs (`data/config.json`, each `{ value, min, max, step }`)
| Key | Value | Min | Max | Step |
|---|---|---|---|---|
| `spawn_interval_start` | 1.20 | 0.6 | 2.0 | 0.05 |
| `spawn_interval_slope` | 0.016 | 0.0 | 0.05 | 0.001 |
| `spawn_interval_min` | 0.40 | 0.2 | 1.0 | 0.02 |
| `rise_speed_start` | 200 | 100 | 400 | 10 |
| `rise_speed_slope` | 6 | 0 | 20 | 0.5 |
| `rise_speed_max` | 560 | 300 | 900 | 10 |
| `rise_speed_jitter` | 0.10 | 0 | 0.3 | 0.01 |
| `balloon_hit_radius` | 110 | 80 | 130 | 1 |
| `balloon_draw_size` | 144 | 120 | 160 | 2 |
| `ring_radius` | 110 | 104 | 130 | 1 |
| `ring_width` | 12 | 6 | 20 | 1 |
| `spawn_margin_x` | 135 | 115 | 200 | 5 |
| `sway_amplitude` | 18 | 0 | 40 | 1 |
| `sway_frequency` | 0.5 | 0.1 | 1.5 | 0.05 |
| `golden_chance` | 0.07 | 0 | 0.3 | 0.01 |
| `golden_min_gap` | 8 | 0 | 30 | 1 |
| `golden_pity_spawns` | 20 | 8 | 60 | 1 |
| `golden_min_elapsed` | 5 | 0 | 20 | 1 |
| `golden_speed_mult` | 1.15 | 1.0 | 1.5 | 0.05 |
| `score_normal` | 1 | 1 | 1 | 1 |
| `score_golden` | 5 | 2 | 10 | 1 |
| `misses_max` | 3 | 1 | 5 | 1 |
| `ring_color_count` | 5 | 4 | 5 | 1 |
| `first_spawn_delay` | 0.6 | 0.0 | 2.0 | 0.1 |
| `tutorial_speed` | 160 | 60 | 300 | 10 |
| `tutorial_hover_y` | 0.45 | 0.3 | 0.7 | 0.05 |
| `max_step_dt` | 0.05 | 0.02 | 0.1 | 0.01 |

## Ad-able sprites (house sizes, exactly these keys)
| Key | Size | What it is | Drawn as |
|---|---|---|---|
| `balloon` | 256×256 | every balloon, normal and golden (one sprite) | `setDisplaySize` 144×144, centred on (x, y) |
| `top_banner` | 1024×256 | banner across the top of the sky during a run | ~640×160, centred under the HUD; balloons pass **in front** of it |
| `sky_backdrop` | 1080×1920 | the sky behind everything | scaled to cover the canvas (crop overflow) |

Identity is drawn by the game, outside the sprite: a thick coloured ring (one of 5 candy colours,
centre radius 110, width 12, so its inner edge (104) clears the corners of the 144 px square (102) and a square ad sits wholly inside the ring) with the string and knot hanging below; golden adds
a gold halo ring outside the colour ring, a sparkle, and an "x5" tag beside it.

**Readability:** with a square opaque test ad on `balloon`, every balloon still reads as a balloon
(ring, string and knot are outside the 144 px box) and golden still reads apart (gold halo, sparkle,
"x5" tag, all outside the box). Hit areas come from `balloon_hit_radius`, never from sprite pixels.

## Out of scope (v1)
Levels, level select, power-ups, combos/multipliers beyond golden, currencies, lives refills,
multi-touch, bombs or "don't tap" balloons, leaderboards, daily challenges.

## Build order
Rules module + config accessor (Vitest: spawn formulas, golden/pity, hit test top-most, escape/miss,
game over, seed determinism) → Play scene rendering (sky, banner, balloons, ring/string/halo) +
tap → HUD + Game Over + best save → Title → tutorial hand → juice (pop particles, "+1" fly, shake on
miss) + sound/music → pause overlay → placeholder art at house sizes → AdForge manifest + checks +
square-ad readability test → screenshots.
