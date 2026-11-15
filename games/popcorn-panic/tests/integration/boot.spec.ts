// Playwright: the single-file build opened from disk, driven through the kit's hook
// (window.game: scene, state, play, press, tap, swipe, step; ?manual=1 makes step() the only clock).
// The @boot test is the kit's and holds for every game. The second test is the demo's own
// scripted run: a game replaces it with a run of its own round. npm run smoke runs only @boot.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

/** Opens the build and collects every page error and console error. */
async function open(page: Page, query: string): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build(query));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

/** Runs frames until the hook reports the scene (asset loading is async, so it polls). */
async function stepUntil(page: Page, scene: string): Promise<void> {
  await expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 12 && window.game!.scene !== s; i++) window.game!.step(10);
    return window.game!.scene;
  }, scene)).toBe(scene);
}

test('boots past loading to the first screen with no errors @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await expect.poll(() => page.evaluate(() => { window.game!.step(10); return window.game!.scene; })).not.toBe('boot');
  const size = await page.locator('#game canvas').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});

test('Back: play opens pause then resumes, other screens return home, home leaves to the hub @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil(page, 'play');
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  expect(await page.evaluate(() => (window.game!.state as { paused: boolean }).paused)).toBe(true);
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  expect(await page.evaluate(() => (window.game!.state as { paused: boolean }).paused)).toBe(false);
  // run the round out to the game over screen (a non-home screen)
  await page.evaluate(() => { const st = window.game!.state as { now: number; bonusS: number }; st.now = (60 + st.bonusS) * 1000 - 500; });
  await expect.poll(() => page.evaluate(() => {
    for (let i = 0; i < 20 && window.game!.scene !== 'over'; i++) window.game!.step(10);
    return window.game!.scene;
  }), { timeout: 60000, intervals: [50] }).toBe('over');
  await page.evaluate(() => window.game!.back());
  await stepUntil(page, 'title');
  expect(await page.evaluate(() => window.game!.exited)).toBe(false);
  await page.evaluate(() => window.game!.back());
  expect(await page.evaluate(() => window.game!.exited)).toBe(true);
  expect(errors).toEqual([]);
});
