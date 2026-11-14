/* =====================================================================
   Level banners + the sponsored slow-mo moment.

   Banners are rigged across the alley as world objects and scroll up
   past the runner. That part is always on.

   SPONSOR BANNERS AND THE SLOW-MO ARE DASHBOARD-DRIVEN: spawn() below
   goes sponsored only on a level that both lands on the cadence
   (isSponsoredLevel) AND has an active banner_sponsor asset resolved by
   RemoteAssets (isSponsorActive). No dashboard upload means
   isSponsorActive() is false and every level gets the plain banner,
   exactly as before this was wired up - there is no separate on/off
   switch to remember to flip. When sponsored: a bigger banner, and the
   ONE shared TimeScale easing down to ~35% so it is actually read, then
   ramping back. Never a hard pause. The slow-mo is triggered by the
   BANNER COMING INTO VIEW, not by the level counter ticking over, since
   the level can change while the banner is still below the fold.
   ===================================================================== */

import { H, SCORING } from '../config/GameConfig.js';
import TimeScale from '../core/TimeScale.js';
import GameSession from '../core/GameSession.js';
import Audio from '../core/AudioManager.js';
import LevelBanner from '../entities/LevelBanner.js';
import { SLOWMO, isSponsoredLevel } from '../config/SponsorConfig.js';
import { isSponsorActive } from '../core/RemoteAssets.js';

/* Spawn just below the fold so the banner arrives promptly after the
   level ticks over rather than trailing it by a visible beat. */
const SPAWN_BELOW = 140;

/* Depth of alley kept free of obstacles around a banner - enough for the
   banner plus breathing room on either side.

   These MUST stay well under one level's depth. A clearance approaching
   a full level would be re-applied before the previous one drained, and
   obstacles would thin out to nothing. The check below fails loudly in
   development rather than leaving that to be discovered in play. */
const LEVEL_DEPTH = SCORING.pxPerPoint * SCORING.pointsPerLevel;
const CLEAR_REGULAR = 550;
const CLEAR_SPONSORED = 950;

if (CLEAR_SPONSORED > LEVEL_DEPTH * 0.5) {
  console.warn(
    `[MilestoneManager] banner clearance ${CLEAR_SPONSORED}px is large `
    + `relative to a ${LEVEL_DEPTH}px level - obstacles will thin out.`,
  );
}

export default class MilestoneManager {
  constructor(scene) {
    this.scene = scene;
    this.banners = [];

    this._onLevel = (level) => this.spawn(level);
    GameSession.on('level', this._onLevel);
  }

  spawn(level) {
    if (level <= 0) return;

    /* Sponsored only when BOTH the cadence says so and the dashboard has
       an active banner_sponsor asset - no active asset means this is
       always false, so an unconfigured game behaves exactly as it did
       before this was wired up. */
    const sponsored = isSponsoredLevel(level) && isSponsorActive();
    const banner = new LevelBanner(this.scene, {
      title: `LEVEL ${level}`,
      sponsored,
    });

    /* The stinger plays from _slowMo(), not here - spawn() fires the
       instant the level changes, while the banner is still below the
       fold and the world is at full speed and full music volume. Firing
       the sound here meant it had usually already finished by the time
       the world actually went quiet enough to hear it. */
    banner.spawn(H + SPAWN_BELOW);
    this.banners.push(banner);

    /* Keep obstacles off the banner. Two reasons: a hazard half-hidden
       behind a banner is unfair, and the sponsored beat is supposed to
       read as a breather in the difficulty curve. */
    this.scene.obstacles.clearGap(sponsored ? CLEAR_SPONSORED : CLEAR_REGULAR);
  }

  update(step) {
    for (let i = this.banners.length - 1; i >= 0; i--) {
      const banner = this.banners[i];
      const justSeen = banner.update(step, H);

      if (justSeen && banner.sponsored) this._slowMo();
      if (banner.dead) this.banners.splice(i, 1);
    }
  }

  _slowMo() {
    TimeScale.rampTo(SLOWMO.scale, SLOWMO.rampInSec);

    /* Stinger and music duck fire together, exactly when the slow-mo
       starts - not when the level ticks over. The duck is what actually
       makes the stinger legible: at full music volume it was getting
       buried, since sfx_milestone has no room to sit above a full mix. */
    Audio.play('sfx_milestone');
    Audio.duckMusic(
      this.scene,
      SLOWMO.rampInSec * 1000,
      SLOWMO.holdMs,
      SLOWMO.rampOutSec * 1000,
    );

    /* Timed on the real clock: the window should last the same wall-clock
       duration regardless of how slow the world currently is. */
    this.scene.time.delayedCall(SLOWMO.holdMs, () => {
      TimeScale.rampTo(1, SLOWMO.rampOutSec);
    });
  }

  destroy() {
    GameSession.off('level', this._onLevel);
    this.banners.forEach((b) => b.destroy());
    this.banners = [];
  }
}
