/**
 * Bounce Court: what every scene shares (save, sound, vibration, the court backdrop,
 * scene transitions, back handling, strings).
 *
 * SAVE CONTRACT
 *   `save` is a kit `Store<SaveData>` (key `bounce-court`) with the data loaded once:
 *     save.data            the live SaveData object (read it anywhere)
 *     save.write()         persist save.data as it is now
 *     save.write({ best }) merge a change into save.data, then persist
 *   (The kit's own `load()` / `save(v)` / `update(p)` still work but bypass `save.data`;
 *   use `data` + `write` so every scene sees the same object.)
 *
 * SOUND: `sound` is the one shared `Sound`; sfx/music are applied from the save at import.
 * Call `unlockAudio()` from any user gesture (idempotent; also starts the music loop).
 */
import * as Phaser from 'phaser';
import { Store, vibrate } from '../kit';
import { Sound } from './sound';
import { DUR, EASE, PAL, tape } from './style';

/** Everything Bounce Court saves. */
export type SaveData = { best: number; sfx: boolean; music: boolean; vibrate: boolean; tutorialSeen: boolean };

const DEFAULTS: SaveData = { best: 0, sfx: true, music: true, vibrate: true, tutorialSeen: false };

/** Kit Store plus a live `data` object and `write()`. */
export class SaveStore<T extends object> extends Store<T> {
  /** Live saved data (loaded once at start). */
  readonly data: T;
  constructor(key: string, defaults: T) {
    super(key, defaults);
    this.data = this.load();
  }
  /** Merge `change` (optional) into `data` and persist it. */
  write(change?: Partial<T>): void {
    if (change) Object.assign(this.data, change);
    this.save(this.data);
  }
}

/** The game's save (localStorage key `bounce-court`). */
export const save: SaveStore<SaveData> = new SaveStore<SaveData>('bounce-court', DEFAULTS);

/** The one shared sound player. */
export const sound: Sound = new Sound();
sound.setSfx(save.data.sfx);
sound.setMusic(save.data.music);

/** Unlock Web Audio and start the music loop. Call from a gesture; safe to repeat. */
export function unlockAudio(): void {
  sound.unlock();
  sound.startMusic();
}

/** Vibrate `ms` if the player left vibration on. */
export function buzz(ms: number): void {
  if (save.data.vibrate) vibrate(ms);
}

/** UI strings (the game's string table; no literal UI text elsewhere). */
export const STR = {
  title1: 'BOUNCE',
  title2: 'COURT',
  play: 'PLAY',
  best: 'BEST',
  paused: 'PAUSED',
  resume: 'RESUME',
  restart: 'RESTART',
  home: 'HOME',
  settings: 'SETTINGS',
  sound: 'SOUND',
  music: 'MUSIC',
  vibration: 'VIBRATION',
  on: 'ON',
  off: 'OFF',
  done: 'DONE',
  final: 'FINAL',
  retry: 'RETRY',
  newBest: 'NEW BEST',
  leaveAsk: 'LEAVE GAME?',
  leave: 'LEAVE',
  stay: 'STAY',
  swishes: 'SWISHES',
  streak: 'BEST STREAK',
  loading: 'LOADING',
} as const;

/** Floor offset from the canvas bottom. */
const FLOOR_FROM_BOTTOM = 200;

/**
 * Draw the court backdrop: `court_bg` 720x1280 bottom-aligned (plain asphalt above on tall
 * phones), an asphalt scrim at `opts.scrim`, and when `opts.mural` the `mural_wall` (540x360,
 * centred x 360, bottom edge floorY - 60) in a 10 px asphalt frame with tape strips. Always
 * draws `court_logo` (`opts.muralBottom` moves the mural's bottom edge; the title uses it) 640x160 centred (360, floorY + 92) with a chalk frame and the chalk
 * baseline on top. Returns floorY = H - 200.
 */
export function drawCourt(scene: Phaser.Scene, opts: { scrim: number; mural: boolean; muralBottom?: number }): number {
  const W = scene.scale.width;
  const H = scene.scale.height;
  const floorY = H - FLOOR_FROM_BOTTOM;
  const cx = W / 2;

  const base = scene.add.graphics();
  base.fillStyle(PAL.asphalt, 1);
  base.fillRect(0, 0, W, H);
  scene.add.image(cx, H, 'court_bg').setOrigin(0.5, 1).setDisplaySize(720, 1280);
  if (opts.scrim > 0) scene.add.rectangle(0, 0, W, H, PAL.asphalt, opts.scrim).setOrigin(0, 0);

  if (opts.mural) {
    const mw = 540;
    const mh = 360;
    const top = (opts.muralBottom ?? floorY - 60) - mh;
    const frame = scene.add.graphics();
    frame.fillStyle(PAL.asphalt, 1);
    frame.fillRect(cx - mw / 2 - 10, top - 10, mw + 20, mh + 20);
    scene.add.image(cx, top + mh / 2, 'mural_wall').setDisplaySize(mw, mh);
    const t = scene.add.graphics();
    tape(t, cx - mw / 2 + 6, top + 2, 96, 30, -45);
    tape(t, cx + mw / 2 - 6, top + 2, 96, 30, 45);
    tape(t, cx - mw / 2 + 6, top + mh - 2, 80, 26, 45);
    tape(t, cx + mw / 2 - 6, top + mh - 2, 80, 26, -45);
  }

  const lw = 640;
  const lh = 160;
  const ly = floorY + 92;
  scene.add.image(cx, ly, 'court_logo').setDisplaySize(lw, lh);
  const chalk = scene.add.graphics();
  chalk.lineStyle(6, PAL.chalk, 1);
  chalk.strokeRect(cx - lw / 2 - 3, ly - lh / 2 - 3, lw + 6, lh + 6);
  chalk.fillStyle(PAL.chalk, 1);
  chalk.fillRect(0, floorY - 3, W, 6);
  return floorY;
}

/** A full-screen asphalt cover used by transitions. */
function cover(scene: Phaser.Scene, alpha: number): Phaser.GameObjects.Rectangle {
  return scene.add
    .rectangle(0, 0, scene.scale.width, scene.scale.height, PAL.asphalt, 1)
    .setOrigin(0, 0)
    .setAlpha(alpha)
    .setDepth(10000);
}

/** Scene entry: an asphalt cover eases out (160 ms, Quart out). Visual only. */
export function fadeIn(scene: Phaser.Scene): void {
  const c = cover(scene, 1);
  scene.tweens.add({ targets: c, alpha: 0, duration: DUR.slide, ease: EASE.out, onComplete: () => c.destroy() });
}

const leaving = new WeakSet<Phaser.Scene>();

/**
 * Scene exit: an asphalt cover eases in (160 ms, Quart in) and `then` runs on the scene
 * clock after the same time (never on tween completion, so stepped checks still advance).
 * Input on this scene is disabled meanwhile. Returns false if a transition is already running.
 */
export function goTo(scene: Phaser.Scene, then: () => void): boolean {
  if (leaving.has(scene)) return false;
  leaving.add(scene);
  scene.input.enabled = false;
  const c = cover(scene, 0);
  scene.tweens.add({ targets: c, alpha: 1, duration: DUR.slide, ease: EASE.in });
  scene.time.delayedCall(DUR.slide, () => {
    leaving.delete(scene);
    scene.input.enabled = true;
    then();
  });
  return true;
}

/**
 * Back handling for a scene: Escape and the hub's back button (`hub-back` on game.events,
 * see wireHub) call `fn` while this scene is running (not paused). Cleans up on shutdown.
 */
export function onBack(scene: Phaser.Scene, fn: () => void): void {
  const h = (): void => {
    if (scene.scene.isActive()) fn();
  };
  scene.game.events.on('hub-back', h);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => scene.game.events.off('hub-back', h));
  scene.input.keyboard?.on('keydown-ESC', fn);
}

let wired = false;

/**
 * Hub wiring (call once, from boot): mute on hub pause / kit `hub-pause`, unmute on resume,
 * and forward the hub's back button as `hub-back` on game.events. Guarded outside the hub.
 */
export function wireHub(game: Phaser.Game): void {
  if (wired) return;
  wired = true;
  const hub = window.GameHub;
  hub?.on?.('pause', () => sound.mute(true));
  hub?.on?.('resume', () => sound.mute(false));
  hub?.on?.('backButton', () => game.events.emit('hub-back'));
  game.events.on('hub-pause', () => sound.mute(true));
  game.events.on('hub-resume', () => sound.mute(false));
}
