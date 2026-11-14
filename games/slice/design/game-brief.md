# Game Brief: Lantern Slash

## In your words
an original swipe-to-slice arcade game for phones, portrait. Objects are tossed up from the bottom of the screen in arcs; the player swipes to slice them, with a glowing blade trail that follows the finger. A sliced object splits into two halves that fly apart with juice and particles. Slicing several in one swipe gives a combo bonus. A bomb-type object must not be sliced (slicing it ends the run). Letting a sliceable object fall uncut costs a life; 3 lives. The pace rises over time; endless, best score saved. Give it its own theme and name (not a copy of any existing game's look). Ad-able sprites (house sizes from §3): every sliceable object (256x256, PNG, transparent) and its two sliced halves (each 256x256), a special bonus item (256x256), the full background (1080x1920), and the "New best!" banner (1024x256, bestBanner). A brand on an object must still read as "sliceable" versus "bomb", so keep that difference in something AdForge doesn't swap (an outline, glow or shape behind it). Game id: slice.

Picked (autonomous): concept 1, "Lantern Slash" (night lantern festival).

**Pitch:** Slash glowing paper lanterns out of the night sky above a river festival, chain them into combos, and never touch the fizzing firecrackers. *(guessed)*

**Genre:** endless swipe-to-slice arcade

**Controls:** swipe anywhere (touch drag) to cut; the ember blade trail follows the finger. Mouse drag on desktop as a dev shortcut.

**Question:** does one swipe through three lanterns feel good enough to chase for a few minutes, and does the firecracker read instantly even when every lantern carries a brand? *(guessed)*

**Hooks:** multi-slice combos in one stroke; lanterns split in two and drift down glowing; the firecracker fuse hisses so danger is heard as well as seen. *(guessed)*

**Intent:**

## Look and references
- Look: warm 2D flat-painted night festival: deep indigo-to-plum sky, a dark river with reflected lights at the bottom, paper lanterns in red, teal, gold and violet with a soft inner glow and a 6 px dark ink outline; the blade is an ember-orange to gold glowing ribbon; firecracker bundles are charcoal with red paper wraps and a sparking fuse. Every object drawn, no emoji or plain circles. *(guessed)*
- Identity layers (never swapped by AdForge): every sliceable sits on its type's coloured glow disc and rim ring; the hazard sits on a red spiked danger ring that pulses with its fuse; the bonus sits on a rotating white-gold sunburst. *(guessed)*
- References: none named; deliberately not fruit and not ninjas. *(guessed)*
- View: 2D · Camera: fixed portrait, whole play field on screen.

## First minute
The title shows the festival river; tap Play. The first lantern floats up alone with a ghost finger drawing a swipe across it (first play only); one swipe splits it with sparks and +1 flies to the score. Two, then three lanterns rise together, close enough that one stroke cuts them all: "COMBO x3!" pops. At about 30 s the first firecracker rises among lanterns, ring pulsing red, fuse hissing.

## Challenge
From 30 s firecrackers mix in; from about 60 s volleys of 4–6 arrive faster and higher, with firecrackers between lanterns so a greedy combo stroke risks the run. A missed lantern costs one of 3 lives (paper lantern icons); a cut firecracker ends the run at once. Pace keeps rising (shorter gaps, bigger volleys, more firecrackers) to a cap.

## Core loop
- Lanterns are tossed up in arcs, in volleys.
- Swipe through them: each cut scores, several in one stroke score a combo bonus.
- Avoid firecrackers; catch the rare golden koi lantern for a big bonus.
- Pace rises; chase the best score.

## Goal & fail state
- Goal: highest score in one run (best saved).
- Fail: run ends when 3 lanterns have fallen uncut, or at once when a firecracker is cut.

## Rules and numbers
All values *(provisional)*, in `data/config.json`; lengths in game units (W = 720, H = 1152..1584), `t` = seconds since the round started.
- **Slots** (also hit-area size; halves use the whole's slot): lantern `lantern_slot` 150, koi `koi_slot` 170, firecracker `firecracker_slot` 150.
- **Single pointer only** (first pointer id; extra touches ignored). A stroke that starts on the pause button's rect does not cut.
- **Cut:** between two consecutive pointer samples, a lantern or koi is cut when the segment passes within `hit_radius_frac` 0.45 x slot of its centre AND the sample speed (distance / dt) is at least `min_cut_speed` 900 px/s. The firecracker uses `firecracker_hit_radius_frac` 0.40. A resting or slow finger never cuts. Hit areas come from slot size, never from alpha.
- **Stroke:** pointer down to pointer up; it also ends when the pointer stays under `min_cut_speed` for `stroke_idle_ms` 120 ms.
- **Score:** +1 per lantern cut (`score_lantern`), +10 per koi (`score_koi`); each cut pays at once and counts toward the stroke's cut count `n`.
- **Combo:** `n >= combo_min` 3 in one stroke. Bonus = `combo_bonus_step` 2 x (n - 2) x (n - 1) / 2, paid when the stroke ends (n=3: 2, 4: 6, 5: 12, 6: 20). Callout text "COMBO xN!", shown when n hits 3 and updated on each further cut.
- **Toss physics** (spawn at y = H + slot/2, x in `spawn_x_min_w` 0.15..`spawn_x_max_w` 0.85 x W): gravity `gravity_h` 1.6 x H px/s2; launch speed upward `launch_speed_min_h` 1.01 (0.89 before spawn offset) .. `launch_speed_max_h` 1.50 x H px/s, so the apex lands 0.75H..0.30H from the top (rise = v2 / 2g; flight 1.1-1.9 s). Horizontal speed `drift_max_w` 0.25 x W px/s at most, re-rolled until the landing x stays within 0.12W..0.88W, so objects never leave the sides.
- **Volleys:** ramp `r = min(t / ramp_seconds, 1)`, `ramp_seconds` 80. Gap between volleys = lerp(`gap_start_s` 1.6, `gap_min_s` 0.7, r). Volley size = 1 + floor(r x (`volley_max` 6 - 1)) (4 at t=60, 6 at t=80); objects in a volley leave `volley_stagger_s` 0.12 apart. Next volley is delayed while the screen holds `max_objects` 10 live whole objects.
- **Firecracker chance** per object: 0 before `firecracker_start_s` 30, then lerp(`firecracker_p_start` 0.06, `firecracker_p_cap` 0.22, min((t - 30) / (ramp_seconds - 30), 1)). A volley's first object is always a lantern; at most `firecracker_per_volley_max` 2 per volley.
- **Koi:** `koi_chance` 0.03 per non-firecracker object, from t = `koi_start_s` 20, at least `koi_min_gap_s` 15 s apart. A koi replaces a lantern in the volley; same toss rules.
- **Miss:** a lantern or koi that has passed its apex (vy > 0) and is uncut with y > H + slot/2 is missed: lose 1 life (`lives` 3), miss sound and shake. Lantern misses only: koi, firecrackers and halves never cost a life (a missed koi is just gone). 0 lives: `lives_end_delay_s` 0.4 then `kit.gameOver`.
- **Firecracker cut:** the run ends at once. Spawning and input stop; explosion burst + white flash at its spot, heavy shake, remaining objects freeze and dim, `fail` sound; after `firecracker_end_delay_s` 0.8 call `kit.gameOver`. Lanterns cut earlier in that stroke keep their +1 (and koi +10), but no combo bonus is paid for the stroke.
- **Pools:** `lantern_pool` 12 whole objects, `half_pool` 24 halves (reused, no allocation in update).

## Features
- [ ] Toss and slice: lanterns arc up in volleys; a swipe segment that crosses a lantern cuts it into two halves that fly apart; uncut lanterns that fall off-screen cost a life; 3 lives; game over through the kit.
- [ ] Firecracker hazard: cutting it ends the run (explosion, shake); it never costs a life when it falls.
- [ ] Combo and score: +1 per lantern; 3+ cuts in one stroke give a combo bonus (paid at stroke end, none if the stroke hits a firecracker) with a callout; golden koi bonus lantern worth +10.
- [ ] Rising pace: volley size (1 to 6), toss gap (1.6 s to 0.7 s) and firecracker chance (0 until 30 s, then 0.06 to 0.22) ramp with time over 80 s, from `data/config.json`.
- [ ] Juice and sound: glowing blade trail, sparks, score fly-ups, shake, distinct sounds for slice, combo, miss, firecracker, bonus.
- [ ] First-play tutorial, HUD (score, lives), pause (kit).
- [ ] Art pass: festival background, 4 lantern types + halves, koi bonus, firecracker, "New best!" banner, all ad-able sprites at house sizes.

## Ad-able sprites
From `ad-integration-specialist`; house sizes from `.claude/docs/adforge-hub.md` §3. 15 keys, each loaded with `this.load.image(key, url)`.

| key | what it is | group | size |
|---|---|---|---|
| `lantern_red`, `lantern_red_left`, `lantern_red_right` | round red lantern, its left and right halves | Lanterns / Lantern halves | 256x256 each |
| `lantern_teal`, `_left`, `_right` | tall teal lantern + halves | same | 256x256 each |
| `lantern_gold`, `_left`, `_right` | diamond gold lantern + halves | same | 256x256 each |
| `lantern_violet`, `_left`, `_right` | star violet lantern + halves | same | 256x256 each |
| `bonus_koi` | golden koi lantern (rare bonus), whole only | Bonus | 256x256 |
| `bg_festival` | river festival night backdrop | Background | 1080x1920 |
| `best_banner` | "New best!" banner (kit `bestBanner`) | Banners | 1024x256 |

- PNG, transparent (except the background). Keys built from the type name: `lantern_<type>`, `lantern_<type>_left|_right`.
- Halves: each file is the whole lantern cut at the vertical centreline, left half in the left 128 px, other side transparent. The game draws both at the whole lantern's position with `setDisplaySize(slot, slot)`, origin 0.5, then flies them apart (left −x, right +x, opposite spin, inherited velocity, fade out). Never mask or clip an ad in code.
- The cut reads from a non-ad layer: a bright slash line and spark burst at the split point.
- Not ad-able: the firecracker hazard (its look is the rule), the type rings, halos, blade trail, HUD.
- Readability (non-ad layers, drawn behind each sprite at slot size): each lantern type has its own coloured glow disc and rim ring (red, teal, gold, violet); the firecracker has a hard-edged red-black spiked outline and pulsing fuse spark, a silhouette no sliceable uses; the koi has a larger rotating white-gold sunburst halo and a rarity sound cue.
- The background is dimmed by a non-ad dark overlay (about 35 %) so a busy ad cannot hide lanterns; keep 0.30H–0.45H and 0.88H–H calm for the kit title.

## Keep
-

## Avoid
- A copy of any existing game's look (no fruit, no ninjas, no wooden dojo). *(you said: own theme, not a copy)*

## Out of scope
- Level select, power-up shop, multiple blades, modes beyond endless.
- Online leaderboards.

## Build order
1. Toss and slice with lives and game over (the core feel; placeholder art at house sizes from day one).
2. Firecracker hazard.
3. Combo, score and koi bonus.
4. Rising pace from config.
5. Juice and sound.
6. Tutorial, HUD, pause.
7. Art pass.

---
**Kill condition:** if a three-lantern stroke still doesn't feel satisfying after two tuning rounds of trail and split. *(guessed)*

**Who it's for / what they feel:** casual phone players on a short break; quick, sparkly satisfaction with a little danger. *(guessed)*

**Games you love / don't:**
