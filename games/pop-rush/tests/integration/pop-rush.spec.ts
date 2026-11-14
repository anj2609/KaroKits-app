// Story type: Integration (play loop + scenes + pause). Gate: BLOCKING. Location: tests/integration/.
// Pop Rush's own runs, against dist-single/index.html opened from disk with ?manual=1, so
// step() is the only clock (60 Hz frames). Headless WebGL is slow: frames are stepped in chunks
// inside page.evaluate and every poll waits up to 30 s.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const POLL = { timeout: 30_000 };

test.use({ viewport: { width: 720, height: 1280 } });
test.describe.configure({ timeout: 180_000 });

/** Opens the build and collects every page error and console error. */
async function open(page: Page, query = 'manual=1'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), POLL).toBe('function');
  return errors;
}

/** Steps frames (10 at a time, at most 120 per call) until the hook reports the scene. */
async function stepUntil(page: Page, scene: string): Promise<void> {
  await expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 12 && window.game!.scene !== s; i++) window.game!.step(10);
    return window.game!.scene;
  }, scene), POLL).toBe(scene);
}

/** Title -> Space -> play, then taps the tutorial balloon once it hovers (first run ever). */
async function startRun(page: Page): Promise<void> {
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil(page, 'play');
  const tutorial = await page.evaluate(() => (window.game!.state as { tutorial: boolean }).tutorial);
  expect(tutorial).toBe(true); // fresh context: empty localStorage
  await expect.poll(() => page.evaluate(() => {
    const g = window.game!;
    g.step(60);
    const s = g.state as { tutorial: boolean; height: number; balloons: { x: number; y: number }[] };
    const b = s.balloons[0];
    if (s.tutorial && b && b.y < s.height) g.tap(b.x, b.y);
    return s.tutorial;
  }), POLL).toBe(false);
  const score = await page.evaluate(() => (window.game!.state as { score: number }).score);
  expect(score).toBe(0); // the tutorial pop scores nothing
}

/** Read the RunState's numbers. */
const run = (page: Page) => page.evaluate(() => {
  const s = window.game!.state as { score: number; misses: number; over: boolean; elapsed: number; tutorial: boolean };
  return { scene: window.game!.scene, score: s.score, misses: s.misses, over: s.over, elapsed: s.elapsed, tutorial: s.tutorial };
});

test('bot run: tapping the highest balloon every 10 frames for 20 s scores >= 15 with no misses', async ({ page }) => {
  const errors = await open(page);
  await startRun(page);
  const FRAMES = 20 * 60;
  let done = 0;
  while (done < FRAMES) {
    // 6 chunks of 10 frames per evaluate: step, then tap the balloon nearest the top
    await page.evaluate(() => {
      const g = window.game!;
      for (let c = 0; c < 6; c++) {
        g.step(10);
        const s = g.state as { balloons: { x: number; y: number }[] };
        let best: { x: number; y: number } | null = null;
        for (const b of s.balloons) if (!best || b.y < best.y) best = b;
        if (best) g.tap(best.x, best.y);
      }
    });
    done += 60;
  }
  const r = await run(page);
  expect(r.scene).toBe('play');
  expect(r.elapsed).toBeGreaterThan(19);
  expect(r.misses).toBe(0);
  expect(r.over).toBe(false);
  expect(r.score).toBeGreaterThanOrEqual(15);
  expect(errors).toEqual([]);
});

test('rule: never tapping ends the run within 25 s and the over scene shows the play score', async ({ page }) => {
  const errors = await open(page);
  await startRun(page);
  let r = await run(page);
  for (let i = 0; i < 25 && !r.over; i++) {
    await page.evaluate(() => window.game!.step(60));
    r = await run(page);
  }
  expect(r.over).toBe(true);
  expect(r.misses).toBe(3);
  expect(r.elapsed).toBeLessThanOrEqual(25);
  const playScore = r.score;
  await stepUntil(page, 'over'); // 700 ms of scene clock
  const over = await page.evaluate(() => window.game!.state as { score: number; best: number; newBest: boolean });
  expect(over.score).toBe(playScore);
  expect(over.best).toBeGreaterThanOrEqual(playScore);
  expect(errors).toEqual([]);
});

test('hub-pause mid-run opens the pause, freezes the run, and Escape resumes it', async ({ page }) => {
  const errors = await open(page);
  await startRun(page);
  await page.evaluate(() => window.game!.step(120));
  await page.evaluate(() => (window.game!.play as unknown as { game: { events: { emit(e: string): void } } }).game.events.emit('hub-pause'));
  expect(await page.evaluate(() => (window.game!.play as unknown as { paused: boolean }).paused)).toBe(true);
  const before = await run(page);
  await page.evaluate(() => window.game!.step(120));
  const during = await run(page);
  expect(during.elapsed).toBe(before.elapsed);
  expect(during.misses).toBe(before.misses);

  await page.evaluate(() => { window.game!.press('Escape'); window.game!.step(1); });
  expect(await page.evaluate(() => (window.game!.play as unknown as { paused: boolean }).paused)).toBe(false);
  await page.evaluate(() => window.game!.step(60));
  const after = await run(page);
  expect(after.elapsed).toBeGreaterThan(during.elapsed + 0.9);
  expect(errors).toEqual([]);
});
