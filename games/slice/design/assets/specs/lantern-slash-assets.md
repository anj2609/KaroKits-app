# Asset Specs — System: lantern-slash

> **Source**: design/game-brief.md (Look and references, Rules and numbers, Ad-able sprites) — no GDD at `workflow: minimal`
> **Art Bible**: design/art/art-bible.md (§1–4, §8)
> **Generated**: 2026-11-11
> **Status**: 13 assets specced / 0 approved / 0 in production / 0 done
> art-director and technical-artist skipped — Solo mode: specs derived in this session from the art bible; technical constraints checked only against §8.

Common to every ad-able sprite (§8): the file name is the AdForge key; PNG-32; drawn by the game with `setDisplaySize(slot, slot)` (lanterns 150, koi 170, background W×H, banner keeps 4:1); identity is never in these pixels (§1). Common style: flat-painted, 6 px ink outline `#120C24`, warm inner glow lit slightly from top-left, content inside a 232 px centred circle with 12 px transparent margin. Placeholder art drawn by script is allowed, marked `placeholder: true` in `assets/provenance.yaml`, and copied unchanged to `adforge/sprites/`.

Common negative prompt for objects: `fruit, ninja, sword, wood dojo, text, watermark, photo, 3d render, drop shadow on background, hard spikes, red-black`.

## ASSET-001 — Red round lantern (`lantern_red`)
| Field | Value |
|---|---|
| Category | Sprite (ad-able, Lanterns) |
| Dimensions | 256×256, drawn at 150 slot |
| Format | PNG-32 transparent |
| Naming | `lantern_red.png` |

**Visual:** a round paper lantern, a circle about 200 px across with 5 thin vertical ribs, small dark caps top and bottom and a short hanging tassel; body red-coral `#FF6B5B` shading to `#C8423A` at the edges, cream `#FFF3DC` inner glow in the centre.
**Anchors:** §3 red = circle silhouette; §4 type colour red `#FF6B5B` (not Danger red).
**Prompt:** `flat painted round red paper lantern, glowing cream core, thin vertical ribs, dark ink outline 6px, festival night, centred, transparent background, game sprite` + common negative.

## ASSET-002 — Teal tall lantern (`lantern_teal`)
| Category | Sprite (ad-able) | Dimensions | 256×256 / 150 slot | Format | PNG-32 | Naming | `lantern_teal.png` |
|---|---|---|---|---|---|---|---|

**Visual:** a tall capsule lantern about 150×220 px (1:1.5), horizontal ribs, dark caps; teal `#2EC4B6` to `#1B8C82`, cream glow.
**Anchors:** §3 teal = vertical capsule; §4 `#2EC4B6`.
**Prompt:** `flat painted tall capsule teal paper lantern, horizontal ribs, glowing cream core, ink outline, transparent background` + negative.

## ASSET-003 — Gold diamond lantern (`lantern_gold`)
| Category | Sprite (ad-able) | Dimensions | 256×256 / 150 | Format | PNG-32 | Naming | `lantern_gold.png` |
|---|---|---|---|---|---|---|---|

**Visual:** a rhombus lantern about 210 px tall, corners rounded (radius ≥ 18 % of side), a cross rib, dark caps at top and bottom points; gold `#F7B733` to `#C98A14`, cream glow.
**Anchors:** §3 rounded diamond, never spiked; §4 `#F7B733`.

## ASSET-004 — Violet star lantern (`lantern_violet`)
| Category | Sprite (ad-able) | Dimensions | 256×256 / 150 | Format | PNG-32 | Naming | `lantern_violet.png` |
|---|---|---|---|---|---|---|---|

**Visual:** a soft five-lobed star lantern about 210 px across, every lobe a round bulge (no points), a small cap on top; violet `#A77BFF` to `#7A4FD6`, cream glow; darker than the teal (shape is the cue).
**Anchors:** §3 rounded lobes; §4 `#A77BFF`, colourblind gap vs teal.

## ASSET-005 — Lantern halves (8 files: `lantern_<type>_left`, `lantern_<type>_right`)
| Category | Sprite (ad-able, Lantern halves) | Dimensions | 256×256 each / parent slot | Format | PNG-32 | Naming | `lantern_red_left.png` … `lantern_violet_right.png` |
|---|---|---|---|---|---|---|---|

**Visual:** produced from ASSET-001..004 by cutting at x = 128: `_left` keeps x < 128, `_right` keeps x ≥ 128, the other side fully transparent; a 4 px lighter cut-face edge (`#FFF3DC` at 70 %) along the cut; the outline does not close over the cut.
**Anchors:** §3 halves split on a clean vertical line; §8 halves rule.

## ASSET-006 — Golden koi lantern (`bonus_koi`)
| Category | Sprite (ad-able, Bonus) | Dimensions | 256×256 / 170 slot | Format | PNG-32 | Naming | `bonus_koi.png` |
|---|---|---|---|---|---|---|---|

**Visual:** an S-curved fish-shaped paper lantern facing right, fan tail, round eye, scale pattern as soft arcs; white-gold `#FFE38A` to gold `#F7B733` with cream glow; no halves.
**Anchors:** §3 organic S-curve; §4 koi white-gold.

## ASSET-007 — Festival background (`bg_festival`)
| Category | Environment (ad-able, Background) | Dimensions | 1080×1920, drawn at W×H (cover, centred) | Format | PNG-24 or JPG ≥ 90 if > 1.5 MB | Naming | `bg_festival.png` |
|---|---|---|---|---|---|---|---|

**Visual:** night sky gradient Night Indigo `#1B1640` (top) to Festival Plum `#4A2347`; a few small stars; a soft far roofline of rounded pagoda-free houses and a gentle arched bridge as flat dark-plum bands at 0.70–0.86 of the height; a dark river 0.86–1.0 with warm reflected light streaks; distant tiny lanterns as pin-lights. Calm at 0.30–0.45 and 0.88–1.0 of the height (kit title). Low contrast; the game adds a 35 % `#0B0820` overlay in play.
**Anchors:** §2 title mood; §3 horizontal bands, no spikes; §4 sky colours.

## ASSET-008 — "New best!" banner (`best_banner`)
| Category | UI (ad-able, Banners) | Dimensions | 1024×256 | Format | PNG-32 | Naming | `best_banner.png` |
|---|---|---|---|---|---|---|---|

**Visual:** a rounded festival ribbon pill (radius 25 % of height), Festival Gold `#FFD34D` with ember `#FF7A1F` edge band and 6 px ink outline, text "NEW BEST!" in heavy rounded caps, Ink colour, centred; two small lanterns as end caps.
**Anchors:** §2 new-best mood; §3 UI pills; §4 gold = reward.

## ASSET-009 — Firecracker bundle (`hazard_firecracker`) — NOT ad-able
| Category | Sprite (game texture) | Dimensions | 256×256 / 150 slot | Format | PNG-32 | Naming | `hazard_firecracker.png` |
|---|---|---|---|---|---|---|---|

**Visual:** three charcoal `#1E1A1C` cylinders bound together with two Danger Red `#E0202A` paper wrap bands, hard rectangular edges, a short curled fuse on top ending in a spark; darkest object on screen.
**Anchors:** §1 fixed exception; §3 hard-edged cylinders; §4 danger pair.

## ASSET-010 — Identity rings (code-drawn canvas textures, NOT ad-able)
| Category | VFX/identity | Dimensions | 256×256 canvas each; glow behind at `ring_glow_scale` 1.6×slot, rim in front at `ring_rim_scale` 1.3×slot (clears a full-card ad) | Format | generated at boot | Naming | `ring_red`, `ring_teal`, `ring_gold`, `ring_violet`, `ring_koi`, `ring_hazard` |
|---|---|---|---|---|---|---|---|

**Visual:** glow disc at 45 % alpha + rim at 100 % in the type colour: red smooth circle; teal capsule with two rib ticks; gold rounded diamond; violet scalloped five lobes; koi 12-ray white-gold sunburst (rotates); hazard red-black ring of 8 triangular spikes (pulses 1.0→1.08).
**Anchors:** §1 identity in the frame; §3 ring shapes; §4 ring colours and colourblind backups.

## ASSET-011 — Blade trail (code-drawn)
**Visual:** ribbon along the last ~10 pointer samples, width 18→2 px, `#FFF3DC` at the tip → `#FFD34D` → `#FF7A1F` → transparent tail, additive blend; ×1.5 width during a combo. Pooled points, no allocation in update.
**Anchors:** §1 the cut is the brightest thing; §4 blade gradient.

## ASSET-012 — Slash and spark FX (code-drawn / kit `kit-spark`, `kit-dot`)
**Visual:** a bright 4 px slash line across the cut point (cream, fades 150 ms); spark burst in the lantern's type colour; combo spray in gold; firecracker blast: red-black starburst with white core + white full-screen flash. ≤ 120 live particles.
**Anchors:** §2 combo and blast moods.

## ASSET-013 — Lives icon (code-drawn or small game texture `ui_life`)
**Visual:** a small round red-coral lantern icon (48 px in game units), three in the HUD top left; a lost life gutters out (dims to 25 % grey with a puff).
**Anchors:** §3 UI lives icons.

## Audio (descriptions only)
- slice: short paper rip + soft chime, pitch up with each cut in the stroke (kit `slice`/`cut` with `step`).
- combo: rising sparkle arpeggio. · koi: bright rare chime. · miss: soft low thud (kit `fail`-lite or `drop`). · firecracker: fuse hiss loop while on screen, then a crack-boom (kit `fail`). · new best: kit `best`. · music: kit's soft background music.
