# Art Bible: Lantern Slash

> **Status**: Draft
> **Owned By**: art-director
> **Last Updated**: 2026-11-11
> **Art Director Sign-Off (AD-ART-BIBLE)**: SKIPPED 2026-11-11 — solo mode
> **Scope this run:** Sections 1–4 and 8 (minimal tier requires none; 5–7 and 9 not authored: no characters or levels, UI is the kit's, no references named).

`/art-bible` writes these nine sections in this order and replaces each
section's `[To be designed]` line as that section is approved. A section still
holding its placeholder is incomplete; a later run fills only those.

## 1. Visual Identity Statement

**Rule: warm light is safe and worth cutting; hard red-black spikes are danger. Both read in a half-second glance, whatever picture an ad puts on the object.**

- **Identity lives in the frame, not the picture.** Lanterns, koi, background and banner are AdForge ad slots; type is carried by the glow disc and rim ring, the hazard by its spike outline, the bonus by its sunburst.
  - Test: when an object's look is ambiguous, put the meaning in the non-swapped layer (ring, glow, outline, trail, HUD); the picture is decoration.
  - Serves: the brief's Question (firecracker reads instantly among branded lanterns) and "a little danger".
- **Danger is a silhouette and a pulse; reward is a glow.** The firecracker is the only hard-edged, spiked, red-black shape and pulses with its fuse; everything sliceable is soft, round-edged and lit from inside. No sliceable uses spikes or hard red-black; no hazard uses soft glow.
  - Test: when two elements compete, choose the one that keeps the firecracker's shape distinct from every lantern at thumb size.
  - Serves: "never touch the fizzing firecrackers".
- **The player's cut is the brightest thing on screen.** Blade trail, slash line and spark burst out-rank every object in luminance and saturation; the dimmed background (~35 % overlay) stays quiet. Only the rare koi sunburst may match it.
  - Test: when brightness competes, the stroke and its combo burst win.
  - Serves: "quick, sparkly satisfaction" and the multi-slice hook.
- **Fixed exception:** the firecracker is not an ad slot; no art pass may swap or soften it.
- Shared line weight: 6 px dark ink outline on drawn objects (at 256 px source).

## 2. Mood & Atmosphere

- **Title:** calm wonder before the festival. Cool indigo-plum, low contrast, warm lantern pin-lights reflected in the river. *Hushed, glowing, inviting, still.* Energy low. Carrier: a few lanterns drifting slowly in 0.30H–0.45H; reflections shimmering in 0.88H–H.
- **Play, early (0–30 s):** playful focus. Cool sky; lanterns the only warm points; medium contrast. *Light, airy, gentle, crisp.* Energy medium-low. Carrier: single lanterns rising in open sky.
- **Play, late (60 s+):** thrilling pressure. Sky stays cool; many warm lanterns plus pulsing red rings push contrast high. *Crowded, fizzing, urgent, risky.* Energy high. Carrier: out-of-step red danger-ring pulses. Overlay stays 35 %; busier, not darker.
- **Combo:** triumph, under 0.5 s; the highest-contrast moment. *Sparkling, golden, rewarding.* Carrier: blade trail flares ×1.5 wide, gold "COMBO xN!" with spark spray.
- **Firecracker blast / game over:** shock, then deflation. White flash, then remaining objects freeze and dim to 50 %, desaturated. Carrier: red-black starburst with white core. Game over by lives: no flash; the last lantern-life icon gutters out.
- **New best:** pride. Warm gold over indigo, gentle shimmer. Carrier: `best_banner` slides in over a white-gold sunburst (the koi's language).
- **Glance test:** title cool and sparse · early sparse warm points · late crowded with red pulses · combo gold flare · blast white then grey · new best gold sunburst.

## 3. Shape Language

- **Rule:** everything sliceable is soft, convex, round-cornered; only the hazard has acute angles. Type identity sits in the ring shape behind the sprite, so it survives any ad.
- **Red (round):** circle silhouette; glow disc + smooth circular rim ring.
- **Teal (tall):** vertical capsule ~1:1.5; capsule glow + ring with two short horizontal rib ticks top and bottom.
- **Gold (diamond):** rhombus, corner radius ≥ 18 % of side; diamond ring with rounded corners (never reads as spiked).
- **Violet (star):** soft five-lobed star, lobes always round; scalloped five-lobe ring.
- **Koi bonus:** S-curved fish-lantern with fan tail, at the larger 170 slot; 12-ray white-gold sunburst that pulses (rotation dropped: Phaser 4.2.1 sampler bug), the only pulsing halo besides the hazard.
- **Firecracker:** cluster of hard-edged cylinders with wrap bands; red-black jagged ring of 8 triangular spikes, pulsing 1.0→1.08 with the fuse spark. The only acute geometry in the field.
- **Halves:** parent silhouette split on a clean vertical line; short bright slash on the cut edge; no ring; fade as they fall.
- **Environment:** long horizontal bands (river, far roofline), soft rounded hills and bridges; no diagonals or spikes; flat, low-contrast, recedes under the overlay.
- **UI:** kit rounded panels and pill buttons (radius ≥ 25 % of height, 6 px ink outline); lives = three small round red-lantern icons; no sharp UI corners.
- **Hero → recede:** blade trail and slash › koi and danger rings › lanterns › HUD › background.

## 4. Color System

- **Palette:** Night Indigo `#1B1640` (sky top, base dark) · Festival Plum `#4A2347` (sky bottom, river haze) · Ink `#120C24` (outlines, dark text) · Paper Cream `#FFF3DC` (light text, lantern inner glow) · Ember Orange `#FF7A1F` (blade core, primary action) · Festival Gold `#FFD34D` (reward, combo, accent) · Danger Red `#E0202A` + Charcoal `#1E1A1C` (hazard only).
- **Meaning:** warm orange/gold = you did well / tap here; red-black + spikes = danger, nowhere else; cool indigo/plum = the calm world; grey/desaturated = run over; white-gold sunburst = rare reward.
- **Kit theme:** `sky: [0x1B1640, 0x4A2347]`, `primary: 0xFF7A1F`, `primaryDark: 0xB4471A`, `accent: 0xFFD34D`, `ink: '#120C24'`, `paper: '#FFF3DC'`.
- **Type rings** (glow disc 45 % alpha, rim 100 %): red `#FF6B5B` (coral, deliberately lighter/warmer than Danger), teal `#2EC4B6`, gold `#F7B733`, violet `#A77BFF`; koi sunburst `#FFFFFF`→`#FFE38A`.
- **Blade trail:** `#FFF3DC` at the fingertip → `#FFD34D` → `#FF7A1F` → 0 alpha at the tail; width 18→2 px; additive; ×1.5 wide on combo.
- **Background dim:** `#0B0820` at 35 % over `bg_festival`. Game-over freeze: objects 50 % alpha, desaturated.
- **Colourblind backups** (colour is never the only cue):
  - red ring vs firecracker: smooth circle vs 8 spikes, static vs pulse, black wrap bands, fuse hiss.
  - teal vs violet: capsule-with-ribs vs scalloped lobes; teal is the lighter (≈ 10 L* gap); shape is the primary cue.
  - gold lantern vs koi: 170 vs 150 slot, rotating sunburst vs still ring, fish silhouette, rarity chime.
  - red vs gold ring: circle vs diamond.
  - ember trail vs danger red: trail never red-black or spiked; blast adds white flash + `fail` sound.
- **Greyscale:** every ring shape is unique; the firecracker is the darkest object on screen.

## 5. Character Design Direction

[To be designed] — the player character's visual archetype, how players tell
enemies, NPCs and allies apart at a glance, expression and pose style, and how
much detail survives at game camera distance (LOD philosophy).

## 6. Environment Design Language

[To be designed] — architectural style and its tie to the world's culture,
texture philosophy (painted, PBR or stylised, and why), prop density rules per
area type, and environmental storytelling guidelines.

## 7. UI/HUD Visual Direction

[To be designed] — diegetic versus screen-space HUD, typography (personality,
weight, size hierarchy, minimum readable size), iconography style, UI animation
feel, and any art-direction versus readability conflict and how it was decided.

## 8. Asset Standards

**Art view**
- Formats: PNG-32 with transparency for every object, half, banner and identity layer; the background is PNG-24 (opaque) or JPG ≥ 90 quality if PNG exceeds 1.5 MB.
- Naming: AdForge sprites use their manifest key as the file name, exactly (`lantern_red.png`, `lantern_red_left.png`, `bonus_koi.png`, `bg_festival.png`, `best_banner.png`); no `_ph` suffix (house rules §6). Non-ad game textures: `fx_<name>.png` / `ring_<type>.png` / `hazard_firecracker.png`, or generated in code.
- Sizes are the house sizes and fixed: objects and halves 256×256, bonus 256×256, background 1080×1920, banner 1024×256. Content of an object fills a 232 px circle centred in the square (12 px transparent margin) so glow rings drawn behind at slot size frame it.
- Halves: the whole lantern cut at x = 128; left half keeps pixels x < 128, right half x ≥ 128, both full 256×256 with the other side transparent; a 4 px lighter "cut face" edge along the cut.
- Line: 6 px dark ink (`#120C24`) outline at 256 px; one light direction (inner glow, slightly top-left).
- No LOD levels (2D, one size). Placeholder art follows all of the above and is marked `placeholder: true` in `assets/provenance.yaml`.

**Technical view** (`project.yaml`: Web / Phaser 4, 60 fps, 16.6 ms frame, 300 MB memory ceiling; house rules §2)
- Textures ≤ 2048 px a side: all pass (background 1080×1920 is the largest).
- Ad-able sprites must be single images loaded by key (no atlas) — so atlasing (house rule "atlases where practical") applies only to non-ad FX/ring textures; those can be generated at boot as small canvas textures (≤ 256 px) to stay at 1 texture each.
- Draw calls < 100/frame: ≤ 10 live objects × (ring + sprite) + ≤ 24 halves + trail + HUD stays well under; Phaser 4 batches same-texture sprites.
- Texture memory: 16 ad sprites ≈ 14 × 256 KB + bg 8.3 MB + banner 1 MB ≈ 13 MB GPU; fine against 300 MB.
- Build size ≤ 25 MB: PNG objects ~30–80 KB each, background ≤ 1.5 MB → total art < 3 MB.
- Particles: pooled; ≤ 120 live particles; additive blend only for trail/sparks (overdraw on mid-range Android is the risk — keep sparks small).
- Unverified for Phaser 4.2: additive-blend cost in the WebGL renderer on WebView; measure in `/team-polish`.
- No conflict between the art view and these limits.

## 9. Reference Direction

[To be designed] — 3–5 references (games, films, art styles or artists). For
each: the specific element to take from it, and what to avoid so the result
does not read as a copy.
