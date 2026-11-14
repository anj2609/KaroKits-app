// KIT CORE. Life inside the Game Hub. The hub injects window.GameHub (a Flutter bridge):
//   GameHub.exit()            back to the hub
//   GameHub.on('pause'|'resume', cb)
// The hub handles Android's back button itself (it asks "Leave game?"). Outside the hub none of
// this exists, so every call is guarded. The page's own visibility is handled too, so a browser
// tab behaves the same.
import type * as Phaser from 'phaser';
import { audio } from './audio';

interface GameHubApi {
  exit?(): void;
  on?(event: string, cb: () => void): unknown;
}
declare global {
  interface Window { GameHub?: GameHubApi }
}

export const inHub = (): boolean => Boolean(window.GameHub);
export const exitToHub = (): void => window.GameHub?.exit?.();

/** Pauses the loop and sound while the app or tab is in the background. */
export function watchLifecycle(game: Phaser.Game): void {
  const pause = () => { audio.suspend(); game.loop.sleep(); };
  const resume = () => { game.loop.wake(); audio.resume(); };
  window.GameHub?.on?.('pause', pause);
  window.GameHub?.on?.('resume', resume);
  document.addEventListener('visibilitychange', () => (document.hidden ? pause() : resume()));
}
