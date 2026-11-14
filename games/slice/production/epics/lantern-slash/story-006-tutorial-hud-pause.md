# Story 006: Tutorial, HUD and pause

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11, verified: 06-*.png reviewed; unit 58/58, e2e 14/14 reported)
> **Layer**: Presentation
> **Type**: UI
> **Estimate**: S
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-11

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 6`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

- [ ] HUD: score top-centre (large, paper text with ink stroke), 3 lantern-life icons top-left (ASSET-013), kit pause button top-right; all ≥ 44 px hit areas; readable over any background ad (dim overlay 35 %).
- [ ] First play (`kit.firstPlay`): the first volley is one slow lantern and a ghost finger draws a swipe across it with the one-line `howTo`; the hint fades after the first cut, then `kit.markTutorialSeen()`; no wall of text.
- [ ] Pause via `kit.pauseButton(this)`; Escape/hub pause pauses; a stroke starting on the pause button rect does not cut; play time stops while paused.
- [ ] Title (kit) shows "Lantern Slash", the tagline, best score; the backdrop draws `bg_festival` + overlay leaving 0.30H–0.45H and 0.88H–H calm.
- [ ] `best_banner` is the GameDef `bestBanner` (ASSET-008 placeholder).
- [ ] Kit `boot.spec.ts` (boot → title, Space starts, pause, Escape resumes) passes.

## Implementation Notes

- HUD in `src/game/hud.ts`; `ui-programmer`.

## Out of Scope

- Final art (007).

## Files

- `src/game/hud.ts` (new: HUD scene above the Over dim, tutorial hint and ghost finger), `src/game/play.ts`, `src/game/config.ts`, `data/config.json` (`tutorial_gravity_mul`, `tutorial_peak_h`, `tutorial_retoss_s`)
- `src/main.ts` (checked, unchanged: title, tagline, `bg_festival` backdrop + 35 % dim, `bestBanner: 'best_banner'`)
- `tests/integration/hud.spec.ts` (new), `tests/integration/slice.spec.ts` and `juice.spec.ts` (run as a returning player)
- Evidence: `production/qa/evidence/slice/06-title.png`, `06-tutorial.png`, `06-hud-play.png`, `06-pause.png`, `06-over-newbest.png`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: UI
**Required evidence**: retained screenshots of title, tutorial, HUD in play, pause, game over (with "New best!") in `production/qa/evidence/slice/`.
**Status**: [x] Created (06-*.png, captured by tests/integration/hud.spec.ts)

## Dependencies

- Depends on: `production/epics/lantern-slash/story-005-juice-and-sound.md`
- Unlocks: `production/epics/lantern-slash/story-007-art-pass.md`
