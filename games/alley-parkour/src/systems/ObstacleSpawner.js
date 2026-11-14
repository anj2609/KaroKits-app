/* =====================================================================
   Spawns wall obstacles below the viewport on a depth-based cadence.

   Depth-based, not time-based, on purpose: spacing then stays honest
   when the world speeds up or drops into sponsored slow-mo. A timer
   would bunch obstacles up during slow-mo and thin them out at speed.
   ===================================================================== */

import { H, RUNNER, OBSTACLE } from '../config/GameConfig.js';
import Obstacle, { OBSTACLE_KINDS } from '../entities/Obstacle.js';
import { SIDE } from '../entities/Runner.js';

const POOL_SIZE = 14;
const SPAWN_BELOW = 260;      // px below the bottom edge

/* Slack on top of the physically-minimum gap, so a dodge is not
   frame-perfect. Roughly a fifth of a second at stage-0 speed. */
const REACTION_MARGIN = 120;

/* Consecutive obstacles on the SAME wall need no crossing - the player
   simply stays put - so they only have to not overlap. This is far
   smaller than the opposite-wall floor, which is what lets same-wall
   runs get genuinely tight at high stages. */
const SAME_SIDE_MIN = OBSTACLE.drawH + 70;

/* Sides are chosen at random, but a long run on one wall is dead air:
   the player stops reading and just waits. Capped at three. */
const MAX_SAME_RUN = 3;

export default class ObstacleSpawner {
  constructor(scene) {
    this.scene = scene;
    this.pool = Array.from({ length: POOL_SIZE }, () => new Obstacle(scene));
    this.reset();
  }

  reset() {
    this.pool.forEach((o) => o.despawn());
    this.sinceLast = 0;
    this.nextGap = 700;
    this.hold = 0;
    this.lastSide = SIDE.RIGHT;
    this.nextSide = SIDE.LEFT;
    this.sameRun = 1;
  }

  setStage(stage) {
    this.stage = stage;
  }

  /** Hold off spawning for `px` of depth, so something else (a banner)
      can own that stretch of alley uncontested.

      This is a SEPARATE countdown rather than an inflated `nextGap`, and
      that matters: `nextGap` is only re-rolled after a successful spawn,
      so raising it to cover a clearance meant that if the clearance was
      ever longer than the interval between calls, no spawn could happen,
      nothing re-rolled it, and obstacles stopped forever. `hold` drains
      unconditionally every frame, so it always runs out. */
  clearGap(px) {
    this.hold = Math.max(this.hold, px);
  }

  /** `step` = px of depth covered this frame. */
  update(step) {
    this.pool.forEach((o) => o.update(step));

    /* Freeze spacing during a clearance rather than resetting it. Zeroing
       `sinceLast` here restarted the count on every banner, so if a level
       was shorter than clearance + gap the counter never reached the gap
       and obstacles starved out. Freezing preserves progress, so the
       clearance only ever delays the next obstacle - it cannot cancel it. */
    if (this.hold > 0) {
      this.hold -= step;
      return;
    }

    this.sinceLast += step;
    if (this.sinceLast < this.nextGap) return;

    this.sinceLast = 0;
    this._spawnOne();
    this._rollNextGap();
  }

  /* The smallest vertical gap between two OPPOSITE-wall obstacles that a
     player can actually get through.

     While the runner crosses the alley the world keeps moving, so the
     next obstacle has already travelled `speed * crossSeconds` closer by
     the time they land. Add the obstacle's own height, since it has to
     clear completely, plus a margin for human reaction time.

     Without this floor the stage table produces impossible patterns: at
     stage 30 a 540px gap needs 738px to be survivable. */
  get minOppositeGap() {
    const crossSeconds = RUNNER.crossSecondsAt(this.stage.jumpSpeedX);
    return this.stage.scrollSpeed * crossSeconds
      + OBSTACLE.bodyH
      + REACTION_MARGIN;
  }

  /* The next side is chosen HERE rather than at spawn time, because the
     required gap depends on it: crossing the alley needs a big floor,
     staying on the same wall needs almost none. */
  _rollNextGap() {
    const s = this.stage;
    this.nextSide = this._rollSide();

    const rolled = s.obstacleGap + (Math.random() * 2 - 1) * s.obstacleJitter;
    const floor = this.nextSide === this.lastSide
      ? SAME_SIDE_MIN
      : this.minOppositeGap;

    /* Applied after jitter - jitter must never push a gap below the
       floor, or an impossible pattern reappears at random. */
    this.nextGap = Math.max(rolled, floor);
  }

  /* A straight coin flip. An earlier version alternated 80% of the time
     on the theory that a repeat wall "wastes" a spawn - which was wrong.
     Near-perfect alternation turns the game into a metronome: tap, tap,
     tap, with nothing to read. A repeat is a real decision, because the
     player has to recognise that the correct move is NOT to tap. */
  _rollSide() {
    if (this.sameRun >= MAX_SAME_RUN) return -this.lastSide;
    return Math.random() < 0.5 ? this.lastSide : -this.lastSide;
  }

  _spawnOne() {
    const side = this.nextSide;
    this.sameRun = side === this.lastSide ? this.sameRun + 1 : 1;
    this.lastSide = side;

    const y = H + SPAWN_BELOW;
    this._place(side, y);

    /* At higher stages, sometimes stagger a second obstacle on the
       opposite wall - close enough to force a committed dodge, but never
       closer than the runner can physically cross. The old fixed 300px
       was undodgeable at every stage. */
    if (Math.random() < this.stage.doubleChance) {
      const offset = this.minOppositeGap + Math.random() * 140;
      this._place(-side, y + offset);

      /* Both bookkeeping updates below are essential. The pair's SECOND
         obstacle is now the deepest one placed, so:
           - it, not the first, is what the next spawn must clear, hence
             rewinding the counter by `offset`
           - it, not the first, is what the next side should alternate
             from
         Without these the following obstacle was scheduled from the
         first of the pair and landed on the same wall as the second,
         frequently overlapping it outright. */
      this.sinceLast = -offset;
      this.lastSide = -side;
      this.sameRun = 1;
    }
  }

  _place(side, y) {
    const free = this.pool.find((o) => !o.active);
    if (!free) return;
    const kind = OBSTACLE_KINDS[(Math.random() * OBSTACLE_KINDS.length) | 0];
    free.spawn(side, y, kind);
  }

  get active() {
    return this.pool.filter((o) => o.active);
  }
}
