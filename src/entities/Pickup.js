/* =====================================================================
   Pickup base + the v1 types.

   Shape borrowed from the Flappy reference: one abstract type with a
   `collect` hook, and a weighted spawner that never needs to know what
   any given pickup actually does. Adding a v2 power-up means adding a
   class and a weight row, nothing else.
   ===================================================================== */

import Phaser from 'phaser';
import { PICKUP } from '../config/GameConfig.js';

export default class Pickup {
  /** Subclasses set these. `size` is the on-screen footprint, so the
      source art can be any resolution - and coins can be smaller than
      power-ups, which matters for readability at speed. */
  static key = 'pickup';
  static icon = null;         // subclasses must set a loaded texture key
  static size = PICKUP.size;
  /** Optional looping animation key. Static art if null. */
  static anim = null;

  constructor(scene) {
    const Type = this.constructor;
    this.scene = scene;
    this.size = Type.size;

    /* A Sprite is only needed when there is an animation to play; a plain
       Image is cheaper for the static ones. */
    this.sprite = Type.anim
      ? scene.add.sprite(0, 0, Type.icon)
      : scene.add.image(0, 0, Type.icon);

    this.sprite.setDisplaySize(this.size, this.size);
    this.sprite.setDepth(45);
    this.sprite.setVisible(false);
    this.active = false;
  }

  spawn(x, y) {
    const Type = this.constructor;
    this.x = x;
    this.y = y;
    this.active = true;
    this.sprite.setPosition(x, y).setVisible(true);

    /* Restarted per spawn so recycled pickups do not all share one phase
       and spin in lockstep down the alley. */
    if (Type.anim && this.scene.anims.exists(Type.anim)) {
      this.sprite.play(Type.anim, true);
      this.sprite.anims.setProgress(Math.random());
    }
  }

  update(step, dt, runner, magnetActive) {
    if (!this.active) return;

    this.y -= step;

    /* Magnet: pull toward the runner once inside its radius. */
    if (magnetActive) {
      const dx = runner.x - this.x;
      const dy = runner.sprite.y - this.y;
      const dist = Math.hypot(dx, dy);
      if (dist < PICKUP.magnetRadius && dist > 1) {
        const pull = PICKUP.magnetPullSpeed * dt;
        this.x += (dx / dist) * pull;
        this.y += (dy / dist) * pull;
      }
    }

    this.sprite.setPosition(this.x, this.y);
    if (this.y < -this.size) this.despawn();
  }

  despawn() {
    this.active = false;
    this.sprite.setVisible(false);
  }

  get bounds() {
    return new Phaser.Geom.Rectangle(
      this.x - this.size / 2,
      this.y - this.size / 2,
      this.size,
      this.size,
    );
  }

  /** Override. `scene` owns the power-up state. */
  collect(scene) {} // eslint-disable-line no-unused-vars
}

/* Coins are common and small; power-ups are rarer and read as a bigger
   prize, so they get more screen space. */
export class CoinPickup extends Pickup {
  static key = 'coin';
  static icon = 'coin_spin';
  static anim = 'coin_spin';
  static size = 60;
  /* Position is passed on so the collect burst plays where the coin was,
     not where the runner is. */
  collect(scene) { scene.onCoin(this.x, this.y); }
}

/* The shield power-up is always drawn as the sponsor's product - there is
   no generic shield variant. The effect is unchanged (absorb one hit);
   only the art carries the branding. SponsorConfig.brandedIcon can still
   repoint this at a different product for a different sponsor. */
export class ShieldPickup extends Pickup {
  static key = 'shield';
  static icon = 'icon_energy';
  static size = 88;
  collect(scene) { scene.onShield(); }
}

export class MagnetPickup extends Pickup {
  static key = 'magnet';
  static icon = 'icon_magnet';
  static size = 88;
  collect(scene) { scene.onMagnet(); }
}

/* Weighted table - coins are common, power-ups are the treat. */
export const PICKUP_TABLE = [
  { type: CoinPickup, weight: 70 },
  { type: ShieldPickup, weight: 16 },
  { type: MagnetPickup, weight: 14 },
];

export function pickWeighted(table) {
  const total = table.reduce((s, e) => s + e.weight, 0);
  let r = Math.random() * total;
  for (const entry of table) {
    r -= entry.weight;
    if (r <= 0) return entry.type;
  }
  return table[table.length - 1].type;
}
