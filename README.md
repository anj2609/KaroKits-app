# Alley Parkour

An endless one-tap descent down a city alley. Tap and the runner flips to the
opposite wall; miss a wall-mounted hazard and the run ends. Score is depth.

Phaser 3 + Vite. Portrait, web-first, with a Capacitor Android wrapper in the
repo.

```bash
npm install
```
```bash
npm run dev
```
```bash
npm run build
```

`?every=2` on the URL makes sponsored milestones more frequent, for previewing
the ad beat without waiting. It has no visible effect right now — sponsored
milestones are switched off in code; see [The ad layer](#the-ad-layer).

---

## The one idea that explains everything else

**The runner never moves down.** They hold a fixed screen position and the world
scrolls up past them.

That single decision cascades. The runner's descent speed *is* the world's scroll
speed, so one number drives the walls, the obstacles, the pickups and the score
together — they cannot drift apart, because there is nothing to drift *from*.
There is no world coordinate system at all: every object's `y` stays within
screen range, and the only number that grows is the score.

Second: **every system integrates against one shared clock** (`core/TimeScale.js`).
Nothing reads Phaser's raw `delta`. That is what makes the sponsored slow-mo
work — one value drops to 35% and the whole world slows coherently, instead of
each system slowing itself while jump timing drifts out of sync with what's on
screen.

It is also why movement does **not** use Arcade Physics. Phaser's physics clock
is separate from the scene clock, and keeping the two in lockstep through a
slowdown is harder than integrating by hand against one `dt`.

---

## How "endless" works

No world map, no level data, no procedural generation. Nothing is built ahead of
you and nothing is destroyed behind you.

**Walls** are `TileSprite`s — a fixed rectangle with a repeating texture.
Scrolling changes `tilePositionY`, sliding the texture inside a stationary frame.
One 96×256 texture, forever.

**The backdrop never moves.** Four static city layers over a generated sky
gradient. It's meant to be distant,
and distant things don't rush past. Its only motion is a slight horizontal slide
as you switch walls — nearer layers further — so the game's single input drives
the parallax.

**Obstacles and pickups are recycled, not respawned.** 14 obstacles and 6 pickups
per type are created once and reused for the entire run:

```
   spawn below the screen  →  drift up past the runner  →  exit the top
          ↑                                                    │
          └───────────── mark inactive, reuse ─────────────────┘
```

Going off the top flips an `active` flag and hides the sprite. The next spawn
grabs that same object.

Only level banners are genuinely created and destroyed — one per 250 points.

**Consequence:** memory is flat. A 10-second run and a 10-minute run allocate
identically, and nothing accumulates floating-point error over a long session.

---

## Difficulty

Nine stages in `config/DifficultyStages.js`, pure data. A level is 250 points =
3,000 px of depth.

| Level | Reached at | Speed | Jump | Reaction window |
|---|---|---|---|---|
| 0 | 0:00 | 620 px/s | 900 | 1.40s |
| 5 | 0:24 | 700 | 950 | 1.24s |
| 10 | 0:46 | 790 | 1000 | 1.10s |
| 15 | 1:05 | 870 | 1060 | 1.00s |
| 20 | 1:22 | 950 | 1120 | 0.92s |
| 30 | 1:53 | 1050 | 1200 | 0.83s |
| 40 | 2:22 | 1150 | 1280 | 0.76s |
| 50 | 2:48 | 1250 | 1360 | 0.70s |
| 60 | 3:12 | 1350 | 1440 | 0.64s |

Three levers: **speed**, **spacing** (same-wall gaps tighten from 1.16s to 0.40s),
and **paired spawns** (0% → 42% chance of a second obstacle on the opposite wall).

Two things about this table are less obvious than they look.

**The jump speed has to scale with the world.** You always see 870 px of alley
below you, so at 1100 px/s a hazard is 0.79s away — and a crossing at a fixed
900 px/s ate 0.53s of that. Past roughly 1100 the game becomes mathematically
unsurvivable no matter how good you are. Scaling the jump keeps the ramp honest,
and has the side benefit that controls feel sharper as things speed up.

**Spacing is measured in pixels of depth, not seconds.** That's why the sponsored
slow-mo doesn't bunch obstacles together: the world slows, but the distance
between hazards is unchanged.

### Fairness is enforced, not eyeballed

The spawner derives its minimum gap between opposite-wall obstacles from physics:

```
speed × crossing time  +  obstacle height  +  reaction margin
```

Crossing time comes from the runner's real jump speed and the real wall
positions, so retuning the jump or the alley width corrects the spacing
automatically. The floor is applied *after* jitter, so randomness can't
reintroduce an impossible pattern.

This matters because it's easy to get wrong by hand — an earlier hardcoded 300 px
pair gap was undodgeable at every single stage.

---

## Where everything lives

24 files, ~2,680 lines.

### `src/config/` — the tuning knobs

Pure data, no logic. **Change gameplay here first.**

| File | Controls |
|---|---|
| `GameConfig.js` | Resolution, wall geometry, runner physics and sprite alignment, obstacle sizing, HUD, banners, backdrop parallax, pickups |
| `DifficultyStages.js` | The nine-stage table |
| `SponsorConfig.js` | Which levels are sponsored, the branded power-up's texture, slow-mo timing |

### `src/core/`

| File | Does |
|---|---|
| `TimeScale.js` | The shared clock. Everything integrates against `dt()` |
| `GameSession.js` | Score, level, coins, best. An event emitter, so the HUD and difficulty manager listen rather than reaching into the game scene |

### `src/entities/`

| File | Does |
|---|---|
| `Runner.js` | Two states, CLINGING and LAUNCHED. Returns how far it descended each frame — the number everything else consumes |
| `Obstacle.js` | One wall-mounted hazard. Purely lethal; drawn for the left wall and mirrored for the right |
| `Pickup.js` | Base class + Coin / Shield / Magnet, weighted spawn table, optional looping animation |
| `LevelBanner.js` | A banner rigged **across the alley** as a world object, not a HUD overlay — it scrolls past you |

### `src/systems/`

| File | Does |
|---|---|
| `AlleyScroller.js` | Scrolls the walls; slides the static backdrop horizontally |
| `ObstacleSpawner.js` | Depth-based spawning with the physics-derived fairness floor |
| `PickupSpawner.js` | Weighted spawner that retries to avoid landing inside an obstacle |
| `DifficultyManager.js` | Reads the stage table on level-up, pushes numbers into runner and spawners |
| `MilestoneManager.js` | Spawns banners; would fire the slow-mo when a banner **comes into view** — currently dormant, see [The ad layer](#the-ad-layer) |

### `src/art/`

Textures generated in code, because each must be an exact size, must tile
forever, or has no fine detail to lose at any scale: the alley wall, the sky
gradient, the HUD panel and badge, the mute speaker icons. The menu buttons used
to be generated here and are authored PNGs now — `UiPanels.js` keeps the
reasoning behind their look in comment form. No placeholder art remains anywhere
in the project.

### `src/scenes/`

`Preload` → `Menu` (title and game-over, same scene, different artwork) →
`Game` + `Hud`.

---

## Resolution and phone scaling

**Width is fixed at 720. Height flexes to the device.**

Width is the gameplay-critical axis — it sets wall positions and therefore how
far a wall-jump travels — so it must be identical on every handset. Height isn't
critical, so letting it flex means the canvas matches the phone's real aspect
ratio and **there are no black bars**:

| Device | Screen | Canvas | Letterbox |
|---|---|---|---|
| iPhone SE (16:9) | 750×1334 | 720×1281 | 0% |
| iPhone 15 | 1179×2556 | 720×1561 | 0% |
| Pixel 8 | 1080×2400 | 720×1600 | 0% |
| Galaxy S23 Ultra | 1440×3088 | 720×1544 | 0% |
| Xperia (21:9) | 1644×3840 | 720×1680 | 0.1% |

Clamped to 16:9 … 21:9 so a tablet or folded foldable can't produce something
absurd.

**Fairness across devices.** The runner sits a fixed **870 px above the bottom
edge**, not at a percentage of height. That gap is the player's warning time, so
a percentage would hand taller phones a longer look at incoming hazards. Extra
height just shows more of the alley already fallen past.

**Aspect changes.** `H` is fixed at load, so `main.js` reloads if the viewport
changes shape — but only when the **width** changes. Mobile browsers alter
`innerHeight` by 11–17% every time the address bar hides, and reacting to that
would reload the page on nearly every tap.

Bars in a desktop browser are expected — that's the window shape, not the phone.

---

## The ad layer

Two passive layers, neither of which interrupts the loop.

**Milestone banners** are rigged across the alley and scroll past like everything
else. One per level, always on.

**Sponsored milestones are currently switched off.** `MilestoneManager.spawn()`
hardcodes `sponsored = false`, so every level gets the plain banner and the
slow-mo never fires. The path is dormant, not deleted — swap that line back to
`isSponsoredLevel(level)` to re-enable it. Nothing else needs to change: a banner
with `sponsored === false` already makes `update()` skip the slow-mo.

When it is on, every 4th level is sponsored: a bigger banner, and the shared
TimeScale eases to 35% for 1.5s so the branded art is actually read, then ramps
back. Never a hard pause — it doubles as a breather in the difficulty curve. The
slow-mo triggers when the banner **enters view**, not when the level counter ticks
over; those are different moments, and slowing the world before the player can
see why just reads as lag.

**A branded power-up.** The Shield is always drawn as the sponsor's product. This
half is live.

A sponsor swap means shipping two PNGs — the banner and the power-up icon — not
editing a string. That's how real ad creative usually works, but it does mean a
future remote-config integration serves asset URLs rather than text.

---

## Status

**Working:** the full loop, nine difficulty stages, Shield and Magnet, coins with
a looping spin, level banners, title and game-over screens, a mute toggle, and
best score persisted to `localStorage` (guarded — it throws in Safari private
mode and in sandboxed ad iframes, exactly where a playable ad runs).

**Audio:** built, wired, and every file is in place — music per screen, eight
effects, a mute toggle persisted to `localStorage`, music ducking under the
milestone stinger, and effects pitched by the shared TimeScale so they sag during
a slow-mo. Every play call checks the cache first, so a missing file makes the
game silent rather than broken.

**Android:** a Capacitor wrapper is in the repo — `android/` and
`capacitor.config.json`, serving `dist`.

**Switched off:** sponsored milestones and the slow-mo they trigger. Dormant in
`MilestoneManager`, see [The ad layer](#the-ad-layer).

**Not built yet:** pause, settings, anything that spends the coins, and a real ad
SDK. Flying obstacles and combat are deliberately out of scope for v1.

**Known rough edges:** vertical sprite alignment isn't pinned the way horizontal
is — the character's frames vary too much on that axis for a single offset. The
difficulty table past the early stages is reasoned from physics rather than
playtested. QUIT falls back to a "close this tab" note in a browser; it only
truly exits in the Capacitor build.

**Blocking a public release:** one thing — the sponsored banner still carries
Coca-Cola branding. Everything the game actually loads is either ours or free
for commercial use with no attribution required.

**Housekeeping:** `public/assets/` still ships ~8.3 MB of superseded working
files that nothing loads, almost all of it our own replaced art. Both are
detailed in [ASSETS.md](ASSETS.md).

See [ASSETS.md](ASSETS.md) for every asset, its source, and its licence — including
two items that need resolving before any public release.
