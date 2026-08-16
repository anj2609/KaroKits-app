/* =====================================================================
   The alley: two wall faces, and the city seen in the gap between them.

   The walls scroll vertically at full speed - they are what sells the
   descent. The city does NOT scroll at all. It is a single large vista,
   drawn once, never repeated: it is supposed to be far away, and far
   away things do not rush past you.

   Its only motion is a slight horizontal slide as the runner switches
   walls, with nearer bands sliding further than distant ones. Because
   the art is scaled to fill the screen height it ends up much wider than
   the alley gap, so there is ample room to slide and no edge can appear.
   ===================================================================== */

import { H, WALL, BACKDROP, SRC_BACKDROP } from '../config/GameConfig.js';

export default class AlleyScroller {
  constructor(scene) {
    this.scene = scene;

    const innerW = WALL.rightInner - WALL.leftInner;
    this.centerX = WALL.leftInner + innerW / 2;
    this.halfSpan = innerW / 2;

    const scale = BACKDROP.scale;
    const fullW = SRC_BACKDROP.w * scale;
    const fullH = SRC_BACKDROP.h * scale;

    /* Every band is the same size and origin, stacked back to front. They
       overhang the alley on both sides by design - the walls are opaque
       and drawn on top, so the overhang is never visible. */
    this.layers = BACKDROP.layers.map((cfg, i) => {
      const image = scene.add
        .image(this.centerX, 0, cfg.key)
        .setOrigin(0.5, 0)
        .setDisplaySize(fullW, fullH)
        .setDepth(i);
      return { image, cfg, baseX: this.centerX };
    });

    this.leftWall = scene.add
      .tileSprite(0, 0, WALL.thickness, H, 'alley_wall')
      .setOrigin(0, 0)
      .setDepth(10);

    this.rightWall = scene.add
      .tileSprite(WALL.rightInner, 0, WALL.thickness, H, 'alley_wall')
      .setOrigin(0, 0)
      .setDepth(10)
      .setFlipX(true);

    this.shift = 0;
  }

  /** `step` = px of depth this frame, walls only. `runnerX` drives the
      horizontal parallax; `dt` is scaled time, so the easing slows with
      everything else during the sponsored slow-mo. */
  update(step, runnerX, dt) {
    this.leftWall.tilePositionY -= step;
    this.rightWall.tilePositionY -= step;

    /* -1 on the left wall, +1 on the right. */
    const target = (runnerX - this.centerX) / this.halfSpan;
    this.shift += (target - this.shift) * Math.min(1, BACKDROP.shiftLerp * dt);

    for (const { image, cfg, baseX } of this.layers) {
      /* Negative: moving right should push the backdrop left, the way a
         real vista slides against you when you step sideways. */
      image.x = baseX - this.shift * cfg.shiftX;
    }
  }

  reset() {
    this.leftWall.tilePositionY = 0;
    this.rightWall.tilePositionY = 0;
    this.shift = 0;
    for (const { image, baseX } of this.layers) image.x = baseX;
  }
}
