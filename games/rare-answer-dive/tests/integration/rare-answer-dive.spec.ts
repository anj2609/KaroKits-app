// Rare Answer Dive: the round bot (plays like a decent player: reads tiers from the public state, taps the
// deepest valid bubble on screen, never a decoy, takes gems), Back handling, and the bot score for the idle check.
import { expect, test } from '@playwright/test';
import { open, startRound, stepUntil, writeBotScore } from './kit';

interface Tick { depth: number; scene: string; hearts: number; n: number }

test('round bot: dives a whole round, scores, game over, writes the bot score', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await open(page, 'manual=1&seed=1');
  await startRound(page);
  let frames = 0;
  let last: Tick = { depth: 0, scene: 'play', hearts: 3, n: 0 };
  for (let guard = 0; guard < 2000; guard++) {
    last = await page.evaluate((): Tick => {
      const g = window.game!;
      let n = 0;
      for (let k = 0; k < 6 && g.scene === 'play'; k++) {
        const s = g.state as { over: boolean; paused: boolean; bubbles: { tier: string; x: number; y: number }[]; gem: { x: number; y: number } | null };
        if (!s.over && !s.paused) {
          const rank: Record<string, number> = { rare: 3, uncommon: 2, common: 1 };
          const ok = s.bubbles.filter(b => b.tier !== 'decoy' && b.y > 170 && b.y < 1200)
            .sort((a, b) => rank[b.tier] - rank[a.tier] || a.y - b.y);
          if (s.gem) g.tap(s.gem.x, s.gem.y);
          else if (ok.length) g.tap(ok[0].x, ok[0].y);
        }
        g.step(6); n += 6;
      }
      const st = g.state as { depth: number; hearts: number } | undefined;
      return { depth: st?.depth ?? 0, scene: g.scene, hearts: st?.hearts ?? 0, n };
    });
    frames += last.n;
    if (last.scene !== 'play') break;
  }
  expect(last.scene, 'the round should end').not.toBe('play');
  await stepUntil(page, 'over');
  const measured = await page.evaluate(() => window.game!.measured ?? []);
  const run = measured.filter(m => m.kind === 'run').pop();
  expect(run, 'runEnd called').toBeTruthy();
  const score = run!.score;
  expect(score).toBeGreaterThan(300);
  writeBotScore({ score, seconds: frames / 60 });
  expect(errors).toEqual([]);
});

test('Back in play opens pause, Back again resumes; Back on the title exits', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=1');
  await startRound(page);
  await page.evaluate(() => window.game!.step(30));
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => window.game!.step(10));
  expect(await page.evaluate(() => (window.game!.state as { paused: boolean }).paused)).toBe(true);
  const t0 = await page.evaluate(() => (window.game!.state as { promptTimeLeft: number }).promptTimeLeft);
  await page.evaluate(() => window.game!.step(30));
  expect(await page.evaluate(() => (window.game!.state as { promptTimeLeft: number }).promptTimeLeft)).toBe(t0);
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => window.game!.step(10));
  expect(await page.evaluate(() => (window.game!.state as { paused: boolean }).paused)).toBe(false);
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  // home from pause, then Back on the title
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => window.game!.step(10));
  expect(await page.evaluate(() => window.game!.tapNamed!('home'))).toBe(true);
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => window.game!.exited)).toBe(true);
  expect(errors).toEqual([]);
});
