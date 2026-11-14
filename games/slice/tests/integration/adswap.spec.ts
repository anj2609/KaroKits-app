// Lantern Slash story 007 (art pass): readability with ads. Before the game boots, a stub
// window.AdForge (the contract src/kit/adforge.ts calls: ready() then patchPhaser(Phaser)) swaps
// every lantern, lantern half and the koi for ONE plain test picture (a red "BRAND" square on a
// white rounded card, 256 x 256 like the sprites' house size). One of each lantern type, a koi and
// a firecracker are then spawned under ?manual=1 and the canvas is copied right after step(): the
// identity layers (not swapped: a glow behind at ring_glow_scale x slot and a rim in front at
// ring_rim_scale x slot) must still tell them apart. No network: the ad is a data URL.
import { expect, test } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DIR = 'production/qa/evidence/slice';
const TYPES = ['red', 'teal', 'gold', 'violet'] as const;
/** The sprite keys the stub ad replaces (adforge/adforge-game.json groups Lanterns, Lantern halves, Bonus). */
const SWAPPED = [...TYPES.flatMap(t => [`lantern_${t}`, `lantern_${t}_left`, `lantern_${t}_right`]), 'bonus_koi'];

interface Hook {
  scene: string;
  state: { items: { alive: boolean; kind: string; type: string }[]; spawnAt(kind: string, x: number, y: number, type?: string): boolean };
  play: {
    scale: { width: number; height: number };
    textures: { get(key: string): { getSourceImage(): { src?: string } } };
  };
  step(n?: number): void; press(code: string): void;
}
declare global { interface Window { game?: unknown } }

test('ad swap: with one plain ad on every lantern, half and koi, the rings still tell the objects apart', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const requests: string[] = [];
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) requests.push(r.url()); });

  await page.addInitScript((keys: string[]) => {
    try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch { /* blocked */ }
    const swapped: string[] = [];
    let ad = '';
    const drawAd = (): string => {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 256;
      const x = c.getContext('2d')!;
      x.fillStyle = '#ffffff';
      x.beginPath(); x.roundRect(16, 16, 224, 224, 36); x.fill();
      x.fillStyle = '#e0202a';
      x.fillRect(48, 48, 160, 160);
      x.fillStyle = '#ffffff';
      x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('BRAND', 128, 130);
      return c.toDataURL('image/png');
    };
    // The stub keeps AdForge's contract (src/kit/adforge.ts AdForgeApi): ready() resolves, then
    // patchPhaser(Phaser) makes load.image(key, url) load the ad for a swapped key.
    (window as unknown as { AdForge: unknown }).AdForge = {
      state: { status: 'idle', ads: keys.length, swapped },
      ready: async () => { ad = drawAd(); return true; },
      has: (k: string) => keys.includes(k),
      sprite: (k: string, fallback?: string) => (keys.includes(k) ? ad : fallback),
      patchPhaser(P: { Loader: { FileTypesManager: { install(l: Record<string, unknown>): void } } }) {
        const ftm = P.Loader.FileTypesManager, install = ftm.install.bind(ftm);
        ftm.install = (loader: Record<string, unknown>) => {
          install(loader);
          const image = loader.image as (this: unknown, key: unknown, url?: unknown, ...rest: unknown[]) => unknown;
          loader.image = function (this: unknown, key: unknown, url?: unknown, ...rest: unknown[]) {
            if (typeof key === 'string' && keys.includes(key)) { swapped.push(key); return image.call(this, key, ad, ...rest); }
            return image.call(this, key, url, ...rest);
          };
        };
        return true;
      },
    };
  }, SWAPPED);

  await page.goto(build('manual=1&seed=7'));
  await expect.poll(() => page.evaluate(() => typeof (window.game as Hook | undefined)?.step)).toBe('function');
  for (const s of ['title', 'play']) {
    if (s === 'play') await page.evaluate(() => (window.game as Hook).press('Space'));
    await expect.poll(() => page.evaluate(sc => {
      const g = window.game as Hook;
      for (let i = 0; i < 12 && g.scene !== sc; i++) g.step(10);
      return g.scene;
    }, s)).toBe(s);
  }

  const res = await page.evaluate(({ types, keys }) => {
    const g = window.game as Hook, st = g.state, p = g.play;
    const w = p.scale.width, h = p.scale.height;
    // Every swapped key's texture is the ad (a data URL), not the game's own picture.
    const notSwapped = keys.filter(k => !String(p.textures.get(k).getSourceImage().src ?? '').startsWith('data:'));
    // Top row: the four lantern types. Bottom row: the koi and the firecracker.
    const top = Math.round(h * 0.4), bottom = Math.round(h * 0.6);
    const xs = [w * 0.14, w * 0.38, w * 0.62, w * 0.86].map(Math.round);
    types.forEach((t, i) => st.spawnAt('lantern', xs[i], top, t));
    st.spawnAt('koi', Math.round(w * 0.32), bottom);
    st.spawnAt('firecracker', Math.round(w * 0.68), bottom);
    g.step(1);
    const png = (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
    const alive = st.items.filter(i => i.alive).map(i => `${i.kind}:${i.type}`);
    return { png, alive, notSwapped, swapped: (window as unknown as { AdForge: { state: { swapped: string[] } } }).AdForge.state.swapped };
  }, { types: [...TYPES], keys: SWAPPED });

  mkdirSync(resolve(DIR), { recursive: true });
  writeFileSync(resolve(DIR, '07-adswap-readability.png'), Buffer.from(res.png.split(',')[1], 'base64'));

  expect([...res.swapped].sort()).toEqual([...SWAPPED].sort());
  expect(res.notSwapped).toEqual([]);
  expect(res.alive).toEqual(expect.arrayContaining(['lantern:red', 'lantern:teal', 'lantern:gold', 'lantern:violet', 'koi:red', 'firecracker:red']));
  expect(res.alive).toHaveLength(6);
  expect(requests).toEqual([]);
  expect(errors).toEqual([]);
});
