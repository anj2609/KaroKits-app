# Drive-In Convoy: game brief

**Pitch:** the film is over: tap cars out of a packed drive-in car park, and line up same-colour cars so they
leave together as a convoy. A one-thumb night puzzle with levels: clear the lot before the exit road jams.

**Style:** /Users/do4z/adverse/clones/adforge/studio/styles/neon-drive-in-night.md (primary #C6FF3D). Night drive-in, giant glowing screen, neon, top-down colourful
cars. Different from the hub's bright-daylight and cozy games: dark navy, neon accents, a tidy puzzle with a clock.

## Core loop
1. The lot is a grid of cells (104 units square, tarmac with painted bay lines). Each car fills one cell and faces
   up, down, left or right (its arrow, drawn by the game). Colours: red, blue, yellow, green, purple (3 to 5 per level).
2. Tap a car: it drives straight along its arrow and out of the lot, if every cell ahead of it is empty. If a car is
   in the way it only bumps (180 ms shake, small honk, no penalty).
3. **Convoy:** the tapped car and every car joined to it by touching sides (orthogonal chain) with the SAME colour
   and the SAME facing leave together, nose to tail. All of them need a clear path (cars of the group do not block
   each other); if any is blocked the whole group bumps.
4. Cars that leave join the **exit road** under the lot: a queue of 6 slots. A convoy takes ONE slot, however long.
   The head slot empties one car or convoy every 2000 ms (it drives off at the right edge).
5. Win: the lot is empty. Lose: 6 slots are full when another car or convoy needs one, or the 60 s timer ends.
   Convoys are how you stay under 6 slots, so you choose an order that builds long convoys.

## Scoring (exact)
- Each car out: 10 x convoy size n (single 10, convoy of 3 = 30 each = 90, convoy of 5 = 250).
- Convoy of 2 or more: a popcorn tub drops from the roof of the convoy and is worth +20.
- Convoy of 3 or more: a coin pops up and is worth +50 (a convoy of 3+ shows the "CONVOY x n" pop-up).
- Win bonus: 5 per second left on the timer. Stars: 1 on a win, 2 if at least 15 s left, 3 if at least 30 s left.
- `session_seconds`: 60 (the level timer; a typical level takes 35 to 55 s). Best score kept per level.

**If the player does nothing:** no car ever moves on its own, so nothing leaves, no convoy forms, no score. The
queue stays empty and the 60 s timer runs out: the round ends as lost with 0 points (no level completes).

**How to play:**
1. Tap a car to send it along its arrow. (sprite: `car`)
2. Same colour, same way, touching: they leave as a convoy. (sprites: `car`, `popcorn`)
3. A full exit road ends the round. (sprite: `car`)

## Rules (tuning)
- Canvas 720 wide, H from the phone (check 720x1280 and 720x1000). Cell 104; sprite drawn at 96 x 96 inside it.
  Grid width 5 cols (levels 1 to 4), 6 cols after; rows 6 (L1), +1 every 3 levels up to 9. Lot centred; the exit road
  (6 slots of 96 x 96, 8 gap) sits under the lot, the big screen above it. Touch area is the whole cell (>= 88).
- Car move: ease-in, 900 units/s, cell by cell on the scene clock; leaves the lot, then 300 ms to slide onto the road.
  Taps are ignored while that car's group is still moving; other cars can be tapped at once.
- Queue slot fills when the car reaches the road; one slot = one car or one convoy. Head leaves every 2000 ms
  (timer restarts when it empties). Full queue + a new arrival = lose (road jam, horns, red flash).
- Level generator (solvable by construction): choose the removal order 1..n, place cars n down to 1, each on a free
  cell with a random facing whose straight path is clear of the cars already placed. Then bias colours so adjacent
  same-facing pairs exist: pick colour of a new car = a neighbour's colour with 55% chance if same facing.
- 15 levels: cars n = 8 + 2 x level (to 36), fill at most 65% of the cells; colours = 3 (L1 to 4), 4 (L5 to 9), 5 after;
  jam pressure: head drain 2000 ms (L1 to 6), 2500 ms (L7 to 11), 3000 ms (after). Timer 60 s in all.
- Level 1 has a hand-set layout of 8 cars where one convoy of 3 is possible. A solver checks each level has a win with
  at most 6 queue slots (tests); levels failing the check are regenerated from the next seed.
- Juice: tap squash, headlight trails, convoy chain lights ripple down the cars, popcorn bounce, coin spin, screen
  shake 120 ms on convoys of 4+, big screen flickers on each convoy.
- Sound (Web Audio): engine start, horn bump, convoy rising chime by n, coin ping, jam buzzer, soft synth loop.

## Screens
- **Title:** drive-in at night, title, best level and stars, big Play, `?` button (`help`), sound / music / vibration
  toggles (one row of equal round buttons), back-to-hub button top left when `inHub()` calling `exitToHub()`.
  Space starts play. On the hub home Back asks "Leave Drive-In Convoy?" (kit).
- **How-to (before the first round):** the 3 steps above, one line each (under 40 characters) with the sprite
  pictures named, one big `play` button. `?` reopens it.
- **Level select:** grid of 15, stars, locks (a level opens after clearing the one before).
- **Play HUD:** top: level, score, timer bar (60 s), pause button (88 x 88, top right). Above the lot: the big screen
  showing `poster`. Below the lot: exit road with 6 slots (slot count shown by lights, turns red at 5). Back opens pause.
- **Pause overlay:** Resume (main colour) and Home (secondary), same size; Back resumes.
- **Win / lose card:** score, best, stars, Next / Retry and Home (lose shows "Road jam!" or "Time's up!").
- **First-play hint (level 1):** a pulsing finger over the car that starts the 3-convoy, one line "Tap a car", gone
  after the first tap.

## Ad table
| Key | Asset type, size | What it is | Sponsor use |
|---|---|---|---|
| `car` | car, 256x256 | the cars you tap out, drawn side view facing right and rotated by the game | brand car |
| `popcorn` | popcorn, 256x256 | tub dropped by each convoy of 2+ and collected | branded popcorn bucket |
| `coin` | coin, 256x256, round | reward popped by each convoy of 3+ | brand token |
| `poster` | poster, 768x512 | the image on the big drive-in screen (title, play, win card) | brand film poster or ad |

Themes: cinema, retro, night.

**Readability:** car colour and facing are never read from the sprite. Each car sits on a coloured neon bay plate
(rounded square, larger than the car, in the car's colour) with a chevron arrow on the front edge and a glow in
the colour; convoy chains show a light bar between neighbours. If `isBrandPicture('car')` the game keeps the plate,
arrow and colour glow but hides any rim drawn on the car itself. The coin and popcorn sit in a glow ring; the poster
sits in the screen frame with the game's own bezel and the level number drawn on top.

## Measurement
Levelled: `levelStart(level)` when a round begins, `levelEnd(level, won, score)` on win, jam or time-out.
`adEvent('car','served')` for each car that leaves the lot (a convoy fires one per car);
`adEvent('popcorn','collected')` and `adEvent('coin','collected')` when the player's drop lands in the HUD
(they fly there on their own after 600 ms; collection only follows a convoy the player made);
`adEvent('poster','served')` once per level when the screen shows it (none for background).

## Out of scope (v1)
Lives, currency, boosters, trucks or 2-cell cars, one-way lanes, endless mode, daily levels, leaderboards.

## Build order
Rules + generator + solver (unit tests) -> lot grid, tap, bump -> convoy grouping + exit road queue + win/lose ->
HUD, timer, scoring, drops -> screens (title, how-to, select, pause, result) -> placeholder art + icon -> sound
-> AdForge manifest, measurement, `npm run check`, shots.
