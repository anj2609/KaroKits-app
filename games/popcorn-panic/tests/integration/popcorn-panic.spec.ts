// Popcorn Panic scripted run: a bot taps the biggest group through the hook until the round ends.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

declare global { interface Window { adEvents?: string[] } }

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  // A recording AdForge stub: only adEvent matters here (the kit's other calls are optional).
  await page.addInitScript(() => {
    window.adEvents = [];
    (window as unknown as { AdForge: unknown }).AdForge = {
      state: { status: 'idle', ads: 0 },
      ready: async () => true,
      patchPhaser: () => true,
      has: () => false,
      sprite: (_k: string, f?: string) => f,
      adEvent: (key: string, kind: string) => { window.adEvents!.push(`${key}:${kind}`); },
    };
  });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

async function stepUntil(page: Page, scene: string): Promise<void> {
  await expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 12 && window.game!.scene !== s; i++) window.game!.step(10);
    return window.game!.scene;
  }, scene)).toBe(scene);
}

/** Source of the in-page bot: taps the biggest group once, returns its size (0 if none). */
const TAP_BEST = `(() => {
  const g = window.game;
  const grid = g.state.grid;
  const seen = new Set();
  let best = { n: 0, c: 0, r: 0 };
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) {
    if (seen.has(c + ',' + r)) continue;
    const stack = [[c, r]];
    seen.add(c + ',' + r);
    let n = 0;
    while (stack.length) {
      const [x, y] = stack.pop();
      n++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = y + dy;
        if (b < 0 || b >= grid.length || a < 0 || a >= grid[0].length || seen.has(a + ',' + b)) continue;
        if (grid[b][a].color !== grid[y][x].color) continue;
        seen.add(a + ',' + b);
        stack.push([a, b]);
      }
    }
    if (n > best.n) best = { n, c, r };
  }
  if (best.n < 2) return 0;
  g.tap(g.play.gx + best.c * 92 + 46, g.play.gy + best.r * 92 + 46);
  return best.n;
})`;

test('scripted run: tap groups, score rises, adEvent fires, round ends in game over', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=3');
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil(page, 'play');
  await page.evaluate(() => window.game!.step(30));

  // first tap: the first-play hint group is ready
  const first = await page.evaluate(src => (eval(src) as () => number)(), TAP_BEST);
  expect(first).toBeGreaterThanOrEqual(2);
  const s1 = await page.evaluate(() => window.game!.state as { score: number; tapped: number });
  expect(s1.score).toBeGreaterThanOrEqual(5 * first * first);
  expect(s1.tapped).toBeGreaterThanOrEqual(first);
  expect((await page.evaluate(() => window.adEvents!)).some(e => /^kernel_\w+:popped$/.test(e))).toBe(true);

  // bot: a tap every 40 frames for ~8 s, then the clock jumps to the last second and the round runs out
  await page.evaluate(src => {
    const tb = eval(src) as () => number;
    for (let i = 0; i < 6; i++) { window.game!.step(25); tb(); }
  }, TAP_BEST);
  await page.evaluate(() => { const st = window.game!.state as { now: number; bonusS: number }; st.now = (60 + st.bonusS) * 1000 - 500; });
  await expect.poll(() => page.evaluate(() => {
    for (let i = 0; i < 10 && window.game!.scene === 'play'; i++) window.game!.step(10);
    return window.game!.scene;
  }), { timeout: 45000, intervals: [50] }).toBe('over');

  const events = await page.evaluate(() => window.adEvents!);
  expect(events.filter(e => e.endsWith(':popped')).length).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

test('scripted run: a fresh round starts full, running and unpaused', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=5');
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil(page, 'play');
  const st = await page.evaluate(() => {
    const s = window.game!.state as { score: number; timeLeft: number; paused: boolean; over: boolean; grid: unknown[][] };
    return { score: s.score, timeLeft: s.timeLeft, paused: s.paused, over: s.over, rows: s.grid.length, cols: s.grid[0].length };
  });
  expect(st).toMatchObject({ score: 0, paused: false, over: false, rows: 7, cols: 7 });
  expect(st.timeLeft).toBeGreaterThan(59);
  expect(errors).toEqual([]);
});
