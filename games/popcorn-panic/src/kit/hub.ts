// KIT CORE. Life inside the Game Hub. The hub injects window.GameHub (a Flutter bridge):
//   GameHub.exit()            back to the hub
//   GameHub.on('pause'|'resume'|'backButton', cb)
// Outside the hub none of this exists, so every call is guarded. A browser tab going hidden is
// treated as the app going to the background.
//
// When the app goes to the background the kit stops the loop and Phaser's sound, and emits
// 'hub-pause' on game.events (and 'hub-resume' on return), so a game can show its OWN pause screen.
//
// BACK (the same in every game; games never listen for the back button themselves):
//   The kit owns Android's back button. On Back it asks the top running scene first: a scene may
//   define `onBack(): boolean` (return true when it handled it: close its pause overlay, pause the
//   round, leave a sub-menu). If the scene does not handle it:
//     - on the game's home scene (startGame's `home`, normally the title): leave to the hub;
//     - on any other scene: stop the game's scenes and start the home scene.
//   So Back always does something, and Back on the home screen always returns to the hub.
//   In a browser, Escape does the same, so the checks can test it.
import type * as Phaser from 'phaser';

interface GameHubApi {
  exit?(): void;
  on?(event: string, cb: () => void): unknown;
}
declare global {
  interface Window { GameHub?: GameHubApi; __hubExited?: boolean }
}

export const inHub = (): boolean => Boolean(window.GameHub);
/** Back to the hub. Outside the hub (tests, a browser) it only records that the game asked to leave. */
export const exitToHub = (): void => {
  window.__hubExited = true;
  window.GameHub?.exit?.();
};

export function watchLifecycle(game: Phaser.Game): void {
  let away = false;
  const pause = () => {
    if (away) return;
    away = true;
    game.events.emit('hub-pause');
    game.sound?.pauseAll();
    game.loop.sleep();
  };
  const resume = () => {
    if (!away) return;
    away = false;
    game.loop.wake();
    game.sound?.resumeAll();
    game.events.emit('hub-resume');
  };
  window.GameHub?.on?.('pause', pause);
  window.GameHub?.on?.('resume', resume);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
}

/** A scene that wants a say in Back. Return true when it handled Back itself. */
export interface BackAware { onBack?(): boolean | void }

let backHandler: (() => void) | null = null;
/** Press Back as the hub would (used by the checks' hook). */
export const pressBack = (): void => backHandler?.();

export function watchBack(game: Phaser.Game, home: string): void {
  const topScene = (): Phaser.Scene | undefined => {
    const running = game.scene.getScenes(true);
    return running[running.length - 1];
  };
  const homeKey = (): string => {
    if (game.scene.getScene(home)) return home;
    const all = game.scene.scenes;
    return (all[1] ?? all[0])?.scene.key ?? home;
  };
  backHandler = () => {
    const home = homeKey();
    const scene = topScene();
    if (!scene) return exitToHub();
    if ((scene as unknown as BackAware).onBack?.() === true) return;
    if (scene.scene.key === home) return exitToHub();
    for (const s of game.scene.getScenes(true)) if (s.scene.key !== home) s.scene.stop();
    game.scene.start(home);
  };
  window.GameHub?.on?.('backButton', () => backHandler?.());
  window.addEventListener('keydown', (e) => { if (e.code === 'Escape') backHandler?.(); });
}
