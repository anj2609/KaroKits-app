# Pipe Pour: game brief

**Pitch:** slide the café's wooden pipe tiles so the drink can flow from the tap to the cup. Calm,
level-based sliding puzzle; every solved level ends with a satisfying pour.

**Style:** `D:/game-studio/styles/cozy-cafe-flat.md` (cream, walnut, terracotta tiles, sage
buttons, springy-soft motion, wooden clicks and a pour). Distinct from the hub's other games:
Stack Tower (bright endless timing) and Lantern Slash (night action), so this is a warm, quiet,
no-timer thinking game with levels and stars.

## Core loop
1. The board is a walnut tray of square cells. Most cells hold a terracotta tile with a pipe groove
   (straight or corner) or no groove; one or two cells are empty.
2. Tap (or swipe) a tile next to an empty cell: it slides into it (one move).
3. The tap (fixed, top or side edge) and the cup (fixed, opposite side) never move. Some levels add
   fixed sage pipe tiles and stone blockers that never move.
4. When a continuous groove links the tap to the cup, the level is solved: water flows tile by tile,
   the cup fills, the win card shows 1 to 3 stars (3 = the solver's fewest moves; 2 = within 50%
   more plus 1; else 1).

## Fail state
None: a calm puzzle. Restart and an occasional hint (shows the next best slide) instead.

## Screens (all designed in the style card, none shared with other games)
Title (café scene, "Play", sound toggle) → Level select (grid of 20, stars, locks, next level breathes)
→ Play (top bar: level, moves, target; board; bottom bar: home, levels, restart, hint) → Win card
(ribbon "Delicious!", stars, moves, Next / Replay) ; Pause on hub background.

## Levels
20 hand-checked levels generated from solved boards scrambled backwards, so every level is solvable;
a breadth-first solver gives the fewest moves (the 3-star target). 4×4 for levels 1 to 8, 5×5 after,
fixed tiles and blockers from level 9, two empty cells from level 15.

## Ad-able sprites (house sizes)
| Key | Size | What it is | Sponsor use |
|---|---|---|---|
| `cup` | 256×256 | the cup at the end of the pipe (shown on the board and big on the win card) | the sponsor's bottle, can or cup |
| `tap` | 256×256 | the tap/dispenser the water comes from | a branded dispenser |
| `poster` | 768×512 | a poster on the café wall (title screen, win card backdrop) | brand poster |
| `win_banner` | 1024×256 | the ribbon across the win card | sponsored win ribbon |
| `cafe_bg` | 1080×1920 | the café backdrop behind every screen | branded café interior |

Readability: the cup and tap sit on fixed sage plates drawn by the game (larger than the sprite),
so they always read as start and end whatever the ad is.

## Out of scope (v1)
Timers, lives, currencies, boosters, more than 20 levels, music beyond a quiet loop.

## Build order
Rules + solver + level generator (tests) → board rendering + sliding → win check + water flow →
screens (title, select, win) → art placeholders → sound → AdForge + checks.
