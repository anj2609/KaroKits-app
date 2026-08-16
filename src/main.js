import Phaser from 'phaser';
import { W, H, currentAspect, designAspect } from './config/GameConfig.js';
import PreloadScene from './scenes/PreloadScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import HudScene from './scenes/HudScene.js';

new Phaser.Game({
  type: Phaser.AUTO,
  width: W,
  height: H,
  backgroundColor: '#11151f',
  parent: 'game',
  /* Pixel art: no smoothing, and round to whole pixels so the upscaled
     96x64 character sheet stays crisp instead of shimmering. */
  pixelArt: true,
  roundPixels: true,
  /* FIT scales the logical canvas to the screen preserving aspect. Since
     H is derived from the device's own aspect ratio, the fit is near-exact
     and the letterbox bars are effectively zero on a phone. */
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  /* No Arcade Physics on purpose - all movement is integrated against
     the single shared TimeScale so the sponsored slow-mo cannot desync
     the runner from the world. See src/core/TimeScale.js. */
  scene: [PreloadScene, MenuScene, GameScene, HudScene],
});

/* ---------------------------------------------------------------------
   Re-derive the canvas when the viewport's SHAPE changes.

   H is baked in at load, so a viewport that changes aspect afterwards
   leaves a canvas of the wrong shape and FIT letterboxes it. On a phone
   locked to portrait this never happens - but it happens constantly in a
   desktop browser and every time you switch device in DevTools, which is
   exactly where the game gets looked at.

   Gated on the WIDTH changing, not just the aspect. That distinction is
   essential on mobile: showing or hiding the browser's address bar
   changes innerHeight by 11-17%, which on an aspect-only test fires a
   reload on virtually every tap - dumping the player back to the title
   screen mid-session. Only a real device or orientation change alters
   the width, which is exactly the case this needs to catch.
   --------------------------------------------------------------------- */
(function watchAspect() {
  if (typeof window === 'undefined') return;

  let timer = null;
  const bootAspect = designAspect;
  const bootWidth = window.innerWidth;

  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (window.innerWidth === bootWidth) return;   // height-only: browser chrome
      const now = currentAspect();
      if (Math.abs(now - bootAspect) / bootAspect > 0.015) window.location.reload();
    }, 250);
  });
}());
