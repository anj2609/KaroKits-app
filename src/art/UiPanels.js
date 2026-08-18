/* =====================================================================
   Menu chrome that stays generated (the mute speaker icon) plus the
   shared text colour for the button labels drawn over the custom
   button-small.png / button-large.png artwork - see MenuScene.js.

   The buttons themselves used to be generated here (a sci-fi HUD panel:
   cut corners, dark glass fill, glowing neon edge, hazard-stripe accent)
   but were replaced by hand/AI-authored art matching that exact look -
   see ASSETS.md for the two files and their sizes.
   ===================================================================== */

import Phaser from 'phaser';

/* Both button PNGs already carry the neon-red accent baked in, so one
   shared label colour (rather than a per-style pair) is all that's
   needed to read clearly against either. */
export const BUTTON_TEXT = '#ffe9ec';

/** Round speaker icon, on or muted. Generated so it matches the drawn
    buttons rather than importing a lone icon from a foreign kit. */
export function makeSpeakerTexture(scene, key, on) {
  if (scene.textures.exists(key)) return key;

  const size = 72;
  const pad = 2;
  const c = size / 2 + pad;
  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  g.fillStyle(0x0e1524, 0.82);
  g.fillCircle(c, c, size / 2);
  g.lineStyle(3, 0x33405e, 0.9);
  g.strokeCircle(c, c, size / 2);

  /* Speaker body: a small square plus the cone as a triangle. */
  g.fillStyle(0xe4f0f6, 1);
  g.fillRect(c - 16, c - 7, 10, 14);
  g.fillPoints([
    { x: c - 7, y: c - 7 },
    { x: c + 3, y: c - 17 },
    { x: c + 3, y: c + 17 },
    { x: c - 7, y: c + 7 },
  ], true);

  if (on) {
    /* Two arcs for sound coming out. */
    g.lineStyle(3, 0xe4f0f6, 1);
    for (const r of [10, 17]) {
      g.beginPath();
      g.arc(c + 5, c, r, Phaser.Math.DegToRad(-52), Phaser.Math.DegToRad(52));
      g.strokePath();
    }
  } else {
    /* A cross instead, which reads as muted faster than a slash. */
    g.lineStyle(4, 0xff8080, 1);
    g.beginPath();
    g.moveTo(c + 10, c - 9); g.lineTo(c + 24, c + 9);
    g.moveTo(c + 24, c - 9); g.lineTo(c + 10, c + 9);
    g.strokePath();
  }

  g.generateTexture(key, size + pad * 2, size + pad * 2);
  g.destroy();
  return key;
}
