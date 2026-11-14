# Story 001: Toss and slice

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11, verified by orchestrator: build, unit 28/28, e2e 4/4 reported, evidence story-001-play.png)
> **Layer**: Core
> **Type**: Logic
> **Estimate**: L
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-11

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 1`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH (Phaser 4: new renderer, `docs/engine-reference/web/VERSION.md`)
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

*From `design/game-brief.md` (Goal & fail state, Rules and numbers, Features 1):*

- [ ] `src/main.ts` GameDef: id `slice`, title "Lantern Slash", theme from art bible §4, `play` scene; `index.html` title set; the kit demo is removed.
- [ ] Lanterns (4 types, random) spawn at y = H + slot/2 and follow the toss physics in Rules and numbers (gravity, launch speed, drift re-rolled so landing x stays in 0.12W..0.88W); volley gap and size from config (ramp may be fixed at r = 0 here).
- [ ] A cut happens only when a pointer segment between consecutive samples passes within `hit_radius_frac` × slot of the centre AND the sample speed ≥ `min_cut_speed`; a resting/slow finger never cuts. Single pointer only. Hit test from slot size, never alpha.
- [ ] A cut lantern is replaced by its `_left` and `_right` sprites at the same position, `setDisplaySize(slot, slot)`, flying apart (−x / +x, opposite spin, inherited velocity, fade); +1 score.
- [ ] A lantern past its apex, uncut, with y > H + slot/2 costs 1 life; 3 lives; 0 lives → after `lives_end_delay_s` `kit.gameOver(this, score)`.
- [ ] All values read from `data/config.json` (snake_case, `{value,min,max,step}`) through a typed accessor; geometry/cut/miss rules are plain functions in `src/game/rules.ts` with Vitest tests; randomness through a seeded rng.
- [ ] Objects and halves are pooled (`lantern_pool`, `half_pool`); no allocation in `update()`.
- [ ] `window.game.state` exposes at least `score`, `lives`, `objects` (live count), `over`; the kit's `boot.spec.ts` still passes.
- [ ] Placeholder art for the 4 lanterns + 8 halves at 256×256 (ASSET-001..005), named by key, so slicing is testable.

---

## Implementation Notes

- Kit: `kit.pauseButton(this)`, Phaser pointer events (down/move/up) for the stroke; `kit.gameOver`; read `KIT.md`.
- Cut test = segment–circle distance; spawn/flight = pure functions of (v0, g, t).

## Out of Scope

- Story 002 firecracker; 003 combo/koi; 004 ramp; 005 juice/sound; 006 tutorial/HUD polish; 007 final art.

## Files

- `src/main.ts`, `index.html`, `src/game/play.ts`, `src/game/rules.ts`, `src/game/config.ts`, `data/config.json`
- `tests/unit/rules.test.ts`, `tests/integration/slice.spec.ts`
- Evidence: `production/qa/evidence/slice/story-001-play.png`
- Evidence: `production/qa/evidence/slice/story-001-play.png`; decision log: `launch_speed_min_h` 0.89 -> 1.01

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: Logic
**Required evidence**: `tests/unit/rules.test.ts` (cut test, speed threshold, miss rule, physics apex range) passing; `tests/integration/slice.spec.ts` scripted swipe through a lantern (`?manual=1`, `swipe`, `step`) asserting `state.score` rises and a missed lantern lowers `state.lives`. House rules §5.7 require these despite `qa.level: minimal`.

**Status**: [ ] Not yet created

## Dependencies

- Depends on: None
- Unlocks: `production/epics/lantern-slash/story-002-firecracker-hazard.md`
