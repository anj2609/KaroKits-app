/* =====================================================================
   Run state + the event bus everything else listens on.

   Deliberately decoupled: the HUD, difficulty manager, and milestone
   banner all react to events here rather than reaching into GameScene.
   ===================================================================== */

import Phaser from 'phaser';
import { SCORING } from '../config/GameConfig.js';

class GameSession extends Phaser.Events.EventEmitter {
  constructor() {
    super();
    this.reset();
    this.best = this._loadBest();
  }

  reset() {
    this.depth = 0;         // px descended
    this.score = 0;
    this.level = 0;
    this.coins = 0;
    this.running = false;
  }

  /** Called by GameScene each frame with the scaled distance descended. */
  addDepth(px) {
    this.depth += px;

    const score = Math.floor(this.depth / SCORING.pxPerPoint);
    if (score === this.score) return;

    this.score = score;
    this.emit('score', this.score);

    const level = Math.floor(this.score / SCORING.pointsPerLevel);
    if (level !== this.level) {
      this.level = level;
      this.emit('level', this.level);
    }
  }

  addCoin(n = 1) {
    this.coins += n;
    this.emit('coins', this.coins);
  }

  end() {
    this.running = false;
    if (this.score > this.best) {
      this.best = this.score;
      this._saveBest(this.best);
    }
  }

  /* Storage throws in Safari private mode and inside sandboxed ad
     iframes - exactly where a playable ad runs - so every access is
     guarded and silently degrades to in-memory. */
  _loadBest() {
    try {
      return parseInt(localStorage.getItem('alleyparkour.best'), 10) || 0;
    } catch (e) {
      return 0;
    }
  }

  _saveBest(v) {
    try {
      localStorage.setItem('alleyparkour.best', String(v));
    } catch (e) { /* in-memory only for this session */ }
  }
}

export default new GameSession();
