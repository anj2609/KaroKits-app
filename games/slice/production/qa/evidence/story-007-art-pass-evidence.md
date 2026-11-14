# Story 007 (Art pass and AdForge sprites): evidence

Story: `production/epics/lantern-slash/story-007-art-pass.md` · Type: Visual/Feel · Checked 2026-11-11 by ad-integration-specialist.

| # | Acceptance criterion | Result | Evidence |
|---|---|---|---|
| 1 | 15 ad-able sprites at house sizes, one style, by `tools/art/make_art.py`; firecracker drawn | PASS | `adforge-check`: 13 × 256×256 (pieces), `bg_festival` 1080×1920, `best_banner` 1024×256; `hazard_firecracker.png` present; `production/qa/evidence/slice/art-contact-sheet.png` |
| 2 | Each ad-able file in `assets/sprites/` and `adforge/sprites/`; manifest lists 15 keys | PASS | 15 files byte-identical in both folders (`cmp`); `adforge/adforge-game.json` name "Lantern Slash", engine "phaser", groups Lanterns / Lantern halves / Bonus / Background / Banners |
| 3 | `assets/provenance.yaml` one entry per art file, demo sprite removed | PASS | 17 entries = 17 files in `assets/sprites/`, all `origin: code`, `placeholder: true`; no demo/target file left |
| 4 | Every key loaded via `def.sprites`, drawn with `setDisplaySize`; check reports all 15, AdForge start, no other hosts | PASS | `src/main.ts` lists all 15 in `sprites`; lanterns/koi `play.ts` show() `setDisplaySize(slot, slot)`, halves spawnHalf() `setDisplaySize(s.slot, s.slot)`, `bg_festival` backdrop `setDisplaySize(1080s, 1920s)`, `best_banner` kit Over tween to 600×150 (4:1); hits from `segmentHits(..., slot, radiusFrac)`, never alpha. `node .claude/scripts/adforge-check.mjs .`: all 15 at house sizes, `awaits AdForge.ready(): yes; calls patchPhaser(): yes`, no `network` lines |
| 5 | Readability with ads: four types and firecracker still read apart by rings | **PASS for the four types and firecracker; koi PARTIAL** (re-checked 2026-11-11 by technical-artist) | `07-adswap-readability.png` re-shot by `tests/integration/adswap.spec.ts` (now uses `state.spawnAt(kind, x, y, type)`). Identity is now two layers (`src/game/fx.ts`): a soft glow behind the sprite at `ring_glow_scale` 1.6 x slot, and a thick ink-edged coloured rim in front of it at `ring_rim_scale` 1.3 x slot (`data/config.json`). Over the full-card "BRAND" ad, red circle, teal capsule with ribs, gold diamond, violet five lobes and the firecracker spikes all read apart by the frame alone. Koi reads apart by its rotating sunburst, but its front rim (`rim_koi`: ring + 12 ray ticks) renders only its lower half when other objects are on screen. The texture bakes whole and the rim draws whole when the koi is alone, so this is a draw-order or batching fault, not yet found. Normal art: `07-final-play.png` (frames sit as a tidy outline around each lantern). Hit areas unchanged (slot); halves carry no ring. |
| 6 | Build ≤ 25 MB; textures ≤ 2048 px | PASS | `npm run build`: `dist/` 1,981,833 bytes (~1.9 MB); largest texture side 1920 (`bg_festival`) |

Also: title, play and game-over screenshots with the final art (`06-title.png`, `06-hud-play.png`, `06-over-newbest.png`, taken after the art landed) are in `production/qa/evidence/slice/`.

## Needed to close criterion 5 (code in `src/game/`, not changed here)

Owner: `technical-artist` / `gameplay-programmer`. Make the identity ring a halo **outside** the ad's slot: draw the ring larger than the ad (for example ring at about 1.35 × slot, ad at slot), or keep the ring at slot and draw the ad inside it at about 0.72 × slot (still with `setDisplaySize`, house shape 1:1). Hit radius stays from the slot. Then re-run `npx playwright test tests/integration/adswap.spec.ts` and re-check the shot.

Test-hook note: `state.spawnAt(kind, x, y)` always spawns a red lantern; the spec re-shows each one as another type through the scene's `show()`. An optional `type` argument on `spawnAt` would remove that reach into the scene.

## Sign-off

Criteria 1–4 and 6 pass. Criterion 5: the ring change has landed (see row 5). One open item before sign-off: the koi front rim draws only half when other objects are on screen.
