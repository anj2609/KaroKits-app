# Story 005 — Juice and sound: evidence and sign-off notes

Story: `production/epics/lantern-slash/story-005-juice-and-sound.md` (Visual/Feel). Captured 2026-11-11 by
`tests/integration/juice.spec.ts` (`?manual=1`, canvas copied in the same task as `step()`).
Gates: `npx tsc --noEmit` clean; `npm run test:unit` 58/58; `npm run test:e2e` 10/10 (kit + stories 001–005).

## Screenshots (`production/qa/evidence/slice/`)

| File | Shows |
|---|---|
| `story-005-trail-cut.png` | Diagonal stroke 1 frame after a cut: additive ribbon cream tip → gold → ember tail, 18→2 px, soft glow; both halves splitting from angle 0; red/cream spark burst; "+1" starting its flight to the score. |
| `story-005-combo.png` | One swipe through 5 lanterns, 8 frames on: gold "COMBO x5!" (ink outline) held at full alpha, gold spark sprays either side, gold "+12" bonus flying up, "+1"s flying in, score popped to 10, a still red circle ring on the uncut lantern. |
| `story-005-blast.png` | Firecracker cut, 9 frames on: red-black starburst with white core plus red/charcoal/white sparks; white flash still fading; the remaining lanterns and koi frozen, dimmed to 50 % and grey-tinted; koi 12-ray sunburst ring visible. |

## Per acceptance criterion

1. **Blade trail** (ASSET-011): `Fx` in `src/game/fx.ts`. 10-sample ring buffer (typed arrays), 9 core + 9 glow images made once, ADD blend; `update()` only sets position/rotation/size/tint/alpha. Width ×1.5 while the stroke's n ≥ combo_min. Seen in trail-cut and combo shots.
2. **Each cut**: pooled cream slash (grows 40 ms, fades by `slash_ms` 150), kit `burst` in the ring colour, kit `floatText` "+1" whose rise ends at the counter plus an x tween to centre, kit `countTo` pop (running pop settled first so the counter never keeps a stale scale).
3. **Combo**: gold callout fades in from a scale pop (Back.easeOut), gold spark spray, `ls_combo`; holds 450 ms after the stroke ends then fades; "+B" flies to the score. Combo shot.
4. **Miss**: `shake(0.008,160)`, lost life icon flares, eases to 25 % grey and puffs smoke (no screenshot; covered by the e2e miss run, no errors). **Firecracker**: starburst + `flash` (0.7, 240 ms) + `shake(0.03,420)`, objects tween to 50 % with a grey tint. Blast shot.
5. **Identity rings** (ASSET-010): six 256 px canvas textures baked at scene start (`ring_red` circle, `ring_teal` ribbed capsule, `ring_gold` rounded diamond, `ring_violet` scalloped 5-lobe, `ring_koi` 12-ray sunburst, `ring_hazard` 8 spikes), drawn at slot size behind each object; hazard pulses 1.0→1.08 at `hazard_pulse_hz`, koi spins at `koi_ring_spin_dps`, both from age (no accumulation).
6. **Sounds**: `src/game/sounds.ts` pastes the six `ls_*` presets from `design/audio/sfx-spec.md`; rate limits (slice 40 ms, miss 150 ms, combo +30 ms, fuse ticker 90 ms on the scene clock) and buzz values in `data/config.json`. Kit `fail` (sawtooth) is no longer played (spec's "never harsh"); game over by lives plays only `ls_miss`. Audio not verifiable headlessly: needs a listening pass on device.
7. **No one-frame pops**: callout, koi/firecracker removal (swell + fade), slash, life icon, dimming all tween with ease-out. Lantern wholes are replaced in the same frame by halves at the same spot (story 001 behaviour).
8. **≤ 120 particles**: `Fx.burst` clamps every burst to `particles_max` (120) by its own book-keeping; the e2e spam run (6 rounds of 4 lanterns + koi) asserts both the engine's live count (`getAliveParticleCount` over the scene's emitters) and the book-keeping stay ≤ 120. 60 fps not measured on a device here.

## Open for lead sign-off
- Desaturation on blast is a grey multiply tint, not a true desaturate (no filter used).
- Blast frame is partly washed by the flash at frame 9; starburst reads but is busy against the fading cracker sprite.
- Device check: frame time on a mid-range Android, haptics and the sound mix.
