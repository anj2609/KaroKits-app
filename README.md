# Alley Parkour

Endless vertical alley **descent**. One tap flips the runner to the opposite wall.
Score is depth descended. Phaser 3 + Vite, portrait 720 wide with height matched to the device, built for web first
and a Capacitor wrap later.

```bash
npm run dev      # play it
npm run build    # production bundle into dist/
```

Try `?every=2` on the URL to make sponsored milestones more frequent.

---

## The one idea worth knowing

The runner holds a **fixed position on screen** (a fixed 870px above the bottom edge). They never actually
move vertically — the world scrolls up past them. So the runner's descent speed
*is* the world's scroll speed, and one number drives the walls, the obstacles,
the pickups, and the score together. They cannot disagree with each other.

Everything is integrated against a **single shared time scale**
(`core/TimeScale.js`). Nothing reads Phaser's raw `delta`. That's what makes the
sponsored slow-mo work: one value drops to 35% and the entire world slows
coherently, instead of each system slowing itself and the jump timing drifting
out of sync with what's on screen.

This is also why the game does **not** use Arcade Physics for movement — Phaser's
physics clock is separate from the scene clock, and keeping the two in lockstep
through a slowdown is harder than just integrating by hand against one `dt`.

---

## Resolution and phone scaling

**Width is fixed at 720. Height flexes to the device.**

Width is the gameplay-critical axis — it sets the wall positions and therefore
how far a wall-jump travels — so it must be identical on every handset or the
game plays differently on each one. Height isn't critical, so letting it flex
means the canvas matches the phone's real aspect ratio and there are **no black
bars**.

Phones vary more than people expect — 16:9 on older handsets, 19.5:9 on modern
iPhones, 20:9 and 21:9 on Androids. A single fixed 720×1280 would letterbox
heavily on all the tall ones:

| Device | Screen | Logical canvas | Letterbox |
|---|---|---|---|
| iPhone SE (16:9) | 750×1334 | 720×1281 | 0% |
| iPhone 15 / Pro Max | 1179×2556 | 720×1561 | 0% |
| Pixel 8 | 1080×2400 | 720×1600 | 0% |
| Galaxy S23 Ultra | 1440×3088 | 720×1544 | 0% |
| Xperia (21:9) | 1644×3840 | 720×1680 | 0.1% |
| iPad (4:3, clamped) | 1536×2048 | 720×1280 | 0% |

The aspect is clamped to 16:9 … 21:9 so a tablet or folded foldable can't
produce an absurd viewport.

`H` is baked in at load, so if the viewport later changes *shape* the canvas
would be the wrong aspect and FIT would letterbox it — which is what happens
every time you switch device in DevTools. `main.js` watches for that and reloads
when the aspect moves more than 1.5%. Pure size changes at the same shape (most
window dragging) are handled by FIT and ignored. On a phone locked to portrait
this never fires.

**Fairness across devices.** The runner sits a fixed *distance above the bottom
edge* (870px), not at a percentage of height. The gap below the runner is the
player's warning time, so anchoring by percentage would hand taller phones a
longer look at incoming obstacles. Pinning it to the bottom keeps the reaction
window identical everywhere; extra height on tall phones just shows more of the
alley already fallen past.

**Pixel density** needs no special handling. The art is low-res pixel art and the
logical 720-wide canvas is upscaled with nearest-neighbour filtering, so a 1440p
phone renders the same crisp result as a 720p one.

Bars *are* expected in a desktop browser — that's the window shape, not the
phone.

## Where everything lives

### `src/config/` — the tuning knobs

Change gameplay here first. These are pure data; no logic.

| File | What it controls |
|---|---|
| `GameConfig.js` | Screen size, wall geometry, runner speed/gravity/scale, the measured sprite-alignment offsets, obstacle size, backdrop parallax, pickup behaviour |
| `DifficultyStages.js` | The 9-stage difficulty table: speed, obstacle spacing, jitter, double-spawn chance. Retune without touching code |
| `SponsorConfig.js` | Which levels are sponsored, the branded power-up's texture, and the slow-mo timing |

### `src/core/` — the two things everything depends on

| File | What it does |
|---|---|
| `TimeScale.js` | The shared clock. Ramps smoothly; `dt()` is what every system integrates against |
| `GameSession.js` | Score, level, coins, best score. An event emitter — the HUD and difficulty manager listen rather than reaching into the game scene |

### `src/entities/` — things in the world

| File | What it does |
|---|---|
| `Runner.js` | The player. Two states: CLINGING and LAUNCHED. Returns how far it descended each frame, which is what drives everything else |
| `Obstacle.js` | One wall-mounted hazard. Purely lethal, no combat. Mirrored for the right wall |
| `Pickup.js` | Base class + Coin / Shield / Magnet + the weighted spawn table. Supports looping animations (the coin spins) |
| `LevelBanner.js` | A banner rigged **across the alley** as a world object, not a HUD overlay. Scrolls past you |

### `src/systems/` — the machinery

| File | What it does |
|---|---|
| `AlleyScroller.js` | Scrolls the two walls; slides the static city backdrop horizontally as you switch walls |
| `ObstacleSpawner.js` | Pools 14 obstacles, spawns below the screen on a **depth**-based cadence (not a timer, so slow-mo doesn't bunch them up) |
| `PickupSpawner.js` | Weighted spawner with obstacle-avoidance retries |
| `DifficultyManager.js` | Reads the stage table on level-up and pushes numbers into the runner and spawners |
| `MilestoneManager.js` | Spawns level banners; triggers the sponsored slow-mo when the banner **comes into view** |

### `src/scenes/`

`PreloadScene` (loads assets, builds animations, reports anything missing) →
`MenuScene` (title and game-over — same scene, different artwork) →
`GameScene` (the run) + `HudScene` (the top bar, runs on top).

### `src/art/`

Textures generated in code rather than loaded, because each has to be an exact
size or tile forever: the alley wall, the HUD panel and badge, and the menu
buttons. There is no placeholder art left in the project.

---

## How "endless" actually works

There is no world map, no level data, and no world coordinate system. Nothing is
generated ahead of you and nothing is destroyed behind you. Three different
tricks, none of which involve building new terrain:

**1. The walls never move.** They're Phaser `TileSprite`s — a fixed rectangle
with a texture that repeats inside it. Scrolling changes `tilePositionY`, which
slides the *texture* within a stationary frame. One 96×256 texture repeats
forever. Nothing is created, nothing is destroyed, and the wall object itself
sits perfectly still for the whole run.

**2. The backdrop doesn't move at all.** Five static images. It's supposed to be
far away, so it stays put.

**3. Obstacles and pickups are recycled, not respawned.** 14 obstacles are
created once at scene start and then reused forever:

```
   spawn below the screen  ->  drift up past the runner  ->  exit the top
          ^                                                      |
          +------------------ mark inactive, reuse --------------+
```

Going off the top doesn't destroy anything — it flips an `active` flag and hides
the sprite, putting it back in the pool. The next spawn grabs that same object.
So the same 14 obstacles circulate for the entire run, however long it lasts.
Pickups work identically, with a pool of 6 per type.

The only objects genuinely created and destroyed are level banners, roughly one
per 250 points — rare enough not to matter.

**Spacing is measured in pixels of depth, not seconds.** The spawner accumulates
`step` each frame and fires when it crosses `nextGap`. That's why the sponsored
slow-mo doesn't bunch obstacles up: the world slows down, but the *distance*
between hazards stays exactly the same.

Two consequences worth knowing. Memory is flat — a 10-second run and a 10-minute
run allocate the same amount. And nothing can drift or lose precision over a long
session, because no coordinate ever grows: every object's `y` stays within screen
range, and the only number that climbs is `GameSession.depth`, which is just the
score.

---

## What's real vs. placeholder

Everything on screen is final. **There is no placeholder art left.**

- **Character** — MonoPixelArt pack, 5 animations, 96×64 frames. Frame counts
  measured from the strips, and the wall-cling alignment measured from the actual
  opaque pixel bounds (the character sits off-centre in its frame).
- **City backdrop** — CraftPix, 5 layers. One large static vista, never repeated.
  Slides horizontally as you switch walls.
- **Obstacles, power-ups, banners, title and game-over screens** — drawn in-house.
- **Coin** — Shiezy animated pack, spin and collect.
- **Walls, HUD, buttons** — generated in `src/art/`.

See [ASSETS.md](ASSETS.md) for the full inventory and licences.

Swapping either in is a drop-in: save a PNG at the size in `ASSETS.md`, load it
in `PreloadScene`, delete the matching generator call. The generator skips any
texture already in the cache, so partial swaps work.

---

## What is NOT built yet

- **Audio.** No music, no sound effects, nothing.
- **Pause.** The icon is loaded but there's no pause button or menu.
- **Settings / sound toggle.** Icons loaded, not wired.
- **Coins do nothing.** They're collected and counted, but there's no shop,
  no unlocks, no characters to buy.
- **Real ad SDK.** `SponsorConfig` is a local stand-in for remote config, exactly
  as the brief specifies for v1.
- **Capacitor / native packaging.** Web build only so far.
- **Flying obstacles** — deferred to v2 by the brief, deliberately.
- **Combat / combo scoring** — explicitly out of scope; v1 is pure dodge.
- **Tutorial or first-run hint.** The title screen says "TAP TO SWITCH WALLS"
  and that's it.

---

## Known rough edges

- **Vertical sprite alignment.** Horizontal is pinned exactly; vertical isn't.
  The frames vary a lot on that axis, so one offset would fix one animation and
  break another.
- **The difficulty table is untested past the early stages.** The numbers are
  reasoned, not playtested — nobody has actually reached level 30.
- **Style mismatch.** Gameplay is pixel art; the UI kit is polished vector. Fine,
  but it's a choice, and the HUD reads as a separate layer.
