/* =====================================================================
   The run.

   Frame order matters here and is deliberate:
     1. advance the shared TimeScale
     2. integrate the runner -> this frame's descent `step`
     3. move the world by that same `step`
     4. collide

   Everything downstream of (2) consumes one number, so the world can
   never drift out of sync with the runner - including mid slow-mo.
   ===================================================================== */

import Phaser from 'phaser';
import { RUNNER, PICKUP } from '../config/GameConfig.js';
import TimeScale from '../core/TimeScale.js';
import GameSession from '../core/GameSession.js';
import Audio from '../core/AudioManager.js';
import * as Telemetry from '../core/Telemetry.js';
import Runner from '../entities/Runner.js';
import AlleyScroller from '../systems/AlleyScroller.js';
import ObstacleSpawner from '../systems/ObstacleSpawner.js';
import PickupSpawner from '../systems/PickupSpawner.js';
import DifficultyManager from '../systems/DifficultyManager.js';
import MilestoneManager from '../systems/MilestoneManager.js';
import { ShieldPickup } from '../entities/Pickup.js';

/* AdForge analytics (window.AdForge, injected by the hub). Feature-checked
   and wrapped: a missing or older SDK, or a throw inside it, never reaches
   the game. Exposure of the ad sprites is tracked by the SDK itself
   through patchPhaser, so only the game-level events are sent here. */
function adforge(method, ...args) {
  try {
    const af = typeof window !== 'undefined' ? window.AdForge : null;
    if (af && typeof af[method] === 'function') af[method](...args);
  } catch (e) { /* never break the run */ }
}

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    TimeScale.reset();
    GameSession.reset();
    Audio.attach(this);
    Audio.playMusic('music_game');

    /* Not awaited - the run starts now regardless. Anything reported
       before the session id lands is dropped rather than queued, which
       for a banner one level in is not a real loss. */
    Telemetry.startSession();
    this.runStartedAt = Date.now();

    this.alley = new AlleyScroller(this);
    this.runner = new Runner(this);
    this.obstacles = new ObstacleSpawner(this);
    this.pickups = new PickupSpawner(this);

    /* Constructed after the systems they configure. */
    this.difficulty = new DifficultyManager(this);
    this.milestones = new MilestoneManager(this);

    this.magnetUntil = 0;
    this.shieldFx = this.add.circle(0, RUNNER.anchorY, 70, 0x5ad1ff, 0.22)
      .setDepth(49).setVisible(false);

    this.input.on('pointerdown', () => this.runner.jump());
    this.input.keyboard.on('keydown-SPACE', () => this.runner.jump());

    this.scene.launch('Hud');
    GameSession.running = true;

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.difficulty.destroy();
      this.milestones.destroy();
    });
  }

  update(time, delta) {
    if (!GameSession.running) return;

    TimeScale.update(delta);
    const dt = TimeScale.dt(delta);

    /* The runner's descent this frame IS the world's scroll distance. */
    const step = this.runner.update(dt);

    this.alley.update(step, this.runner.x, dt);
    this.obstacles.update(step);
    this.milestones.update(step);

    const magnetActive = time < this.magnetUntil;
    this.pickups.update(step, dt, this.runner, magnetActive);

    GameSession.addDepth(step);

    this.shieldFx.setVisible(this.runner.shielded);
    this.shieldFx.x = this.runner.x;

    this._collide();
  }

  _collide() {
    const body = this.runner.bounds;

    for (const o of this.obstacles.active) {
      if (!Phaser.Geom.Rectangle.Overlaps(body, o.bounds)) continue;

      /* Only lethal on the wall the runner is actually on. Mid-arc the
         runner is between walls, so a hit means they launched into it. */
      if (this.runner.shielded) {
        this.runner.shielded = false;
        o.despawn();
        Audio.play('sfx_shield_break');
        this.cameras.main.flash(180, 90, 200, 255);
        continue;
      }
      this._die();
      return;
    }

    for (const p of this.pickups.active) {
      if (!Phaser.Geom.Rectangle.Overlaps(body, p.bounds)) continue;
      p.collect(this);
      p.despawn();
    }
  }

  _die() {
    this.runner.kill();
    GameSession.running = false;
    this.cameras.main.shake(240, 0.012);
    this.time.delayedCall(700, () => {
      this.scene.stop('Hud');
      this.scene.start('Menu', { showResult: true });
    });
    GameSession.end();

    adforge('track', 'run_end', {
      score: GameSession.score,
      dur_ms: Date.now() - this.runStartedAt,
      reason: 'crash',
    });

    /* Must fire before endSession() below - track() is a no-op once that
       has nulled the session id, and this is the one interaction that
       genuinely cannot be reported late. */
    Telemetry.track('death', {
      score: GameSession.score,
      level: GameSession.level,
      coins: GameSession.coins,
    });

    /* Closes any banner still on screen before ending the session, so a
       run that dies mid-banner does not leave an impression open with a
       null duration. */
    Telemetry.endSession();
  }

  /* --- pickup callbacks --- */

  onCoin() {
    GameSession.addCoin();
    Audio.play('sfx_coin');
    Telemetry.track('pickup', { kind: 'coin' });
  }

  onShield() {
    this.runner.shielded = true;
    Audio.play('sfx_powerup');
    Telemetry.track('pickup', { kind: 'shield' });
    /* The shield is drawn as the sponsor's energy drink: icon_energy by
       default, SponsorConfig.brandedIcon in general. */
    adforge('adEvent', ShieldPickup.icon, 'collected');
  }

  onMagnet() {
    this.magnetUntil = this.time.now + PICKUP.magnetDurationMs;
    Audio.play('sfx_powerup');
    Telemetry.track('pickup', { kind: 'magnet' });
  }
}
