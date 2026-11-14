// Pipe Pour's scripted run: open level 1, play the solver's slides by tapping the tiles through the
// hook, and check the water reaches the cup, the win card opens and the stars are saved.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type Hook = {
  scene: string; step(n?: number): void; tap(x: number, y: number): void;
  state: { solved: boolean; moves: number; best: number; level: number };
  play: { hintMove(): { from: number; to: number } | null; cellCenter(i: number): { x: number; y: number } };
};

async function open(page: Page, query: string) {
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect.poll(() => page.evaluate(() => { window.game!.step(10); return window.game!.scene; })).toBe('play');
}

test.setTimeout(60_000);

test('level 1: the solver\'s slides pour the drink into the cup in the best number of moves', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await open(page, 'manual=1&level=1');
  const result = await page.evaluate(() => {
    const g = window.game as unknown as Hook;
    for (let k = 0; k < 20 && !g.state.solved; k++) {
      const m = g.play.hintMove();
      if (!m) break;
      const c = g.play.cellCenter(m.from);
      g.tap(c.x, c.y);
      g.step(20); // the slide animation
    }
    return { ...g.state };
  });
  expect(result.solved).toBe(true);
  expect(result.moves).toBe(result.best);
  // the pour and the cup take ~2.5 s of game time; headless software rendering is slow, so allow time
  await expect.poll(() => page.evaluate(() => { window.game!.step(60); return window.game!.scene; }), { timeout: 30_000 }).toBe('win');
  expect(await page.evaluate(() => (window.game as unknown as { state: { stars: number } }).state.stars)).toBe(3);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pipe-pour.progress') ?? '{}').stars?.[0])).toBe(3);
  expect(errors).toEqual([]);
});

test('a tile with no gap beside it does not move', async ({ page }) => {
  await open(page, 'manual=1&level=1');
  const moves = await page.evaluate(() => {
    const g = window.game as unknown as Hook & { play: { cellCenter(i: number): { x: number; y: number } } };
    const c = g.play.cellCenter(0); // the corner tile: level 1's gap is never next to it
    g.tap(c.x, c.y); g.step(20);
    return g.state.moves;
  });
  expect(moves).toBe(0);
});
