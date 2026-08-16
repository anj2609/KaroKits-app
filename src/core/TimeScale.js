/* =====================================================================
   THE shared time scale.

   The design brief is explicit about this: the sponsored slow-mo must
   affect every moving system through ONE value - wall scroll, obstacle
   scroll, pickups, and the runner's own jump/fall integration. If each
   system slowed itself independently, jump timing would drift out of
   sync with what the player sees on screen during the slowdown.

   So nothing in this game reads `delta` directly. Everything asks this
   module for a scaled dt, and the sponsor moment only has to move one
   number to slow the entire world coherently.
   ===================================================================== */

const TimeScale = {
  value: 1,

  _target: 1,
  _rampPerSec: 0,

  /** Seconds of scaled time for this frame. `delta` is Phaser's raw ms. */
  dt(delta) {
    return (delta / 1000) * this.value;
  },

  /** Ease toward `target` over `seconds` (0 = snap). */
  rampTo(target, seconds = 0) {
    this._target = target;
    this._rampPerSec = seconds > 0
      ? Math.abs(target - this.value) / seconds
      : Infinity;
  },

  set(v) {
    this.value = v;
    this._target = v;
    this._rampPerSec = 0;
  },

  reset() {
    this.set(1);
  },

  /** Called once per frame, before any system integrates. */
  update(delta) {
    if (this.value === this._target) return;

    const step = this._rampPerSec * (delta / 1000);
    if (!isFinite(step) || Math.abs(this._target - this.value) <= step) {
      this.value = this._target;
    } else {
      this.value += Math.sign(this._target - this.value) * step;
    }
  },
};

export default TimeScale;
