/* =====================================================================
   Title and game-over, sharing one scene because they are the same
   screen with a different headline.

   The title artwork carries the logo already, so nothing here draws the
   game's name - only the interactive layer sits on top of it.
   ===================================================================== */

import Phaser from 'phaser';
import { W, H } from '../config/GameConfig.js';
import GameSession from '../core/GameSession.js';
import Audio from '../core/AudioManager.js';
import { makeSpeakerTexture, BUTTON_TEXT } from '../art/UiPanels.js';

const FONT = 'system-ui, sans-serif';
/* Button labels only - a condensed, techy face that matches the neon
   HUD-panel art better than a plain system font. Loaded in index.html;
   falls back to FONT if it's ever slow to arrive. */
const BTN_FONT = "'Rajdhani', system-ui, sans-serif";

/* button-large.png (assets/ui/button-large.png, native size, see
   ASSETS.md) is used for every button now, title screen included -
   button-small.png is still available but no longer used here. */
const TITLE_BTN_W = 334;
const TITLE_BTN_H = 112;
const TITLE_MARGIN_RIGHT = 65;

export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  init(data) {
    this.showResult = !!(data && data.showResult);
  }

  create() {
    makeSpeakerTexture(this, 'speaker_on', true);
    makeSpeakerTexture(this, 'speaker_off', false);

    Audio.attach(this);
    Audio.playMusic('music_menu');

    if (this.showResult) this._result();
    else this._title();

    this._muteButton();
  }

  /* Lives on the menu rather than the HUD because the top bar is already
     620 of 720px wide, and because between runs is when a player actually
     reaches for it. */
  _muteButton() {
    const btn = this.add.image(W - 62, 62, Audio.muted ? 'speaker_off' : 'speaker_on')
      .setInteractive({ useHandCursor: true })
      .setDepth(50);

    btn.on('pointerdown', () => {
      const muted = Audio.toggleMute();
      btn.setTexture(muted ? 'speaker_off' : 'speaker_on');
      if (!muted) Audio.play('sfx_click');
    });
  }

  /* Cover-scaled and anchored to the TOP. Both artworks are 853x1844
     (~19.5:9); on a shorter 16:9 screen something has to be cropped, and
     cropping the bottom of the alley is harmless where cropping the logo
     would not be.

     Returns a mapper from ARTWORK coordinates to screen coordinates.
     That is the only reliable way to line UI up with painted features
     like the game-over panel: the artwork is cropped by a different
     amount on every aspect ratio, so a fraction of screen height would
     drift off the panel on half the devices. */
  _background(key) {
    const bg = this.add.image(W / 2, 0, key).setOrigin(0.5, 0);
    const s = Math.max(W / bg.width, H / bg.height);
    bg.setScale(s);

    const halfW = bg.width / 2;
    return (ax, ay) => ({ x: W / 2 + (ax - halfW) * s, y: ay * s });
  }

  _title() {
    this._background('title_bg');

    /* Darken toward the bottom so the buttons read against the busy
       alley detail without needing an opaque plate over the artwork. */
    const scrim = this.add.graphics();
    scrim.fillGradientStyle(0x080b12, 0x080b12, 0x080b12, 0x080b12, 0, 0, 0.9, 0.9);
    scrim.fillRect(0, H * 0.5, W, H * 0.5);

    /* Right-of-centre rather than hard against the edge - the artwork's
       subject and logo both sit left-of-centre, leaving room here, but
       pulling these in toward the middle reads better than hugging the
       screen edge. */
    const btnX = W - TITLE_MARGIN_RIGHT - TITLE_BTN_W / 2;
    const playY = H * 0.58;
    this._button(playY, 'ui_button-large', 'PLAY', BUTTON_TEXT,
      () => this.scene.start('Game'), btnX, '40px');
    this._button(playY + TITLE_BTN_H + 20, 'ui_button-large', 'QUIT',
      BUTTON_TEXT, () => this._quit(), btnX, '40px');
  }

  /* Quitting only genuinely works in the native build - a browser tab
     cannot close itself unless script opened it. Try the native exit,
     fall back to window.close(), and if the browser refuses say so rather
     than leaving a dead button.

     `exitApp` comes from `@capacitor/app`, which must be INSTALLED for
     this to do anything: the bridge only exposes plugins listed in
     capacitor.plugins.json, and that file is generated from the installed
     packages by `npx cap sync`. Before the plugin was added this whole
     branch was dead even inside the APK, and QUIT fell through to the
     browser path and showed the "close this tab" note on a phone. */
  _quit() {
    const cap = window.Capacitor;
    if (cap && cap.Plugins && cap.Plugins.App) {
      cap.Plugins.App.exitApp();
      return;
    }

    window.close();
    this.time.delayedCall(150, () => {
      if (this._quitNote) return;
      this._quitNote = this.add.text(W / 2, H * 0.94, 'Close this tab to exit', {
        fontFamily: FONT, fontSize: '24px', color: '#8fa0c0',
      }).setOrigin(0.5);
    });
  }

  /* The game-over artwork paints its own headline and an empty panel for
     the numbers, so nothing here draws a title, a plate, or a dim - the
     content is simply placed into the space the art left for it. Coords
     below are in ARTWORK space (853x1844) and mapped through the same
     transform as the background. */
  _result() {
    const at = this._background('gameover_bg');

    /* Two stat blocks with identical structure - big number over a small
       caption. Depth stays white as the headline figure; coins keep the
       gold so they still read as currency at a glance. */
    this._stat(at, 780, `${GameSession.score}`, 'DEPTH', '#ffffff');
    this._stat(at, 985, `${GameSession.coins}`, 'COINS', '#ffd479');

    const btn = at(426, 1440);
    this._button(btn.y, 'ui_button-large', 'RUN AGAIN',
      BUTTON_TEXT, () => this.scene.start('Game'), W / 2, '42px');
  }

  /** One stat block, positioned by artwork Y. */
  _stat(at, artY, value, caption, colour) {
    const v = at(426, artY);
    this.add.text(v.x, v.y, value, {
      fontFamily: FONT, fontSize: '82px', color: colour, fontStyle: 'bold',
    }).setOrigin(0.5);

    const c = at(426, artY + 74);
    this.add.text(c.x, c.y, caption, {
      fontFamily: FONT, fontSize: '26px', color: '#8fa8c4',
    }).setOrigin(0.5);
  }

  _button(y, texture, label, colour, onPress, x = W / 2, fontSize = '34px') {
    const btn = this.add.image(x, y, texture);
    const text = this.add.text(x, y - 3, label, {
      fontFamily: BTN_FONT, fontSize, fontStyle: 'bold', color: colour,
    }).setOrigin(0.5);

    btn.setInteractive({ useHandCursor: true });
    btn.on('pointerdown', () => {
      /* Nudged down rather than scaled, so it reads as the button
         settling into its own drop shadow. */
      Audio.play('sfx_click');
      this.tweens.add({
        targets: [btn, text],
        y: '+=5',
        duration: 70,
        yoyo: true,
        onComplete: onPress,
      });
    });

    return btn;
  }
}
