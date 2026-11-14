/* =====================================================================
   Reads the stage table and pushes the numbers out. Owns no tuning of
   its own - every value it applies comes from DifficultyStages.js.
   ===================================================================== */

import { stageForLevel } from '../config/DifficultyStages.js';
import GameSession from '../core/GameSession.js';

export default class DifficultyManager {
  constructor(scene) {
    this.scene = scene;
    this.stage = null;

    this._onLevel = (level) => this.apply(level);
    GameSession.on('level', this._onLevel);
    this.apply(GameSession.level);
  }

  apply(level) {
    const stage = stageForLevel(level);
    if (stage === this.stage) return;
    this.stage = stage;

    /* The runner holds a fixed screen position, so their descent speed is
       what the player reads as world scroll speed. With no wall friction
       there is only one speed to set: the terminal cap gravity pulls toward. */
    this.scene.runner.terminalSpeed = stage.scrollSpeed;

    /* The jump scales with it. Without this the crossing time stays fixed
       while the reaction window shrinks, and past ~1100px/s the game is
       mathematically unsurvivable. */
    this.scene.runner.jumpSpeedX = stage.jumpSpeedX;

    this.scene.obstacles.setStage(stage);
    this.scene.pickups.setStage(stage);
  }

  destroy() {
    GameSession.off('level', this._onLevel);
  }
}
