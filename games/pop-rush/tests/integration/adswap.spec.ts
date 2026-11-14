// Story type: Integration (AdForge swap + play). Gate: BLOCKING. Location: tests/integration/.
// A fake window.AdForge that behaves like the real SDK (D:/AdForge/sdk/js/adforge-game.js):
// ready() resolves once every ad is a data: URL, and patchPhaser(Phaser) wraps
// Phaser.Loader.LoaderPlugin.prototype.addFile so image files whose key has an ad load the ad.
// Every ad is an opaque rectangle at the sprite's house size: the readability worst case.
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const POLL = { timeout: 30_000 };
const EVIDENCE = 'production/qa/evidence/pop-rush';

test.use({ viewport: { width: 720, height: 1280 } });
test.describe.configure({ timeout: 180_000 });

test('opaque ads on every sprite key: play runs with balloons on screen and no errors', async ({ page }) => {
  await page.addInitScript(() => {
    const SIZES: Record<string, [number, number, string]> = {
      balloon: [256, 256, '#ff00ff'],
      top_banner: [1024, 256, '#00c8ff'],
      sky_backdrop: [1080, 1920, '#20d040'],
    };
    const sprites: Record<string, string> = {};
    const state = { status: 'idle', ads: 0, swapped: [] as string[] };
    const swap = (f: Record<string, unknown>) => {
      if (f && f.type === 'image' && typeof f.key === 'string' && Object.prototype.hasOwnProperty.call(sprites, f.key)) {
        f.url = sprites[f.key];
        if (!state.swapped.includes(f.key)) state.swapped.push(f.key);
        if ('base64' in f) f.base64 = true;
        if (typeof f.loadImage === 'function' && typeof f.onProcessImage === 'function') {
          f.useImageElementLoad = true;
          f.load = f.loadImage;
          f.onProcess = f.onProcessImage;
        }
      }
    };
    (window as unknown as { AdForge: unknown }).AdForge = {
      state,
      async ready() {
        for (const [key, [w, h, color]] of Object.entries(SIZES)) {
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const g = c.getContext('2d')!;
          g.fillStyle = color; g.fillRect(0, 0, w, h);
          g.fillStyle = '#000'; g.font = `${Math.round(h / 5)}px sans-serif`; g.fillText('AD', w * 0.1, h * 0.6);
          sprites[key] = c.toDataURL('image/png');
        }
        state.ads = Object.keys(sprites).length;
        state.status = 'ready';
        return state;
      },
      patchPhaser(P: { Loader?: { LoaderPlugin?: { prototype: { addFile: ((f: unknown) => unknown) & { __adforge?: boolean } } } } }) {
        const proto = P?.Loader?.LoaderPlugin?.prototype;
        if (!proto || !proto.addFile || proto.addFile.__adforge) return false;
        const original = proto.addFile;
        const patched = function (this: unknown, file: unknown) {
          if (Array.isArray(file)) file.forEach(f => swap(f)); else swap(file as Record<string, unknown>);
          // eslint-disable-next-line prefer-rest-params
          return original.apply(this, arguments as unknown as [unknown]);
        } as typeof original;
        patched.__adforge = true;
        proto.addFile = patched;
        return true;
      },
      has: (key: string) => Object.prototype.hasOwnProperty.call(sprites, key),
      sprite: (key: string, fallback?: string) => sprites[key] ?? fallback,
    };
  });

  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(build('manual=1'));
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), POLL).toBe('function');

  const stepUntil = (scene: string) => expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 12 && window.game!.scene !== s; i++) window.game!.step(10);
    return window.game!.scene;
  }, scene), POLL).toBe(scene);

  await stepUntil('title');
  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil('play');
  // pop the tutorial balloon, then let a few balloons rise into view
  await expect.poll(() => page.evaluate(() => {
    const g = window.game!;
    g.step(60);
    const s = g.state as { tutorial: boolean; balloons: { x: number; y: number }[] };
    if (s.tutorial && s.balloons[0]) g.tap(s.balloons[0].x, s.balloons[0].y);
    return s.tutorial;
  }), POLL).toBe(false);
  await page.evaluate(() => window.game!.step(180));
  const onScreen = await page.evaluate(() => {
    const s = window.game!.state as { height: number; balloons: { y: number; radius: number }[] };
    return s.balloons.filter(b => b.y + b.radius > 0 && b.y - b.radius < s.height).length;
  });
  expect(onScreen).toBeGreaterThanOrEqual(2);

  const swapped = await page.evaluate(() => (window as unknown as { AdForge: { state: { swapped: string[] } } }).AdForge.state.swapped.slice().sort());
  expect(swapped).toEqual(['balloon', 'sky_backdrop', 'top_banner']);

  // tweens run on real time: render a few frames with real time between them so fades settle
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(40);
    await page.evaluate(() => window.game!.step(1));
  }
  mkdirSync(EVIDENCE, { recursive: true });
  await page.screenshot({ path: `${EVIDENCE}/adswap-play.png` });
  expect(errors).toEqual([]);
});
