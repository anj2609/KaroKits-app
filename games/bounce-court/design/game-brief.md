# Bounce Court: game brief

**Pitch:** flick the ball into the hoop on a night street court. Every basket moves the hoop to a
new spot; clean swishes heat up the combo. One miss ends the run. Endless, chase your best.

**Style:** `D:/game-studio/styles/street-court-hivis.md` — bold street-court
(concrete, spray-paint murals, black + neon yellow). Distinct from the hub's other games: Brick
Breaker (arcade bricks), Alley Parkour (urban runner, blue), Fruit Match (match-3), Stack Tower
(bright timing), Lantern Slash (night festival slicing), Pipe Pour (calm café puzzle). Bounce Court
is the hub's only **sports physics** game: one aimed flick, a real ballistic arc, the hoop as the
level. Its look is hard black and neon yellow on grey concrete with spray-paint texture (not
Alley Parkour's blue city), its sound is ball-on-concrete thuds, rim clangs and a net *swish*
over a lo-fi boom-bap loop, and its motion is snappy and weighty (squash on bounce, hard stops).

## Core loop
1. Side view of a court. The ball rests on the floor at its launch spot; the hoop (rim, net,
   backboard) hangs somewhere above and to one side.
2. Swipe up toward the hoop and let go: the swipe's direction and length set the launch.
3. The ball flies under gravity; it may bounce off the rim points and the backboard.
4. **Basket** → points, combo grows (more for a **swish**), the hoop moves to a new spot and the
   ball rolls to a new launch spot. Repeat. Input is locked while the ball is in flight.

## Fail state
One miss ends the run (see *Miss*). Game over shows score and best; retry is one tap.

## Rules and numbers
Units: canvas px (W = 720, H from the phone, ≥ 1280), seconds, y down. Physics runs in
`src/game/rules.ts` as pure functions on a fixed step `dt` (no Phaser), stepped from `update()` on the
scene clock, at most 8 steps per frame. All randomness from the run's seeded rng (`?seed=` or
`Date.now()` at run start). Every number below is a `data/config.json` knob
(`{ value, min, max, step }`, snake_case).

**Flick.** Pointer down anywhere below the HUD, pointer up = release; swipe vector `d = up − down`.
- `L = |d|`. If `L < swipe_min`, or the swipe points down (`d.y ≥ 0`), nothing happens.
- Angle `θ = atan2(−d.y, d.x)`, clamped to `[angle_min, 180° − angle_min]`.
- Speed `v = clamp(speed_min + (L − swipe_min) · speed_per_px, speed_min, speed_max)`.
- Launch velocity `(v·cos θ, −v·sin θ)` from the ball's launch spot.

**Ball.** Radius `ball_r`, gravity `gravity`. No ceiling (ball may fly above the screen; an
arrow shows its x). Floor at `floor_y = H − floor_margin`; launch spot `y = floor_y − ball_r`.

**Hoop** (rim centre `(hx, ry)`, side `s` = +1 hoop right of ball, −1 left; backboard on the far side).
- Rim = two static circles of radius `rim_pt_r` at `hx ± rim_half` on `ry`
  (front = side facing the ball, back = backboard side).
- Backboard = segment at `x = hx + s·(rim_half + board_gap)`, from `ry − board_above` to `ry + board_below`.
- Net sensor = rect between the rim points, `ry` to `ry + net_depth`; no collision, applies
  `net_drag` per step to velocity and triggers the net animation. Net contact is not "contact".
- Collisions (ball vs circle, ball vs segment, ball vs floor): push out along the normal, then
  `v_n ← −e·v_n`, `v_t ← friction·v_t` with `e` = `rim_bounce` / `board_bounce` / `floor_bounce`.
  A sliding hoop's points move kinematically; response uses the velocity relative to them.

**Basket:** the ball centre crosses `y = ry` **downward** in one step (`y_prev < ry ≤ y`, `vy > 0`)
with `hx − rim_half < x < hx + rim_half` (interpolated x at the crossing). If the ball crossed that
line **upward** between the points earlier in the same shot, the shot cannot score (no
from-below baskets). **Swish:** a basket with no rim or backboard contact since launch.

**Miss** (first of): ball touches the floor after launch with `vy > 0` and no basket; ball centre
leaves the sides (`x < −ball_r` or `x > W + ball_r`); speed `< rest_speed` for `rest_time`;
`shot_timeout` since launch. After a basket the shot is resolved; later bounces don't matter.

**After a basket:** at `reset_delay` the next placement is applied: hoop tweens to it (visual
only, logic position switches at once), the ball tweens to its new launch spot; input unlocks.

**Scoring.** Combo meter `c` (0 at run start). On a basket: `c ← c + (swish ? combo_swish : combo_basket)`,
then `mult = min(1 + floor(c / combo_step), mult_max)` and `points = (swish ? pts_swish : pts_basket) · mult`.
Example (step 4): basket c=1 ×1 → 2; swish c=3 ×1 → 3; basket c=4 ×2 → 4; swish c=6 ×2 → 6; swish c=8 ×3 → 9.
Swishes fill the meter twice as fast: that is the skill choice (safe bank shot vs clean arc).
At `mult_max` the ball burns ("On fire").

**Placement** (n = baskets so far this run; `t = clamp(n / ramp_shots, 0, 1)`; every
`breather_every`-th placement uses `t = 0` and never slides: the sawtooth).
- `s` = random ±1, never the same side 3 times running.
- `hx` = U(`hoop_x_near`) from the side's wall: right side `hx ∈ [W − 240, W − 140]`, left mirrored.
- Distance `dx = U(lerp(dx_lo0, dx_lo1, t), lerp(dx_hi0, dx_hi1, t))`; ball x `= clamp(hx − s·dx, 80, W − 80)`.
- Height `h = U(lerp(h_lo0, h_lo1, t), lerp(h_hi0, h_hi1, t))`; `ry = floor_y − h`; reject if
  `ry − board_above < hud_bottom + 20`.
- Slide (from `n ≥ slide_from`): with `u = clamp((n − slide_from) / slide_ramp, 0, 1)`, chance
  `lerp(slide_p0, slide_p1, u)`; `hx(τ) = hx0 + A·sin(2πτ / P)`, `A = lerp(slide_a0, slide_a1, u)`,
  `P = lerp(slide_period0, slide_period1, u)`, τ = scene time since the hoop settled. `hx0` clamped
  so the swing keeps `hx ∈ [140, W − 140]`; `dx ≥ A + 140` so the hoop never swings over the ball.

**Simulator (required).** `simulateShot(placement, velocity, t0)` runs the same step function
and returns `swish | basket | miss`. `findFlick(placement, t0)` returns a swipe vector that
scores (swish preferred): seed with the ballistic arc through the rim centre with apex
`clear` px above the rim, then grid-search angle (0.5°) × speed (10 px/s) and verify by
simulation. The generator calls it on every placement and rerolls (≤ 20, then a breather
spot) if none is found, so **every hoop spot is reachable by construction**. Unit test: 500 seeds
× 60 placements, all solvable within the swipe clamps. The e2e bot (`?manual=1&seed=`) reads
`state.hoop`, `state.ball`, `state.tau`, computes `findFlick` in Node with the same module, and
swipes through `window.game.swipe`; it must score 10 in a row.

| Knob | Value | Range | Kind | Knob | Value | Range | Kind |
|---|---|---|---|---|---|---|---|
| `gravity` | 2600 | 1800–3400 | feel | `pts_basket` / `pts_swish` | 2 / 3 | 1–5 | curve |
| `ball_r` | 30 | 24–36 | feel | `combo_basket` / `combo_swish` | 1 / 2 | 1–3 | curve |
| `swipe_min` | 40 | 20–80 | feel | `combo_step` | 4 | 2–8 | curve |
| `speed_min` / `speed_max` | 900 / 2400 | 600–3000 | feel | `mult_max` | 5 | 3–8 | curve |
| `speed_per_px` | 5.0 | 3–8 | feel | `ramp_shots` | 30 | 15–60 | curve |
| `angle_min` | 20° | 10–35 | feel | `dx_lo0`/`dx_lo1` | 140 / 160 | 120–300 | curve |
| `rim_half` / `rim_pt_r` | 65 / 6 | 50–80 / 4–10 | feel | `dx_hi0`/`dx_hi1` | 260 / 460 | 200–500 | curve |
| `board_gap` / `board_above` / `board_below` | 10 / 150 / 30 | — | feel | `h_lo0`/`h_lo1` | 320 / 260 | 220–400 | curve |
| `net_depth` / `net_drag` | 80 / 0.985 | — | feel | `h_hi0`/`h_hi1` | 460 / 720 | 400–760 | curve |
| `rim_bounce` / `board_bounce` / `floor_bounce` | 0.55 / 0.6 / 0.5 | 0.3–0.8 | feel | `breather_every` | 10 | 5–20 | gate |
| `friction` | 0.85 | 0.6–1 | feel | `slide_from` / `slide_ramp` | 15 / 25 | 5–40 | gate |
| `dt` | 1/120 s | fixed | feel | `slide_p0`/`slide_p1` | 0.35 / 0.7 | 0–1 | curve |
| `floor_margin` / `hud_bottom` | 200 / 140 | — | gate | `slide_a0`/`slide_a1` | 40 / 110 | 0–160 | curve |
| `rest_speed` / `rest_time` | 20 / 0.5 s | — | gate | `slide_period0`/`1` | 3.2 / 2.2 s | 1.5–5 | curve |
| `shot_timeout` / `reset_delay` | 6 s / 0.7 s | — | gate | `clear` (solver) | 120 | 60–200 | — |

Reach check: hardest spot (dx 460, h 720) needs ≈ 2090 px/s; easiest (dx 140, h 260) ≈ 1310 px/s at
≈ 81°: both inside the clamps.

## Screens (all designed in the style card, none shared with other games)
Title (court at night on `court_bg`, the `mural_wall` mural, bouncing `ball`, "Play", best, settings) → **First-play tutorial**
(a ghost hand drags a dotted swipe from the ball and the ghost ball arcs in; "Flick it" until the
first launch; `tutorial_seen` saved) → **Play** (HUD: score big top-centre, combo meter + "×n"
under it, best top-left, pause button 88×88 top-right (as the style card's HUD); `court_logo` strip below the floor, `hoop_sign` under the net) →
**Pause** (on the button, on `hub-pause`, and in flight the ball freezes; Resume / Restart / Home /
Settings) → **Game over** (0.8 s after the miss: score, best, "NEW BEST" spray tag, Retry, Home)
; **Settings** (sound, music, vibration). Back button → "Leave game?". Save (`Store`, key
`bounce-court`): best, settings, tutorial_seen. Vibrate 15 ms basket, 30 ms swish, 60 ms miss.
Juice: squash on floor/rim bounce, rim shake + clang, net ripple, swish flash + spray-burst
particles, score pop flying to the counter, combo callouts ("Swish!", "On fire"), screen shake on
miss, hoop and ball move with ease-out.

## Progression
Endless with best score. Difficulty from the placement ramp (wider distance and height range over
30 baskets, sliding hoop from 15, faster and wider by 40), with a breather hoop every 10 baskets.

## Ad-able sprites (final, ad specialist 2026-11-11)
Five sprites, house sizes only. Each is one `this.load.image(key, url)` image, drawn with
`setDisplaySize` to the display size below (never cropped), and never collides: physics uses the
logic numbers in *Rules*, not sprite pixels. These keys are final; the style card's `mural_wall`
is kept, its `backdrop` and `backboard` are replaced by `court_bg` and `hoop_sign`.

| Key | Size (ad size) | What it is | Drawn at (720-wide canvas) | Sponsor use |
|---|---|---|---|---|
| `ball` | 256×256 (1:1, PNG, transparent) | the ball | 60×60 (= 2·`ball_r`), centred on the physics centre; spins with the ball | branded ball, can, fruit, logo disc |
| `hoop_sign` | 512×128 (4:1) | sponsor plate hung under the net, moves and slides with the hoop; visual only | 200×50, centre `(hx, ry + 130)` (top edge `ry + 105`, 25 px below the net's stretched bottom) | brand plate on the hoop |
| `mural_wall` | 768×512 (3:2) | spray mural on the wall behind the court | 540×360, centred x 360; play: bottom edge at `floor_y − 60`; title: behind the title stack | brand mural |
| `court_logo` | 1024×256 (4:1) | logo painted on the floor strip below the baseline | 640×160, centre `(360, floor_y + 92)` (12 px under the baseline, 28 px clear of the screen bottom) | brand floor logo |
| `court_bg` | 1080×1920 (9:16) | night court backdrop behind every screen | 720×1280, bottom-aligned to the canvas bottom; any extra height above (taller phones, up to 320 px on 9:20) is plain asphalt `#111111`, where the HUD sits | branded court / arena |

**Readability (what the game draws so an opaque square ad on any sprite keeps play readable).**
The game, never a sprite, draws everything that carries gameplay:
- `ball`: a 4 px hi-vis yellow ring with a 3 px asphalt outer stroke at radius `ceil(ball_r·√2) + 2`
  (44 px at `ball_r` 30): larger than the 60×60 slot's corners (42.4 px), so even a spinning
  square ad stays inside it. The ring does not spin. Also drawn by the game: floor shadow, trail,
  "On fire" flames outside the ring, the off-screen x arrow.
- Hoop: the rim (rim-red bar with asphalt outline, both rim points), the net and the collision
  backboard (black bar, neon-yellow edge, edge-on) are game-drawn and do not overlap `hoop_sign`.
  The plate gets a 6 px chalk frame and 4 px asphalt outline drawn outside the slot, and two short
  bracket lines up to the board, so it reads as a sign, never as part of the hoop. The ball is
  drawn in front of it.
- `mural_wall`: 10 px asphalt frame plus tape strips outside the slot; decor only. In play an
  extra 30% asphalt scrim covers it (none on the title) so a bright ad sits behind the hoop.
- `court_logo`: chalk baseline at `floor_y` and a 6 px chalk frame outside the slot, both drawn on
  top; the ball's floor shadow is above the baseline. The floor is the logic line `floor_y`.
- `court_bg`: a 45% asphalt scrim over it on every screen; nothing gameplay is in it.

Ad-swap check (e2e): load the game with a stub `window.AdForge` that gives every key above an
opaque square test image, play one shot, screenshot; ball ring, rim, net and backboard must read.

## Out of scope (v1)
Levels, lives, continues, currencies, ball skins shop, multiplayer, trajectory preview, wind,
moving obstacles, music beyond one loop.

## Build order
Rules (flick, step, collisions, basket/swish/miss, scoring, placement) + simulator + solver
(tests) → court rendering + flick → hoop moves + HUD → screens (title, tutorial, pause, game over,
settings) → art placeholders → sound + juice → e2e bot run → AdForge + checks.
