// KIT CORE. The shell every game runs in:
//   Boot  -> loads the game's sprites (through AdForge), makes the kit's particle textures
//   Title -> the game's backdrop, title, best score, Play, sound/music/vibration toggles
//   play  -> the game's own scene (key 'play'); it calls kit.gameOver(scene, score) when done
//   Over  -> overlay with score, best, the "New best" banner sprite, Play again, Home
//   Pause -> overlay with Resume, Restart, Home (kit.pauseButton / kit.pause; also on hub pause)
// A game supplies a GameDef; it never edits this file (see KIT.md).
//
// Title layout (game units, H = height): title 0.24H, tagline 0.24H+84, best panel 0.52H,
// Play button 0.66H, toggles 0.82H. A backdrop keeps 0.30H-0.45H and 0.88H-1.0H free for scenery.
import * as Phaser from 'phaser';
import { startAdForge } from './adforge';
import { audio } from './audio';
import { watchLifecycle, exitToHub, inHub } from './hub';
import { FONT, burst, makeKitTextures, pop } from './juice';
import { settingsStore, Store, vibrate, type Settings } from './save';
import { button, iconToggle, roundedPanel, text, type Theme } from './ui';
import { manual } from '../hook';

export const W = 720;
/** Height follows the phone's shape (portrait 16:9 to 21:9), so FIT leaves no bars. */
export const H = Math.round(W * Math.min(2.2, Math.max(1.6, (window.innerHeight || 1280) / (window.innerWidth || 720))));

export interface SpriteDef { key: string; url: string }

export interface GameDef {
  id: string;
  title: string;
  tagline: string;
  /** Shown once, on the first play: how to play, in one line. */
  howTo: string;
  theme: Theme;
  /** Every image the game loads. Ad-able ones must use the same key as adforge/adforge-game.json. */
  sprites: SpriteDef[];
  /** The "New best!" banner sprite key (an ad slot), if the game has one. */
  bestBanner?: string;
  /** Draws the backdrop behind Title (and anything else that wants it). */
  backdrop(scene: Phaser.Scene): void;
  /** The game's own play scene class; its key must be 'play'. */
  play: new () => Phaser.Scene;
}

interface Progress { best: number; plays: number; tutorialSeen: boolean }

let def: GameDef;
let progress: Store<Progress>;
let settings: Settings;
let settingsS: Store<Settings>;
let current = 'boot';

export const kit = {
  get def() { return def; },
  get settings() { return settings; },
  get best() { return progress.load().best; },
  get firstPlay() { return !progress.load().tutorialSeen; },
  markTutorialSeen() { progress.update({ tutorialSeen: true }); },
  buzz(ms: number | number[]) { vibrate(settings, ms); },
  /** The play scene ends a round. Records the best and opens the Over overlay. */
  gameOver(scene: Phaser.Scene, score: number) {
    const p = progress.load(), newBest = score > p.best;
    progress.save({ ...p, best: Math.max(p.best, score), plays: p.plays + 1 });
    scene.scene.launch('over', { score, best: Math.max(p.best, score), newBest });
    current = 'over';
  },
  restart(scene: Phaser.Scene) { scene.scene.stop('over'); scene.scene.stop('pause'); scene.scene.start('play'); current = 'play'; },
  home(scene: Phaser.Scene) {
    scene.scene.stop('over'); scene.scene.stop('pause'); scene.scene.stop('play'); scene.scene.start('title'); current = 'title';
  },
  /** Pauses the play scene and shows the Pause overlay (Resume, Restart, Home). */
  pause(scene: Phaser.Scene) {
    const play = scene.scene.get('play');
    if (!play || !play.scene.isActive() || scene.scene.isActive('over') || scene.scene.isActive('pause')) return;
    play.scene.pause();
    play.scene.launch('pause');
    current = 'pause';
  },
  /** The round's pause button (top right). */
  pauseButton(scene: Phaser.Scene): Phaser.GameObjects.Container {
    return iconToggle(scene, W - 70, 80, 'pause', true, () => kit.pause(scene), def.theme).setDepth(5000).setScrollFactor(0);
  },
  /**
   * The game's main action: a tap anywhere in the scene, or Space/Enter on a keyboard (and the
   * checks' window.game.press('Space')). The callback gets the tap point in world coordinates, or
   * null for a key. Taps on interactive objects (the pause button, UI) do not count.
   */
  onAction(scene: Phaser.Scene, cb: (at: { x: number; y: number } | null) => void): void {
    scene.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length === 0) cb({ x: p.worldX, y: p.worldY });
    });
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat && scene.scene.isActive()) { e.preventDefault(); cb(null); }
    };
    window.addEventListener('keydown', onKey);
    scene.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
  },
};

class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  preload() {
    const bar = this.add.graphics();
    this.load.on('progress', (p: number) => {
      bar.clear(); bar.fillStyle(0xffffff, 0.15); bar.fillRoundedRect(W / 2 - 160, H / 2, 320, 16, 8);
      bar.fillStyle(0xffffff, 0.9); bar.fillRoundedRect(W / 2 - 160, H / 2, 320 * p, 16, 8);
    });
    for (const s of def.sprites) this.load.image(s.key, s.url);
  }
  create() {
    makeKitTextures(this);
    this.scene.start('title');
    current = 'title';
  }
}

class Title extends Phaser.Scene {
  constructor() { super('title'); }
  create() {
    const t = def.theme;
    def.backdrop(this);
    const title = text(this, W / 2, H * 0.24, def.title, 92, '#ffffff', '#1b1f3a');
    title.setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: title, scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut' });
    this.tweens.add({ targets: title, y: title.y - 10, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut', delay: 420 });
    text(this, W / 2, H * 0.24 + 84, def.tagline, 30, '#ffffff', '#1b1f3a99');

    const best = progress.load().best;
    if (best > 0) {
      roundedPanel(this, W / 2, H * 0.52, 300, 96, 0x000000, 0.25, 24);
      text(this, W / 2, H * 0.52 - 18, 'BEST', 24, '#ffffffaa', '#00000000');
      text(this, W / 2, H * 0.52 + 16, String(best), 44, '#ffffff', '#00000000');
    }
    const play = button(this, W / 2, H * 0.66, 'PLAY', () => this.startPlay(), { fill: t.primary, edge: t.primaryDark, w: 380, h: 124, size: 56 });
    this.tweens.add({ targets: play, scale: 1.05, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    const y = H * 0.82;
    iconToggle(this, W / 2 - 120, y, 'sound', settings.sound, on => { settings = settingsS.update({ sound: on }); audio.setSound(on); }, t);
    iconToggle(this, W / 2, y, 'music', settings.music, on => { settings = settingsS.update({ music: on }); audio.setMusic(on); }, t);
    iconToggle(this, W / 2 + 120, y, 'vibe', settings.vibration, on => { settings = settingsS.update({ vibration: on }); if (on) vibrate(settings, 30); }, t);
    if (inHub()) iconToggle(this, 70, 80, 'home', true, () => exitToHub(), t);

    const onKey = (e: KeyboardEvent) => { if (e.code === 'Space' || e.code === 'Enter') { window.removeEventListener('keydown', onKey); this.startPlay(); } };
    window.addEventListener('keydown', onKey);
    this.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
  }
  private startPlay() {
    this.cameras.main.fadeOut(160, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => { this.scene.start('play'); current = 'play'; });
  }
}

class Pause extends Phaser.Scene {
  constructor() { super('pause'); }
  create() {
    const t = def.theme;
    this.add.rectangle(W / 2, H / 2, W, H, 0x0b0e24, 0.6).setInteractive();
    const panel = this.add.container(W / 2, H / 2);
    panel.add(roundedPanel(this, 0, 0, 520, 520, 0xffffff, 1, 40));
    panel.add(text(this, 0, -180, 'PAUSED', 56, t.ink, '#00000000'));
    panel.add(button(this, 0, -50, 'RESUME', () => this.resume(), { fill: t.primary, edge: t.primaryDark, w: 380, h: 104, size: 44 }));
    panel.add(button(this, 0, 75, 'RESTART', () => kit.restart(this), { fill: 0x7a86c8, edge: 0x56609c, w: 320, h: 88, size: 36 }));
    panel.add(button(this, 0, 180, 'HOME', () => kit.home(this), { fill: 0xb7bdd8, edge: 0x8a90b8, w: 260, h: 80, size: 32 }));
    panel.setScale(0.85).setAlpha(0);
    this.tweens.add({ targets: panel, scale: 1, alpha: 1, duration: 220, ease: 'Back.easeOut' });
    const onKey = (e: KeyboardEvent) => { if (e.code === 'Escape' || e.code === 'KeyP') this.resume(); };
    window.addEventListener('keydown', onKey);
    this.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
  }
  private resume() { this.scene.stop(); this.scene.resume('play'); current = 'play'; }
}

class Over extends Phaser.Scene {
  constructor() { super('over'); }
  create(data: { score: number; best: number; newBest: boolean }) {
    const t = def.theme;
    const dim = this.add.rectangle(W / 2, H / 2, W, H, 0x0b0e24, 0).setInteractive();
    this.tweens.add({ targets: dim, fillAlpha: 0.55, duration: 300 });

    const panelY = H * 0.5;
    const panel = this.add.container(W / 2, panelY + 60).setAlpha(0);
    panel.add(roundedPanel(this, 0, 0, 560, 600, 0xffffff, 1, 40));
    panel.add(text(this, 0, -235, 'SCORE', 32, t.ink, '#00000000'));
    const score = text(this, 0, -155, '0', 110, t.ink, '#00000000');
    panel.add(score);
    panel.add(text(this, 0, -60, `BEST  ${data.best}`, 34, '#8a90b8', '#00000000'));
    panel.add(button(this, 0, 70, 'PLAY AGAIN', () => kit.restart(this), { fill: t.primary, edge: t.primaryDark, w: 420, h: 110, size: 44 }));
    panel.add(button(this, 0, 195, 'HOME', () => kit.home(this), { fill: 0xb7bdd8, edge: 0x8a90b8, w: 260, h: 84, size: 34 }));
    this.tweens.add({ targets: panel, y: panelY, alpha: 1, duration: 380, ease: 'Back.easeOut', delay: 150 });

    const o = { v: 0 };
    this.tweens.add({ targets: o, v: data.score, duration: Math.min(900, 200 + data.score * 25), delay: 400, ease: 'Quad.easeOut',
      onUpdate: () => score.setText(String(Math.round(o.v))), onComplete: () => pop(this, score, 1.15) });

    if (data.newBest) {
      this.time.delayedCall(900, () => {
        audio.sfx('best'); vibrate(settings, [30, 40, 30]);
        if (def.bestBanner && this.textures.exists(def.bestBanner)) {
          const b = this.add.image(W / 2, panelY - 370, def.bestBanner).setDisplaySize(600, 150).setScale(0);
          const sx = 600 / b.width, sy = 150 / b.height;
          this.tweens.add({ targets: b, scaleX: sx, scaleY: sy, duration: 420, ease: 'Back.easeOut' });
        }
        burst(this, W / 2, panelY - 370, { color: [0xffd23f, 0xff6b9a, 0x5ee6ff, 0xffffff], count: 40, speed: 520, texture: 'kit-spark', gravity: 500 });
      });
    }
  }
}

/** Starts the game: waits for AdForge (bounded), then Phaser. */
export async function startGame(game: GameDef): Promise<void> {
  def = game;
  progress = new Store<Progress>(`${game.id}.progress`, { best: 0, plays: 0, tutorialSeen: false });
  settingsS = settingsStore(game.id);
  settings = settingsS.load();
  audio.setSound(settings.sound);
  audio.musicOn = settings.music;
  const unlock = () => audio.unlock();
  addEventListener('pointerdown', unlock, { capture: true });
  addEventListener('keydown', unlock, { capture: true });

  await startAdForge();

  const g = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    width: W,
    height: H,
    backgroundColor: '#11152e',
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    render: { antialias: true, roundPixels: false },
    input: { activePointers: 2 },
    scene: [Boot, Title, game.play, Pause, Over],
  });
  watchLifecycle(g);
  // The hub (or the tab) going to the background pauses a running round, so it resumes paused.
  window.GameHub?.on?.('pause', () => { const s = g.scene.getScene('play'); if (s?.scene.isActive()) kit.pause(s); });
  installHook(g);
  void FONT;
}

export { audio };

// ---- The checks' hook (window.game, the shape src/hook.ts declares) ---------------------------
// press/hold send real key events that Phaser and the kit both receive; tap/swipe send pointer
// events at game coordinates; with ?manual=1 the loop sleeps and step(n) runs exactly n 60 Hz frames.
function installHook(g: Phaser.Game): void {
  const FRAME = 1000 / 60;
  let time = 0;
  g.events.once('ready', () => { if (manual) g.loop.sleep(); });
  const key = (type: 'keydown' | 'keyup', code: string) => {
    const keyName = code === 'Space' ? ' ' : code.replace(/^Key/, '').replace(/^Digit/, '');
    const codes: Record<string, number> = { Space: 32, Enter: 13, Escape: 27, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 };
    const ev = new KeyboardEvent(type, { code, key: keyName, bubbles: true, cancelable: true });
    const kc = codes[code] ?? (code.startsWith('Key') ? code.charCodeAt(3) : 0);
    Object.defineProperty(ev, 'keyCode', { get: () => kc });
    Object.defineProperty(ev, 'which', { get: () => kc });
    window.dispatchEvent(ev);
  };
  const pointer = (type: string, x: number, y: number) => {
    const c = g.canvas, r = c.getBoundingClientRect();
    const init = { clientX: r.left + (x / W) * r.width, clientY: r.top + (y / H) * r.height, bubbles: true, cancelable: true,
      pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: type.endsWith('up') ? 0 : 1 };
    c.dispatchEvent(new PointerEvent(type, init));
    const mouse = type === 'pointerdown' ? 'mousedown' : type === 'pointerup' ? 'mouseup' : 'mousemove';
    (type === 'pointerup' ? window : c).dispatchEvent(new MouseEvent(mouse, init));
  };
  const step = (n = 1) => { for (let i = 0; i < n; i++) { time += FRAME; g.step(time, FRAME); } };
  const hook = {
    get scene() { return current; },
    get state() { return (g.scene.getScene('play') as unknown as { state?: unknown } | null)?.state; },
    /** The play scene object itself, for checks that need more than its state. */
    get play() { return g.scene.getScene('play'); },
    press(code: string) { key('keydown', code); key('keyup', code); },
    hold(code: string, on: boolean) { key(on ? 'keydown' : 'keyup', code); },
    step,
    /** A tap at game coordinates (0..W, 0..H). */
    tap(x: number, y: number) { pointer('pointerdown', x, y); if (manual) step(1); pointer('pointerup', x, y); },
    /** A swipe through game-coordinate points, one frame per point. */
    swipe(points: [number, number][]) {
      if (!points.length) return;
      pointer('pointerdown', points[0][0], points[0][1]);
      for (const [x, y] of points.slice(1)) { pointer('pointermove', x, y); if (manual) step(1); }
      const [lx, ly] = points[points.length - 1]; pointer('pointerup', lx, ly);
    },
  };
  window.game = hook as unknown as typeof window.game;
}
