/* =====================================================================
   The runner.

   Movement is integrated by hand rather than handed to Arcade Physics,
   for one specific reason: the sponsored slow-mo has to slow the runner
   through the exact same TimeScale value as the walls and obstacles.
   Phaser's physics timeScale is a separate clock from the scene's, and
   keeping the two in lockstep is fiddlier than just integrating against
   one shared dt - which is all this needs anyway.

   Two states. Note that neither is slower than the other: the walls have
   no friction, so there is ONE descent model and a tap steers without
   costing momentum. See RUNNER.fallGravity in GameConfig.
     CLINGING - riding a wall, still falling at the stage's terminal speed.
                The only state in which a tap does anything
     LAUNCHED - mid-arc between the walls. The push-off is purely
                horizontal, so descent continues at exactly the rate it
                was already at
   ===================================================================== */

import Phaser from 'phaser';
import { RUNNER, WALL } from '../config/GameConfig.js';
import Audio from '../core/AudioManager.js';
import GameSession from '../core/GameSession.js';
import * as Telemetry from '../core/Telemetry.js';

export const SIDE = { LEFT: -1, RIGHT: 1 };
export const STATE = { CLINGING: 'clinging', LAUNCHED: 'launched', DEAD: 'dead' };

export default class Runner {
  constructor(scene) {
    this.scene = scene;
    /* Each animation is its own texture (the pack ships one strip per
       state), so the initial texture is just the first state we show. */
    this.sprite = scene.add.sprite(0, RUNNER.anchorY, 'wall_slide');
    this.sprite.setScale(this._scaleFor('wall_slide'));
    this.sprite.setDepth(50);

    /* The art is not centred in its frame, so two offsets are derived
       once from the measured bounds in GameConfig:

       artOffsetX - how far to nudge the SPRITE so the visible character
                    lands on `this.x` rather than the frame centre
       wallReach  - from the character's centre to its wall-side edge,
                    which is what decides where a wall cling sits */
    const half = RUNNER.artFrameW / 2;
    this.artOffsetX = (half - RUNNER.artCenterX) * RUNNER.scale;
    this.wallReach = RUNNER.wallReach;

    this.reset();
  }

  reset() {
    this.side = SIDE.LEFT;
    this.state = STATE.CLINGING;
    this.vx = 0;

    /* Live tunable - DifficultyManager rewrites this per stage, which is
       what actually makes the world scroll faster: the runner holds a fixed
       screen position, so their descent speed IS the world scroll speed. */
    this.terminalSpeed = this.terminalSpeed || 620;
    this.jumpSpeedX = this.jumpSpeedX || RUNNER.jumpSpeedX;

    /* Start below terminal so a run eases up to speed instead of
       snapping to it the instant the player taps PLAY. */
    this.vy = this.terminalSpeed * RUNNER.startSpeedFactor;
    this.x = this._wallX(SIDE.LEFT);
    this.shielded = false;

    this.sprite.y = RUNNER.anchorY;
    this._face();
    this._syncSprite();
    this._play('wall_slide');
  }

  /** Screen x the runner's CENTRE rests at when clinging to `side`, set
      so the character's back edge lands exactly on the wall face. */
  _wallX(side) {
    return side === SIDE.LEFT
      ? WALL.leftInner + this.wallReach
      : WALL.rightInner - this.wallReach;
  }

  /** Sprite position for the current centre, compensating for the art
      sitting off-centre in its frame. Flipping mirrors the offset. */
  _syncSprite() {
    this.sprite.x = this.x
      + (this.side === SIDE.LEFT ? -this.artOffsetX : this.artOffsetX);
  }

  /* The single input. Only meaningful while clinging - taps mid-arc are
     ignored rather than queued, which keeps the timing honest. */
  jump() {
    if (this.state !== STATE.CLINGING) return;

    /* The discrete player action, not the physics consequence - fired here
       rather than on wall-arrival a moment later, which is just gravity
       finishing what this decided. */
    Telemetry.track('wall_switch', {
      from: this.side === SIDE.LEFT ? 'left' : 'right',
      depth: Math.round(GameSession.depth),
    });

    this.side = -this.side;
    this.state = STATE.LAUNCHED;
    this.vx = this.jumpSpeedX * this.side;

    /* vy is deliberately NOT touched. The push-off adds horizontal speed
       and nothing else, so descent continues at exactly the rate it was
       already at - a tap steers, it never costs momentum. */

    this._face();
    Audio.play('sfx_jump');
    /* Push-off animation, then settle into the falling loop for the rest
       of the arc rather than freezing on the last push-off frame. */
    this._play('wall_jump', 'fall');
  }

  update(dt) {
    if (this.state === STATE.DEAD) return 0;

    /* Gravity applies in BOTH states - the walls have no friction, so
       clinging is not a way to slow down. One descent model, one speed. */
    this.vy = Math.min(this.vy + RUNNER.fallGravity * dt, this.terminalSpeed);

    if (this.state === STATE.CLINGING) return this.vy * dt;

    /* LAUNCHED: gravity keeps pulling during the traverse, so the arc
       reads as a downward diagonal rather than a flat hop. */
    this.x += this.vx * dt;

    const target = this._wallX(this.side);
    const arrived = this.side === SIDE.RIGHT ? this.x >= target : this.x <= target;

    if (arrived) {
      this.x = target;
      this.vx = 0;
      this.state = STATE.CLINGING;
      Audio.play('sfx_land');
      this._play('wall_slide');
    }

    this._syncSprite();
    return this.vy * dt;
  }

  kill() {
    this.state = STATE.DEAD;
    this.vx = 0;
    Audio.play('sfx_death');
    this._play('death');
  }

  /** Collision box in screen space - narrower than the art, on purpose. */
  get bounds() {
    return new Phaser.Geom.Rectangle(
      this.x - RUNNER.bodyW / 2,
      RUNNER.anchorY - RUNNER.bodyH / 2,
      RUNNER.bodyW,
      RUNNER.bodyH,
    );
  }

  _face() {
    /* The pack's wall art is drawn with the wall on the character's RIGHT,
       so the unflipped sprite is the right-wall pose. Clinging to the left
       wall is the flipped one - not the other way round. */
    this.sprite.setFlipX(this.side === SIDE.LEFT);
  }

  /** Play `key`, then chain to `then` when it completes.

      The chain is guarded on state because a one-shot can finish after
      the runner has already moved on - land while wall_jump is still
      playing, say - and blindly starting `then` would stomp the
      animation the new state just started.

      Scale is reapplied on every switch, not just once, because
      different animations can be authored at very different native
      resolutions during the art migration - see RUNNER.animScale. */
  _play(key, then) {
    if (!this.scene.anims.exists(key)) return;

    this.sprite.play(key, true);
    this.sprite.setScale(this._scaleFor(key));
    if (!then || !this.scene.anims.exists(then)) return;

    const wantedState = this.state;
    this.sprite.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => {
      if (this.state === wantedState) {
        this.sprite.play(then, true);
        this.sprite.setScale(this._scaleFor(then));
      }
    });
  }

  _scaleFor(key) {
    return RUNNER.animScale[key] ?? RUNNER.scale;
  }
}
