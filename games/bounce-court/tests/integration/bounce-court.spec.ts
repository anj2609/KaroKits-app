// Bounce Court scripted runs (KIT.md contract 7), against dist-single/index.html opened from disk.
// Story type: Integration. Location: tests/integration/. Gate: BLOCKING.
//
// Driven only through the kit's hook (window.game) with ?manual=1, so step() is the only clock and
// every run is deterministic for a fixed ?seed=. The bot computes each flick on the Node side with
// the game's own solver (findFlick) and sends the integer swipe unchanged.
//
// Timing facts the bot relies on (from src/game/play.ts and src/kit/testing.ts):
//   - one step() = one 60 Hz frame = 2 physics steps of cfg.dt (1/120 s)
//   - swipe([[x0, y0], [x1, y1]]) = pointerdown, pointermove, step(1), pointerup; the shot launches
//     at pointerup, so its hoop time is t0 = tau(before the swipe) + 2 * cfg.dt
//   - input only in phase 'aim' with pointerdown at y >= cfg.hudBottom
//   - the viewport is 720 x 1280, so the canvas is 720 x 1280 at scale 1 at (0, 0): integer game
//     coordinates become integer client coordinates (MouseEvent coordinates are integers)
//
// config.ts imports data/config.json without an import attribute; Node's ESM loader refuses that
// ("needs an import attribute of type json"), so the config is loaded through createRequire, where
// Playwright's CommonJS transform handles the JSON import. rules.ts only imports a type from it.
import { expect, test, type Page } from '@playwright/test';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findFlick, flickToVelocity, simulateShot, type Phase, type Placement } from '../../src/game/rules';

const require = createRequire(import.meta.url);
const { config: cfg } = require('../../src/game/config.ts') as typeof import('../../src/game/config');

/** The fixed seed every run here uses. */
const SEED = 7;
/** Frames per hook call: headless WebGL is software-rendered and slow. */
const CHUNK = 60;
const POLL = { timeout: 30_000 };

test.use({ viewport: { width: 720, height: 1280 } });

/** The play scene's public state (PlayState), copied out of the page. */
interface PlaySnap {
  phase: Phase;
  score: number;
  best: number;
  combo: number;
  mult: number;
  baskets: number;
  placement: Placement;
  ball: { x: number; y: number; vx: number; vy: number };
  tau: number;
  lastResult: string | null;
  seed: number;
  H: number;
  hoop: { x: number; y: number };
  floorY: number;
  launches: number;
}

type Hook = {
  scene: string;
  state: unknown;
  play: { scene: { get(key: string): { state?: unknown } | null } } | undefined;
  press(code: string): void;
  step(n?: number): void;
  swipe(points: [number, number][]): void;
};

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

/** Opens the build and collects every page error and console error. */
async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), POLL).toBe('function');
  return errors;
}

/** Steps frame by frame (at most CHUNK per call) until the top scene is `scene`. */
async function stepUntilScene(page: Page, scene: string): Promise<void> {
  await expect.poll(() => page.evaluate(({ s, n }) => {
    const g = window.game as unknown as Hook;
    for (let i = 0; i < n && g.scene !== s; i++) g.step(1);
    return g.scene;
  }, { s: scene, n: CHUNK }), POLL).toBe(scene);
}

/** Steps frame by frame until the play scene's phase is one of `phases`; returns that phase. */
async function stepUntilPhase(page: Page, phases: Phase[]): Promise<Phase> {
  let got: Phase | null = null;
  await expect.poll(async () => {
    got = await page.evaluate(({ ps, n }) => {
      const g = window.game as unknown as Hook;
      const st = () => (g.play?.scene.get('play')?.state as { phase: Phase } | undefined)?.phase ?? null;
      for (let i = 0; i < n && !ps.includes(st() as Phase); i++) g.step(1);
      return st();
    }, { ps: phases, n: CHUNK });
    return got !== null && phases.includes(got);
  }, POLL).toBe(true);
  return got as unknown as Phase;
}

/** The play scene's state, from whatever scene is on top. */
function playState(page: Page): Promise<PlaySnap> {
  return page.evaluate(() => {
    const g = window.game as unknown as Hook;
    return JSON.parse(JSON.stringify(g.play?.scene.get('play')?.state ?? null)) as PlaySnap;
  });
}

const step = (page: Page, n: number): Promise<void> =>
  page.evaluate(k => (window.game as unknown as Hook).step(k), n);

/** Swipes (dx, dy) from the ball's launch spot (rounded to whole pixels). */
async function swipe(page: Page, s: PlaySnap, dx: number, dy: number): Promise<void> {
  const x0 = Math.round(s.ball.x), y0 = Math.round(s.ball.y);
  expect(y0, 'pointerdown must be below the HUD').toBeGreaterThanOrEqual(cfg.hudBottom);
  await page.evaluate(p => (window.game as unknown as Hook).swipe(p), [[x0, y0], [x0 + dx, y0 + dy]] as [number, number][]);
}

/**
 * Shoots a basket with the game's solver: asks findFlick for the launch time the swipe will hit,
 * steps a few frames and asks again when a sliding hoop has no answer now. Returns the flick sent.
 */
async function shootBasket(page: Page): Promise<{ dx: number; dy: number; result: string }> {
  for (let tries = 0; tries < 60; tries++) {
    const s = await playState(page);
    expect(s.phase).toBe('aim');
    const f = findFlick(s.placement, s.tau + 2 * cfg.dt, cfg, s.H);
    if (f) {
      await swipe(page, s, f.dx, f.dy);
      const after = await playState(page);
      expect(after.phase, 'the swipe launches the ball').toBe('flight');
      expect(after.launches).toBe(s.launches + 1);
      return { dx: f.dx, dy: f.dy, result: f.result };
    }
    await step(page, 3);
  }
  throw new Error('findFlick found no flick for 180 frames');
}

/** Title -> Space -> play, with the play scene in phase 'aim'. */
async function startPlay(page: Page): Promise<PlaySnap> {
  await stepUntilScene(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntilScene(page, 'play');
  const s = await playState(page);
  expect(s.phase).toBe('aim');
  expect(s.seed).toBe(SEED);
  return s;
}

test('title -> Space -> play; the bot scores 10 baskets in a row', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await open(page, `manual=1&seed=${SEED}`);
  let prev = await startPlay(page);
  expect(prev).toMatchObject({ score: 0, combo: 0, baskets: 0, launches: 0, mult: 1 });

  for (let i = 1; i <= 10; i++) {
    const shot = await shootBasket(page);
    const phase = await stepUntilPhase(page, ['scored', 'over']);
    const s = await playState(page);
    expect(phase, `shot ${i} (${JSON.stringify(shot)}) at placement ${JSON.stringify(prev.placement)}`).toBe('scored');
    expect(s.baskets).toBe(i);
    expect(s.score).toBeGreaterThan(prev.score);
    expect(s.combo).toBeGreaterThan(prev.combo);
    expect(s.mult).toBeGreaterThanOrEqual(prev.mult);
    expect(['basket', 'swish']).toContain(s.lastResult);

    await stepUntilPhase(page, ['aim']);
    const next = await playState(page);
    expect(next.tau, 'a new placement starts at hoop time 0').toBeLessThan(0.2);
    expect(next.baskets).toBe(i);
    expect(next.score).toBe(s.score);
    prev = next;
  }
  expect(prev.mult).toBeGreaterThan(1);
  expect(errors).toEqual([]);
});

test('a flick too weak to reach the hoop misses: phase over, then the over scene shows the score', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await open(page, `manual=1&seed=${SEED}`);
  await startPlay(page);
  // One basket first, so the over screen has a score other than 0 to carry.
  await shootBasket(page);
  expect(await stepUntilPhase(page, ['scored', 'over'])).toBe('scored');
  await stepUntilPhase(page, ['aim']);
  const s = await playState(page);
  expect(s.score).toBeGreaterThan(0);

  // Straight up, just past the dead zone: the slowest launch there is.
  const dx = 0, dy = -(cfg.swipeMin + 5);
  const vel = flickToVelocity(dx, dy, cfg);
  expect(vel, 'the weak flick is still a launch, not a dead-zone swipe').not.toBeNull();
  expect(simulateShot(s.placement, vel!, s.tau + 2 * cfg.dt, cfg, s.H), 'the rules say it cannot score').toBe('miss');

  await swipe(page, s, dx, dy);
  expect((await playState(page)).phase).toBe('flight');
  expect(await stepUntilPhase(page, ['scored', 'over'])).toBe('over');
  const over = await playState(page);
  expect(over.lastResult).toBe('miss');
  expect(over.score).toBe(s.score);

  await stepUntilScene(page, 'over');
  const shown = await page.evaluate(() => window.game!.state) as { score: number; best: number; newBest: boolean };
  expect(shown.score).toBe(s.score);
  expect(shown.best).toBeGreaterThanOrEqual(s.score);
  expect(errors).toEqual([]);
});

test('Escape pauses play and Escape again resumes it with the phase and the ball unchanged', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await open(page, `manual=1&seed=${SEED}`);
  await startPlay(page);

  // Paused while aiming.
  await page.evaluate(() => window.game!.press('Escape'));
  await stepUntilScene(page, 'pause');
  expect((await playState(page)).phase).toBe('aim');
  await page.evaluate(() => window.game!.press('Escape'));
  await stepUntilScene(page, 'play');
  expect((await playState(page)).phase).toBe('aim');

  // Paused mid-flight: nothing moves while paused, and the shot still lands after resuming.
  await shootBasket(page);
  await step(page, 10);
  const before = await playState(page);
  expect(before.phase).toBe('flight');
  await page.evaluate(() => window.game!.press('Escape'));
  await stepUntilScene(page, 'pause');
  const paused = await playState(page);
  await step(page, 30);
  const still = await playState(page);
  expect(still.phase).toBe(before.phase);
  expect(still.ball).toEqual(paused.ball);
  expect(still.tau).toBe(paused.tau);

  await page.evaluate(() => window.game!.press('Escape'));
  expect((await playState(page)).phase, 'phase at the moment play resumes').toBe(before.phase);
  await stepUntilScene(page, 'play');
  expect(await stepUntilPhase(page, ['scored', 'over']), 'the paused shot still scores').toBe('scored');
  expect(errors).toEqual([]);
});
