// Playwright: the single-file build opened from disk, driven through the
// game-state hook (src/hook.ts). npm run smoke runs only the @boot test.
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
  // Until the game installs its hook, window.game is the canvas (an element's id is a window
  // property), so wait for the hook itself: a library may start after the page has loaded.
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

test('boots to the title screen with no errors @boot', async ({ page }) => {
  const errors = await open(page, 'manual=1');
  expect(await page.evaluate(() => window.game!.scene)).toBe('title');
  const size = await page.locator('#game').boundingBox();
  expect(size && size.width > 0 && size.height > 0).toBe(true);
  expect(errors).toEqual([]);
});

test('play starts from the title and a tap drops a block', async ({ page }) => {
  // The kit's hook has no step()/press() a Phaser game obeys, so this drives the canvas itself:
  // tap PLAY (game coords 360, 0.66 H), then tap the sky to drop the first block.
  const errors = await open(page, '');
  const box = (await page.locator('canvas').boundingBox())!;
  const at = (gx: number, gyRatio: number) => ({ x: box.x + (gx / 720) * box.width, y: box.y + gyRatio * box.height });
  const play = at(360, 0.66);
  await page.mouse.click(play.x, play.y);
  await expect.poll(() => page.evaluate(() => window.game!.scene)).toBe('play');
  await page.waitForTimeout(400);
  const sky = at(360, 0.15);
  await page.mouse.click(sky.x, sky.y);
  await expect.poll(() => page.evaluate(() => {
    const s = window.game!.state as { placed: number; over: boolean };
    return s.placed > 0 || s.over;
  })).toBe(true);
  expect(errors).toEqual([]);
});
