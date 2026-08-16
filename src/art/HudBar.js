/* =====================================================================
   The HUD panel - generated, not loaded.

   Drawn at exactly its on-screen size, so there is no resampling and the
   edges stay clean. That is the whole reason it is code rather than a
   PNG: the kit's panel was a 31x64 nine-slice source being stretched to
   300x84, which is what made the old HUD look soft and smeared.

   Deliberately dark and semi-transparent - it sits over a bright city
   backdrop, and a solid panel would punch a hole in the artwork.
   ===================================================================== */

import { HUD } from '../config/GameConfig.js';

const C = {
  fill: 0x0e1524,
  border: 0x33405e,
  highlight: 0x4a5a7d,
};

export function makeHudBarTexture(scene) {
  const key = 'hud_panel';
  if (scene.textures.exists(key)) return key;

  const { barW: w, barH: h, radius: r } = HUD;
  /* One pixel of bleed so the stroke is not clipped by the texture edge. */
  const pad = 2;
  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  g.fillStyle(C.fill, 0.82);
  g.fillRoundedRect(pad, pad, w, h, r);

  g.lineStyle(3, C.border, 0.9);
  g.strokeRoundedRect(pad, pad, w, h, r);

  /* A short highlight along the top edge only - reads as a lit bevel
     without outlining the whole shape twice. */
  g.lineStyle(2, C.highlight, 0.5);
  g.beginPath();
  g.moveTo(pad + r, pad + 2);
  g.lineTo(pad + w - r, pad + 2);
  g.strokePath();

  g.generateTexture(key, w + pad * 2, h + pad * 2);
  g.destroy();
  return key;
}

/** Small rounded chip used for the active-power-up badge. */
export function makeHudChipTexture(scene) {
  const key = 'hud_chip';
  if (scene.textures.exists(key)) return key;

  const size = 78;
  const pad = 2;
  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  g.fillStyle(C.fill, 0.82);
  g.fillRoundedRect(pad, pad, size, size, 20);
  g.lineStyle(3, C.border, 0.9);
  g.strokeRoundedRect(pad, pad, size, size, 20);

  g.generateTexture(key, size + pad * 2, size + pad * 2);
  g.destroy();
  return key;
}
