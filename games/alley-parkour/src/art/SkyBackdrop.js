/* =====================================================================
   The sky behind the city - procedural, replacing what used to be a
   loaded layer1.png. A flat vertical gradient has no fine detail to
   blur no matter how it's scaled, so generating it removes the one
   backdrop layer that a source-resolution mismatch could ever affect
   again - same reasoning as the wall face (see WallTexture.js).

   Drawn as a live Graphics object rather than baked via generateTexture:
   Phaser rasterizes generateTexture through the Canvas API regardless of
   renderer, and fillGradientStyle is WebGL-only - baking it into a
   texture silently produces a blank/transparent result instead of the
   gradient. Keeping it as a Graphics object in the scene renders the
   gradient live, where it's actually supported.
   ===================================================================== */

import { W, H } from '../config/GameConfig.js';

const TOP = 0xcd6c66;
const BOTTOM = 0xfbcb9a;

export function makeSky(scene) {
  const g = scene.add.graphics().setDepth(-1);
  g.fillGradientStyle(TOP, TOP, BOTTOM, BOTTOM, 1);
  g.fillRect(0, 0, W, H);
  return g;
}
