// KIT CORE. The shell every game runs in:
//   Boot  -> loads the game's sprites (through AdForge), makes the kit's particle textures
//   Title -> the game's backdrop, title, best score, Play, sound/music/vibration toggles
//   play  -> the game's own scene (key 'play'); it calls kit.gameOver(scene, score) when done
//   Over  -> overlay with score, best, the "New best" banner sprite, Play again, Home
// A game supplies a GameDef; it never edits this file (see KIT.md).
import * as Phaser from 'phaser';
import { startAdForge } from './adforge';
import { audio } from './audio';
import { watchLifecycle, exitToHub, inHub } from './hub';
import { FONT, burst, makeKitTextures, pop } from './juice';
import { settingsStore, Store, vibrate, type Settings } from './save';
import { button, iconToggle, roundedPanel, text, type Theme } from './ui';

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
  restart(scene: Phaser.Scene) { scene.scene.stop('over'); scene.scene.start('play'); current = 'play'; },
  home(scene: Phaser.Scene) { scene.scene.stop('over'); scene.scene.stop('play'); scene.scene.start('title'); current = 'title'; },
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
    text(this, W / 2, H * 0.24 + 84, def.tagline, 30, '#ffffffcc', '#00000000');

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

    this.input.keyboard?.once('keydown-SPACE', () => this.startPlay());
  }
  private startPlay() {
    this.cameras.main.fadeOut(160, 0, 0, 0);
    this.cameras.main.once('camerafadeoutcomplete', () => { this.scene.start('play'); current = 'play'; });
  }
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
    scene: [Boot, Title, game.play, Over],
  });
  watchLifecycle(g);
  // What checks read (window.game in src/hook.ts's shape): the scene name, and the play scene's state.
  window.game = {
    get scene() { return current; },
    get state() { return (g.scene.getScene('play') as unknown as { state?: unknown })?.state; },
    press: (code: string) => { window.dispatchEvent(new KeyboardEvent('keydown', { code, key: code === 'Space' ? ' ' : code })); },
    hold: () => {},
    step: () => {},
  };
  void FONT;
}

export { audio };
