// Like the real SDK: every image file whose key has an ad gets the ad's URL before it is fetched.
// Here every sprite key gets an opaque square test ad; the game must still boot and play.
import { expect, test } from '@playwright/test';
import { open, startRound } from './kit';

test('every sprite key swapped for an opaque square ad: boots and plays', async ({ page }) => {
  await page.addInitScript(() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!; x.fillStyle = '#ff00ff'; x.fillRect(0, 0, 64, 64); x.fillStyle = '#ffff00'; x.fillRect(8, 8, 48, 48);
    const url = c.toDataURL('image/png');
    const swapped: string[] = [];
    (window as unknown as { swappedKeys: string[] }).swappedKeys = swapped;
    (window as unknown as { AdForge: unknown }).AdForge = {
      ready: () => Promise.resolve(true),
      has: (k: string) => swapped.includes(k),
      isBrandPicture: (k: string) => swapped.includes(k),
      sprite: (_k: string, f?: string) => f,
      state: { status: 'ready', ads: 4, swapped },
      patchPhaser(P: { Loader: { LoaderPlugin: { prototype: { addFile: (...a: unknown[]) => unknown } } } }) {
        const proto = P.Loader.LoaderPlugin.prototype; const orig = proto.addFile;
        const swap = (f: Record<string, unknown>) => {
          if (f && f.type === 'image' && typeof f.key === 'string') {
            f.url = url; swapped.push(f.key as string);
            if ('base64' in f) f.base64 = true;
            if (typeof f.loadImage === 'function' && typeof f.onProcessImage === 'function') {
              f.useImageElementLoad = true; f.load = f.loadImage; f.onProcess = f.onProcessImage;
            }
          }
        };
        proto.addFile = function (this: unknown, file: unknown) {
          if (Array.isArray(file)) file.forEach(swap); else swap(file as Record<string, unknown>);
          return orig.apply(this, arguments as unknown as unknown[]);
        };
        return true;
      },
    };
  });
  const errors = await open(page, 'manual=1&seed=1');
  await startRound(page);
  expect((await page.evaluate(() => (window as unknown as { swappedKeys: string[] }).swappedKeys)).length).toBeGreaterThan(0);
  for (let i = 0; i < 8; i++) await page.evaluate(() => window.game!.step(60));
  const s = await page.evaluate(() => window.game!.state as { bubbles: unknown[] });
  expect(s.bubbles.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => window.game!.scene)).toBe('play');
  expect(errors).toEqual([]);
});
