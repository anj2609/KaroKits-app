# Assets

Everything the game actually loads, where it came from, and what the licence
allows. Nothing aspirational — if it's listed here, it's on screen.

---

## Character

`public/assets/character/` — fully migrated from **MonoPixelArt, 2D Free
Animated Character Pack** (<https://monopixelart.itch.io/character-pack>, the
`Character-No-Weapon` set) to hand/AI-generated non-pixel art. Each animation
has its own frame-cell size and display scale (`CHAR_CELL_OVERRIDE` in
`PreloadScene.js`, `RUNNER.animScale` in `GameConfig.js`) rather than sharing
the pack's old fixed 96×64 grid.

| File | Size | Frames | Used for |
|---|---|---|---|
| `wall_slide.png` | 440 × 224 | 4 | default descent, clinging to a wall |
| `wall_jump.png` | 1500 × 290 | 5 | the push-off, rotating through a front view mid-leap |
| `fall.png` | 440 × 224 | 4 | mid-arc, crossing the alley |
| `death.png` | 5220 × 380 | 9 | run over — stumble, buckle, collapse flat |

All new art now; the MonoPixelArt pack is no longer used anywhere.

There is no landing animation - arriving at a wall goes straight into
`wall_slide.png`, no transition frame in between.

Each animation is scaled to land on a comparable on-screen size (roughly
matching the old pack's ~52 × 146 px) via its own entry in `RUNNER.animScale`,
since the new art's native resolution varies a lot per animation and a single
shared multiplier would either blur the small ones or blow up the large ones.

`wall_stick.png` (a landing transition) was tried and removed — arriving at a
wall goes straight into `wall_slide.png` now, no frame in between.

**Licence:** free (name-your-own-price). Commercial use allowed, no attribution
required, redistribution of the assets themselves not allowed.

> The character sits **off-centre** in its frame — occupying x[37..56] with 39 px
> of padding on the wall side. `RUNNER.artCenterX` / `artEdgeX` in
> [`GameConfig.js`](src/config/GameConfig.js) correct for it. **Re-measure those
> two numbers if the art is ever swapped**, or the runner will float off the wall.

---

## City backdrop

`public/assets/background/city/` — migrated from **CraftPix, Free Scrolling
City Backgrounds Pixel Art**
(<https://craftpix.net/freebies/free-scrolling-city-backgrounds-pixel-art/>)
to hand/AI-generated non-pixel art, same layer roles.

The sky (formerly `layer1.png`) is generated in code instead of loaded — see
[`art/SkyBackdrop.js`](src/art/SkyBackdrop.js) — since a flat gradient has no
fine detail to blur regardless of scale. The four buildings layers stay near
their native size on screen and share one bottom anchor, each nearer one
drawn bigger and on top — see `BACKDROP` in
[`GameConfig.js`](src/config/GameConfig.js) for why.

Roughly **576 × 324** (`layer2.png` is 594 × 324; the extra width is just more
parallax headroom).

| File | Role | Horizontal parallax |
|---|---|---|
| `layer2.png` | farthest buildings | 6 px |
| `layer3.png` | mid | 13 px |
| `layer4.png` | near | 22 px |
| `layer5.png` | nearest silhouette | 34 px |

**Licence:** ours (AI-generated). The CraftPix pack is no longer used.

> These do **not** scroll vertically. They're a single static vista; the only
> motion is a slight horizontal slide as the runner switches walls.

---

## Obstacles

`public/assets/obstacles/` — **drawn in-house**, migrated to the new
non-pixel art style. All **181 × 192**, displayed at **130 × 138** (95% of the
runner's height).

| File | What it is |
|---|---|
| `obs_ac.png` | window AC unit |
| `obs_pipe.png` | pipe elbow |
| `obs_dish.png` | satellite dish |
| `obs_fan.png` | extractor fan |

**Licence:** ours.

> Drawn mounted on the **left** wall; the game mirrors them for the right. Any
> future obstacle must keep the **0.943 aspect ratio** or it distorts. Add a new
> one by dropping a PNG here and adding its key to `OBSTACLE_KINDS` in
> [`Obstacle.js`](src/entities/Obstacle.js).

---

## Level banners

`public/assets/ui/` — **drawn in-house.** Span the full 528 px alley width.

| File | Size | On screen | Text |
|---|---|---|---|
| `banner_level.png` | 1056 × 264 | 528 × 132 | game draws "LEVEL N" in dark brown at `titleY: 12` |
| `banner_sponsor.png` | 1056 × 420 | 528 × 210 | **baked into the art** — game draws nothing |

**Licence:** artwork is ours. ⚠️ The sponsored banner currently carries
**Coca-Cola** branding, which is a third-party trademark — fine for a prototype,
but must be replaced with the real sponsor's approved creative before any public
release.

> A sponsor swap now means shipping two PNGs - this banner and the power-up
> icon. There is no text-based swap any more; nothing renders sponsor copy.

---

## Menu buttons

`public/assets/ui/` — **hand/AI-generated**, a sci-fi HUD-panel look (cut
corners, dark glass fill, glowing neon edge, diagonal hazard-stripe accent).
Loaded at native size, no resampling.

| File | Size | Used for |
|---|---|---|
| `button-small.png` | 244 × 80 | title screen - PLAY and QUIT share this one |
| `button-large.png` | 334 × 112 | result screen - RUN AGAIN |

The game draws only the label text on top (`BUTTON_TEXT` in
[`art/UiPanels.js`](src/art/UiPanels.js)); everything else is baked into the
art. `UiPanels.js` used to generate this panel in code - the reasoning behind
the look (cut corners, glow, stripes) is preserved there in comment form even
though the drawing code itself is gone.

**Licence:** ours (AI-generated).

---

## Generated in code — no files

**Licence:** ours, no third-party rights.

| Source | Texture | Size | Why generated |
|---|---|---|---|
| [`art/WallTexture.js`](src/art/WallTexture.js) | `alley_wall` | 96 × 256 | must tile seamlessly forever, however far the player falls |
| [`art/SkyBackdrop.js`](src/art/SkyBackdrop.js) | `city_sky` | screen-sized | flat gradient - no fine detail, so no source resolution to blur at any scale |
| [`art/HudBar.js`](src/art/HudBar.js) | `hud_panel` | 620 × 96 | drawn at exactly its display size, so there is no resampling |
| [`art/HudBar.js`](src/art/HudBar.js) | `hud_chip` | 78 × 78 | badge behind the active power-up icon |
| [`art/UiPanels.js`](src/art/UiPanels.js) | `speaker_on`, `speaker_off` | 76 × 76 | matches the drawn HUD chrome rather than importing a lone icon |

---

## Pickups

`public/assets/pickups/`

### Coin — hand/AI-generated, replacing the Shiezy pixel pack

| File | Size | Frames | Used for |
|---|---|---|---|
| `coin_spin.png` | 5700 × 570 | 10 of 570 × 570 | the coin itself, looping at 12 fps |

Coin displays at 60 × 60. Frame 0 also serves as the static coin icon in the
HUD and on the result screen.

There is no collect-burst animation any more — picking up a coin plays
`sfx_coin` only, no on-screen flourish. (The old `gold_collect.png` burst and
its `coin_collect` animation were removed outright, not replaced.)

**Licence:** ours (AI-generated).

### Power-ups — drawn in-house

Both **32 × 32**, displayed at **88 × 88**.

| File | Used for |
|---|---|
| `energy.png` | Shield — absorbs one wall hit. Always drawn as the sponsor's product; there is no generic shield art |
| `magnet.png` | Magnet — pulls coins for 6s |

**Licence:** ours.

> `SPONSOR.brandedIcon` in [`SponsorConfig.js`](src/config/SponsorConfig.js) can
> repoint the shield at a different product PNG for a different sponsor. The HUD
> badge reads the pickup class directly, so it follows any such swap.

> On-screen sizes are per-type statics in [`Pickup.js`](src/entities/Pickup.js).
> Pickups spin from a random start frame so recycled ones don't animate in
> lockstep.

---

## Menus and screens

`public/assets/background/` — **drawn in-house.** Both 853 × 1844 (~19.5:9),
cover-scaled and top-anchored so the logo is never cropped.

| File | Used for |
|---|---|
| `image.png` | title screen — carries the ALLEY PARKOUR logo |
| `gameover.png` | game-over screen — carries the GAME OVER headline and an empty panel the score is placed into |

Buttons are generated (see above); the game-over screen draws no panel of its
own because the artwork paints one.

**Licence:** ours.

> The GUI Pro kit that supplied the original UI is no longer used anywhere. Every
> piece it provided has been replaced by generated art or your own artwork, and
> its files have been removed from the project.

## Audio

`public/assets/audio/` — every hook is in place; the game runs silently for
anything missing and starts using a file the moment it lands. Filenames must
match exactly.

### Music — in place

| File | Format | Plays on |
|---|---|---|
| `music_menu.ogg` | .ogg | title and game-over screens |
| `music_game.ogg` | .ogg | during a run |

Both loop, at 35% volume. The loader defaults to `.mp3` per key; these two are
overridden to `.ogg` in `AUDIO_EXT` in
[`PreloadScene.js`](src/scenes/PreloadScene.js) — override any other key there
if it's supplied in a non-mp3 container.

**Licence:** CC0, no attribution required, commercial use permitted.

### Effects — in place, from Pixabay

| File | Format | Fires on | Volume |
|---|---|---|---|
| `sfx_jump.wav` | .wav | every wall switch | 0.32 |
| `sfx_land.mp3` | .mp3 | landing on the far wall | 0.28 |
| `sfx_coin.mp3` | .mp3 | coin collected | 0.45 |
| `sfx_powerup.mp3` | .mp3 | Shield or Magnet collected | 0.60 |
| `sfx_shield_break.mp3` | .mp3 | Shield absorbs a hit | 0.70 |
| `sfx_death.mp3` | .mp3 | run ends | 0.70 |
| `sfx_milestone.mp3` | .mp3 | sponsored milestone | 0.60 |
| `sfx_click.mp3` | .mp3 | menu button | 0.50 |

> Regular (non-sponsored) level-ups are intentionally silent — there is no
> `sfx_level`. Only the sponsored milestone gets a stinger.

**Licence:** free to use — [Pixabay](https://pixabay.com/sound-effects/), no
attribution required, commercial use permitted.

Volumes are in `SFX` at the top of [`AudioManager.js`](src/core/AudioManager.js).

## Licence summary

| Source | Commercial | Attribution | Status |
|---|---|---|---|
| MonoPixelArt character | ✅ | not required | clear |
| CraftPix city | ✅ | not required | clear |
| Shiezy coin pack | ❓ | ❓ | check pack terms |
| Obstacles, power-ups, banners, screens, wall | ✅ | — | ours |
| Pixabay sound effects | ✅ | not required | clear |
| Music (`music_menu`, `music_game`), CC0 | ✅ | not required | clear |
| Coca-Cola branding | ❌ | — | **must be replaced** |
