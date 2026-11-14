# Story 005: Juice and sound

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11, lead sign-off by orchestrator on story-005-*.png; unit 58/58, e2e 10/10)
> **Layer**: Presentation
> **Type**: Visual/Feel
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**: 2026-11-11

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 5`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal). House rules §6: `Graphics.fillGradientStyle` with per-corner alpha drew nothing in Phaser 4 testing.

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

- [ ] Blade trail (ASSET-011): ribbon over the last ~10 pointer samples, width 18→2, cream→gold→ember→transparent, additive; ×1.5 wide during a combo; pooled, no allocation in update.
- [ ] Each cut: slash line at the cut point (fades 150 ms), spark burst in the type colour (kit `burst`), "+1" float text flying to the score (kit `floatText`), small `pop` on the score counter.
- [ ] Combo: gold "COMBO xN!" callout with pop and gold spark spray; bonus "+B" fly-up at stroke end.
- [ ] Miss: short shake, the lost life icon gutters out. Firecracker: red-black starburst + white flash + heavy shake (kit `shake`, `flash`), objects dim to 50 %.
- [ ] Identity rings (ASSET-010) drawn behind every object at slot size; hazard ring pulses 1.0→1.08; koi sunburst rotates.
- [ ] Sounds through kit `audio.sfx` / `audio.define`: slice (pitch step per cut in stroke), combo, koi, miss, firecracker fuse + boom, all distinct; kit buzz on miss and blast.
- [ ] Nothing appears or vanishes in one frame; UI tweens ease-out.
- [ ] 60 fps target; ≤ 120 live particles.

## Implementation Notes

- Kit `src/kit/juice.ts` and `audio.ts` only — never edit the kit.

## Out of Scope

- Final art (007); tutorial (006).

## Files

- `src/game/play.ts`, `src/game/fx.ts`, `src/game/sounds.ts`, `src/game/config.ts`, `data/config.json`
- `tests/integration/juice.spec.ts`
- Evidence: `production/qa/evidence/slice/story-005-trail-cut.png`, `story-005-combo.png`, `story-005-blast.png`, `production/qa/evidence/story-005-juice-and-sound-evidence.md`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: Visual/Feel
**Required evidence**: retained screenshots of a cut mid-flight (trail + halves + sparks), a combo callout and a firecracker blast in `production/qa/evidence/slice/`, plus sign-off in `production/qa/evidence/story-005-juice-and-sound-evidence.md`.
**Status**: [x] Created 2026-11-11 (signed off 2026-11-11 by orchestrator: trail, cut, combo, blast read clearly; notes: blast dims HUD too, fail sound replaced by ls_miss/ls_blast)

## Dependencies

- Depends on: `production/epics/lantern-slash/story-004-rising-pace.md`
- Unlocks: `production/epics/lantern-slash/story-006-tutorial-hud-pause.md`
