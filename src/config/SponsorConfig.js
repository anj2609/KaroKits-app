/* =====================================================================
   Sponsor / ad config.

   Stands in for remote config, same pattern as the Brick Breaker MVP.
   Swap the source for Firebase Remote Config later and nothing
   downstream changes.

   Note what a sponsor swap now involves: TWO ARTWORK FILES, not a
   string. The sponsored banner is finished artwork with the branding
   painted in, and the power-up is the sponsor's product. So this object
   holds the swap POINTERS and the timing - it no longer holds any
   sponsor-facing copy, because nothing renders text any more.
   ===================================================================== */

export const SPONSOR = {
  /** Every Nth level is a sponsored milestone (slow-mo + branded banner). */
  milestoneEvery: 4,

  /** Texture key for the Shield power-up, which is always the sponsor's
      product. Repoint to change which product it is. */
  brandedIcon: 'icon_energy',
};

/* Preview a different milestone cadence without touching code. */
try {
  const every = parseInt(new URLSearchParams(location.search).get('every'), 10);
  if (every > 0) SPONSOR.milestoneEvery = every;
} catch (e) { /* no query string available - fine */ }

export function isSponsoredLevel(level) {
  return level > 0 && level % SPONSOR.milestoneEvery === 0;
}

/* The sponsored milestone window, per the brief: drop to ~35% speed for
   ~1.5s so the banner is actually seen, then ramp back. Never a hard
   pause - it doubles as a breather in the difficulty curve. */
export const SLOWMO = {
  scale: 0.35,
  rampInSec: 0.25,
  holdMs: 1500,
  rampOutSec: 0.5,
};
