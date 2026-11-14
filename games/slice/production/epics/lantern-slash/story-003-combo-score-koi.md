# Story 003: Combo, score and koi bonus

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11, verified: tsc, unit 58/58, e2e 8/8 reported)
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-11

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 3`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

- [ ] A stroke = pointer down → up, or ends after `stroke_idle_ms` below `min_cut_speed`; `n` counts cuts in the stroke.
- [ ] Combo bonus = `combo_bonus_step` × (n−2)(n−1)/2 for n ≥ `combo_min` (n=3→2, 4→6, 5→12, 6→20), paid at stroke end; no bonus if the stroke cut a firecracker.
- [ ] Callout "COMBO xN!" appears when n reaches 3 and updates on each further cut (plain text here; juice in 005).
- [ ] Koi (`bonus_koi`, slot `koi_slot`) spawns per `koi_chance` from `koi_start_s`, ≥ `koi_min_gap_s` apart, replacing a lantern; cut = +`score_koi`, counts toward n; it has no halves (burst instead); a missed koi costs no life.
- [ ] `state` exposes `combo` (current n), `lastBonus`, `strokes`.
- [ ] Unit tests: bonus formula table, stroke end by idle, koi gap rule; e2e: one scripted swipe through 3 lanterns adds 3 + 2.

## Implementation Notes

- `comboBonus(n, cfg)` and stroke state machine as pure code in `rules.ts`.

## Out of Scope

- Combo visuals/sound (005).

## Files

- `src/game/play.ts`, `src/game/rules.ts`, `src/game/config.ts`, `data/config.json`, `tests/unit/rules.test.ts`, `tests/integration/slice.spec.ts`, `production/qa/evidence/slice/story-003-combo.png`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: Logic
**Required evidence**: unit + e2e tests above passing.
**Status**: [ ] Not yet created

## Dependencies

- Depends on: `production/epics/lantern-slash/story-002-firecracker-hazard.md`
- Unlocks: `production/epics/lantern-slash/story-004-rising-pace.md`
