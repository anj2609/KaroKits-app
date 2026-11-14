// Lantern Slash story 006 (tutorial, HUD, pause): the first play shows the tutorial and the first cut
// clears it and saves tutorialSeen; the HUD sits above the Over dim; Escape pauses and resumes.
// Captures the story's evidence in production/qa/evidence/slice/06-*.png. Driven through the kit's
// hook (?manual=1: step() is the only clock); every frame is read in the same task that drew it.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DIR = 'production/qa/evidence/slice';
const W = 720;
const PROGRESS_KEY = 'slice.progress';

interface Item { alive: boolean; kind: string; x: number; y: number; vy: number }
interface Hook {
  scene: string;
  state: { score: number; lives: number; over: boolean; tutorial: boolean; items: Item[]; t: number;
    spawnAt(kind: string, x: number, y: number): boolean };
  play: { scale: { height: number }; hint: { t: number } | null;
    scene: { manager: { getIndex(key: string): number } } };
  step(n?: number): void; press(code: string): void; tap(x: number, y: number): void; swipe(points: [number, number][]): void;
}
declare global { interface Window { game?: unknown } }

/** Opens the build with the given saved progress (null: a first-time player). */
async function open(page: Page, progress: object | null, query = 'manual=1&seed=7'): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  if (progress) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [PROGRESS_KEY, JSON.stringify(progress)] as const);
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

async function startRound(page: Page): Promise<void> {
  await stepUntil(page, 'title');
  await page.evaluate(() => (window.game as Hook).press('Space'));
  await stepUntil(page, 'play');
  await page.evaluate(() => (window.game as Hook).step(3)); // play + HUD scenes created
}

const save = (name: string, png: string) => {
  mkdirSync(resolve(DIR), { recursive: true });
  writeFileSync(resolve(DIR, name), Buffer.from(png.split(',')[1], 'base64'));
};

test('title shows the game name, tagline and best over the festival backdrop', async ({ page }) => {
  const errors = await open(page, { best: 42, plays: 3, tutorialSeen: true });
  await stepUntil(page, 'title');
  const png = await page.evaluate(() => {
    (window.game as Hook).step(60);
    return (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
  });
  save('06-title.png', png);
  expect(errors).toEqual([]);
});

test('first play: one slow lantern with the tutorial; the first cut clears it and saves tutorialSeen', async ({ page }) => {
  const errors = await open(page, null);
  await startRound(page);
  const res = await page.evaluate(() => {
    const g = window.game as Hook, st = g.state;
    const canvas = () => (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
    const tut = () => st.items.filter(i => i.alive);
    const startTutorial = st.tutorial;
    // The tutorial lantern rises slowly; wait for it to near its peak (and never more than one).
    let maxAlive = 0;
    for (let i = 0; i < 600 && !(tut().length === 1 && tut()[0].vy > -40); i++) { g.step(1); maxAlive = Math.max(maxAlive, tut().length); }
    // Catch the ghost finger mid-sweep for the capture.
    for (let i = 0; i < 120; i++) { const p = ((g.play.hint?.t ?? 0) % 1.4) / 1.4; if (p > 0.28 && p < 0.34) break; g.step(1); }
    const png = canvas();
    const l = tut()[0];
    const seenBefore = localStorage.getItem('slice.progress');
    const x = Math.round(l.x), y = Math.round(l.y);
    g.swipe([[x - 240, y + 60], [x - 160, y + 40], [x - 80, y + 20], [x, y], [x + 80, y - 20], [x + 160, y - 40]]);
    g.step(30);
    return { startTutorial, maxAlive, kind: l.kind, png, seenBefore, tutorial: st.tutorial, score: st.score, lives: st.lives,
      saved: JSON.parse(localStorage.getItem('slice.progress') ?? '{}') as { tutorialSeen?: boolean } };
  });
  save('06-tutorial.png', res.png);
  expect(res.startTutorial).toBe(true);
  expect(res.maxAlive).toBe(1);
  expect(res.kind).toBe('lantern');
  expect(res.seenBefore === null || !JSON.parse(res.seenBefore).tutorialSeen).toBe(true);
  expect(res.tutorial).toBe(false);
  expect(res.score).toBeGreaterThan(0);
  expect(res.saved.tutorialSeen).toBe(true);
  expect(errors).toEqual([]);
});

test('a returning player gets no tutorial', async ({ page }) => {
  const errors = await open(page, { best: 0, plays: 1, tutorialSeen: true });
  await startRound(page);
  expect(await page.evaluate(() => (window.game as Hook).state.tutorial)).toBe(false);
  expect(errors).toEqual([]);
});

test('HUD in play; Escape pauses and resumes; a stroke from the pause button never cuts; HUD stays above the Over dim', async ({ page }) => {
  const errors = await open(page, { best: 0, plays: 1, tutorialSeen: true });
  await startRound(page);
  const play = await page.evaluate(() => {
    const g = window.game as Hook, st = g.state, h = g.play.scale.height, y = Math.round(h * 0.5);
    // Score some points and lose one life, then capture with lanterns in the air.
    for (const x of [200, 360, 520]) st.spawnAt('lantern', x, y);
    g.swipe([[60, y], [200, y], [360, y], [520, y], [660, y]]);
    st.spawnAt('lantern', 640, h + 20);
    g.step(90); // the lost life has finished guttering out
    st.spawnAt('lantern', 180, y - 120); st.spawnAt('lantern', 520, y + 60);
    g.step(2);
    return { png: (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png'), score: st.score, lives: st.lives };
  });
  save('06-hud-play.png', play.png);
  expect(play.score).toBeGreaterThan(0);
  expect(play.lives).toBe(2);

  // A stroke that starts on the pause button does not cut a lantern under its path.
  const cut = await page.evaluate(w => {
    const g = window.game as Hook, st = g.state;
    const before = st.score;
    st.spawnAt('lantern', w - 70, 200);
    g.swipe([[w - 70, 80], [w - 70, 160], [w - 70, 240], [w - 70, 320]]);
    return { before, after: st.score };
  }, W);
  expect(cut.after).toBe(cut.before);
  await stepUntil(page, 'play'); // the tap on the button opened Pause: resume first
  await page.evaluate(() => (window.game as Hook).step(2));

  await page.evaluate(() => (window.game as Hook).press('Escape'));
  await stepUntil(page, 'pause');
  const paused = await page.evaluate(() => {
    const g = window.game as Hook, t0 = g.state.t;
    g.step(20);
    return { png: (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png'), dt: g.state.t - t0 };
  });
  save('06-pause.png', paused.png);
  expect(paused.dt).toBe(0);
  await page.evaluate(() => (window.game as Hook).press('Escape'));
  await stepUntil(page, 'play');

  // End the run on a firecracker with a new best: the Over overlay shows the best_banner, HUD above it.
  const over = await page.evaluate(() => {
    const g = window.game as Hook, st = g.state, h = g.play.scale.height, y = Math.round(h * 0.6);
    st.spawnAt('firecracker', 360, y);
    g.swipe([[160, y], [260, y], [360, y], [460, y], [560, y]]);
    g.step(170);
    const m = g.play.scene.manager;
    return { png: (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png'), scene: g.scene,
      hudAbove: m.getIndex('hud') > m.getIndex('over') };
  });
  save('06-over-newbest.png', over.png);
  expect(over.scene).toBe('over');
  expect(over.hudAbove).toBe(true);
  expect(errors).toEqual([]);
});
