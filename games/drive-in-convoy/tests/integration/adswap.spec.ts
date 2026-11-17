// Ad swap: wraps Phaser.Loader.LoaderPlugin.prototype.addFile like the real SDK (adforge-game.js) so every sprite
// key loads an opaque square test ad. The game must still boot, show its screens and play.
import { expect, test } from '@playwright/test';
import { open, startRound, stepUntil } from './kit';

test('ads swapped into every sprite key: boots and plays @adswap', async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!; x.fillStyle = '#ff00aa'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#00ffee'; x.fillRect(8, 8, 48, 48);
    const ad = c.toDataURL('image/png');
    const swapped: string[] = [];
    (window as unknown as { AdForge: unknown }).AdForge = {
      ready: () => Promise.resolve({}),
      patchPhaser(P: { Loader: { LoaderPlugin: { prototype: { addFile: (f: unknown) => unknown } } } }) {
        const proto = P.Loader.LoaderPlugin.prototype, original = proto.addFile;
        const swap = (f: { type?: string; key?: string; url?: string; base64?: boolean; loadImage?: () => void; onProcessImage?: () => void; useImageElementLoad?: boolean; load?: () => void; onProcess?: () => void }) => {
          if (f && f.type === 'image' && typeof f.key === 'string') {
            f.url = ad; swapped.push(f.key);
            if ('base64' in f) f.base64 = true;
            if (typeof f.loadImage === 'function' && typeof f.onProcessImage === 'function') {
              f.useImageElementLoad = true; f.load = f.loadImage; f.onProcess = f.onProcessImage;
            }
          }
        };
        proto.addFile = function (this: unknown, file: unknown) {
          if (Array.isArray(file)) file.forEach(swap); else swap(file as never);
          return original.apply(this, arguments as never);
        };
        return true;
      },
      has: () => true, isBrandPicture: () => true, sprite: () => ad,
      state: { status: 'ready', ads: 4, swapped },
    };
  });
  const errors = await open(page, 'manual=1');
  await startRound(page);
  await page.evaluate(() => window.game!.step(60));
  const swapped = await page.evaluate(() => (window as unknown as { AdForge: { state: { swapped: string[] } } }).AdForge.state.swapped);
  expect(swapped).toEqual(expect.arrayContaining(['car', 'popcorn', 'coin', 'poster']));
  // tap the first clear car and run on
  await page.evaluate(() => {
    const s = window.game!.state as { cars: { id: number; clear: boolean }[] };
    const c = s.cars.find(k => k.clear);
    if (c) (window.game!.play as unknown as { tapCar(id: number): void }).tapCar(c.id);
    window.game!.step(180);
  });
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  expect(errors).toEqual([]);
  await stepUntil(page, 'play');
});
