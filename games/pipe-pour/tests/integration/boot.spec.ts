// The kit's check, kept by every game: the build boots past loading with no errors.
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

test('boots past loading to the first screen with no errors @boot', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  await expect.poll(() => page.evaluate(() => { window.game!.step(10); return window.game!.scene; })).not.toBe('boot');
  expect(errors).toEqual([]);
});
