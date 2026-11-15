// Back, as the kit owns it (hub-rules §1): play opens the pause screen and Back again resumes; any other
// screen returns to the title; on the title Back asks with the hub's own "Leave game?" dialog
// (GameHub.askLeave), and outside the hub (or in an older hub) it leaves directly.
import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;

async function open(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build('manual=1'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  return errors;
}

async function stepUntil(page: Page, scene: string): Promise<void> {
  await expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 12 && window.game!.scene !== s; i++) window.game!.step(10);
    return window.game!.scene;
  }, scene)).toBe(scene);
}

/** Paused: the pause scene on top, or the play scene's own pause overlay. */
const paused = (page: Page): Promise<boolean> => page.evaluate(() => {
  const g = window.game!;
  const s = g.state as { paused?: boolean } | undefined;
  return g.scene === 'pause' || s?.paused === true || (g.play as unknown as { paused?: boolean })?.paused === true;
});

test("Back on the title asks with the hub's own dialog @boot", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { GameHub: unknown; askedLeave: number };
    w.askedLeave = 0;
    w.GameHub = { exit() { /* the hub would close the game */ }, askLeave() { w.askedLeave++; }, on() { return Promise.resolve(); } };
  });
  const errors = await open(page);
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.back!());
  expect(await page.evaluate(() => (window as unknown as { askedLeave: number }).askedLeave)).toBe(1);
  expect(await page.evaluate(() => window.game!.exited)).toBe(false);
  expect(await page.evaluate(() => window.game!.scene)).toBe('title');
  expect(errors).toEqual([]);
});

test('Back in play pauses, Back again resumes; Back on the title outside the hub leaves @boot', async ({ page }) => {
  const errors = await open(page);
  await stepUntil(page, 'title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil(page, 'play');
  await page.evaluate(() => window.game!.step(30));
  await page.evaluate(() => { window.game!.back!(); window.game!.step(2); });
  expect(await paused(page)).toBe(true);
  await page.evaluate(() => { window.game!.back!(); window.game!.step(30); });
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  expect(await paused(page)).toBe(false);
  // leave the round for the title, then Back there: no askLeave outside the hub, so it leaves
  await page.evaluate(() => { window.game!.play!.scene.start('title'); window.game!.step(1); });
  await stepUntil(page, 'title');
  expect(await page.evaluate(() => window.game!.exited)).toBe(false);
  await page.evaluate(() => window.game!.back!());
  expect(await page.evaluate(() => window.game!.exited)).toBe(true);
  expect(errors).toEqual([]);
});
