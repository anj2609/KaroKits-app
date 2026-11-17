# Stripe Bottle Sand Art: game brief

**Pitch:** drag blocks of coloured sand over a souvenir bottle and let go to pour, layering the stripes in
the order shown on its label. A calm seaside-market craft puzzle: no clock, a wrong colour muddies a stripe.

**Style:** /srv/adforge/studio/styles/seaside-stall-glass.md. Warm 2D market stall, glass, falling sand particles;
a slow, quiet crafting game, unlike the hub's timing and action games.

## Core loop
1. A level shows 1 to 3 bottles on a stall shelf. Each bottle has a game-drawn **label** (a row of N
   colour chips, bottom to top) and a **sand tube** beside it with N empty stripe slots.
2. A tray under the shelf holds one sand block per colour used (3 to 5), each a rounded 128x128 pouch with
   a colour and a pattern mark (dot, wave, diamond, bar, star) so colour is never the only cue.
3. Drag a block over a bottle's funnel (neck) and release: sand pours for 700 ms and fills the next slot.
   Release anywhere else: the block slides back in 200 ms, nothing happens. Blocks are unlimited.
4. Right colour: a clean stripe (+points, a coin flies to the HUD). Wrong colour: the slot fills with
   brown mud (#7A6652), the bottle keeps filling, and the level loses 1 star.
5. **Empty** (round button, 96 units, once per level, shared across bottles): tip one chosen bottle (tap
   the button, then tap the bottle) and its tube resets to 0 stripes. Mud cleared, stars already lost stay lost.
6. When every bottle has all N slots filled, the level is won: a gift box wraps the last bottle, 1 to 3
   stars, next level.

**Win / lose:** win when every bottle is full. No hard lose: blocks are unlimited and every pour fills a
slot, so a level can always be finished; mistakes only cost stars.

## Scoring and stars
- Clean stripe: 100 + 25 per consecutive clean stripe before it (streak bonus capped at +100). Mud: 0 and
  the streak resets.
- Bottle full: +300 if it has no mud, else +100. Gift box tapped on the win card: +50 (optional).
- Stars = max(1, 3 - muds made this level) (counted when poured, even if emptied later). 3 stars = no mud.
- Coins: 1 per clean stripe, kept in `Store` (shown on the title). No spending in v1.
- Best score and stars per level saved with `Store`. Level score is the sum above.

**If the player does nothing:** nothing happens. Sand only pours when the player drags a block over a
bottle and releases. With no touch for the whole 75 s the score stays 0, no stripe fills, no bottle
fills, the level never completes and nothing is lost (there is no timer). After 10 s idle the correct
block and funnel pulse as a hint (visual only, no score, no progress).

**How to play:**
1. Drag sand over the bottle and let go (sprite: `drink_bottle`)
2. Pour the colours in label order (sprite: `sign_plate`)
3. A wrong colour muddies a stripe and costs a star; a full bottle ends the level (sprite: `coin`)

## Rules and tuning (canvas 720 wide, units)
- **Layout (from H):** top HUD bar y 24 to 112. Stall sign at y 130 (512x128 drawn at 440x110, centred).
  Shelf zone y 270 to H-340. Tray zone the bottom 260 (blocks 128x128, 24 gap, centred). Empty button
  bottom-right, 96x96, 24 from edges.
- **Bottle slot:** drink_bottle drawn at 224x224. 1 bottle centred; 2 bottles at x 200 and 520; 3 bottles
  in a row at x 120, 360, 600 (drawn 176x176, tube 48 wide). Tube: 56x300 glass (game-drawn), 48x240
  with 3 bottles; slot height = tube height / N.
- **Funnel:** game-drawn cone over the neck, snap circle radius 90 around its centre. A held block over a
  snap circle glows; the nearest circle wins. Touch target of a block: 128x128.
- **Drag:** the block follows the finger with 0 lag, lifts 40 units above it so the thumb does not cover it.
- **Pour:** 700 ms scene-clock; the slot fills bottom to top (grain particles, 60 per second). Input is
  locked during the pour (further drags wait). Pour ignored if the bottle is full.
- **Empty:** 600 ms tip animation; the button greys out after use; reset on the next level.
- **Hint:** 10 s with no touch pulses (scale 1.0 to 1.12, 900 ms) the block of the next needed colour and
  the funnel of the first unfinished bottle; stops on touch. Visual only.
- **Colours** (coral #E8604C, sun #F4C542, sea #2BA8B8, leaf #6DBE6A, lilac #9B6BC4); label colours
  never repeat adjacent in levels 1 to 8, may repeat from level 9.
- **Difficulty (20 levels, stripes per bottle N, colours C, bottles B):**
  | Levels | B | N | C |
  |---|---|---|---|
  | 1-3 | 1 | 3 | 3 |
  | 4-8 | 1 | 4 | 3-4 |
  | 9-14 | 2 | 4 | 4 |
  | 15-20 | 3 | 5 | 5 |
  Level 1 to 3 label shown big; from level 9 the label chips shrink to 40 units. Labels come from a
  seeded generator (seed = level) so every level is the same each play. Typical round: 8 to 16 pours at
  about 5 s each, around 75 s (`session_seconds` 75).
- **State** (`this.state`): `level`, `bottles[{target[], filled[], muds}]`, `starsLeft`, `score`,
  `streak`, `emptyUsed`, `pouring`, `won`.

## Screens
- **Title:** stall scene, game name, Play, `?` (name `help`), best level and coins, sound / music /
  vibration toggles (one row of equal round buttons), back-to-hub button top left when `inHub()`. Back on
  title: kit asks "Leave?" (hub-rules 1). Space starts play.
- **How-to:** scene `howto`, the 3 steps above, each with its sprite, one big `play` button. Shown before
  the first round only, then via `?`.
- **Play:** HUD: Pause (top left, 88), level on the sign_plate (text drawn on top), stars left (3 icons,
  drawn, HUD), score and coins counter (top right). Back opens pause; Back again resumes.
- **Pause overlay:** Resume (main colour) and Home (secondary), identical size 360x96; toggles row below.
  The `hub-pause` event pauses the round with nothing lost.
- **Level won card:** stars, score, best, the gift_box (tap to open, +50), Next (main), Replay, Home.
- **First-play hint:** level 1 only: an animated hand drags the first needed block to the funnel once.
- No game over screen: there is no lose state; Back on the won card goes Home (kit default).

## Ad table (themes: beach, summer, craft)
| Key | Asset type | Size | What it is | Sponsor use |
|---|---|---|---|---|
| `drink_bottle` | drink_bottle | 256x256 | the souvenir bottle on the shelf (upright, label out) | a brand's drink bottle |
| `gift_box` | gift_box | 256x256 | the wrapped gift on the win card and over each finished bottle | a brand's gift box |
| `coin` | coin | 256x256 | coin earned per clean stripe, flies to the HUD | a brand coin or token |
| `sign_plate` | sign_plate | 512x128 | the stall sign above the shelf | a brand sign plate |

**Readability:** the sand is never in the sprite. The game draws the glass tube, label chips, funnel and
snap ring around the bottle, so stripes read whatever the ad. The bottle sits on a game-drawn shelf plate
and funnel; if `isBrandPicture('drink_bottle')` the game hides its own rim and keeps only the funnel,
shelf and glow. Level text is drawn over `sign_plate`; coin and gift have no words inside.

## Measurement
Levelled: `levelStart(level)` when a level's first frame shows, `levelEnd(level, stars, score)` on win
(and when leaving mid-level through Home or hub exit, with stars 0). Ad events:
- `drink_bottle`: `adEvent('drink_bottle','poured')` on each pour into it; `'filled'` when it is full.
- `gift_box`: `adEvent('gift_box','collected')` when the player taps it open.
- `coin`: `adEvent('coin','collected')` when a coin reaches the HUD counter.
- `sign_plate`: none (banner).

## Out of scope (v1)
Countdown timers, lives, spending coins on bottle shapes, boosters, more than 20 levels, free-draw sand,
shake or tilt controls, online features.

## Build order
Level generator + rules (tests: labels, fill, mud, stars, empty once) -> play scene (drag, snap, pour,
sand particles) -> win card and gift -> title, howto, pause -> placeholder art (4 sprites, icon) -> sound
-> AdForge manifest, measurement and `npm run check`.
