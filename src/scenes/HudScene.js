/* =====================================================================
   HUD, in a scene of its own so gameplay never has to think about UI
   layering or reset it between runs.

   One bar across the top: coins on the left, depth on the right. Active
   power-up badges sit below it rather than inside, so the bar's own
   layout never shifts when one is picked up - see update() for how they
   order and slide themselves.

   Level banners deliberately do NOT live here - they are rigged across
   the alley as world objects that scroll past the runner. See
   entities/LevelBanner.js.
   ===================================================================== */

import Phaser from 'phaser';
import { W, HUD } from '../config/GameConfig.js';
import GameSession from '../core/GameSession.js';
import { ShieldPickup, MagnetPickup } from '../entities/Pickup.js';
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

    /* --- active power-up badges, below the bar ---
       Slotted by ORDER COLLECTED, not by which power-up it is: whichever
       became active first sits in the corner (slot 0, nearest the bar);
       anything collected after it takes the next slot out. If the corner
       one expires while another is still active, the survivor slides
       into the corner rather than leaving a gap - the row always stays
       packed against the corner with no holes in it. */
    const badgeY = cy + HUD.barH / 2 + 52;
    this._badgeSlotX = (i) => right - 44 - i * 84;

    this._powerups = [
      { key: 'shield', badge: this._makeBadge(badgeY, ShieldPickup.icon), isActive: (g) => g.runner.shielded },
      { key: 'magnet', badge: this._makeBadge(badgeY, MagnetPickup.icon), isActive: (g) => g.time.now < g.magnetUntil },
    ];
    this._activeOrder = []; // keys, oldest-still-active first (slot 0)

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

    /* Newly active -> joins the end of the order (outermost open slot).
       Newly inactive -> drops out of the order entirely, which is what
       causes everything after it to shift down an index and slide in. */
    for (const p of this._powerups) {
      const active = p.isActive(game);
      const wasActive = this._activeOrder.includes(p.key);
      if (active && !wasActive) this._activeOrder.push(p.key);
      else if (!active && wasActive) {
        this._activeOrder = this._activeOrder.filter((k) => k !== p.key);
        p.badge.setVisible(false);
      }
    }

    this._activeOrder.forEach((key, slot) => {
      const p = this._powerups.find((pp) => pp.key === key);
      this._placeBadge(p.badge, slot);
    });
  }

  _makeBadge(y, icon) {
    const badge = this.add.container(0, y);
    badge.add(this.add.image(0, 0, 'hud_chip'));
    badge.add(this.add.image(0, 0, icon).setDisplaySize(50, 50));
    badge.setVisible(false);
    return badge;
  }

  /** Puts a badge in slot `slot` (0 = corner). A badge becoming visible
      for the first time snaps straight to its slot and pops in with a
      scale tween; one that's already visible but changing slot (because
      something ahead of it just dropped out) tweens its X instead, so it
      visibly slides into the gap rather than teleporting. */
  _placeBadge(badge, slot) {
    const targetX = this._badgeSlotX(slot);

    if (!badge.visible) {
      badge.setVisible(true).setPosition(targetX, badge.y).setScale(0.6);
      this.tweens.add({
        targets: badge, scale: 1, duration: 220, ease: 'Back.easeOut',
      });
      return;
    }

    if (badge.x !== targetX) {
      this.tweens.add({
        targets: badge, x: targetX, duration: 200, ease: 'Cubic.easeOut',
      });
    }
  }
}
