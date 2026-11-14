# Story 007: Art pass and AdForge sprites

> **Epic**: Lantern Slash
> **Status**: Done (2026-11-11; all 6 ACs pass after ring fix + koi pulse; adswap + final-play shots reviewed)
> **Layer**: Presentation
> **Type**: Visual/Feel
> **Estimate**: M
> **Manifest Version**: N/A (minimal — no control manifest)
> **Last Updated**:

## Context

**GDD**: `design/game-brief.md`
**Requirement**: `Brief MVP feature 7`

**ADR Governing Implementation**: N/A (minimal — no ADRs)
**ADR Decision Summary**: N/A (minimal — no ADRs)
**ADR Version**: N/A (minimal — no ADRs)

**Engine**: Web 8.3.4 (Phaser 4.2.1) | **Risk**: HIGH
**Engine Notes**: none (no ADR engine-compatibility analysis at minimal)

**Control Manifest Rules (this layer)**: N/A (minimal — no control manifest)

---

## Acceptance Criteria

- [ ] All 15 ad-able sprites drawn to `design/assets/specs/lantern-slash-assets.md` (ASSET-001..008) at house sizes, one style (art bible §1–4, §8), by a reproducible script `tools/art/make_art.py` (Pillow at `D:/AdForge/backend/.venv/Scripts/python`); firecracker ASSET-009 drawn too.
- [ ] Each ad-able file in `assets/sprites/` and the same file in `adforge/sprites/`; `adforge/adforge-game.json` lists the 15 keys (name "Lantern Slash", engine "phaser", groups from the brief).
- [ ] `assets/provenance.yaml`: one entry per art file (`origin: code`, `placeholder: true`); the demo sprite removed.
- [ ] Every key is loaded via `def.sprites` and drawn with `setDisplaySize`; `node .claude/scripts/adforge-check.mjs .` reports all 15 at house sizes, start through AdForge, no other network hosts.
- [ ] Readability with ads: with every lantern texture replaced by one plain test image, the four types and the firecracker still read apart (rings) — screenshot.
- [ ] Build ≤ 25 MB; textures ≤ 2048 px.

## Implementation Notes

- `technical-artist` draws; `ad-integration-specialist` writes the manifest and runs the check.

## Out of Scope

- Real (non-placeholder) art commission.

## Files

- `tools/art/make_art.py`, `assets/sprites/*.png`, `adforge/sprites/*.png`, `adforge/adforge-game.json`, `assets/provenance.yaml`, `src/main.ts`

## QA Test Cases

*N/A — no qa-lead specs at this tier; implement against the Acceptance Criteria above*

## Test Evidence

**Story Type**: Visual/Feel
**Required evidence**: screenshots of title, play and game over with final art, plus the ad-swap readability shot, in `production/qa/evidence/slice/`; sign-off in `production/qa/evidence/story-007-art-pass-evidence.md`.
**Status**: [ ] Not yet created

## Dependencies

- Depends on: `production/epics/lantern-slash/story-006-tutorial-hud-pause.md`
- Unlocks: None
