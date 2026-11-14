// Playwright: the single-file build opened from disk, driven through the kit's hook
// (window.game: scene, state, play, press, tap, swipe, step; ?manual=1 makes step() the only clock).
// The @boot test is the kit's and holds for every game. The game's own scripted runs are in
// bounce-court.spec.ts (and the ad swap in adswap.spec.ts). npm run smoke runs only @boot.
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

test('boots past loading to the first screen with no errors @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  await expect.poll(() => page.evaluate(() => { window.game!.step(10); return window.game!.scene; })).not.toBe('boot');
  const size = await page.locator('#game canvas').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});
