// KIT CORE. Life inside the Game Hub. The hub injects window.GameHub (a Flutter bridge):
//   GameHub.exit()            back to the hub
//   GameHub.on('pause'|'resume', cb)
// The hub handles Android's back button itself (it asks "Leave game?"). Outside the hub none of
// this exists, so every call is guarded. A browser tab going hidden is treated the same way.
//
// When the app goes to the background the kit stops the loop and Phaser's sound, and emits
// 'hub-pause' on game.events (and 'hub-resume' on return), so a game can show its OWN pause screen.
import type * as Phaser from 'phaser';

interface GameHubApi {
  exit?(): void;
  on?(event: string, cb: () => void): unknown;
}
declare global {
  interface Window { GameHub?: GameHubApi }
}

export const inHub = (): boolean => Boolean(window.GameHub);
export const exitToHub = (): void => window.GameHub?.exit?.();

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
