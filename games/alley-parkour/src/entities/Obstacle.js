/* =====================================================================
   Wall-mounted obstacle - AC unit, pipe, or jutting sign.

   Bolted to one wall at one point in the scroll. The only way past it is
   to be on the OTHER wall when it reaches the runner's height. Purely
   lethal: v1 is dodge-only, there is no killing these.
   ===================================================================== */

import Phaser from 'phaser';
import { WALL, OBSTACLE } from '../config/GameConfig.js';
import { SIDE } from './Runner.js';

/* Picked at random per spawn. Add a key here and load it in PreloadScene
   to introduce a new hazard - nothing else needs to change. */
export const OBSTACLE_KINDS = ['obs_ac', 'obs_pipe', 'obs_dish', 'obs_fan'];

export default class Obstacle {
  constructor(scene) {
    this.scene = scene;
    this.sprite = scene.add.sprite(0, 0, OBSTACLE_KINDS[0]);
    this.sprite.setDepth(40);
    this.active = false;
    this.sprite.setVisible(false);
  }

  spawn(side, y, kind) {
    this.side = side;
    this.y = y;
    this.active = true;

    this.x = side === SIDE.LEFT
      ? WALL.leftInner + OBSTACLE.protrusion / 2
      : WALL.rightInner - OBSTACLE.protrusion / 2;

    this.sprite.setTexture(kind);
    /* Scaled to a fixed footprint rather than drawn at native texture
       size, so dropping in art of any resolution needs no code change. */
    this.sprite.setDisplaySize(OBSTACLE.drawW, OBSTACLE.drawH);
    /* Mirror so the mounting face always points into its own wall. */
    this.sprite.setFlipX(side === SIDE.RIGHT);
    this.sprite.setPosition(this.x, this.y);
    this.sprite.setVisible(true);
  }

  /** `step` is how far the world moved up this frame (px of descent). */
  update(step) {
    if (!this.active) return;
    this.y -= step;
    this.sprite.y = this.y;

    if (this.y < -OBSTACLE.bodyH) this.despawn();
  }

  despawn() {
    this.active = false;
    this.sprite.setVisible(false);
  }

  get bounds() {
    return new Phaser.Geom.Rectangle(
      this.x - OBSTACLE.bodyW / 2,
      this.y - OBSTACLE.bodyH / 2,
      OBSTACLE.bodyW,
      OBSTACLE.bodyH,
    );
  }
}
