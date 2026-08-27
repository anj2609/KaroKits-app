/* =====================================================================
   Asset loading.

   Every animation ships as ONE STRIP PER STATE rather than a single
   combined sheet, which is why each is loaded as its own spritesheet
   below with its own frame-cell size - see CHAR_CELL below and
   RUNNER.animScale in GameConfig.js for why cell size and display scale
   are paired per animation.

   The alley wall and sky are the two textures still generated rather
   than loaded - see art/WallTexture.js and art/SkyBackdrop.js for why.
   Everything else is authored art.
   ===================================================================== */

import Phaser from 'phaser';
import { W, H } from '../config/GameConfig.js';
import { SPONSOR } from '../config/SponsorConfig.js';
import { ShieldPickup } from '../entities/Pickup.js';
import { makeWallTexture } from '../art/WallTexture.js';
import { OBSTACLE_KINDS } from '../entities/Obstacle.js';
import { remoteAssets } from '../core/RemoteAssets.js';

const COIN_SPIN_CELL = { frameWidth: 570, frameHeight: 570 };

/* Per-key frame-cell size for each character animation - every one is
   authored at its own native resolution, so there is no shared default. */
const CHAR_CELL = {
  wall_slide: { frameWidth: 110, frameHeight: 224 },
  fall: { frameWidth: 110, frameHeight: 224 },
  wall_jump: { frameWidth: 300, frameHeight: 290 },
  death: { frameWidth: 480, frameHeight: 310 },
};

/* Per-key audio file extension override. Add an entry here for any sound
   supplied as .ogg/.wav/etc rather than .mp3. */
const AUDIO_EXT = {
  music_menu: 'ogg',
  music_game: 'ogg',
  sfx_jump: 'wav',
};

/* Coin animation - loops on the pickup itself. There is no collect-burst
   animation any more; picking up a coin is silent-but-for-sfx. */
const COIN_ANIMS = {
  coin_spin: { frames: 10, frameRate: 12, repeat: -1 },
};

/* key -> [file, frameCount, frameRate, repeat]. Frame counts verified
   against each strip's pixel width. */
const ANIMS = {
  wall_slide: ['wall_slide', 4, 10, -1],
  wall_jump: ['wall_jump', 5, 18, 0],
  fall: ['fall', 4, 10, -1],
  death: ['death', 9, 14, 0],
};

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    this._progressBar();

    for (const [key, [file]] of Object.entries(ANIMS)) {
      this.load.spritesheet(key, `assets/character/${file}.png`, CHAR_CELL[key]);
    }

    for (const k of ['obs_ac', 'obs_pipe', 'obs_dish', 'obs_fan']) {
      this.load.image(k, `assets/obstacles/${k}.png`);
    }

    /* City parallax bands, back to front. The sky is generated in code
       (see art/SkyBackdrop.js) rather than loaded - no layer1 any more. */
    for (let i = 2; i <= 5; i++) {
      this.load.image(`city_${i}`, `assets/background/city/layer${i}.png`);
    }

    this.load.image('title_bg', 'assets/background/image.png');
    this.load.image('gameover_bg', 'assets/background/gameover.png');

    /* banner_level and banner_sponsor are dashboard-managed: if
       RemoteAssets resolved an active upload for either slot, load that
       URL instead of the bundled PNG. button-large has no dashboard
       slot and always loads locally. */
    for (const k of ['banner_level', 'banner_sponsor', 'button-large']) {
      const key = `ui_${k}`;
      this.load.image(key, remoteAssets[key] || `assets/ui/${k}.png`);
    }
    /* Audio is optional by design - AudioManager checks the cache before
       every play, so missing files make the game silent rather than
       broken. The loader still logs 404s for anything absent; that is
       expected until the sound assets land.

       Default extension is .mp3 (universal browser support); AUDIO_EXT
       overrides per-key for files supplied in a different container -
       Phaser picks ONE url from a format list based on codec support,
       not on which file actually exists on disk, so listing both
       extensions for a key that only has one of them would fail rather
       than fall back. */
    for (const k of ['music_menu', 'music_game', 'sfx_jump', 'sfx_land',
      'sfx_coin', 'sfx_powerup', 'sfx_shield_break', 'sfx_death',
      'sfx_milestone', 'sfx_click']) {
      const ext = AUDIO_EXT[k] || 'mp3';
      this.load.audio(k, `assets/audio/${k}.${ext}`);
    }

    /* Pickups live in their own folder because they are IN-WORLD art
       rather than UI, and match the game's pixel style. Power-up icons
       are not dashboard-managed (yet) - both always load locally. */
    this.load.spritesheet('coin_spin', 'assets/pickups/coin_spin.png', COIN_SPIN_CELL);
    for (const k of ['magnet', 'energy']) {
      this.load.image(`icon_${k}`, `assets/pickups/${k}.png`);
    }
  }

  create() {
    /* One line is the entire branded-power-up swap: the spawner, the HUD,
       and the pickup itself all read the static off the class. */
    ShieldPickup.icon = SPONSOR.brandedIcon;

    makeWallTexture(this);      // generated, but final

    /* Check the texture cache rather than trusting `loaderror`: a dev
       server that falls back to index.html for unknown paths returns 200
       with HTML, so the file "loads" fine and only fails later at decode.
       Asking whether the texture actually exists catches both cases. */
    this.missing = [...Object.keys(ANIMS), ...OBSTACLE_KINDS]
      .filter((k) => !this.textures.exists(k));
    if (this.missing.length) {
      this._reportMissing();
      return;
    }

    for (const [key, [, count, rate, repeat]] of Object.entries(ANIMS)) {
      this._anim(key, count, rate, repeat);
    }
    for (const [key, cfg] of Object.entries(COIN_ANIMS)) {
      this._anim(key, cfg.frames, cfg.frameRate, cfg.repeat);
    }

    this.scene.start('Menu');
  }

  /** Texture key doubles as the animation key throughout. */
  _anim(key, count, frameRate, repeat) {
    if (this.anims.exists(key)) return;
    this.anims.create({
      key,
      frames: this.anims.generateFrameNumbers(key, { start: 0, end: count - 1 }),
      frameRate,
      repeat,
    });
  }

  _progressBar() {
    const barW = W * 0.56;
    const barH = 16;
    const left = (W - barW) / 2;
    const y = H * 0.5;

    this.add.rectangle(0, 0, W, H, 0x0b0e15).setOrigin(0, 0);

    this.add.text(W / 2, y - 52, 'LOADING', {
      fontFamily: 'system-ui, sans-serif',
      fontSize: '22px',
      color: '#5c6b8a',
    }).setOrigin(0.5);

    this.add.rectangle(left, y, barW, barH)
      .setOrigin(0, 0.5)
      .setStrokeStyle(2, 0x2a3350);

    /* Grown by SCALE from a left-anchored origin, not by assigning
       `width`. Phaser does not recompute a Shape's display origin when
       width changes, so the old version stayed pinned to the centre it
       was created at and expanded straight past the outline. */
    const fill = this.add.rectangle(left, y, barW, barH, 0x5ad1ff)
      .setOrigin(0, 0.5)
      .setScale(0, 1);

    this.load.on('progress', (p) => fill.setScale(p, 1));
  }

  _reportMissing() {
    this.add.rectangle(0, 0, W, H, 0x11151f).setOrigin(0, 0);
    this.add.text(W / 2, H * 0.3, 'MISSING ASSETS', {
      fontFamily: 'system-ui, sans-serif', fontSize: '44px', color: '#ff7a7a',
    }).setOrigin(0.5);

    this.add.text(W / 2, H * 0.4, this.missing.join('\n'), {
      fontFamily: 'monospace', fontSize: '22px', color: '#ffd479', align: 'center',
    }).setOrigin(0.5, 0);

    this.add.text(W / 2, H * 0.78, 'See ASSETS.md for the expected\nfiles and folder layout.', {
      fontFamily: 'system-ui, sans-serif', fontSize: '24px', color: '#8894b0',
      align: 'center',
    }).setOrigin(0.5);
  }
}
