# Story 004: Rising pace

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11, verified: tsc, unit 58/58, e2e 8/8 reported)
> **Layer**: Feature
> **Type**: Logic
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-11

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 4`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

- [ ] r = min(t / `ramp_seconds`, 1); gap = lerp(`gap_start_s`, `gap_min_s`, r); volley size = 1 + floor(r × (`volley_max` − 1)); objects `volley_stagger_s` apart.
- [ ] Firecracker chance = 0 before 30 s, then lerp(`firecracker_p_start`, `firecracker_p_cap`, min((t−30)/(ramp_seconds−30), 1)).
- [ ] Next volley waits while live whole objects ≥ `max_objects`.
- [ ] t counts only unpaused play time (kit pause / hub pause stop it).
- [ ] Every value from `data/config.json`; unit tests at t = 0, 30, 60, 80, 200 (size 1, ·, 4, 6, 6; gap 1.6 → 0.7; chance 0 → cap).

## Implementation Notes

- Pure `paceAt(t, cfg)` returning `{ gap, size, crackerP }`.

## Out of Scope

- Balance retuning after play (later).

## Files

- `src/game/rules.ts`, `src/game/play.ts`, `src/game/config.ts`, `data/config.json`, `tests/unit/rules.test.ts`, `tests/integration/slice.spec.ts`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: Logic
**Required evidence**: unit tests above passing.
**Status**: [ ] Not yet created

## Dependencies

- Depends on: `production/epics/lantern-slash/story-003-combo-score-koi.md`
- Unlocks: `production/epics/lantern-slash/story-005-juice-and-sound.md`
