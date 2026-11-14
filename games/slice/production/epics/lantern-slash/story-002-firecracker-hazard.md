# Story 002: Firecracker hazard

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11, verified: tsc, unit 40/40, e2e 5/5 reported, story-002-cut.png)
> **Layer**: Core
> **Type**: Logic
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-11

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 2`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

- [ ] Firecrackers spawn with the chance from Rules and numbers (0 before `firecracker_start_s`; the ramp itself can use r from story 004 later); a volley's first object is always a lantern; at most `firecracker_per_volley_max` per volley.
- [ ] A firecracker is cut when a fast segment passes within `firecracker_hit_radius_frac` × slot; cutting it ends the run at once: input and spawning stop, remaining objects freeze, then after `firecracker_end_delay_s` `kit.gameOver`.
- [ ] A firecracker that falls off-screen never costs a life.
- [ ] Lanterns cut earlier in the same stroke keep their points.
- [ ] The firecracker uses the non-ad texture `hazard_firecracker` (ASSET-009 placeholder) over its non-ad spiked red-black ring `ring_hazard` (ASSET-010), drawn at slot size; it is NOT in the AdForge manifest.
- [ ] `state` exposes `endedBy` (`'lives' | 'firecracker' | null`).
- [ ] Unit tests for spawn-chance rules and the "first object is a lantern / max per volley" rule; e2e: a scripted swipe through a firecracker ends the run with `endedBy === 'firecracker'`.

## Implementation Notes

- Spawn kind chosen by a pure function `pickKind(rng, t, indexInVolley, crackersSoFar, cfg)`.

## Out of Scope

- Explosion juice/sound (story 005); combo forfeit (story 003).

## Files

- `src/game/play.ts`, `src/game/rules.ts`, `src/game/config.ts` (typed accessor for the new keys), `data/config.json`, `tests/unit/rules.test.ts`, `tests/integration/slice.spec.ts`
- Evidence: `production/qa/evidence/slice/story-002-cut.png` (story 001 halves fix)

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: Logic
**Required evidence**: unit + e2e tests above passing.
**Status**: [ ] Not yet created

## Dependencies

- Depends on: `production/epics/lantern-slash/story-001-toss-and-slice.md`
- Unlocks: `production/epics/lantern-slash/story-003-combo-score-koi.md`
