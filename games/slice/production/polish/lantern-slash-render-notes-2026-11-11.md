# Lantern Slash: render notes, team-polish phase 3 (2026-11-11)

Owner: technical-artist. Bar: house rules §4, art bible §1-4.

## 1. Rotated halves vs Phaser 4.2.1 multi-texture shader: CONFIRMED, fixed

- Cause: `GetTexture-glsl.js` selects the sampler with `outTexDatum == float(INDEX)` on an
  interpolated varying. A rotated quad on unit > 0 can miss every compare and return
  transparent black for a whole triangle.
- Check: `tests/integration/render.spec.ts` cuts 8 lanterns (all 4 types, 2 rows), steps 10
  frames (halves at about 44-66 degrees), copies the canvas and probes each half at the
  rotated screen position of every opaque, bright texel of its own texture.
  - Multi-texture forced on (Phaser's desktop default): worst coverage **0.00**.
    `lantern_teal_right` is 0/20 (half gone) and `lantern_gold_right` is 18/31 (straight
    triangle edge). See `production/qa/evidence/slice/polish-halves-multitex.png`.
  - Game setting (1 texture per batch): worst coverage **0.80**. The 2 halves under 0.9
    score the same in both modes, because a neighbouring half's ink outline covers some
    probes. See `polish-halves-rotated.png`.
- Fix (game code, `SlicePlay.singleTextureBatches()` in `src/game/play.ts`): calls
  `renderer.renderNodes.setMaxParallelTextureUnits(1)` at play create.
  - Phones are not affected today: on iOS and Android Phaser already uses 1 texture per
    batch (`autoMobileTextures`, default true). The fix makes desktop browsers and the
    SwiftShader checks draw what phones draw.
  - No atlas and no texture page, so every AdForge key stays a single image.
- Cost: on desktop, draw calls rise to the count phones already make (one flush per texture
  change). Handed to performance-analyst: measure draw calls at a full volley
  (`max_objects` 10, about 3 textures per object plus halves) against the 100-per-frame
  budget on the mobile target. If it goes over, the next step is a shared texture page for
  the non-ad identity rings and rims only.

## 2. "+1" fly-ups overlapping

- Each cut's "+N" now starts above the halves (`y - 0.7 slot`), offset per cut in the stroke
  (x by `((n % 3) - 1) * 34`, y by `(n % 2) * 40`).
- Fly-ups now draw at `DEPTH.hud - 2`, under the "COMBO xN!" callout, so a "+1" rising
  through it never covers the words. See `polish-combo-H1152.png` and `polish-combo-H1584.png`.

## 3. Easing, nothing pops

- Half fade: linear alpha replaced with a smoothstep fade `1 - u²(3 - 2u)`.
- Life icon gutter: the yoyo flare used to snap to 0.9x in `onComplete`. It is now a chain:
  flare to 1.2x (90 ms) then ease out to 0.9x (330 ms, `Quad.easeOut`).

## 4. Combo callout vs HUD score

- Checked by e2e at H = 1152 (450 x 720 viewport) and H = 1584 (400 x 880 viewport).
- Assertion: the callout's top at its worst-case 1.35x pop sits more than 40 px below the
  score's bounds. Both pass, so no layout change was needed.

## Open

- The full e2e run flaked once each on `hud.spec.ts:108` and `slice.spec.ts:42`, and a
  different test each time; each passes in isolation (slice.spec x3 = 18/18 passed).
  These look like load-timing issues between separate `page.evaluate` calls, and those
  tests are not touched by this pass.
