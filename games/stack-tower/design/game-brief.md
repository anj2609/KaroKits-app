# Stack Tower: Game Brief

Hub id / AdForge app id: `stack-tower`. Mode: endless, best score saved. Portrait, one finger.
This brief is the design record (`modes.rigor: minimal`). Every number below is a key in
`data/config.json`. The code reads those keys and never hardcodes the values.

## 1. Pitch

A block slides back and forth above your tower. Tap to drop it. Any part that hangs over the block
below gets sliced off and tumbles away, so the tower gets narrower. Land a drop almost exactly on
the block below and you get a PERFECT: the block snaps into place, the combo sound climbs, and
every third PERFECT in a row gives some width back. The sky moves from day through sunset, dusk
and night into space as the tower grows. Miss the tower completely and the run ends with the
camera pulling back to show everything you built.

## 2. Player fantasy

Mostly *Challenge* and *Sensation* (MDA): the timing tension of a single tap and the clean snap of
a perfect drop, with a little *Fantasy* from building into the stars. Competence (SDT) has to be
easy to read: the sliced-off piece shows exactly how far off you were, so a miss always feels like
your mistake. The grow-back reward gives players something to recover toward, so an early bad
drop does not feel like the end.

## 3. Core loop

- **Micro (about 1–3 s):** watch the block, tap, see the slice or the PERFECT, get the next block.
- **Meso (one run, about 30–120 s):** the tower narrows, speed goes up, and players fight to rebuild
  width with PERFECT streaks. Each new sky stop is a milestone.
- **Macro:** best score on the title screen and over screen, plus the "New best!" banner. The
  reason to come back is "one more, I can beat it".

## 4. Rules (exact)

Coordinates are world px. x is a block's **centre**. Widths are floats with no rounding.

1. **Base.** The run starts with a base slab of width `startWidth`, centred at x = 360 (W/2) and
   sitting on the ground. It is block 0. It does not score and does not move.
2. **Spawn.** The next moving block has the **same width as the current top block**. It sits one
   `blockHeight` above that block. Blocks alternate sides: block 1 starts from the left, block 2
   from the right, and so on. A block spawns with its centre at `W/2 − slideRange` (left) or
   `W/2 + slideRange` (right) and moves toward the other side. It bounces back and forth between
   those two bounds until the player taps. There is no timer.
3. **Drop.** The first `pointerdown` that does not land on a UI control (pause) drops the block
   right where it is. Each block takes one drop. Extra taps in the same frame, or during
   resolution or the game-over sequence, are ignored. The drop resolves in the same frame:
   miss, PERFECT or cut.
4. **Miss.** If `overlap < minOverlap` (see formulas), the whole block falls and the run ends.
5. **PERFECT.** If `|x − xBelow| ≤ perfectTolerance`, the block snaps to `x = xBelow` and keeps its
   full width. `perfectStreak += 1`. If `perfectStreak % perfectsToGrow == 0`, the block grows
   (see the grow rule) and stays centred on `xBelow`. Effects: `audio.sfx('perfect', { step: perfectStreak })`
   (pitch rises with the streak), the floating text "PERFECT ×N" (N = streak), a light shake and
   a spark burst. A grow adds a `grow` sound and a squash.
6. **Cut.** Any drop that is neither a miss nor a PERFECT is a cut. The placed block becomes only
   the overlapping span. The overhang becomes an offcut that falls away from the tower under
   `offcutGravity`, spinning at `offcutSpin` deg/s, with particles and the `cut` sound. The offcut
   is pooled and is removed once it falls off screen. `perfectStreak = 0`.
7. **Score.** A placed block scores `1`. A PERFECT scores `1 + perfectBonus`. A miss scores 0.
   The combo multiplies nothing. It only drives the sound and the callout.
8. **Game over.** On a miss: the block falls, the `fail` sound plays, the camera zooms out to fit
   the whole tower (formula below) over `zoomOutMs`, holds for `overHoldMs`, then calls
   `kit.gameOver(this, score)`.
9. **Tutorial** (only when `kit.firstPlay`): a pulsing hand with the text "Tap to drop". It
   disappears on the first drop, then `kit.markTutorialSeen()` is called.

## 5. Formulas

| Name | Formula | Notes |
|---|---|---|
| Speed of block k (k ≥ 1) | `speed(n) = min(speedMax, speedStart + speedPerBlock · n)`, n = blocks placed before it (= k − 1) | 260 → 620 px/s. The cap is reached at n = 45. |
| Overlap | `overlap = min(x + w/2, xB + wB/2) − max(x − w/2, xB − wB/2)` | Can be ≤ 0. |
| Miss test | `overlap < minOverlap` (minOverlap = 1) | Exactly 0 and anything below 1 px count as a miss. |
| Perfect test | `abs(x − xBelow) ≤ perfectTolerance` (6 px) | Checked after the miss test. |
| Cut | `wNew = overlap`. `xNew = (max(left edges) + min(right edges)) / 2`. Offcut width = `w − overlap`, on the overhanging side. | |
| Grow | when `perfectStreak % perfectsToGrow == 0`: `wNew = min(startWidth, w + perfectGrow)`, `xNew = xBelow` | Never wider than startWidth. |
| Score | `Σ (1 + (isPerfect ? perfectBonus : 0))` | |
| Camera follow | target scrollY puts the moving block's centre at `cameraTopRatio · H` from the top. Tween `cameraFollowMs`, ease-out. | |
| Zoom out | `zoom = min(1, (H · zoomFitRatio) / towerPx)`, `towerPx = (blocksPlaced + 1) · blockHeight + groundPx` | Centred on the tower's midpoint. |
| Sky | linear interpolation of `top` / `bottom` between the two `skyStops` around `blocksPlaced`. Clamped at the last stop. Tweened over `cameraFollowMs`. | |

Worked example: the top block is w = 400 at x = 360, and the drop lands at x = 380. The offset is
20 > 6, so it is a cut. Overlap = min(580, 560) − max(180, 160) = 380. New block: w = 380 at
x = 370. A 20 px offcut falls on the right.

## 6. Edge cases

- **Overlap exactly 0** (edges touching) → miss. **0 < overlap < 1 px** → miss, so a 0.4 px sliver
  is never placed.
- **Grow never goes past startWidth.** When `w` is already 400, a third PERFECT just snaps, with
  no grow and no grow feedback.
- **A grown block is wider than the block below it.** It stays centred on `xBelow` and hangs over
  evenly by `perfectGrow/2` on each side. This is allowed: only the moving block is ever cut, and
  later drops are measured against the grown block.
- **A PERFECT on a very narrow tower** (w ≤ 2 · perfectTolerance) is still decided by the centre
  offset. The miss test comes first, so a PERFECT always has overlap ≥ 1.
- **Tapping instantly at spawn** puts the centre 360 px off, leaving overlap = w − 360, which is
  usually a miss or a big cut. This is a bad strategy, not a degenerate one.
- **Never tapping** leaves the block bouncing forever. That is acceptable for a casual game. Hub
  `pause` freezes the movement.
- **Pause button tap** never drops a block. Taps during the camera tween do drop: input is not
  locked by the tween.
- **Very tall towers** (100+ blocks, 10 000+ px): the zoom formula works at any height. Placed
  blocks more than 2 screens below the camera may be culled (not drawn) but stay in the model.
- **Restart** resets the streak, speed, sky, camera and pools. The rng is seeded from `seed`, or
  from `?seed=` (used only for cosmetic variation such as particle angles).

## 7. Difficulty curve

Speed rises in a straight line for 45 blocks, then holds at 620 px/s (about 1.2 s to cross the
screen). Width is the second pressure: it only shrinks unless the player earns it back, so the
real curve is a sawtooth. Narrowing builds tension, and a 3-PERFECT grow releases it. Sky stops
mark the milestones: 20 sunset, 40 dusk (just before the speed cap), 65 night, 100 space.
Expected runs: a new player scores 10–20 and a practised one 40–80. Space is the bragging zone.

## 8. Tuning knobs (`data/config.json`)

| Key | Default | Range | Kind | Why |
|---|---|---|---|---|
| startWidth | 400 | 300–520 | curve | 4:1 with blockHeight, matching the 512×128 skin. Leaves 160 px margins on 720. |
| blockHeight | 100 | 80–120 | feel | Big enough to show an ad, and about 11 blocks fit on screen. |
| perfectTolerance | 6 | 3–12 | feel | Achievable but earned at 260 px/s (≈ 23 ms window), harder at the cap (≈ 10 ms window, so it feels like skill). |
| perfectGrow | 20 | 10–40 | curve | One grow undoes one sloppy cut. |
| perfectsToGrow | 3 | 2–5 | gate | Set by the pitch. |
| minOverlap | 1 | 1–4 | feel | Below this a block is unreadable. |
| speedStart / speedPerBlock / speedMax | 260 / 8 / 620 | 200–320 / 4–14 / 500–750 | curve | 2.8 s to cross at the start, cap at block 45. |
| slideRange | 360 | 300–400 | feel | The block centre reaches each screen edge. |
| perfectBonus | 1 | 0–2 | curve | A PERFECT is worth double. Simple to explain. |
| cameraTopRatio, cameraFollowMs | 0.3, 300 | 0.2–0.4, 150–500 | feel | |
| zoomOutMs, overHoldMs, zoomFitRatio | 900, 600, 0.8 | | feel | The reveal moment. |
| offcutGravity, offcutSpin | 1800, 240 | | feel | |
| skyStops | 5 stops | | gate | Day → sunset → dusk → night → space. |

## 9. Ad-able sprites (AdForge)

| Key | Size | Where |
|---|---|---|
| `block_a`, `block_b`, `block_c` | 512×128 (4:1) | Block skins. Block k uses skin `k mod 3` (the base is block_a). |
| `billboard` | 768×512 (3:2) | On a building next to the tower base, shown at 300×200. Visible at the start and again in the game-over zoom-out. |
| `background` | 1080×1920 (9:16) | Ground and skyline scene, cover-fit to the screen (scale = max(720/1080, H/1920)). It scrolls with the world (no parallax), so it drops away as the tower rises; its top edge fades into the code-drawn sky gradient. Beyond its edges a code-drawn skyline and street fill the game-over zoom-out. |
| `best_banner` | 1024×256 (4:1) | The kit's "New best!" banner (`bestBanner`). |

**Block skins are never squashed.** The skin is always shown with
`setDisplaySize(startWidth, blockHeight)` (the slot), centred on the block, and **cropped** to the
block's current span. An offcut shows the matching cropped piece, so cuts slice through the brand
instead of distorting it. Hit tests and the cut maths use block geometry only, never pixels.

**Readability survives any ad.** Under every skin is a code-drawn **base slab**: a rounded rect
the block's exact width, extending `slabLip` px below the skin, with a 4 px darker outline. Its
colour cycles with the skin (`slabColors[k mod 3]`: coral, teal, gold). Even with a fully
transparent or all-white ad, every block edge and every overhang stays visible. PERFECT feedback
(text, sparks, sound) never depends on the skin.

## 10. Acceptance criteria

Functional (unit-tested in `tests/unit/`, rules as pure functions in `src/game/rules.ts`):
- [ ] `speed(0) = 260`, `speed(10) = 340`, `speed(45) = 620`, `speed(200) = 620`.
- [ ] overlap 0 → miss. overlap 0.5 → miss. overlap 1 → placed.
- [ ] offset 6 → PERFECT, snapped, same width. offset 6.01 → cut.
- [ ] The worked example in §5 gives w 380, x 370, offcut 20 on the right.
- [ ] The third PERFECT in a row grows by 20, capped at 400 and centred on xBelow. A cut resets the streak.
- [ ] Score = blocks + perfectBonus × perfects. The base block does not score.
- [ ] Blocks alternate left/right spawn sides. Skins cycle a/b/c.
- [ ] Sky colour at 0, 20, 40, 65, 100 matches the stops exactly. At 30 it is the midpoint of 20 and 40.
- [ ] A miss triggers the zoom-out, and the whole tower is in view before the overlay appears.
- [ ] `this.state` exposes score, blocksPlaced, width, perfectStreak, speed, over.
- [ ] `adforge-check` lists 6 sprites, each loaded by its key at its house size.

Experiential (playtest):
- [ ] New players understand "tap to drop" with no text beyond the tutorial hand.
- [ ] A PERFECT feels distinct within 0.5 s (snap, sound, text). A streak of 5+ sounds like it is climbing.
- [ ] A new player's median run is 10–20 blocks. Players say they want to try again.
- [ ] With a placeholder "ad" of solid white on all three skins, every block edge is still clear.
- [ ] 60 fps on a mid-range Android phone at 100+ blocks.
