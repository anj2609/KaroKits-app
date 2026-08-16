/* =====================================================================
   Asset loading.

   The MonoPixelArt pack ships ONE STRIP PER ANIMATION rather than a
   single combined sheet, which is why each state is loaded as its own
   spritesheet below. Frame counts are exact (strip width / 96), not
   guessed - so these numbers are correct, not placeholders.

   The alley wall is the one texture still generated rather than loaded -
   see art/WallTexture.js for why. Everything else is authored art.
   ===================================================================== */

import Phaser from 'phaser';
import { W, H } from '../config/GameConfig.js';
import { SPONSOR } from '../config/SponsorConfig.js';
import { ShieldPickup } from '../entities/Pickup.js';
import { makeWallTexture } from '../art/WallTexture.js';
import { OBSTACLE_KINDS } from '../entities/Obstacle.js';

const CELL = { frameWidth: 96, frameHeight: 64 };
const COIN_CELL = { frameWidth: 25, frameHeight: 25 };

/* Per-key audio file extension override. Add an entry here for any sound
   supplied as .ogg/.wav/etc rather than .mp3. */
const AUDIO_EXT = {
  music_menu: 'ogg',
  music_game: 'ogg',
  sfx_jump: 'wav',
};

/* Coin animations. `spin` loops on the pickup itself; `collect` is a
   one-shot burst played where it was picked up. */
const COIN_ANIMS = {
  coin_spin: { frames: 7, frameRate: 12, repeat: -1 },
  coin_collect: { frames: 6, frameRate: 18, repeat: 0 },
};

/* key -> [file, frameCount, frameRate, repeat]. Frame counts verified
   against each strip's pixel width. */
const ANIMS = {
  wall_slide: ['wall_slide', 4, 10, -1],
  wall_stick: ['wall_stick', 6, 16, 0],
  wall_jump: ['wall_jump', 5, 18, 0],
  fall: ['fall', 4, 10, -1],
  death: ['death', 18, 14, 0],
};

export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super('Preload');
  }

  preload() {
    this._progressBar();

    for (const [key, [file]] of Object.entries(ANIMS)) {
      this.load.spritesheet(key, `assets/character/${file}.png`, CELL);
    }

    for (const k of ['obs_ac', 'obs_pipe', 'obs_dish', 'obs_fan']) {
      this.load.image(k, `assets/obstacles/${k}.png`);
    }

    /* City parallax bands, back to front. layer1 is the sky gradient. */
    for (let i = 1; i <= 5; i++) {
      this.load.image(`city_${i}`, `assets/background/city/layer${i}.png`);
    }

    this.load.image('title_bg', 'assets/background/image.png');
    this.load.image('gameover_bg', 'assets/background/gameover.png');

    for (const k of ['banner_level', 'banner_sponsor']) {
      this.load.image(`ui_${k}`, `assets/ui/${k}.png`);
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
       rather than UI, and match the game's pixel style. */
    this.load.spritesheet('coin_spin', 'assets/pickups/gold_spin.png', COIN_CELL);
    this.load.spritesheet('coin_collect', 'assets/pickups/gold_collect.png', COIN_CELL);
    for (const k of ['magnet', 'energy']) {
      this.load.image(`icon_${k}`, `assets/pickups/${k}.png`);
    }
  }

  create() {
    /* One line is the entire branded-power-up swap: the spawner, the HUD,
       and the pickup itself all read the static off the class. */
    ShieldPickup.icon = SPONSOR.brandedIcon;

    makeWallTexture(this);      // generated, but final

    /* The game runs NEAREST filtering globally for the pixel art, which
       makes detailed, text-bearing artwork look ragged once the device
       scales it by a non-integer factor. The banners are authored at 2x
       and carry baked text, so they opt into smooth filtering. */
    for (const key of ['ui_banner_level', 'ui_banner_sponsor', 'title_bg', 'gameover_bg']) {
      if (this.textures.exists(key)) {
        this.textures.get(key).setFilter(Phaser.Textures.FilterMode.LINEAR);
      }
    }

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
