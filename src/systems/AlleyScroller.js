/* =====================================================================
   The alley: two wall faces, and the city seen in the gap between them.

   The walls scroll vertically at full speed - they are what sells the
   descent. The city does NOT scroll at all. It is a single large vista,
   drawn once, never repeated: it is supposed to be far away, and far
   away things do not rush past you.

   Its only motion is a slight horizontal slide as the runner switches
   walls, with nearer bands sliding further than distant ones. Each band
   is near its native width, still comfortably wider than the alley gap,
   so there is room to slide and no edge can appear. See BACKDROP in
   GameConfig.js for why the bands are stacked at different Y positions
   rather than all drawn full-height at y=0.
   ===================================================================== */

import { H, WALL, BACKDROP, SRC_BACKDROP } from '../config/GameConfig.js';
import { makeSky } from '../art/SkyBackdrop.js';

export default class AlleyScroller {
  constructor(scene) {
    this.scene = scene;

    const innerW = WALL.rightInner - WALL.leftInner;
    this.centerX = WALL.leftInner + innerW / 2;
    this.halfSpan = innerW / 2;

    /* Sky is generated, not loaded - see art/SkyBackdrop.js. It sits
       behind every band below, at full screen size with no shift of its
       own (it has no features to move). */
    this.sky = makeSky(scene);

    /* Every band is sized and positioned by its own cfg.scale/y - see
       BACKDROP.layers for why. srcW/srcH default to SRC_BACKDROP but a
       layer can override them when it was authored at a different
       native size/aspect than the rest. They overhang the alley on both
       sides by design - the walls are opaque and drawn on top, so the
       overhang is never visible. */
    this.layers = BACKDROP.layers.map((cfg, i) => {
      const srcW = cfg.srcW ?? SRC_BACKDROP.w;
      const srcH = cfg.srcH ?? SRC_BACKDROP.h;
      const image = scene.add
        .image(this.centerX, cfg.y, cfg.key)
        .setOrigin(0.5, cfg.originY ?? 0)
        .setDisplaySize(srcW * cfg.scale, srcH * cfg.scale)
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
