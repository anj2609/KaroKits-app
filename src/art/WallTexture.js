/* =====================================================================
   The alley wall face - procedural, and final rather than a stand-in.

   Generated instead of authored because it has to tile seamlessly on the
   vertical axis forever: nothing is drawn across y=0 or y=TILE_H, so the
   strip repeats with no visible join no matter how far the player falls.
   Same reasoning as the Brick Breaker MVP's generated art - one function
   is the single source of truth, so the look can't drift out of sync.

   One texture serves both walls; AlleyScroller mirrors it for the right
   side so the lit inner edge always faces into the alley.
   ===================================================================== */

import { WALL } from '../config/GameConfig.js';

const C = {
  face: 0x2b3244,
  edge: 0x3d4763,
  seam: 0x232939,
};

/* Any multiple of the 64px course height tiles cleanly. 256 keeps the
   texture small while making the repeat hard to spot. */
const TILE_H = 256;

export function makeWallTexture(scene) {
  const key = 'alley_wall';
  if (scene.textures.exists(key)) return key;

  const w = WALL.thickness;
  const g = scene.make.graphics({ x: 0, y: 0, add: false });

  g.fillStyle(C.face, 1);
  g.fillRect(0, 0, w, TILE_H);

  /* Horizontal courses every 64px. */
  g.fillStyle(C.seam, 1);
  for (let y = 32; y < TILE_H; y += 64) g.fillRect(0, y, w, 3);

  /* Vertical breaks, offset on alternate courses so it reads as brick
     rather than as a grid. */
  g.fillStyle(C.seam, 0.6);
  for (let y = 32, row = 0; y < TILE_H; y += 64, row++) {
    const off = row % 2 ? w * 0.5 : w * 0.25;
    g.fillRect(off, y - 32, 2, 32);
  }

  /* Lit inner edge, so the mouth of the alley reads clearly against the
     city behind it. */
  g.fillStyle(C.edge, 1);
  g.fillRect(w - 6, 0, 6, TILE_H);

  g.generateTexture(key, w, TILE_H);
  g.destroy();
  return key;
}
