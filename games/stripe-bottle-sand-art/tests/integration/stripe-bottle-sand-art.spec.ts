// Round bot: plays levels the way a decent player does (reads the label, drags the right sand block
// to the funnel of the first unfinished bottle, releases), through the hook. Writes the bot score.
import { expect, test } from '@playwright/test';
import { open, startRound, stepUntil, writeBotScore } from './kit';

type St = { level: number; score: number; won: boolean; pouring: boolean; starsLeft: number;
  bottles: { target: string[]; filled: string[]; muds: number }[] };

test('bot plays three levels cleanly, scores, writes the bot score', async ({ page }) => {
  test.setTimeout(300_000);
  const errors = await open(page, 'manual=1');
  await startRound(page);
  let frames = 0, total = 0, levels = 0;
  for (let lv = 1; lv <= 3; lv++) {
    for (let guard = 0; guard < 80; guard++) {
      const r = await page.evaluate(() => {
        const g = window.game!;
        const p = g.play as unknown as { blocks: { color: string; hx: number; hy: number }[]; views: { fx: number; fy: number }[] };
        const s = g.state as St;
        if (s.won) return { done: true, score: s.score, frames: 0 };
        if (!s.pouring) {
          const bi = s.bottles.findIndex(b => b.filled.length < b.target.length);
          const need = s.bottles[bi].target[s.bottles[bi].filled.length];
          const blk = p.blocks.find(b => b.color === need)!;
          const v = p.views[bi];
          // finger 40 below the funnel centre: the block lifts 40 above the finger
          g.swipe([[blk.hx, blk.hy], [(blk.hx + v.fx) / 2, (blk.hy + v.fy) / 2], [v.fx, v.fy + 40]]);
        }
        g.step(50);
        return { done: false, score: s.score, frames: 52 };
      });
      frames += r.frames;
      if (r.done) break;
    }
    const st = await page.evaluate(() => window.game!.state as St);
    expect(st.won, `level ${lv} should be won`).toBe(true);
    expect(st.starsLeft).toBe(3);
    expect(st.score).toBeGreaterThan(300);
    total += st.score; levels++;
    // let the win card settle (tweens use real time), then Next
    for (let i = 0; i < 20; i++) { await page.waitForTimeout(40); await page.evaluate(() => window.game!.step(3)); }
    frames += 60;
    if (lv < 3) {
      expect(await page.evaluate(() => window.game!.tapNamed!('next'))).toBe(true);
      await expect.poll(() => page.evaluate(() => { window.game!.step(5); return (window.game!.state as St).level; }), { timeout: 30_000 }).toBe(lv + 1);
    }
  }
  expect(errors).toEqual([]);
  writeBotScore({ score: total, seconds: frames / 60, levels });
});

test('a wrong colour makes mud and costs a star; a miss does nothing', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await startRound(page);
  const out = await page.evaluate(() => {
    const g = window.game!;
    const p = g.play as unknown as { blocks: { color: string; hx: number; hy: number }[]; views: { fx: number; fy: number }[] };
    const s = g.state as St;
    const b0 = p.blocks[0];
    g.swipe([[b0.hx, b0.hy], [20, 700]]); g.step(60); // miss
    const afterMiss = s.bottles[0].filled.length;
    const need = s.bottles[0].target[0];
    const wrong = p.blocks.find(b => b.color !== need)!;
    const v = p.views[0];
    g.swipe([[wrong.hx, wrong.hy], [v.fx, v.fy + 40]]); g.step(60);
    return { afterMiss, filled: s.bottles[0].filled.length, muds: s.bottles[0].muds, stars: s.starsLeft };
  });
  expect(out.afterMiss).toBe(0);
  expect(out.filled).toBe(1);
  expect(out.muds).toBe(1);
  expect(out.stars).toBe(2);
  expect(errors).toEqual([]);
});

test('Back in play opens pause, Back again resumes; Back on the title exits', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await startRound(page);
  await page.evaluate(() => window.game!.back());
  await page.evaluate(() => window.game!.step(5));
  expect(await page.evaluate(() => (window.game!.play as unknown as { paused: boolean }).paused)).toBe(true);
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => (window.game!.play as unknown as { paused: boolean }).paused)).toBe(false);
  await page.evaluate(() => window.game!.play!.scene.start('title'));
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => window.game!.exited)).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('layout at 720x1000', () => {
  test.use({ viewport: { width: 720, height: 1000 } });
  test('play, pause and a pour render with no errors and every block inside the canvas', async ({ page }) => {
    const errors = await open(page, 'manual=1');
    await startRound(page);
    const r = await page.evaluate(() => {
      const g = window.game!;
      const p = g.play as unknown as { blocks: { hx: number; hy: number }[]; views: { fx: number; fy: number }[]; scale: { height: number } };
      return { H: p.scale.height, blocks: p.blocks.map(b => [b.hx, b.hy]), funnel: p.views.map(v => [v.fx, v.fy]) };
    });
    for (const [x, y] of [...r.blocks, ...r.funnel]) {
      expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(720);
      expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(r.H);
    }
    // blocks (tray) must sit below every funnel
    expect(Math.min(...r.blocks.map(b => b[1] - 64))).toBeGreaterThan(Math.max(...r.funnel.map(f => f[1])));
    await page.evaluate(() => window.game!.back());
    await page.evaluate(() => window.game!.step(5));
    await page.screenshot({ path: 'production/qa/evidence/stripe-bottle-sand-art/layout-720x1000-pause.png' });
    expect(errors).toEqual([]);
  });
});
