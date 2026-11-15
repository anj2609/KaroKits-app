# Rare Answer Dive: game brief

**Pitch:** a "Name a ..." prompt appears and answer bubbles rise through the dark water. Tap the right ones:
common answers sink your submarine a little, rare answers sink it a lot. Wrong bubbles cost a life.

**Style:** D:/AdForge/studio/styles/abyss-porthole-glow.md

## Core loop
1. A prompt card shows at the top ("Name a sea creature"). 5 prompts per round, 12.0 s each.
2. For 12 s a bubble (balloon sprite, answer word drawn on top by the game) spawns below the screen every 1.0 s and rises. 12 bubbles per prompt: 6 valid answers (3 common, 2 uncommon, 1 rare) and 6 decoys (plausible wrong words).
3. Tap a valid bubble: it pops, the sub sinks by that answer's depth (common 20 m, uncommon 50 m, rare 120 m), the pilot cheers, the lamp flares. Each answer can only be tapped once (it is gone).
4. Tap a decoy: red pop, shake, lose 1 of 3 hearts, no depth lost. Tapping empty water does nothing.
5. Bubbles reaching the top edge escape for nothing. At 12.0 s the prompt ends (bubbles fade, 1.5 s "dive" pause with the next prompt sliding in).
6. Every 250 m of depth reached (250, 500, ...) a gem drifts across the screen for 4.0 s: tap it for +100 m.

**Win / lose:** endless-style score. The round ends after prompt 5, or on the 3rd wrong tap, whichever is first. Score = depth in metres (best saved). There is no win state, only a depth record ("New best!" drawn by the game).

**Scoring:** common 20, uncommon 50, rare 120 m. Streak bonus: consecutive valid taps (reset by a wrong tap) multiply by 1 + 0.1 x min(streak - 1, 5), rounded to whole metres (streak 6+ = x1.5). Gem +100 m (no streak). Surviving all 5 prompts with 3 hearts left: +50 m "clean dive". Realistic score 300 to 900 m; perfect about 1500 m.
`session_seconds`: 75 (5 x (12 + 1.5) = 67.5 s plus 1.5 s intro, rounded up).

**If the player does nothing:** every bubble rises and escapes, each prompt times out after 12 s with nothing earned and hearts untouched, and after prompt 5 (about 69 s) the round ends with depth 0 m, never a best. Depth only ever changes on a tap; gems appear only from depth the player earned; no bubble pops on its own.

**How to play:**
1. Tap bubbles with right answers (sprite: balloon)
2. Rare answers dive deepest (sprite: gem)
3. 3 wrong taps end the dive (sprite: mascot)

## Rules (numbers; 720-wide canvas, H from device)
- Question bank offline in `src/questions.ts`: 40 prompts ("Name a sea creature / a fruit / a country in Africa / a musical instrument / a planet-moon ..."), each with 8+ commons, 5+ uncommons, 3+ rares and 10+ decoys (plausible but wrong, never ambiguous). Words max 12 chars (shrink font to fit, min 22 px). A round picks 5 prompts without repeats, shuffled; seeded from the scene clock for tests.
- Per prompt choose 3 common, 2 uncommon, 1 rare, 6 decoys at random; shuffle spawn order, rare never in the first 3 or last 1 slots. No two same-tier neighbours more than twice in a row.
- Bubble: x random in [110, W-110] but at least 160 from the previous bubble's x; spawn y = H + 90; rises at v = 170 + 25 x promptIndex px/s (prompt 1: 170, prompt 5: 270) with sine sway amplitude 30 px, period 2.4 s. Diameter 150 (common, uncommon, decoy); rare 124 and v x 1.5. Hit radius = display radius + 12. Rare gets a faint gold ring drawn by the game; tier is otherwise not shown (the player must know). Escape at y < -90.
- Prompt timer 12.0 s shown as a thin bar under the prompt card. Last 3 s the bar reddens. Transition 1.5 s.
- Sub: fixed at x = W/2, y = 0.22 H, pilot on top, lamp (lantern sprite, 96 px) on a short cable ahead, lamp radius glow drawn by the game. Depth sinking tween 600 ms ease-out (visual only; depth value updates instantly). Background darkens with depth: colour lerp from light teal to near black over 0 to 1500 m, drifting plankton and parallax rock walls.
- Gem: 96 px, enters from a side at y = 0.5 H, crosses in 4.0 s; hit radius 70. At most one gem on screen; milestones that pass while one is out queue, max 1 queued.
- Hearts: 3, HUD top left. 3rd wrong tap ends the round after a 600 ms sinking-sub animation.
- Difficulty by prompt index i (0 to 4): speed as above; decoy plausibility tier i (obvious wrong at i=0, near-miss at i=4); rare bubble chance of being a near-miss decoy twin nothing extra.
- Round end: call `runEnd(score)`; save best with `Store`.
- Public state in `this.state`: depth, hearts, promptIndex, promptTimeLeft, bubbles[], streak, over.

## Screens
- **Title:** sea backdrop, sub bobbing, best depth, Play, `?` (name `help`), sound / music / vibration toggles (one row of equal round buttons), back-to-hub button top left (inHub only). Back on title: kit's leave dialog; Space starts play via `playOrHowto`.
- **How-to** (scene `howto`, first round only, reopened by `?`): the 3 steps above with their sprites, one big `play` button "Got it".
- **Play HUD:** top: hearts (left), depth counter "123 m" (right), pause button (88 px, top right under it); prompt card centred top (y 130); timer bar under it; prompt dots "2/5" below. Nothing within 24 units of edges. Back opens pause; Back in pause resumes.
- **Pause overlay:** dimmed scene; Resume (main colour) and Home (secondary), same size 320x96; round toggles row below.
- **Game over card:** "Depth 340 m", best, "New best!" ribbon (text drawn on top), Retry and Home (equal size). A gem shown on the card if the player collected one.
- **First-play hint:** on prompt 1 a pulsing finger over the first valid bubble and the text "Tap right answers"; gone after the first tap.

## Ad table (themes: ocean, trivia)
| Key | Asset type | Size | What it is | Sponsor use |
|---|---|---|---|---|
| `balloon` | balloon | 256x256 | every answer bubble (word drawn on top, tinted per tier by the game's ring, never in the sprite) | brand's balloon in every bubble |
| `gem` | gem | 256x256 | treasure at each 250 m milestone, also on game over card | brand gem |
| `mascot` | mascot | 256x256 | the sub pilot, whole body facing right, in the hatch | brand mascot as pilot |
| `lantern` | lantern | 256x256 | the sub's lamp on its cable | brand lantern |

Readability: the answer word sits on a dark rounded plate drawn by the game over the sprite's lower half; the rare gold ring, the sway and the pop effect are drawn around, so any brand picture still reads. Where `isBrandPicture(key)` is true, hide the ring and plate frame but keep the word plate and glow.

## Measurement
Endless: `runEnd(depth)` once at round end (no `levelStart`/`levelEnd`). `adEvent('balloon','popped')` on every bubble tapped (valid or decoy); `adEvent('gem','collected')` on gem tap; `adEvent('mascot','cheered')` on each valid tap; `adEvent('lantern','lit')` when a rare answer is tapped (lamp flares).

## Out of scope (v1)
Online questions, categories select, power-ups, lives purchase, multiplayer, daily challenge, music beyond a quiet loop, localisation.

## Build order
Question bank + round generator + scoring (unit tests) -> bubble spawning / hit tests -> sub, sinking, HUD -> prompts, hearts, round end -> screens (title, how-to, pause, game over) -> placeholder art -> sound -> AdForge manifest + `npm run check`.
