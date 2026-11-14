/* =====================================================================
   Ad art, resolved through AdForge.

   The game lists its ad-able sprites in adforge/adforge-game.json (level
   and sponsor banners, the power-ups, the obstacles). In the game hub,
   AdForge's library (window.AdForge, injected by the hub) knows which of
   them carry an ad right now. boot() waits for it - at most ~1.5 s, and
   after the first run the answer comes from cache at once - then patches
   Phaser's loader so every this.load.image(key, ...) gets the ad for that
   key instead of the bundled PNG. Nothing in the scenes changes.

   Fails soft, always: outside the hub, offline, or with no ad booked,
   AdForge is absent or has no ads, and the game loads its own art exactly
   as before. boot() never rejects.

   Exports kept from the earlier Game-Dev integration so the rest of the
   game reads the same names:
     remoteAssets      texture key -> ad image (data: URL) for keys with an ad
     remoteAssetIds    texture key -> id for impression telemetry (empty now:
                       AdForge has no impression reporting yet)
     isSponsorActive() true when a sponsor banner ad is booked, which turns
                       on the sponsored milestone (bigger banner + slow-mo)
   ===================================================================== */

import Phaser from 'phaser';

/* Every texture key that AdForge may swap. Must match adforge/adforge-game.json. */
export const AD_SPRITES = [
  'ui_banner_level', 'ui_banner_sponsor',
  'icon_energy', 'icon_magnet',
  'obs_ac', 'obs_pipe', 'obs_dish', 'obs_fan',
];

export const remoteAssets = {};
export const remoteAssetIds = {};

/** Await this before constructing the Phaser.Game instance. */
export async function boot() {
  const af = typeof window !== 'undefined' ? window.AdForge : null;
  if (!af) return;
  try {
    await af.ready();
    af.patchPhaser(Phaser);
    for (const key of AD_SPRITES) {
      if (af.has(key)) remoteAssets[key] = af.sprite(key);
    }
  } catch (e) {
    /* fail open: the bundled art loads */
  }
}

/** A sponsor banner ad is booked in AdForge: sponsored milestones are on. */
export function isSponsorActive() {
  return Boolean(remoteAssets.ui_banner_sponsor);
}
