// KIT CORE. The checks' hook on window.game (the shape src/hook.ts declares), so the studio's
// browser tests can drive any game the same way:
//   scene         the top running scene's key
//   state         that scene's `state` property (keep the round's public state there), or what
//                 the game registered with exposeState()
//   play          the top running scene object
//   press(code)   / hold(code, on): real key events (Phaser's keyboard and window listeners get them)
//   tap(x, y)     / swipe([[x, y], ...]): pointer events at game coordinates (0..W, 0..H)
//   back()        press Android's back button as the hub would; exited: true once the game asked to leave
//   step(n)       with ?manual=1 the loop sleeps and only step() advances it, n 60 Hz frames
// Players never see any of it.
import type * as Phaser from 'phaser';
import { manual } from '../hook';
import { pressBack } from './hub';

let stateSource: (() => unknown) | null = null;

/** Optional: tell the checks where the game's state is, if not on the scene's `state`. */
export function exposeState(read: () => unknown): void { stateSource = read; }

export function installHook(g: Phaser.Game): void {
  const FRAME = 1000 / 60;
  let time = 0;
  g.events.once('ready', () => { if (manual) g.loop.sleep(); });
  const top = (): Phaser.Scene | undefined => {
    const running = g.scene.getScenes(true);
    return running[running.length - 1];
  };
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
    const w = g.scale.gameSize.width, h = g.scale.gameSize.height;
    const init = { clientX: r.left + (x / w) * r.width, clientY: r.top + (y / h) * r.height, bubbles: true, cancelable: true,
      pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: type.endsWith('up') ? 0 : 1 };
    c.dispatchEvent(new PointerEvent(type, init));
    const mouse = type === 'pointerdown' ? 'mousedown' : type === 'pointerup' ? 'mouseup' : 'mousemove';
    c.dispatchEvent(new MouseEvent(mouse, init)); // on the canvas: Phaser's window listener skips canvas events, its canvas listener takes them
  };
  // Continue from Phaser's own clock: timers and tweens are scheduled against it, so restarting
  // from zero would leave every delayedCall and tween waiting forever.
  const step = (n = 1) => { time = Math.max(time, g.loop.now); for (let i = 0; i < n; i++) { time += FRAME; g.step(time, FRAME); } };
  const hook = {
    get scene() { return top()?.scene.key ?? 'boot'; },
    get state() { return stateSource ? stateSource() : (top() as unknown as { state?: unknown } | undefined)?.state; },
    get play() { return top(); },
    press(code: string) { key('keydown', code); key('keyup', code); },
    back() { pressBack(); if (manual) step(1); },
    get exited() { return Boolean(window.__hubExited); },
    hold(code: string, on: boolean) { key(on ? 'keydown' : 'keyup', code); },
    step,
    tap(x: number, y: number) { pointer('pointerdown', x, y); if (manual) step(1); pointer('pointerup', x, y); },
    swipe(points: [number, number][]) {
      if (!points.length) return;
      pointer('pointerdown', points[0][0], points[0][1]);
      for (const [x, y] of points.slice(1)) { pointer('pointermove', x, y); if (manual) step(1); }
      const [lx, ly] = points[points.length - 1]; pointer('pointerup', lx, ly);
    },
  };
  window.game = hook as unknown as typeof window.game;
}
