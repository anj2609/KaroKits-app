// Drive-In Convoy: the round bot (plays level 1 like a decent player through the hook, to the win card), Back in
// play / on the title, later levels, level select and the result cards. Writes production/qa/bot-score.json.
import { expect, test, type Page } from '@playwright/test';
import { open, startRound, stepUntil, writeBotScore } from './kit';

interface Car { id: number; col: number; row: number; dir: string; color: number; clear: boolean; group: number }
interface St { score: number; level: number; status: string; reason: string | null; paused: boolean; timeLeft: number;
  queueLen: number; moving: number; carsLeft: number; stars: number; cars: Car[] }

const state = (page: Page) => page.evaluate(() => window.game!.state as unknown as St);
// state.paused is only refreshed in update(), which stops while paused (reported as a game bug): read the scene itself
const isPaused = (page: Page) => page.evaluate(() => (window.game!.play as unknown as { paused: boolean }).paused);
const msLeft = (page: Page) => page.evaluate(() => (window.game!.play as unknown as { g: { timeLeftMs: number } }).g.timeLeftMs);

/** One decision: tap the clear car whose convoy is biggest (bigger convoys keep the road free), but only while
 *  the road (queue + cars still driving) has room; otherwise wait for the head slot to drain. */
async function decide(page: Page): Promise<{ scene: string; status: string; score: number; level: number }> {
  return page.evaluate(() => {
    const g = window.game!;
    const s = g.state as unknown as St;
    const p = g.play as unknown as { tapCar(id: number): void };
    if (g.scene === 'play' && s.status === 'playing' && !s.paused) {
      const used = s.queueLen + s.moving;
      const clear = s.cars.filter(c => c.clear);
      if (clear.length && used < 6) {
        // prefer big convoys; when the road is getting full, only take the biggest (singles wait for a drain)
        clear.sort((a, b) => b.group - a.group);
        const best = clear[0];
        if (used <= 3 || best.group >= 2 || used < 5) p.tapCar(best.id);
      }
    }
    g.step(12);
    const t = g.state as unknown as St;
    return { scene: g.scene, status: t?.status ?? '', score: t?.score ?? 0, level: t?.level ?? 0 };
  });
}

async function playLevel(page: Page): Promise<{ won: boolean; score: number; frames: number }> {
  let frames = 0, score = 0, won = false;
  for (let i = 0; i < 1400; i++) {
    const r = await decide(page);
    frames += 12; score = Math.max(score, r.score);
    if (r.status === 'won') won = true;
    if (r.status !== 'playing' || r.scene !== 'play') break;
  }
  return { won, score, frames };
}

test('round bot: clears level 1 with convoys, writes the bot score', async ({ page }) => {
  test.setTimeout(240_000);
  const errors = await open(page, 'manual=1');
  await startRound(page);
  const first = await state(page);
  expect(first.level).toBe(1);
  expect(first.status).toBe('playing');
  expect(first.cars.length).toBe(8);
  const r = await playLevel(page);
  const end = await state(page);
  expect(end.status, `bot should win level 1 (reason ${end.reason})`).toBe('won');
  expect(end.carsLeft).toBe(0);
  expect(end.score).toBeGreaterThan(80);   // 8 cars x 10 = 80 plus convoy rewards and the time bonus
  expect(end.stars).toBeGreaterThanOrEqual(1);
  await stepUntil(page, 'over');
  const levels = await page.evaluate(() => JSON.parse(localStorage.getItem('dic.progress') ?? '{}').cleared ?? 0);
  expect(levels).toBe(1);
  writeBotScore({ score: end.score, seconds: r.frames / 60, levels: 1 });
  expect(errors).toEqual([]);
});

test('Back in play opens pause, Back again resumes; Back on the title exits', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await startRound(page);
  await page.evaluate(() => window.game!.step(30));
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => window.game!.step(30));
  const t0 = await msLeft(page);
  expect(await isPaused(page)).toBe(true);
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  await page.evaluate(() => window.game!.step(120));
  expect(await msLeft(page)).toBe(t0);          // the clock stands still while paused
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => window.game!.step(30));
  expect(await isPaused(page)).toBe(false);
  expect(await msLeft(page)).toBeLessThan(t0);
  // the pause button opens it too
  expect(await page.evaluate(() => window.game!.tapNamed!('pause'))).toBe(true);
  await page.evaluate(() => window.game!.step(10));
  expect(await isPaused(page)).toBe(true);
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => { window.game!.play!.scene.start('title'); window.game!.step(5); });
  await stepUntil(page, 'title');
  expect(await page.evaluate(() => window.game!.exited)).toBe(false);
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => window.game!.exited)).toBe(true);
  expect(errors).toEqual([]);
});

test('idle-free rules: doing nothing never moves a car; the timer ends it lost with 0 points', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await open(page, 'manual=1');
  await startRound(page);
  for (let i = 0; i < 70; i++) await page.evaluate(() => window.game!.step(60));
  const scene = await page.evaluate(() => window.game!.scene);
  expect(['play', 'over']).toContain(scene);
  const m = await page.evaluate(() => window.game!.measured as { result?: string; score: number }[]);
  expect(m.some(x => x.result === 'win')).toBe(false);
  expect(m.every(x => x.score === 0)).toBe(true);
  expect(m.some(x => x.result === 'lose')).toBe(true);
  expect(errors).toEqual([]);
});

test('level select locks, high level layout and the three result cards', async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await open(page, 'manual=1');
  await stepUntil(page, 'title');
  // locked level 5 does not become the selection
  await page.evaluate(() => window.game!.tapNamed!('level-5'));
  await page.evaluate(() => window.game!.step(20));
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('dic.level') ?? '{"level":1}').level)).toBe(1);
  // a high level plays: 36-ish cars, 9 rows, 6 cols
  await page.evaluate(() => { window.game!.play!.scene.start('play', { level: 15 }); });
  await stepUntil(page, 'play');
  const s = await state(page);
  expect(s.level).toBe(15);
  expect(s.cars.length).toBeGreaterThanOrEqual(30);
  expect(Math.max(...s.cars.map(c => c.col))).toBeLessThanOrEqual(5);
  expect(Math.max(...s.cars.map(c => c.row))).toBeLessThanOrEqual(8);
  // result cards open
  for (const data of [{ score: 400, best: 400, won: true, stars: 3, level: 1 }, { score: 30, best: 90, reason: 'jam', level: 2 }, { score: 0, best: 0, reason: 'time', level: 3 }]) {
    await page.evaluate(d => { window.game!.play!.scene.start('over', d); }, data);
    await stepUntil(page, 'over');
    expect(await page.evaluate(() => window.game!.named!('home') !== undefined)).toBeTruthy();
  }
  expect(errors).toEqual([]);
});

/** Touch targets: tap size of one lot cell at 720x1280 and 720x1000, for a 9-row level. */
for (const h of [1280, 1000]) {
  test(`touch size of lot cells at 720x${h}, level 15`, async ({ page }) => {
    await page.setViewportSize({ width: 720, height: h });
    const errors = await open(page, 'manual=1');
    await stepUntil(page, 'title');
    await page.evaluate(() => { window.game!.play!.scene.start('play', { level: 15 }); });
    await stepUntil(page, 'play');
    const cell = await page.evaluate(() => {
      const s = window.game!.state as unknown as St;
      const xs = [...new Set(s.cars.map(c => Math.round(c.x)))].sort((a, b) => a - b);
      const ys = [...new Set(s.cars.map(c => Math.round(c.y)))].sort((a, b) => a - b);
      return { dx: xs.length > 1 ? xs[1] - xs[0] : 0, dy: ys.length > 1 ? ys[1] - ys[0] : 0, H: (window as unknown as { innerHeight: number }).innerHeight };
    });
    console.log(`CELL 720x${h}: ${JSON.stringify(cell)}`);
    expect(cell.dy).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
}
