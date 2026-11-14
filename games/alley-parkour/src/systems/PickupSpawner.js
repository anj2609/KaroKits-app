/* =====================================================================
   Weighted pickup spawner.

   Keeps clear of obstacles the same way the Flappy reference did -
   retry a few candidate positions and give up rather than force a spawn
   that would sit inside something lethal.
   ===================================================================== */

import Phaser from 'phaser';
import { H, WALL, PICKUP, OBSTACLE } from '../config/GameConfig.js';
import { PICKUP_TABLE, pickWeighted } from '../entities/Pickup.js';

const POOL_PER_TYPE = 6;
const SPAWN_BELOW = 300;
const MAX_ATTEMPTS = 8;

export default class PickupSpawner {
  constructor(scene) {
    this.scene = scene;

    /* One pool per concrete type - each type owns a different texture, so
       they are not interchangeable the way obstacles are. */
    this.pools = new Map();
    for (const entry of PICKUP_TABLE) {
      this.pools.set(
        entry.type,
        Array.from({ length: POOL_PER_TYPE }, () => new entry.type(scene)),
      );
    }

    this.reset();
  }

  reset() {
    this.pools.forEach((pool) => pool.forEach((p) => p.despawn()));
    this.sinceLast = 0;
    this.nextGap = 1200;
  }

  setStage(stage) {
    this.stage = stage;
  }

  update(step, dt, runner, magnetActive) {
    this.pools.forEach((pool) => {
      pool.forEach((p) => p.update(step, dt, runner, magnetActive));
    });

    this.sinceLast += step;
    if (this.sinceLast < this.nextGap) return;

    this.sinceLast = 0;
    this.nextGap = this.stage.pickupGap * (0.75 + Math.random() * 0.5);
    this._spawnOne();
  }

  _spawnOne() {
    const Type = pickWeighted(PICKUP_TABLE);
    const free = this.pools.get(Type).find((p) => !p.active);
    if (!free) return;

    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      const x = Phaser.Math.Between(
        WALL.leftInner + PICKUP.size,
        WALL.rightInner - PICKUP.size,
      );
      const y = H + SPAWN_BELOW + Math.random() * 200;
      if (this._isClear(x, y)) {
        free.spawn(x, y);
        return;
      }
    }
  }

  _isClear(x, y) {
    const pad = OBSTACLE.bodyH;
    return !this.scene.obstacles.active.some(
      (o) => Math.abs(o.y - y) < pad && Math.abs(o.x - x) < OBSTACLE.bodyW,
    );
  }

  get active() {
    const out = [];
    this.pools.forEach((pool) => pool.forEach((p) => { if (p.active) out.push(p); }));
    return out;
  }
}
