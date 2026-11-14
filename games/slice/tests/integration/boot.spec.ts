// Playwright: the single-file build opened from disk, driven through the kit's hook
// (window.game: scene, state, press, step, tap, swipe; ?manual=1 makes step() the only clock).
// These two tests come with the kit and pass for every game made from it; a game adds its own
// scripted run in its own spec file (see KIT.md). npm run smoke runs only the @boot test.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const W = 720;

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

test('boots to the title screen with no errors @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await stepUntil(page, 'title');
  const size = await page.locator('#game canvas').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});

test('Space starts a round; the pause button pauses it and Escape resumes', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil(page, 'play');
  expect(await page.evaluate(() => window.game!.state)).toBeTruthy();
  await page.evaluate(w => (window.game as unknown as { tap(x: number, y: number): void }).tap(w - 70, 80), W);
  await stepUntil(page, 'pause');
  await page.evaluate(() => window.game!.press('Escape'));
  await stepUntil(page, 'play');
  expect(errors).toEqual([]);
});
