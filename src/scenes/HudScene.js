/* =====================================================================
   HUD, in a scene of its own so gameplay never has to think about UI
   layering or reset it between runs.

   One bar across the top: coins on the left, depth on the right. The
   active-power-up badge sits below it rather than inside, so the bar's
   layout never shifts when a power-up is picked up.

   Level banners deliberately do NOT live here - they are rigged across
   the alley as world objects that scroll past the runner. See
   entities/LevelBanner.js.
   ===================================================================== */

import Phaser from 'phaser';
import { W, HUD } from '../config/GameConfig.js';
import GameSession from '../core/GameSession.js';
import { ShieldPickup } from '../entities/Pickup.js';
import { makeHudBarTexture, makeHudChipTexture } from '../art/HudBar.js';

const FONT = 'system-ui, sans-serif';

export default class HudScene extends Phaser.Scene {
  constructor() {
    super('Hud');
  }

  create() {
    makeHudBarTexture(this);
    makeHudChipTexture(this);

    const cx = W / 2;
    const cy = HUD.barY;
    const left = cx - HUD.barW / 2;
    const right = cx + HUD.barW / 2;

    this.add.image(cx, cy, 'hud_panel');

    /* --- coins, left --- */
    this.add.image(left + 52, cy, 'coin_spin', 0).setDisplaySize(46, 46);
    this.coinText = this.add.text(left + 84, cy, '0', {
      fontFamily: FONT, fontSize: '38px', color: '#ffd479', fontStyle: 'bold',
    }).setOrigin(0, 0.5);

    /* --- depth, right --- */
    this.scoreText = this.add.text(right - 46, cy - 8, '0', {
      fontFamily: FONT, fontSize: '48px', color: '#ffffff', fontStyle: 'bold',
    }).setOrigin(1, 0.5);

    this.add.text(right - 46, cy + 26, 'DEPTH', {
      fontFamily: FONT, fontSize: '17px', color: '#7d8bab',
    }).setOrigin(1, 0.5);

    /* --- active power-up badge, below the bar --- */
    this.badge = this.add.container(right - 44, cy + HUD.barH / 2 + 52);
    this.badge.add(this.add.image(0, 0, 'hud_chip'));
    this.badge.add(
      this.add.image(0, 0, ShieldPickup.icon).setDisplaySize(50, 50),
    );
    this.badge.setVisible(false);

    this._onScore = (s) => this.scoreText.setText(String(s));
    this._onCoins = (c) => this.coinText.setText(String(c));

    GameSession.on('score', this._onScore);
    GameSession.on('coins', this._onCoins);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      GameSession.off('score', this._onScore);
      GameSession.off('coins', this._onCoins);
    });
  }

  update() {
    const game = this.scene.get('Game');
    if (!game || !game.runner) return;

    const on = game.runner.shielded;
    if (on === this._badgeOn) return;

    /* Popped in rather than snapped, so picking a power-up up registers
       even while the player's attention is on the alley. */
    this._badgeOn = on;
    this.badge.setVisible(on);
    if (!on) return;

    this.badge.setScale(0.6);
    this.tweens.add({
      targets: this.badge, scale: 1, duration: 220, ease: 'Back.easeOut',
    });
  }
}
