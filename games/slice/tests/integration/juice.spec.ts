// Lantern Slash story 005 (juice and sound): scripted captures of a cut mid-flight (trail + halves +
// sparks), a combo callout and a firecracker blast, plus the particle cap and the pooled trail.
// Driven through the kit's hook (?manual=1: step() is the only clock). The frame is read inside the
// same task that drew it (see slice.spec.ts: an element screenshot would wake the sleeping loop).
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const build = (query: string): string => `${pathToFileURL(resolve('dist-single/index.html')).href}?${query}`;
const DIR = 'production/qa/evidence/slice';
const PARTICLES_MAX = 120; // data/config.json particles_max (the story's acceptance criterion)

interface Hook {
  scene: string; state: { score: number; combo: number; endedBy: string | null; over: boolean; items: { alive: boolean; kind: string; x: number; y: number; slot: number }[];
    spawnAt(kind: string, x: number, y: number, type?: string): boolean };
  play: { scale: { height: number }; children: { list: { type: string; getAliveParticleCount?: () => number }[] };
    comboText: { text: string; alpha: number }; fx: { liveParticles(): number } };
  step(n?: number): void; press(code: string): void; swipe(points: [number, number][]): void;
}
declare global { interface Window { game?: unknown } }

async function startRound(page: Page, seed: number): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(() => { try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch { /* blocked */ } });
  await page.goto(build(`manual=1&seed=${seed}`));
  await expect.poll(() => page.evaluate(() => typeof (window.game as Hook | undefined)?.step)).toBe('function');
  for (const s of ['title', 'play']) {
    if (s === 'play') await page.evaluate(() => (window.game as Hook).press('Space'));
    await expect.poll(() => page.evaluate(sc => {
      const g = window.game as Hook;
      for (let i = 0; i < 12 && g.scene !== sc; i++) g.step(10);
      return g.scene;
    }, s)).toBe(s);
  }
  return errors;
}

const save = (name: string, png: string) => {
  mkdirSync(resolve(DIR), { recursive: true });
  writeFileSync(resolve(DIR, name), Buffer.from(png.split(',')[1], 'base64'));
};

test('juice: a cut shows trail, halves and sparks; a combo shows the gold callout; particles stay capped', async ({ page }) => {
  const errors = await startRound(page, 7);
  const res = await page.evaluate(() => {
    const g = window.game as Hook, st = g.state, h = g.play.scale.height, y = Math.round(h * 0.5);
    const canvas = () => (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
    const alive = () => g.play.children.list.reduce((n, c) => n + (c.getAliveParticleCount ? c.getAliveParticleCount() : 0), 0);
    // One lantern, cut by a diagonal stroke; capture two frames later (trail still glowing).
    st.spawnAt('lantern', 360, y);
    g.swipe([[120, y + 120], [200, y + 80], [280, y + 40], [360, y], [440, y - 40], [520, y - 80]]);
    g.step(1);
    const cutPng = canvas();
    g.step(60);
    // Combo: five lanterns in one swipe, captured while the callout is up.
    const cy = Math.round(h * 0.55);
    for (const x of [120, 240, 360, 480, 600]) st.spawnAt('lantern', x, cy);
    g.swipe([[20, cy + 30], [120, cy + 20], [240, cy + 10], [360, cy], [480, cy - 10], [600, cy - 20], [700, cy - 30]]);
    g.step(8);
    const comboPng = canvas();
    const callout = g.play.comboText.text;
    // Spam: many cuts in a row; the live particle count never passes the cap.
    let peak = 0;
    for (let r = 0; r < 6; r++) {
      for (const x of [140, 290, 440, 590]) st.spawnAt('lantern', x, cy);
      st.spawnAt('koi', 360, cy - 160);
      g.swipe([[20, cy], [140, cy], [290, cy], [440, cy], [590, cy], [700, cy]]);
      g.swipe([[200, cy - 160], [360, cy - 160], [520, cy - 160]]);
      for (let i = 0; i < 3; i++) { g.step(1); peak = Math.max(peak, alive()); }
    }
    return { cutPng, comboPng, callout, peak, book: g.play.fx.liveParticles() };
  });
  save('story-005-trail-cut.png', res.cutPng);
  save('story-005-combo.png', res.comboPng);
  expect(res.callout).toBe('COMBO x5!');
  expect(res.peak).toBeGreaterThan(0);
  expect(res.peak).toBeLessThanOrEqual(PARTICLES_MAX);
  expect(res.book).toBeLessThanOrEqual(PARTICLES_MAX);
  expect(errors).toEqual([]);
});

test('juice: a firecracker blast shows the starburst and flash, and the run ends', async ({ page }) => {
  const errors = await startRound(page, 7);
  const res = await page.evaluate(() => {
    const g = window.game as Hook, st = g.state, h = g.play.scale.height, y = Math.round(h * 0.45);
    st.spawnAt('lantern', 160, y - 220);
    st.spawnAt('lantern', 560, y + 200);
    st.spawnAt('koi', 520, y - 260);
    st.spawnAt('firecracker', 360, y);
    g.step(4);
    g.swipe([[200, y + 40], [360, y], [520, y - 40]]);
    g.step(9);
    const png = (document.querySelector('#game canvas') as HTMLCanvasElement).toDataURL('image/png');
    return { png, endedBy: st.endedBy, over: st.over };
  });
  save('story-005-blast.png', res.png);
  expect(res).toMatchObject({ endedBy: 'firecracker', over: true });
  expect(errors).toEqual([]);
});

test('art: a normal-art play frame with every lantern type, the koi and a firecracker (story 007)', async ({ page }) => {
  const errors = await startRound(page, 7);
  const res = await page.evaluate(() => {
    const g = window.game as Hook, st = g.state, h = g.play.scale.height;
    const top = Math.round(h * 0.4), bottom = Math.round(h * 0.6);
    (['red', 'teal', 'gold', 'violet'] as const).forEach((t, i) => st.spawnAt('lantern', [100, 273, 447, 620][i], top, t));
    st.spawnAt('koi', 230, bottom);
    st.spawnAt('firecracker', 490, bottom);
    g.step(1);
    const gl = document.querySelector('#game canvas') as HTMLCanvasElement;
    // Regression (code review, koi rim): the koi's front rim must be whole above and below its centre.
    // Walk the vertical through the koi across the rim's band (radius 96/256 x ring_rim_scale 1.3 =
    // 0.49 x slot, +-0.07 slot) and count rim pixels: its ink edge (#120C24) and its gold (#FFE38A).
    const koi = st.items.find(i => i.alive && i.kind === 'koi')!;
    const k = gl.width / 720, c2 = document.createElement('canvas');
    c2.width = gl.width; c2.height = gl.height;
    const ctx = c2.getContext('2d')!;
    ctx.drawImage(gl, 0, 0);
    const rim = (dir: number) => {
      let ink = 0, gold = 0;
      for (let d = Math.round(koi.slot * 0.42); d <= Math.round(koi.slot * 0.56); d++) {
        const [r, gg, b] = ctx.getImageData(Math.round(koi.x * k), Math.round((koi.y + dir * d) * k), 1, 1).data;
        if (r < 30 && gg < 24 && b < 48) ink++;
        if (r > 245 && gg > 215 && gg < 240 && b > 125 && b < 180) gold++;
      }
      return Math.min(ink, gold);
    };
    return { png: gl.toDataURL('image/png'), above: rim(-1), below: rim(1) };
  });
  save('07-final-play.png', res.png);
  expect(res.above, 'koi rim pixels above the centre').toBeGreaterThanOrEqual(2);
  expect(res.below, 'koi rim pixels below the centre').toBeGreaterThanOrEqual(2);
  expect(errors).toEqual([]);
});
