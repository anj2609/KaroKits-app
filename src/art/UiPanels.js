/* =====================================================================
   Menu buttons and panels - generated, not loaded.

   Same reasoning as the HUD bar: the kit's pieces are nine-slice sources
   (a 64x225 VERTICAL pill, a 52x64 panel) that were being stretched five
   to ten times to fit, which is what made the menu look soft. Drawing
   them at exactly their display size removes the resampling entirely.

   Palette is pulled from the title artwork so the UI belongs to it: the
   gold of "PARKOUR" for the primary action, the alley's navy for panels.
   ===================================================================== */

const GOLD = { fill: 0xf0b429, edge: 0xb87c10, text: 0x2a1c06, gloss: 0.22 };

/* Near-white, so the text has to be dark and the white top gloss nearly
   vanishes - dropped to 0.10 or it just flattens the face. */
const ICE = { fill: 0xe4f0f6, edge: 0x9db4c1, text: 0x1c2836, gloss: 0.10 };

export const BUTTON_STYLE = { primary: GOLD, secondary: ICE };

/** Chunky button with a hard bottom edge, so it reads as a raised key. */
export function makeButtonTexture(scene, key, w, h, style) {
  if (scene.textures.exists(key)) return key;

  const pad = 2;
  const r = 22;
  const lip = 8;                     // thickness of the bottom edge
  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  /* Darker slab underneath, offset down - cheaper and crisper than a
     real drop shadow, and it survives nearest-neighbour scaling. */
  g.fillStyle(style.edge, 1);
  g.fillRoundedRect(pad, pad + lip, w, h - lip, r);

  g.fillStyle(style.fill, 1);
  g.fillRoundedRect(pad, pad, w, h - lip, r);

  /* Highlight across the top face only. */
  g.fillStyle(0xffffff, style.gloss ?? 0.22);
  g.fillRoundedRect(pad + 10, pad + 8, w - 20, (h - lip) * 0.38, r * 0.6);

  g.generateTexture(key, w + pad * 2, h + pad * 2);
  g.destroy();
  return key;
}
