// Lantern Slash scripted rounds. Story 001: a swipe through a live lantern scores (its halves start
// at angle 0 and split left/right); a lantern left to fall costs a life. Story 002: a swipe through
// a firecracker ends the run at once (endedBy 'firecracker'). Driven through the kit's hook (?manual=1: step() is the only clock).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const EVIDENCE = 'production/qa/evidence/slice/story-002-cut.png';

interface Item { alive: boolean; kind: string; x: number; y: number; vy: number; cut: boolean; slot: number }
interface HalfItem { alive: boolean; side: 'left' | 'right'; x: number; y: number; angle: number; age: number }
interface State {
  score: number; lives: number; objects: number; over: boolean; t: number; items: Item[];
  halfItems: HalfItem[]; endedBy: 'lives' | 'firecracker' | null;
}
interface Hook {
  scene: string; state: State; play: { scale: { height: number } };
  step(n?: number): void; press(code: string): void; swipe(points: [number, number][]): void;
}
declare global { interface Window { game?: unknown } }

async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch { /* blocked */ } });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof (window.game as Hook | undefined)?.step)).toBe('function');
  return errors;
}

async function stepUntil(page: Page, scene: string): Promise<void> {
  await expect.poll(() => page.evaluate(s => {
    const g = window.game as Hook;
    for (let i = 0; i < 12 && g.scene !== s; i++) g.step(10);
    return g.scene;
  }, scene)).toBe(scene);
}

test('a fast swipe through a lantern scores, and a lantern left to fall costs a life', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=7');
  await stepUntil(page, 'title');
  await page.evaluate(() => (window.game as Hook).press('Space'));
  await stepUntil(page, 'play');

  // Step until a lantern is well on screen, then read where it is.
  const target = await page.evaluate(() => {
    const g = window.game as Hook, h = g.play.scale.height;
    for (let i = 0; i < 600; i++) {
      g.step(1);
      const it = g.state.items.find(o => o.alive && !o.cut && o.kind === 'lantern' && o.y < h * 0.8);
      if (it) return { x: it.x, y: it.y, h };
    }
    return null;
  });
  expect(target).not.toBeNull();
  const before = await page.evaluate(() => (window.game as Hook).state.score);
  expect(before).toBe(0);

  // Swipe across it (one frame per point: 140 px per frame, far above min_cut_speed).
  await page.evaluate(({ x, y }) => {
    const g = window.game as Hook;
    g.swipe([[x - 140, y], [x, y], [x + 140, y]]);
    g.step(2);
  }, target!);
  const afterCut = await page.evaluate(() => (window.game as Hook).state);
  expect(afterCut.score).toBeGreaterThan(before);
  // The halves start at angle 0 where the whole was (angle = spin x age, never accumulated),
  // the left one drifts left and turns counter-clockwise, the right one the mirror image.
  const halves = afterCut.halfItems.filter(hv => hv.alive);
  expect(halves.map(hv => hv.side).sort()).toEqual(['left', 'right']);
  const left = halves.find(hv => hv.side === 'left')!, right = halves.find(hv => hv.side === 'right')!;
  expect(left.x).toBeLessThan(right.x);
  expect(left.angle).toBeLessThan(0);
  expect(right.angle).toBeGreaterThan(0);
  expect(Math.abs(left.angle)).toBeLessThan(20);
  expect(left.angle / left.age).toBeCloseTo(-right.angle / right.age, 6);
  mkdirSync(resolve('production/qa/evidence/slice'), { recursive: true });
  // Read the frame inside the same task that drew it: a Playwright element screenshot wakes the
  // sleeping loop (visibility/focus) and real time runs on while it captures, so it would show the
  // halves several hundred ms later than the state checked above.
  const png = await page.evaluate(() => {
    (window.game as Hook).step(1);
    return (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
  });
  writeFileSync(resolve(EVIDENCE), Buffer.from(png.split(',')[1], 'base64'));

  // A slow drag through a lantern never cuts.
  const slow = await page.evaluate(() => {
    const g = window.game as Hook, h = g.play.scale.height;
    for (let i = 0; i < 600; i++) {
      g.step(1);
      const it = g.state.items.find(o => o.alive && !o.cut && o.kind === 'lantern' && o.y < h * 0.8);
      if (it) {
        const s = g.state.score;
        g.swipe([[it.x - 6, it.y], [it.x - 2, it.y], [it.x + 2, it.y], [it.x + 6, it.y]]);
        return { before: s, after: g.state.score };
      }
    }
    return null;
  });
  expect(slow).not.toBeNull();
  expect(slow!.after).toBe(slow!.before);

  // Leave everything alone: the next uncut lantern falls and a life is lost.
  const lives = await page.evaluate(() => {
    const g = window.game as Hook;
    for (let i = 0; i < 900 && g.state.lives === 3; i++) g.step(1);
    return g.state.lives;
  });
  expect(lives).toBe(2);
  expect(errors).toEqual([]);
});

test('three missed lanterns end the round in the Over overlay', async ({ page }) => {
  const errors = await open(page, 'manual=1&seed=3');
  await stepUntil(page, 'title');
  await page.evaluate(() => (window.game as Hook).press('Space'));
  await stepUntil(page, 'play');
  const end = await page.evaluate(() => {
    const g = window.game as Hook;
    for (let i = 0; i < 3000 && g.scene !== 'over'; i++) g.step(1);
    return { scene: g.scene, lives: g.state.lives, over: g.state.over, endedBy: g.state.endedBy };
  });
  expect(end).toEqual({ scene: 'over', lives: 0, over: true, endedBy: 'lives' });
  expect(errors).toEqual([]);
});

test('a swipe through a firecracker ends the run at once, and earlier points stay', async ({ page }) => {
  test.setTimeout(240_000); // ~30+ s of game time, stepped and drawn frame by frame
  const errors = await open(page, 'manual=1&seed=5');
  await stepUntil(page, 'title');
  await page.evaluate(() => (window.game as Hook).press('Space'));
  await stepUntil(page, 'play');

  // Play on: cut every lantern (away from any firecracker) until a firecracker is well on screen.
  // Each cut re-uses pooled halves, so every live half is also checked to start from angle 0.
  const found = await page.evaluate(() => {
    const g = window.game as Hook, h = g.play.scale.height;
    let badHalf = 0, firstCrackerT = -1;
    const near = (x: number, y: number) => g.state.items.some(o => o.alive && o.kind === 'firecracker' &&
      Math.abs(o.y - y) < o.slot && o.x > x - 140 - o.slot && o.x < x + 140 + o.slot);
    for (let i = 0; i < 7000 && !g.state.over; i++) {
      g.step(1);
      for (const hv of g.state.halfItems) if (hv.alive && hv.age < 0.05 && Math.abs(hv.angle) > 15) badHalf++;
      const fc = g.state.items.find(o => o.alive && o.kind === 'firecracker' && o.y < h * 0.75 && o.y > h * 0.2);
      if (fc) {
        if (firstCrackerT < 0) firstCrackerT = g.state.t;
        return { x: fc.x, y: fc.y, t: g.state.t, firstCrackerT, lives: g.state.lives, score: g.state.score, badHalf };
      }
      const it = g.state.items.find(o => o.alive && !o.cut && o.kind === 'lantern' && o.y < h * 0.8 && !near(o.x, o.y));
      if (it) g.swipe([[it.x - 140, it.y], [it.x, it.y], [it.x + 140, it.y]]);
    }
    return null;
  });
  expect(found).not.toBeNull();
  expect(found!.t).toBeGreaterThanOrEqual(30); // firecracker_start_s
  expect(found!.badHalf).toBe(0);
  expect(found!.lives).toBeGreaterThan(0);
  expect(found!.score).toBeGreaterThan(0);

  const after = await page.evaluate(({ x, y }) => {
    const g = window.game as Hook;
    g.swipe([[x - 140, y], [x, y], [x + 140, y]]);
    const st = g.state;
    const frozen = st.items.filter(o => o.alive).map(o => [o.x, o.y]);
    const res = { over: st.over, endedBy: st.endedBy, score: st.score, lives: st.lives, scene: g.scene, frozen, later: [] as number[][] };
    g.step(10);
    res.later = g.state.items.filter(o => o.alive).map(o => [o.x, o.y]);
    return res;
  }, found!);
  expect(after.over).toBe(true);
  expect(after.endedBy).toBe('firecracker');
  expect(after.score).toBeGreaterThanOrEqual(found!.score);
  expect(after.lives).toBe(found!.lives);
  expect(after.scene).toBe('play');
  expect(after.later).toEqual(after.frozen);

  // A second swipe does nothing; after firecracker_end_delay_s the Over overlay opens.
  const end = await page.evaluate(() => {
    const g = window.game as Hook, s = g.state.score;
    g.swipe([[100, 600], [360, 600], [620, 600]]);
    for (let i = 0; i < 300 && g.scene !== 'over'; i++) g.step(1);
    return { scene: g.scene, endedBy: g.state.endedBy, same: g.state.score === s };
  });
  expect(end).toEqual({ scene: 'over', endedBy: 'firecracker', same: true });
  expect(errors).toEqual([]);
});

// ---- Story 003 (combo, koi) and story 004 (t counts only unpaused time) --------------------------
// spawnAt is the scene's test-only helper (present only under ?manual=1): a resting object at x, y.
interface ComboState extends State {
  combo: number; lastBonus: number; strokes: number;
  spawnAt(kind: string, x: number, y: number): boolean;
}

async function startRound(page: Page, seed: number): Promise<string[]> {
  const errors = await open(page, `manual=1&seed=${seed}`);
  await stepUntil(page, 'title');
  await page.evaluate(() => (window.game as Hook).press('Space'));
  await stepUntil(page, 'play');
  return errors;
}

test('combo: one swipe through 3 lanterns in a row adds 3 + 2, and a koi adds score_koi with no halves', async ({ page }) => {
  const errors = await startRound(page, 7);
  const res = await page.evaluate(() => {
    const g = window.game as Hook, st = () => g.state as unknown as ComboState, y = Math.round(g.play.scale.height * 0.4);
    const before = st().score, strokes = st().strokes;
    for (const x of [180, 360, 540]) st().spawnAt('lantern', x, y);
    g.swipe([[40, y], [180, y], [360, y], [540, y], [680, y]]);
    const combo = { score: st().score - before, lastBonus: st().lastBonus, strokes: st().strokes - strokes, comboAfter: st().combo };
    const callout = (g.play as unknown as { comboText: { text: string } }).comboText.text;
    g.step(1);
    const png = (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
    // A koi alone: +score_koi (10), no halves, no bonus (n = 1).
    g.step(60); // the combo's halves fade out (half_fade_s)
    const k0 = st().score, halves0 = st().halfItems.filter(h => h.alive).length;
    st().spawnAt('koi', 360, y);
    g.swipe([[200, y], [360, y], [520, y]]);
    const koi = { gain: st().score - k0, halvesAdded: st().halfItems.filter(h => h.alive).length - halves0, lastBonus: st().lastBonus };
    return { before, combo, callout, koi, png };
  });
  expect(res.before).toBe(0);
  expect(res.combo).toEqual({ score: 3 + 2, lastBonus: 2, strokes: 1, comboAfter: 0 });
  expect(res.callout).toBe('COMBO x3!');
  expect(res.koi.gain).toBe(10);
  expect(res.koi.halvesAdded).toBe(0);
  expect(res.koi.lastBonus).toBe(0);
  mkdirSync(resolve('production/qa/evidence/slice'), { recursive: true });
  writeFileSync(resolve('production/qa/evidence/slice/story-003-combo.png'), Buffer.from(res.png.split(',')[1], 'base64'));
  expect(errors).toEqual([]);
});

test('combo: a stroke that cuts a firecracker keeps its cuts but pays no bonus', async ({ page }) => {
  const errors = await startRound(page, 7);
  const res = await page.evaluate(() => {
    const g = window.game as Hook, st = () => g.state as unknown as ComboState, y = Math.round(g.play.scale.height * 0.4);
    for (const x of [140, 290, 440]) st().spawnAt('lantern', x, y);
    st().spawnAt('firecracker', 600, y);
    g.swipe([[20, y], [140, y], [290, y], [440, y], [600, y], [700, y]]);
    return { score: st().score, lastBonus: st().lastBonus, endedBy: st().endedBy };
  });
  expect(res).toEqual({ score: 3, lastBonus: 0, endedBy: 'firecracker' });
  expect(errors).toEqual([]);
});

test('pace: t stops while the round is paused and runs again on resume', async ({ page }) => {
  const errors = await startRound(page, 7);
  const res = await page.evaluate(() => {
    const g = window.game as Hook & { tap(x: number, y: number): void };
    g.step(30);
    g.tap(720 - 70, 80); // the kit's pause button
    const t0 = g.state.t, scene = g.scene;
    g.step(120);
    const t1 = g.state.t;
    g.press('Escape');
    g.step(60);
    return { scene, paused: t1 - t0, after: g.state.t - t1, back: g.scene };
  });
  expect(res.scene).toBe('pause');
  expect(res.paused).toBe(0);
  expect(res.after).toBeGreaterThan(0.9);
  expect(res.after).toBeLessThan(1.1);
  expect(res.back).toBe('play');
  expect(errors).toEqual([]);
});
