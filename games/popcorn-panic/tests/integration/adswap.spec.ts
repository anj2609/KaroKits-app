// Ad swap: like the real SDK (adforge-game.js patchPhaser), wrap LoaderPlugin.prototype.addFile so every
// sprite key loads one opaque square test ad. The game must still boot and play.
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const KEYS = ['kernel_red', 'kernel_gold', 'kernel_blue', 'kernel_green', 'popcorn', 'drink_can', 'ticket', 'coin', 'star'];

test('ad swap: every sprite key shows an opaque square ad and the game still plays', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.addInitScript((keys: string[]) => {
    const swapped: string[] = [];
    let ad = '';
    (window as unknown as { AdForge: unknown }).AdForge = {
      state: { status: 'ready', ads: keys.length, swapped },
      ready: async () => {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const x = c.getContext('2d')!;
        x.fillStyle = '#e0202a'; x.fillRect(0, 0, 256, 256);
        x.fillStyle = '#ffffff'; x.fillRect(48, 48, 160, 160);
        ad = c.toDataURL('image/png');
        return true;
      },
      has: (k: string) => keys.includes(k),
      isBrandPicture: (k: string) => keys.includes(k),
      sprite: (k: string, f?: string) => (keys.includes(k) ? ad : f),
      patchPhaser(P: { Loader: { LoaderPlugin: { prototype: { addFile: (...a: unknown[]) => unknown } } } }) {
        const proto = P.Loader.LoaderPlugin.prototype;
        const original = proto.addFile;
        const swap = (f: Record<string, unknown>) => {
          if (f && f.type === 'image' && typeof f.key === 'string' && keys.includes(f.key)) {
            f.url = ad;
            swapped.push(f.key);
            if ('base64' in f) f.base64 = true;
            if (typeof f.loadImage === 'function' && typeof f.onProcessImage === 'function') {
              f.useImageElementLoad = true;
              f.load = f.loadImage;
              f.onProcess = f.onProcessImage;
            }
          }
        };
        proto.addFile = function (this: unknown, file: unknown) {
          if (Array.isArray(file)) file.forEach(swap); else swap(file as Record<string, unknown>);
          return original.apply(this, arguments as unknown as unknown[]);
        };
        return true;
      },
    };
  }, KEYS);

  await page.goto(build('manual=1&seed=2'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step)).toBe('function');
  const to = async (scene: string) => expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 12 && window.game!.scene !== s; i++) window.game!.step(10);
    return window.game!.scene;
  }, scene)).toBe(scene);
  await to('title');
  await page.evaluate(() => window.game!.press('Space'));
  await to('play');
  await page.evaluate(() => window.game!.step(120));

  const res = await page.evaluate(keys => {
    const g = window.game as unknown as {
      play: { textures: { get(k: string): { getSourceImage(): { src?: string } } } };
      state: { grid: unknown[][] };
    };
    const notSwapped = keys.filter(k => !String(g.play.textures.get(k).getSourceImage().src ?? '').startsWith('data:'));
    return { notSwapped, scene: window.game!.scene, rows: g.state.grid.length };
  }, KEYS);
  expect(res.notSwapped).toEqual([]);
  expect(res.scene).toBe('play');
  expect(res.rows).toBe(7);
  expect(errors).toEqual([]);
});
