# Performance Report: Lantern Slash, 2026-11-11 (/team-polish Phase 1)

Build: `npm run build:single` of today's working tree (`dist-single/index.html`, 2,169,930 bytes),
opened from disk in headless Chrome (system Chrome, Playwright 1.64.1), viewport 412 x 915.
Probe: `production/polish/probe/probe.mjs` (throwaway, not a test), raw results in
`production/polish/probe/result-*.json`, summary via `summarize.mjs`, title timing via `title.mjs`.

## How it was measured

- A real-time 90 s round (no `?manual=1`). An in-page bot, run each `requestAnimationFrame`, picks the
  lowest falling lantern or koi, skips it if a horizontal 300 px stroke through it passes within 135 px
  of a firecracker, and swipes through it in 3 frames (pointer events like the kit hook). No run ended:
  0 lives lost, 0 firecrackers cut (gpu x1: 191 strokes, 116 cuts).
- Frame time = interval between rAF callbacks. "JS step" = time inside Phaser's loop callback
  (update + render command generation; GPU work excluded).
- Draw calls = calls to `drawElements` / `drawArrays` (and instanced) on the WebGL prototypes, per rAF.
- Particles: alive particles across `ParticleEmitter` objects in the play scene, sampled every 250 ms.
- Heap: `performance.memory` with `--enable-precise-memory-info`; "before" and "after" are after a forced
  GC through CDP. Allocation rate = sum of the per-frame heap increases / round seconds.
- Windows: early = t 2-30 s, peak = t >= 70 s (the ramp reaches full pace at 80 s).
- Configurations: hardware GL (Intel integrated graphics, ANGLE D3D11) at 1x and with
  `Emulation.setCPUThrottlingRate` 4x; SwiftShader (software GL, what `playwright.config.ts` uses) at 1x and 4x.

### What a desktop headless measurement can and cannot show

- **Can:** draw calls, texture sizes and memory, live object and particle counts (identical on a phone:
  they come from the game, not the device); JS heap and allocation rate; JS cost per frame relative to
  other builds; GC-related spikes under CPU throttling.
- **Cannot:** a mobile GPU's fill rate and tiler behaviour, WebView compositor cost, thermal throttling,
  real touch event rates, Android process memory. 4x CPU throttling slows only the JS main thread;
  it does not slow the GPU, so it is a proxy for script cost on a mid-range phone, not for rendering.
- SwiftShader numbers measure the software rasteriser, not the game: frame time sat at 33.3 ms while JS
  step was 0.6 ms p50. They are reported for completeness only and must not be read as a phone result.
- Phaser runs `Scale.FIT` at resolution 1: the canvas backing store is 720 x 1600 game pixels at any
  device pixel ratio, so fill cost on a phone does not grow with DPR.

## Frame time budget: 16.6 ms per frame, no frame > 33 ms in normal play

| Configuration | Window | Frames | p50 ms | p95 ms | p99 ms | max ms | Frames > 33 ms | JS step p50 / p95 / max ms | Status |
|---|---|---|---|---|---|---|---|---|---|
| Hardware GL, 1x | early | 1679 | 16.7 | 17.0 | 17.8 | 33.3 | 0 | 1.2 / 2.3 / 11.2 | OK |
| Hardware GL, 1x | mid (30-70 s) | 2400 | 16.7 | 16.9 | 17.1 | 18.0 | 0 | n/a | OK |
| Hardware GL, 1x | peak | 1201 | 16.7 | 16.9 | 17.1 | 17.7 | 0 | 1.1 / 2.3 / 4.5 | OK |
| Hardware GL, 4x CPU | early | 1667 | 16.7 | 17.2 | 21.6 | 50.0 | 5 | 4.5 / 14.2 / 43 | OVER (spikes) |
| Hardware GL, 4x CPU | mid (30-70 s) | 2354 | 16.7 | 16.9 | 33.3 | 66.7 | 18 | n/a | OVER (spikes) |
| Hardware GL, 4x CPU | peak | 1156 | 16.7 | 18.0 | 33.5 | 66.5 | 18 | 5.6 / 17.0 / 47 | OVER (spikes) |
| SwiftShader, 1x | early / peak | 915 / 604 | 33.3 / 33.3 | 33.4 / 50.0 | 50.0 / 50.1 | 50.1 / 50.1 | 166 / 138 | 0.6 / 1.2 / 3.8 (early) | rasteriser-bound, not a game result |
| SwiftShader, 4x CPU | early | 466 | 50.0 | 233 | 883 | 2433 | 365 | 1.4 / 22 / 744 | not a game result; round reached only t = 45 s in 95 s wall time |

Reading: at full speed the game's JS work is about 1 ms of the 16.6 ms frame, at peak pace too. With
4x CPU throttling the median stays at 60 fps but **41 frames over 33 ms in 90 s** (about one every 2 s,
up to 67 ms), and JS step p95 rises to 14-17 ms with maxima of 43-47 ms. The spikes are the risk on a
mid-range phone. Their cause is not proven by this probe: the allocation numbers below make GC pauses
the leading suspect (see item 1).

A per-category split (gameplay / rendering / physics / AI / audio) was **NOT ASSESSED**: Phaser 4 has no
per-system timer and a CPU profile was not taken in this pass. The game has no physics engine or AI;
audio is synthesised Web Audio on the audio thread.

A DPR 2.5 run (`result-gpu-x4-dpr2.5.json`) is **invalid**: headless Chrome ran rAF at about 143 Hz in
that configuration (p50 7 ms) and the round never reached the peak window. Discarded.

## Draw calls (budget < 100 per frame, house rules §2)

| Configuration | early p50 / p95 / max | mid p50 / p95 / max | peak p50 / p95 / max | Status |
|---|---|---|---|---|
| Hardware GL, 1x | 8 / 14 / 14 | 13 / 20 / 24 | 17 / 23 / 26 | OK |
| Hardware GL, 4x | 8 / 14 / 14 | 13 / 20 / 24 | 17 / 24 / 26 | OK |
| SwiftShader, 1x | 8 / 14 / 14 | 13 / 20 / 27 | 16 / 24 / 27 | OK |

Peak 27 calls, about a quarter of the budget. Boot and title frames reach 225-291 (one-off texture
uploads and baking, not normal play). Renderer: `maxTextures` = 16 (the GPU reports 32 units),
`batchSize` 16384.

**Batching and the Phaser 4.2.1 multi-texture bug.** The draw count is low because the multi-texture
batcher puts up to 16 textures in one call. The known bug (a rotated quad on a texture unit above 0 loses
triangles) applies to everything this game rotates: the **lantern halves** (`setAngle` each frame), the
**trail core and glow segments** and the **slash lines** (`setRotation`), and the blast starburst. The koi
ring was changed to pulse, but these still rotate. That is a visual-correctness question, not a budget one,
and this probe did not check the pixels. If the kit owner sets `render.maxTextures: 1` to remove the bug,
every texture change in depth order becomes its own call. Estimate (judgment, not measured): about 40-70 at
peak with 4 lantern types x 3 layers, halves, trail, sparks and HUD text. Probably still under 100, but it
must be measured before it ships. Run this probe with the config changed.

## Memory (ceiling 300 MB)

| Category | Measured | Budget | Status |
|---|---|---|---|
| JS heap at title (after GC) | 14.9 MB | - | OK |
| JS heap after the 90 s round (after GC) | 20.1 MB (+5.2 MB) | - | OK; the +5.2 MB is not shown to be a leak (one round only) |
| JS heap peak (sampled) | 28.7 MB | - | OK |
| Allocation rate during play | 10.7 MB/s at 1x (5.7 MB/s at SwiftShader's 30 fps): about 180 KB per frame; 334 GC drops > 200 KB in 90 s | "no allocation churn in update()" | **CONCERN** (includes the probe bot's own small per-frame arrays: an upper bound) |
| Textures (estimated GPU RGBA) | 40 textures, 15.6 MB; largest 1920 px (`bg_festival` 1080 x 1920 = 7.9 MB) | each ≤ 2048 px | OK |
| Process / WebView total | NOT ASSESSED (no Android device; desktop process memory is not comparable) | 300 MB | NOT ASSESSED |

Estimated total (heap + textures) about 45 MB, far under 300 MB.

## Live objects and particles

| | early max | peak max |
|---|---|---|
| Live whole objects | 1 | 3-4 |
| Halves flying | 4 | 10 |
| Particle emitters alive | 2 | 5 |
| Particles alive (counted from emitters) | 24 | 44-48 |
| Particles by `Fx.liveParticles()` (the cap's own count) | 24 | 60-72 |
| Tweens running (play scene) | 6 | 12-13 |
| Display list length / visible | 70 / 18 | 77 / 32 |

`particles_max` = 120 is never reached. The cap's count runs about 50 % above the real one: each burst
is booked for `life + 100` ms at full count, while kit particles live 0.5-1.0 x `life`. So the cap would
cut bursts early if it were ever approached.

## Load and build

| Metric | Measured | Budget | Status |
|---|---|---|---|
| Navigation to first title frame, hardware GL 1x | 542; 613-777 ms (5 cold launches) | < 3 s | OK |
| Same, 4x CPU throttle | 857-1839 ms (5 cold launches); 3071 ms in the long-run launch | < 3 s | **CONCERN**: wide spread, one sample over |
| Same, SwiftShader 1x / 4x | 833 / 2932 ms | < 3 s | (not a phone result) |
| `dist/` size | 2.0 MB | < 25 MB | OK |
| `dist-single/index.html` | 2.17 MB (933 KB gzip) | - | OK |

The hub serves `dist/` (separate files over `http://127.0.0.1`), not the single file from disk. The
single file inlines the PNGs as base64 (about 33 % larger, decoded in the main thread). The time for the
real `dist/` over HTTP was **NOT ASSESSED** in this pass (`npx vite preview`).

## Hot-path review (code read: `src/game/play.ts`, `fx.ts`, `hud.ts`; kit `juice.ts`)

Per frame (`update()`): clean. Pools for objects (12) and halves (24), the trail as 2 x 9 pooled images in
a ring buffer, 8 pooled slashes, typed arrays, no closures or arrays. Two small exceptions:
- `TutorialHint.update`: `fingerAt()` returns a new object each frame, and the trail Graphics is
  `clear()`ed and redrawn each frame. First play only, until the first cut.
- `LanternHud.update` reads `source()` (no allocation). But each score change starts kit `countTo`, whose
  `onUpdate` calls `Text.setText` on every tween step. A Phaser Text re-renders its canvas (88 px font,
  14 px stroke, shadow) and re-uploads the texture on each step, for 220 ms after every cut.

Per event (cut, combo, blast): this is where the churn comes from:
- kit `burst()` creates a **new ParticleEmitter** for every burst, plus a `delayedCall`, then destroys it
  (`juice.ts:68-83`). Per lantern cut: 1 emitter; per combo: 2 more; per blast: 2.
- `flyToScore` → kit `floatText` creates a **new Text object** (its own canvas and GPU texture) per cut
  and per combo bonus, plus 2 tweens.
- `Fx.burst` spreads `{ ...opts, count }`, and the cut site builds a colour array `[RING_COLOR[t], 0xfff3dc]`
  each cut (small).
- `comboCallout` calls `setText` (Text canvas redraw) at each combo step.

Blending and overdraw: two full-screen layers every frame (`bg_festival` + the 35 % dim rectangle; both
needed, since the background is ad-able and the dim protects readability). Each object is 3 quads
(glow at `ring_glow_scale`, sprite, rim). The trail is 18 additive quads, slashes and sparks are
additive. Total about 3-4x screen coverage at peak (judgment from the scene, not measured): modest.
Additive blend changes split batches, but the measured 17-27 calls show it is not a problem.

## Top bottlenecks and optimisation list (priority order)

| # | Change | Expected gain | Owner |
|---|---|---|---|
| 1 | **Revised after the re-measure (see the last section).** The churn is **per frame, inside Phaser 4.2.1's WebGL render step**: about 180 KB per frame in an idle play scene, 585 KB per frame on the title, with no bot and no input. It is not in game code and not caused by cuts. Next step: a non-minified build (`vite build --minify false`, throwaway) and the same sampling profile, to name the render-node function, then check it against the Phaser 4 changelog and issues. Fix options: an engine patch carried by the kit, or a Phaser upgrade. Either one is the kit owner's call (logged decision). Pooling kit `burst()` emitters and `floatText` texts is still worth doing but is now secondary (event-time allocation only). | Fewer GC pauses: the likely cause of the 41 frames > 33 ms per 90 s at 4x CPU in the first run. Target: 0 frames > 33 ms at 4x on a 60 Hz run. | engine-programmer (identify), kit owner (patch / upgrade decision); kit owner for the `juice.ts` pools. |
| 2 | **Score counter re-render**: switch the HUD score (and the "+N" fly-ups) to a BitmapText from a baked font atlas, or update the Text only when the shown integer changes. | Removes a canvas text render + texture upload per frame for about 220 ms after each cut (about 13 uploads per cut at peak, 1-3 cuts/s). Main-thread cost, worst on phones. | technical-artist (font atlas), gameplay-programmer (`hud.ts`); `countTo` itself is kit. |
| 3 | **DONE (re-measured).** technical-artist set `renderNodes.setMaxParallelTextureUnits(1)` at play start. Measured draw calls p50/max: early 8 / 14, peak 17 / 28, the same as with 16 units (early 8 / 14, peak 17 / 26). My 40-70 estimate was wrong: batches were already breaking at nearly every texture change. Only remaining action: if this moves into the kit's game config for every game, it is the kit owner's change. | Correctness; draw-call cost is about +0-3 per frame. | technical-artist (done); kit owner (only if it moves to the kit). |
| 4 | **Title time on the real build**: measure `dist/` over HTTP (vite preview) at 4x; if > 2 s, defer `bg_festival` decode or check Boot's texture baking order. | 4x samples were 0.86-3.07 s against a 3 s budget. | devops-engineer (measure), kit owner (Boot). |
| 5 | **Particle cap bookkeeping**: book each burst at its real longest life (`life`, not `life + 100`), or count from the emitters. | No perf gain today (cap never reached). Prevents bursts being cut early at 50 % over-count. | gameplay-programmer (`fx.ts`). |
| 6 | **Tutorial hint**: draw the ghost-finger trail as one stretched image (like the blade trail) instead of `Graphics.clear()` + redraw per frame; make `fingerAt` write into a reused object. | Small; first play only. | gameplay-programmer (`hud.ts`). |
| - | Not recommended: baking the dim layer into the background (breaks the ad slot), atlasing ad-able sprites (forbidden by AdForge rules), reducing draw calls (27 of 100). | - | - |

## Regressions since last report

None detected. This is the first report for this game; there is no earlier baseline.

## NOT ASSESSED

- Mid-range Android WebView itself (no device): fill rate, compositor, thermal, process memory.
- Per-system frame split (no CPU profile taken).
- `dist/` over HTTP load time.
- DPR 2.5 run (invalid: headless rAF ran at about 143 Hz).

## Re-measure after single-texture batching (2026-11-11, later run)

Change under test: `src/game/play.ts` calls `renderer.renderNodes.setMaxParallelTextureUnits(1)` at play
start (technical-artist). Rebuilt with `npm run build:single`, then the same `probe.mjs`, hardware GL,
once at 1x and once at 4x CPU, nothing else running. Raw results: `production/polish/probe/after-gpu-x1.json`,
`after-gpu-x4.json` (the earlier runs are kept as `before-gpu-x1.json`, `before-gpu-x4.json`). Bot: 195 strokes,
192 cuts, 0 lives lost, 0 firecrackers cut, 0 page errors in both runs.

`diag.mjs` confirmed the setting is in effect during play: `renderNodes.maxParallelTextureUnits` = 1.
In the same scene and second, switching to 16 units gave 10 draws per frame against 13 at 1 unit.

**Rig change: the headless rAF ran at about 144 Hz in this session, not 60 Hz** (p50 frame interval
6.9 ms; `diag.mjs` measured 142-144 Hz). The game and the probe are unchanged. This is the desktop's
frame clock (the same thing that invalidated the earlier DPR 2.5 run). So frame intervals below are
per 6.9 ms frame and **do not compare directly with the first run's 60 Hz frames**. JS step per frame is
the more comparable number, and it too is spread over 2.4x as many frames.

### Draw calls (budget < 100)

| Run | early p50 / p95 / max | peak p50 / p95 / max | Before (16 units) early / peak p50 / max | Status |
|---|---|---|---|---|
| 1 unit, 1x | 8 / 14 / 14 | 17 / 25 / 28 | 8 / 14 ; 17 / 26 | OK |
| 1 unit, 4x | 8 / 14 / 14 | 17 / 25 / 28 | 8 / 14 ; 17 / 26 | OK |

Draw calls do not change measurably: peak max +2. They stay at 28 % of the budget.

### Frame times (budget 16.6 ms, no frame > 33 ms)

| Run | Window | Frames | p50 ms | p95 ms | p99 ms | max ms | Frames > 33 ms | JS step p50 / p95 / max ms | Status |
|---|---|---|---|---|---|---|---|---|---|
| 1 unit, 1x | early | 4032 | 6.9 | 7.1 | 7.2 | 9.0 | 0 | 0.6 / 0.9 / 3.5 | OK |
| 1 unit, 1x | peak | 2881 | 6.9 | 7.1 | 7.2 | 7.8 | 0 | 0.6 / 1.0 / 2.0 | OK |
| 1 unit, 4x | early | 4029 | 6.9 | 7.1 | 7.2 | 13.9 | 0 | 2.0 / 4.7 / 11.9 | OK |
| 1 unit, 4x | mid (30-70 s) | 5754 | 6.9 | 7.1 | 7.2 | 21.1 | 0 | n/a | OK |
| 1 unit, 4x | peak | 2875 | 6.9 | 7.1 | 7.2 | 14.0 | 0 | 2.3 / 5.0 / 10.8 | OK |

Every frame met 16.6 ms in both runs; 0 frames over 33 ms (first run at 60 Hz and 4x: 41). That
improvement **cannot be credited to the batching change**: the frame clock changed too, and at 144 Hz
each frame carries less work and GC pauses land in shorter frames. Before calling the 4x spikes fixed,
re-run both builds on a rig whose rAF runs at 60 Hz.

### New finding: the allocation churn is per frame, inside Phaser's render step

- Allocation scaled with frame rate: 26.0 MB/s at 144 Hz (1x; 717 GC drops) against 10.7 MB/s at 60 Hz in
  the first run. Both are **about 180 KB per frame**.
- `alloc.mjs` (no bot, no per-frame recording): **585 KB per frame on the idle title, 182 KB per frame in
  an idle play scene** (1 object on screen, no input).
- `heapsample.mjs` (CDP sampling heap profile, 5 s each): in both scenes almost all sampled
  allocation is under `renderWebGLStep` → render-node `run` / `batch` in the minified Phaser bundle
  (title: 565 MB sampled in 5 s; play idle: 131 MB). None is in `src/game/` or the kit's per-frame code.
  The exact function was **NOT IDENTIFIED** (minified build).
- Consequence: the pooling items in the kit's `burst` / `floatText` are still worth doing, but they are
  not the main churn. The rule "no allocation churn in update()" holds for game code; the engine's render
  path breaks the spirit of the budget. The optimisation list (item 1) was revised to match.

Memory after the re-run: heap 14.3 MB at title → 21.2 MB after the round (after GC), peak 27.8-32.8 MB,
textures 15.6 MB: still far under 300 MB.
