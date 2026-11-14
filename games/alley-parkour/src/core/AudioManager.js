/* =====================================================================
   Audio.

   A singleton rather than a per-scene thing, because music has to
   survive scene changes - Menu -> Game -> Menu must not restart the
   track or leave two playing at once.

   Two behaviours worth knowing:

   1. BROWSERS BLOCK AUDIO until the user interacts with the page. Phaser
      reports this as `sound.locked` and fires `unlocked` on the first
      gesture. Music requested before then is remembered and started when
      the unlock arrives, rather than silently never playing.

   2. NOTHING HERE IS REQUIRED. Every play call checks the cache first,
      so a missing (or not-yet-added) audio file makes the game silent,
      never broken. That matters while the sound assets are still being
      sourced.
   ===================================================================== */

import TimeScale from './TimeScale.js';

/* Per-sound defaults. The jump fires on every single tap - up to twice a
   second at high stages - so it sits well below everything else; at
   parity it becomes exhausting within a run. */
const SFX = {
  sfx_jump: { volume: 0.32 },
  sfx_land: { volume: 0.28 },
  sfx_coin: { volume: 0.45 },
  sfx_powerup: { volume: 0.6 },
  sfx_shield_break: { volume: 0.7 },
  sfx_death: { volume: 0.7 },
  sfx_milestone: { volume: 0.6 },
  sfx_click: { volume: 0.5 },
};

const MUSIC_VOLUME = 0.35;
/* How far music drops during a duck, as a fraction of MUSIC_VOLUME. Low
   enough that a stinger playing over it is clearly the louder thing. */
const MUSIC_DUCK = 0.18;
const STORAGE_KEY = 'alleyparkour.muted';

class AudioManager {
  constructor() {
    this.game = null;
    this.music = null;
    this.musicKey = null;
    this.pendingMusic = null;
    this.muted = this._loadMuted();
  }

  /** Called once per scene, cheap to repeat. */
  attach(scene) {
    this.game = scene.game;
    this.sound = scene.sound;

    if (this.sound.locked && !this._waitingForUnlock) {
      this._waitingForUnlock = true;
      this.sound.once('unlocked', () => {
        this._waitingForUnlock = false;
        if (this.pendingMusic) this.playMusic(this.pendingMusic);
      });
    }
  }

  /** One-shot effect. Silently ignored if the file isn't loaded. */
  play(key, extra) {
    if (this.muted || !this.sound) return;
    if (!this.game.cache.audio.exists(key)) return;

    /* Pitched with the shared time scale, so effects sag with the world
       during the sponsored slow-mo instead of staying brightly at pitch
       while everything on screen crawls. Clamped because Web Audio gets
       unpleasant below about a third rate. */
    const rate = Math.max(0.5, TimeScale.value);

    this.sound.play(key, { ...(SFX[key] || {}), rate, ...extra });
  }

  /** Swaps the looping track. No-op if that track is already playing. */
  playMusic(key) {
    if (!this.sound) return;
    if (this.musicKey === key && this.music && this.music.isPlaying) return;

    if (this.sound.locked) {
      this.pendingMusic = key;      // start it once the browser allows
      return;
    }
    if (!this.game.cache.audio.exists(key)) return;

    this.stopMusic();
    this.musicKey = key;
    this.pendingMusic = null;

    this.music = this.sound.add(key, { loop: true, volume: MUSIC_VOLUME });
    if (!this.muted) this.music.play();
  }

  /** Temporarily pull music volume down so a stinger sitting over it is
      actually audible, then bring it back. Needs a scene to drive the
      tween and the timer - AudioManager itself is not one.

      `scene.tweens.killTweensOf` guards against two ducks overlapping
      (two milestones close together): without it, an in-flight
      ramp-back from the first could fight the ramp-down of the second
      and leave the volume stuck partway. */
  duckMusic(scene, downMs, holdMs, upMs, toFactor = MUSIC_DUCK) {
    if (!this.music) return;

    scene.tweens.killTweensOf(this.music);
    scene.tweens.add({ targets: this.music, volume: MUSIC_VOLUME * toFactor, duration: downMs });

    scene.time.delayedCall(downMs + holdMs, () => {
      scene.tweens.add({ targets: this.music, volume: MUSIC_VOLUME, duration: upMs });
    });
  }

  stopMusic() {
    if (!this.music) return;
    this.music.stop();
    this.music.destroy();
    this.music = null;
    this.musicKey = null;
  }

  /* --------------------------------------------------------------
     App backgrounded / foregrounded.

     Phaser already handles this for the game LOOP: its VisibilityHandler
     listens on `visibilitychange` and pauses the loop, which is why the
     run itself freezes when the app is minimised.

     Audio is a different code path. The Sound Manager's `pauseOnBlur`
     hangs off the game's BLUR event, which comes from `window.onblur` -
     and an Android WebView going to the background fires
     `visibilitychange` WITHOUT firing `window.blur`. So on a phone the
     loop paused and the music kept playing over the home screen until
     the app was swiped out of recents.

     Hence this, driven from `visibilitychange` in main.js rather than
     relying on blur.

     Resume is gated on `muted` on purpose: `resumeAll()` would restart
     every sound Phaser has paused, including the music that toggleMute()
     deliberately paused, so an unconditional resume would un-mute the
     game every time it came back to the foreground.
     -------------------------------------------------------------- */
  setSuspended(suspended) {
    if (!this.sound) return;

    if (suspended) {
      this.sound.pauseAll();
      return;
    }

    if (this.muted) return;

    /* Web Audio suspends its own context on some Android builds; sounds
       resumed while the context is still suspended stay silent. Canvas
       audio has no context at all, hence the guard. */
    const ctx = this.sound.context;
    if (ctx && ctx.state === 'suspended') ctx.resume();

    this.sound.resumeAll();
  }

  toggleMute() {
    this.muted = !this.muted;
    this._saveMuted(this.muted);

    if (this.muted) {
      if (this.music) this.music.pause();
    } else if (this.music) {
      this.music.resume();
    }
    return this.muted;
  }

  /* Storage throws in Safari private mode and inside sandboxed ad
     iframes, so it degrades to in-memory rather than taking the game
     down with it. */
  _loadMuted() {
    try {
      return localStorage.getItem(STORAGE_KEY) === '1';
    } catch (e) {
      return false;
    }
  }

  _saveMuted(v) {
    try {
      localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
    } catch (e) { /* in-memory only for this session */ }
  }
}

export default new AudioManager();
