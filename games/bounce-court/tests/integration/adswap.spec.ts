// AdForge readability check (house rules §3.5): every ad-able sprite carries an opaque square test
// ad, and the play screen is captured so a person can see the game-drawn marks (ball ring, rim,
// net, backboard, chalk frames) still read.
// Story type: Integration (+ visual evidence). Location: tests/integration/. Gate: BLOCKING.
//
// The fake stands in for the hub's window.AdForge exactly as src/kit/adforge.ts uses it: ready(),
// then patchPhaser(Phaser); has(), sprite(), state for hasAd(). Like the real one it fits the ad
// inside the sprite's own pixel size (adforge/sprites/<file>), keeping the ad's shape: a magenta
// "AD" square, centred, transparent around it on non-square slots.
import { expect, test } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const SHOT = 'production/qa/evidence/bounce-court/09-adswap.png';
const POLL = { timeout: 30_000 };

interface Manifest { sprites: { key: string; file: string }[] }

/** Pixel size of a PNG, from its IHDR chunk. */
function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

const manifest = JSON.parse(readFileSync('adforge/adforge-game.json', 'utf8')) as Manifest;
const SPRITES = manifest.sprites.map(s => ({ key: s.key, ...pngSize(join('adforge', s.file)) }));

test.use({ viewport: { width: 720, height: 1280 } });

test('every ad-able sprite takes an opaque square ad and play still runs and reads', async ({ page }) => {
  test.setTimeout(120_000);
  expect(SPRITES.map(s => s.key).sort()).toEqual(['ball', 'court_logo', 'hoop_sign', 'mural_wall']);

  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

  await page.addInitScript((sprites: { key: string; w: number; h: number }[]) => {
    // Tutorial already seen, so the capture shows plain play.
    localStorage.setItem('bounce-court', JSON.stringify({ tutorialSeen: true }));
    const ads: Record<string, string> = {};
    const swapped: string[] = [];
    const make = async (w: number, h: number): Promise<string> => {
      const c = new OffscreenCanvas(w, h);
      const x = c.getContext('2d')!;
      const s = Math.min(w, h), ox = (w - s) / 2, oy = (h - s) / 2;
      x.fillStyle = '#ff00ff';
      x.fillRect(ox, oy, s, s);
      x.fillStyle = '#000000';
      x.font = `bold ${Math.round(s * 0.42)}px sans-serif`;
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText('AD', w / 2, h / 2);
      const blob = await c.convertToBlob({ type: 'image/png' });
      return new Promise(res => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(blob); });
    };
    const state = { status: 'loading', ads: 0, swapped };
    (window as unknown as { AdForge: unknown }).AdForge = {
      async ready() {
        for (const s of sprites) ads[s.key] = await make(s.w, s.h);
        state.status = 'ready';
        state.ads = sprites.length;
        return state;
      },
      // The same patch the real SDK makes (D:/AdForge/sdk/js/adforge-game.js, patchPhaser): Phaser
      // installs load.image on each loader instance, so the SDK wraps LoaderPlugin.prototype.addFile
      // and points every image file whose key has an ad at the ad's data URL.
      patchPhaser(P: { Loader: { LoaderPlugin: { prototype: { addFile: (...a: unknown[]) => unknown } } } }) {
        const proto = P.Loader.LoaderPlugin.prototype;
        const original = proto.addFile;
        type F = { type?: string; key?: string; url?: string; base64?: boolean; useImageElementLoad?: boolean;
          load?: unknown; onProcess?: unknown; loadImage?: unknown; onProcessImage?: unknown };
        const swap = (f: F): void => {
          if (!f || f.type !== 'image' || typeof f.key !== 'string' || !ads[f.key]) return;
          f.url = ads[f.key];
          if (!swapped.includes(f.key)) swapped.push(f.key);
          if ('base64' in f) f.base64 = true;
          if (typeof f.loadImage === 'function' && typeof f.onProcessImage === 'function') {
            f.useImageElementLoad = true;
            f.load = f.loadImage;
            f.onProcess = f.onProcessImage;
          }
        };
        proto.addFile = function (this: unknown, file: F | F[], ...rest: unknown[]) {
          if (Array.isArray(file)) file.forEach(swap); else swap(file);
          return original.call(this, file, ...rest);
        };
        return true;
      },
      has: (key: string) => key in ads,
      sprite: (key: string, fallback?: string) => ads[key] ?? fallback,
      state,
    };
  }, SPRITES);

  await page.goto(`${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1&seed=7`);
  await expect.poll(() => page.evaluate(() => typeof window.game?.step), POLL).toBe('function');
  const stepUntil = (scene: string) => expect.poll(() => page.evaluate(s => {
    for (let i = 0; i < 60 && window.game!.scene !== s; i++) window.game!.step(1);
    return window.game!.scene;
  }, scene), POLL).toBe(scene);

  await stepUntil('title');
  const swapped = await page.evaluate(() => [...(window as unknown as { AdForge: { state: { swapped: string[] } } }).AdForge.state.swapped].sort());
  expect(swapped, 'every key is loaded through load.image and got its ad').toEqual(SPRITES.map(s => s.key).sort());

  await page.evaluate(() => window.game!.press('Space'));
  await stepUntil('play');
  await page.evaluate(() => window.game!.step(20));
  // The textures the play scene draws are the ads, at the sprite's own size.
  const tex = await page.evaluate(keys => {
    const scene = window.game!.play as unknown as { textures: { get(k: string): { getSourceImage(): { width: number; height: number; src?: string } } } };
    const af = (window as unknown as { AdForge: { sprite(k: string): string | undefined } }).AdForge;
    return keys.map(k => { const i = scene.textures.get(k).getSourceImage(); return { key: k, w: i.width, h: i.height, ad: i.src === af.sprite(k) }; });
  }, SPRITES.map(s => s.key));
  for (const t of tex) {
    const s = SPRITES.find(x => x.key === t.key)!;
    expect(t, t.key).toEqual({ key: s.key, w: s.w, h: s.h, ad: true });
  }

  mkdirSync(dirname(SHOT), { recursive: true });
  await page.screenshot({ path: SHOT });
  expect(await page.evaluate(() => (window.game!.state as { phase: string }).phase)).toBe('aim');
  expect(errors).toEqual([]);
});
