import Phaser from 'phaser';
import { W, H, currentAspect, designAspect } from './config/GameConfig.js';
import Audio from './core/AudioManager.js';
import { boot as bootRemoteAssets } from './core/RemoteAssets.js';
import PreloadScene from './scenes/PreloadScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import HudScene from './scenes/HudScene.js';

/* Resolve any dashboard-managed banner/power-up art BEFORE the game
   exists at all - PreloadScene.preload() reads the result synchronously,
   so it must already be settled by the time Phaser calls it. Bounded by
   RemoteAssets' own fetch timeout, so a dead backend costs a few seconds
   of blank screen at worst, never a hang. */
bootRemoteAssets().then(() => {
  new Phaser.Game({
    type: Phaser.AUTO,
    width: W,
    height: H,
    backgroundColor: '#11151f',
    parent: 'game',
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
});

/* ---------------------------------------------------------------------
   Silence the game while it is in the background.

   Phaser pauses its own loop on `visibilitychange`, but pauses AUDIO on
   `window.blur` - and an Android WebView backgrounding the app fires the
   first and not the second. The result on a real phone was music playing
   over the home screen until the app was swiped out of recents.

   `pagehide` is a belt-and-braces second trigger: some Android versions
   fire it on the way out without a usable visibility change.
   --------------------------------------------------------------------- */
(function watchVisibility() {
  if (typeof document === 'undefined') return;

  document.addEventListener('visibilitychange', () => {
    Audio.setSuspended(document.visibilityState === 'hidden');
  });

  window.addEventListener('pagehide', () => Audio.setSuspended(true));
  window.addEventListener('pageshow', () => Audio.setSuspended(false));

  /* On a native build the App plugin's own lifecycle event is the
     authoritative signal, since `visibilitychange` behaviour varies across
     Android WebView versions. Read off the global bridge rather than
     importing `@capacitor/app`, so the web bundle carries none of it.

     Safe to have both: setSuspended() is idempotent, so a device that
     fires this AND visibilitychange just pauses an already-paused mixer. */
  const app = window.Capacitor
    && window.Capacitor.Plugins
    && window.Capacitor.Plugins.App;

  if (app) {
    app.addListener('appStateChange', ({ isActive }) => {
      Audio.setSuspended(!isActive);
    });
  }
}());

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
