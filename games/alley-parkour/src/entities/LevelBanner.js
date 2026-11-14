/* =====================================================================
   A level banner strung across the alley.

   This is a WORLD object, not a HUD overlay: it hangs between the two
   walls at a fixed point in the scroll and the runner descends past it,
   the same way a real banner would be rigged across an alley. It scrolls
   on the same `step` as everything else, so it cannot drift relative to
   the walls it is supposedly tied to.

   Harmless by design - it has no collision at all. The only thing it
   competes with is attention, which is why MilestoneManager clears a gap
   in the obstacle stream around it.

   All sizing lives in BANNER in GameConfig - see ASSETS.md for the
   artwork spec.
   ===================================================================== */

import { WALL, BANNER } from '../config/GameConfig.js';
import { remoteAssetIds } from '../core/RemoteAssets.js';
import * as Telemetry from '../core/Telemetry.js';


export default class LevelBanner {
  constructor(scene, { title, sponsored }) {
    this.scene = scene;
    this.sponsored = sponsored;

    const spec = sponsored ? BANNER.sponsored : BANNER.regular;
    const cx = WALL.leftInner + BANNER.clothW / 2;

    this._textureKey = sponsored ? 'ui_banner_sponsor' : 'ui_banner_level';

    this.container = scene.add.container(cx, 0).setDepth(20);

    this.container.add(
      scene.add.image(0, 0, this._textureKey)
        .setDisplaySize(BANNER.clothW, spec.h),
    );

    /* Sponsored banners are finished artwork - level number and sponsor
       branding are painted into the PNG - so nothing is drawn over them. */
    if (spec.drawText) {
      this.container.add(
        scene.add.text(0, spec.titleY, title, {
          fontFamily: 'system-ui, sans-serif',
          fontSize: `${spec.titleSize}px`,
          color: spec.titleColor,
          fontStyle: 'bold',
        }).setOrigin(0.5),
      );
    }

    this.halfH = spec.h / 2;
    this.seen = false;
    this.dead = false;
  }

  spawn(y) {
    this.y = y;
    this.container.y = y;
  }

  /** `step` = px of depth covered this frame. Returns true once the
      banner has first come fully into view, so the sponsored slow-mo can
      be timed to the banner actually being on screen rather than to the
      level counter ticking over somewhere below the fold. */
  update(step, viewH) {
    if (this.dead) return false;

    this.y -= step;
    this.container.y = this.y;

    if (this.y < -this.halfH) {
      this.destroy();
      return false;
    }

    if (!this.seen && this.y + this.halfH < viewH) {
      this.seen = true;
      /* Same moment that fires the sponsored slow-mo: the banner is now
         fully on screen. Reported only for dashboard-managed art - a
         bundled png has no asset id and nothing to report against. */
      const assetId = remoteAssetIds[this._textureKey];
      if (assetId) {
        this._impressionAssetId = assetId;
        Telemetry.startImpression(assetId, {
          meta: { sponsored: this.sponsored },
        });
      }
      return true;
    }
    return false;
  }

  destroy() {
    /* Closes the on-screen window opened in update(). Safe to call for a
       banner that never opened one, and safe if the start request has not
       come back yet - Telemetry holds it until the id arrives. */
    if (this._impressionAssetId) {
      Telemetry.endImpression(this._impressionAssetId);
      this._impressionAssetId = null;
    }
    this.dead = true;
    this.container.destroy();
  }
}
