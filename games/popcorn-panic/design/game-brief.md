# Popcorn Panic: game brief

**Pitch:** tap groups of same-colour candy-coated kernels in a hot pan and pop them into the bucket before the
kernels you leave alone overheat and pop by themselves. Endless 60-second rounds, one thumb, chains that save or wreck you.

**Style:** D:/hub-studio/styles/marquee-velvet-gloss.md. Warm cinema snack bar (lobby red and gold, glossy kernels, fluffy
bursts). Differs from the hub's other games by being a fast heat-pressure blast game, not timing/stacking or a calm puzzle.

## Core loop
1. The pan is a 7 x 7 grid of kernels in 4 colours (red, gold, blue, green; only red, blue, green for the first 20 s).
2. Tap a kernel that has at least 1 same-colour orthogonal neighbour: its whole connected group pops into the bucket.
   A lone kernel (group of 1) cannot be tapped (it shakes, no penalty).
3. Kernels above fall (900 units/s), new ones drop in from the top, so the pan is always full. If no group of 2+
   exists after a refill, one random kernel is recoloured to match a neighbour.
4. Every kernel heats up. At heat 1 its whole group pops by itself (auto-pop) and its blast adds heat to neighbours,
   which can auto-pop in turn: a chain. Chains empty the pan for you, or ruin the big group you were building.
5. Pops fill the bucket; when it is full it pays out. Collectibles fly to the bucket (coin, star, ticket, can).

**Win / lose:** no fail state. The round ends when the 60 s timer (scene clock) reaches 0: game over card with score
and best. Bucket payouts add time, capped at 90 s total.

## Rules (units on a 720-wide canvas, scene clock)
- **Grid:** 7 columns x 7 rows, cell 92 (grid 644 x 644, centred horizontally); kernel sprite displayed 80 x 80, hit
  area is the whole 92 cell. Pan frame (the game's own art) 16 units wider on every side.
- **Colours:** first 20 s three colours (red, blue, green); from 20 s gold joins. New kernel colour is uniform random.
- **Heat:** per kernel, 0 to 1, starts 0 when it spawns. Rises `1 / T(t)` per second, `T(t) = max(4.5, 9 - 0.075*t)` s
  (t = round seconds: 9 s at start, 4.5 s from 60 s... reached at t = 60, so it ends hot). Heat stays when kernels fall.
- **Auto-pop:** at heat >= 1 the kernel's whole group pops after a 120 ms wobble. Lone kernels pop too (0 points).
  Blast: each orthogonal neighbour NOT in the popped group gets +0.35 heat; any that reach 1 auto-pop 250 ms later,
  chain step +1. A chain is auto-pops linked by blasts, each within 250 ms of the last.
- **Tap pop:** group of n pops, kernels vanish in a staggered burst (30 ms apart, max 300 ms).
- **Bucket:** each popped kernel (tap or auto) adds 1 piece; capacity 40. When full: +200 points, +3 s on the timer,
  bucket resets (overflow carries), `adEvent('popcorn','filled')`, short shake.
- **Collectibles** spawn at the pop point and fly to the bucket in 500 ms (ease-in), then count and pay:
  - `coin`: tap pop of n >= 5 gives 1 coin, n >= 9 gives 2. +25 each.
  - `star`: each chain that reaches step 2 or more gives 1 star at its end. +50.
  - `ticket`: one at the start of each wave (t = 15, 30, 45 s; a "Wave 2/3/4" banner text by the game), drops
    from the top to the bucket. +100.
  - `drink_can`: combo bonus when a chain reaches step 4 or more (or a tap pop of n >= 12). +150 and heat rises at half speed for 5 s.
- **Scoring:** tap pop `5 * n * n` (2 = 20, 5 = 125, 10 = 500). Auto-pop of n kernels `2 * n`. Chain step k >= 2:
  `+20 * k`. Collectible and bucket points as above. Combo text pops up at the group centre.
- **Heat display (drawn by the game, around the kernel, never in it):** a glow ring behind the kernel, size 88 to 104,
  colour from cream (heat 0) to orange (0.5) to red (0.8); pulses at 1 + 4*heat Hz; a 6-unit heat bar under the kernel
  from 0.5 up; shakes +-2 units above 0.8. Tap press lifts and outlines the whole group (white outline, scale 1.06).
- **Difficulty:** only the heat formula and gold at 20 s (that is the curve); no other ramps.

## Screens
- **Title:** pan and bucket scene, "Popcorn Panic" logo text, Play, best score, sound / music / vibration toggles,
  back-to-hub button top left (88 x 88, only when `inHub()`, `exitToHub()`). Back on title: kit leaves to hub.
- **Play (HUD):** top row at y 24 to 112: score (left, 24 from edge), timer centre (big number plus a bar that turns red
  under 10 s), pause button right (88 x 88, 24 from edge). Wave banner text at y 150. Pan below, vertically centred
  in the space between HUD and bucket. Bucket sprite (140 x 140) bottom centre with a fill meter (pieces/40) drawn
  beside it; works at 720x1000 (HUD 112, pan 130 to 774, bucket 800 to 976) and 720x1280.
  Back opens pause (returns true).
- **Pause overlay** (also on `'hub-pause'`): dims the pan, Resume and Home buttons (88 high), nothing lost; clock stops.
  Back while paused resumes (returns true).
- **Game over:** "Show time!" ribbon text drawn on the card, score, best (new best flash), bucket count, Retry and Home.
  No handler for Back: kit returns to the title. Calls `runEnd` once.
- **First-play hint:** on the first round only a hand pointer taps a pre-arranged group of 4 and a small flame icon
  shows on one hot kernel; hint ends on the first tap or after 4 s. Flag saved with the kit's `Store`.

## Ad-able sprites (all 256 x 256, transparent, drawn as their real outline)
| Key | Asset type | Variant | What it is | Sponsor use |
|---|---|---|---|---|
| `kernel_red` | candy | red | glossy red candy-coated kernel (play piece) | brand's red candy |
| `kernel_gold` | candy | gold | gold candy-coated kernel | brand's gold candy |
| `kernel_blue` | candy | blue | blue candy-coated kernel | brand's blue candy |
| `kernel_green` | candy | green | green candy-coated kernel | brand's green candy |
| `popcorn` | popcorn | none | the bucket you fill (bottom centre, also on title) | brand's popcorn bucket |
| `drink_can` | drink_can | none | combo can that flies to the bucket | brand's soda can |
| `ticket` | ticket | none | ticket stub per wave | brand's cinema or event ticket |
| `coin` | coin | none | coin from big groups | brand's coin |
| `star` | star | none | star from chains | brand's star |

Collectibles are drawn 96 x 96 while flying; kernel 80 x 80; bucket 140 x 140. No sprite carries words.
**Themes:** `["cinema", "snacks"]`.
**Readability:** colour meaning sits on a plate the game draws behind each kernel (a 88 coloured disc with a distinct
shape mark: circle red, diamond gold, square blue, triangle green, for colour-blind players). When
`isBrandPicture(key)` is true the plate and mark are hidden (the brand's picture per variant carries the colour); the
heat glow, heat bar, group outline and shake stay. Bucket sits on a game-drawn stand and meter. The backdrop is the game's own, not an ad slot.

## Measurement
Endless: kit `runEnd` at the end of each 60 s round (score, pieces popped). `adEvent` kinds:
`kernel_*` `'popped'` (once per kernel the player taps off, not auto-pops); `popcorn` `'filled'` (bucket full);
`coin`, `star`, `ticket`, `drink_can` `'collected'` (when it lands in the bucket). No banners, no events for others.

## Out of scope (v1)
Levels, lives, currencies, power-up shop, daily rewards, more than 4 colours, grid sizes other than 7 x 7,
leaderboards, music beyond a short loop.

## Build order
Grid, groups, gravity and refill (unit tests) → heat, auto-pop, chain (tests: formula, no dead board) → scoring,
bucket and collectibles → play HUD + juice → title, pause, game over, hint → placeholder art with `make-art.py`
(9 sprites at 256 x 256) → sound → `adforge/adforge-game.json`, `adEvent`/`runEnd`, `npm run check`, `npm run shots`.
