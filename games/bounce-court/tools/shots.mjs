// Bounce Court screenshots: every screen at two phone shapes, into production/qa/evidence/bounce-court/.
//
//   npm run build:single && node tools/shots.mjs
//
// Opens dist-single/index.html from disk with ?manual=1&seed=7 in the same browser, with the same
// SwiftShader flags, as playwright.config.ts (its launchOptions are imported, not copied), and drives
// the game only through the kit's hook (window.game). Viewports 720x1280 and 720x1000, device scale 1;
// files are <nn>-<screen>-<1280|1000>.png. After reaching a state it steps SETTLE frames, paced
// in real time (see settle()) so tweens finish, then takes a full-page screenshot (an element screenshot would restart the real-time loop).
//
// The bot shoots with the game's own solver (findFlick in src/game/rules.ts). At 720x1000 the canvas
// is scaled and offset, and the hook's mouse events carry whole client pixels, so the swipe is picked
// in client pixels: the client-pixel swipe nearest findFlick's answer that the rules (simulateShot)
// still score at the launch time the swipe will hit.
import { chromium } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(ROOT); // playwright.config.ts finds the browser through a path relative to the project

// config.ts imports data/config.json without an import attribute; give it one, so the game's own
// config module (and makeConfig) loads unchanged under Node's type stripping.
registerHooks({
  resolve(spec, ctx, next) {
    const r = next(spec, ctx);
    return r.url.endsWith('.json') ? { ...r, importAttributes: { ...ctx.importAttributes, type: 'json' } } : r;
  },
});
const { config: cfg } = await import(pathToFileURL(join(ROOT, 'src/game/config.ts')).href);
const { findFlick, flickToVelocity, simulateShot } = await import(pathToFileURL(join(ROOT, 'src/game/rules.ts')).href);
const { default: pwConfig } = await import(pathToFileURL(join(ROOT, 'playwright.config.ts')).href);

const OUT = join(ROOT, 'production/qa/evidence/bounce-court');
const URL = `${pathToFileURL(join(ROOT, 'dist-single/index.html')).href}?manual=1&seed=7`;
const SIZES = [{ width: 720, height: 1280 }, { width: 720, height: 1000 }];
const SETTLE = 20;
const SAVE_KEY = 'bounce-court';
const written = [];

// ------------------------------------------------------------------ hook helpers

const wait = async (fn, what, timeoutMs = 30_000) => {
  const end = Date.now() + timeoutMs;
  for (;;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
  }
};
const step = (page, n) => page.evaluate(k => window.game.step(k), n);
/**
 * Steps n frames about 1/60 s apart in real time. Phaser's TweenManager advances on real elapsed
 * time, not on the stepped clock, so without pacing a tween (score count-up, callouts, slide-ins)
 * stands still or lands mid-way while the scene clock has already moved on.
 */
const settle = (page, n) => page.evaluate(async k => {
  for (let i = 0; i < k; i++) { window.game.step(1); await new Promise(r => setTimeout(r, 16)); }
}, n);
const scene = page => page.evaluate(() => window.game.scene);
const press = (page, code) => page.evaluate(c => window.game.press(c), code);
const playState = page => page.evaluate(() => JSON.parse(JSON.stringify(window.game.play?.scene.get('play')?.state ?? null)));

/** Steps frame by frame, at most 60 per call, until the top scene is `s`. */
const stepUntilScene = (page, s) => wait(() => page.evaluate(k => {
  for (let i = 0; i < 60 && window.game.scene !== k; i++) window.game.step(1);
  return window.game.scene === k;
}, s), `scene ${s}`);

/** Steps until the play phase is one of `phases`; returns it. */
async function stepUntilPhase(page, phases) {
  let got = null;
  await wait(async () => {
    got = await page.evaluate(ps => {
      const st = () => window.game.play?.scene.get('play')?.state?.phase ?? null;
      for (let i = 0; i < 60 && !ps.includes(st()); i++) window.game.step(1);
      return st();
    }, phases);
    return phases.includes(got);
  }, `phase ${phases.join('|')}`);
  return got;
}

/** Canvas rectangle and game size, for game <-> client pixel conversion. */
const geometry = page => page.evaluate(() => {
  const c = document.querySelector('#game canvas');
  const r = c.getBoundingClientRect();
  const s = window.game.play.scale.gameSize;
  return { left: r.left, top: r.top, k: r.width / s.width };
});

/** A swipe whose ends sit on whole client pixels (+0.25, so rounding either way lands on the same pixel). */
async function swipeClient(page, g, cx0, cy0, cdx, cdy) {
  const gx = cx => (cx + 0.25 - g.left) / g.k, gy = cy => (cy + 0.25 - g.top) / g.k;
  await page.evaluate(p => window.game.swipe(p), [[gx(cx0), gy(cy0)], [gx(cx0 + cdx), gy(cy0 + cdy)]]);
}

/** Shoots a basket: findFlick's answer, snapped to client pixels and re-checked by the rules. */
async function shootBasket(page) {
  const g = await geometry(page);
  for (let tries = 0; tries < 60; tries++) {
    const s = await playState(page);
    if (s.phase !== 'aim') throw new Error(`shootBasket in phase ${s.phase}`);
    const t0 = s.tau + 2 * cfg.dt;
    const f = findFlick(s.placement, t0, cfg, s.H);
    if (f) {
      const cx0 = Math.round(g.left + s.ball.x * g.k), cy0 = Math.round(g.top + s.ball.y * g.k);
      const tx = f.dx * g.k, ty = f.dy * g.k;
      const cands = [];
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) cands.push([Math.round(tx) + i, Math.round(ty) + j]);
      cands.sort((a, b) => Math.hypot(a[0] - tx, a[1] - ty) - Math.hypot(b[0] - tx, b[1] - ty));
      for (const [cdx, cdy] of cands) {
        const vel = flickToVelocity(cdx / g.k, cdy / g.k, cfg);
        if (vel && simulateShot(s.placement, vel, t0, cfg, s.H) !== 'miss') {
          await swipeClient(page, g, cx0, cy0, cdx, cdy);
          const after = await playState(page);
          if (after.phase !== 'flight') throw new Error('the swipe did not launch the ball');
          return;
        }
      }
    }
    await step(page, 3);
  }
  throw new Error('no scoring flick for 180 frames');
}

/** A straight-up flick just past the dead zone: too weak to reach any hoop. */
async function weakFlick(page) {
  const g = await geometry(page);
  const s = await playState(page);
  const cx0 = Math.round(g.left + s.ball.x * g.k), cy0 = Math.round(g.top + s.ball.y * g.k);
  await swipeClient(page, g, cx0, cy0, 0, -Math.ceil((cfg.swipeMin + 5) * g.k));
}

async function shot(page, name, size) {
  const file = join(OUT, `${name}-${size.height}.png`);
  await page.screenshot({ path: file });
  written.push(file);
  console.log('wrote', file);
}

// ------------------------------------------------------------------ the runs

const browser = await chromium.launch(pwConfig.use.launchOptions);
mkdirSync(OUT, { recursive: true });
let failed = false;

for (const size of SIZES) {
  const errors = [];
  const newPage = async (seen) => {
    const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1 });
    if (seen) await ctx.addInitScript(k => localStorage.setItem(k, JSON.stringify({ tutorialSeen: true })), SAVE_KEY);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto(URL);
    await wait(() => page.evaluate(() => typeof window.game?.step === 'function'), 'the hook');
    return { ctx, page };
  };
  try {
    // Fresh storage: title, settings, first play with the tutorial.
    {
      const { ctx, page } = await newPage(false);
      await stepUntilScene(page, 'title');
      await settle(page, SETTLE);
      await shot(page, '01-title', size);
      await page.evaluate(() => window.game.tap(72, 80)); // title's settings icon
      await stepUntilScene(page, 'settings');
      await settle(page, SETTLE);
      await shot(page, '10-settings', size);
      await press(page, 'Escape');
      await stepUntilScene(page, 'title');
      await press(page, 'Space');
      await stepUntilScene(page, 'play');
      await settle(page, SETTLE);
      await shot(page, '02-tutorial', size);
      await ctx.close();
    }
    // Tutorial seen: a run through play, basket, combo, pause and game over.
    {
      const { ctx, page } = await newPage(true);
      await stepUntilScene(page, 'title');
      await press(page, 'Space');
      await stepUntilScene(page, 'play');
      await settle(page, SETTLE);
      await shot(page, '03-play-aim', size);

      await shootBasket(page);
      await settle(page, 14);
      if ((await playState(page)).phase !== 'flight') throw new Error('04: not in flight 14 frames after launch');
      await shot(page, '04-play-flight', size);
      if ((await stepUntilPhase(page, ['scored', 'over'])) !== 'scored') throw new Error('05: the first shot missed');
      await settle(page, 8);
      await shot(page, '05-basket', size);

      // On to ~6 baskets, stopping where the combo meter is fullest (combo % combo_step at its top, or max mult).
      for (;;) {
        await stepUntilPhase(page, ['aim']);
        await shootBasket(page);
        if ((await stepUntilPhase(page, ['scored', 'over'])) !== 'scored') throw new Error('06: a combo shot missed');
        const s = await playState(page);
        const full = s.mult >= cfg.multMax || s.combo % cfg.comboStep === cfg.comboStep - 1;
        if ((s.baskets >= 6 && full) || s.baskets >= 12) break;
      }
      await settle(page, SETTLE);
      const c = await playState(page);
      console.log(`06-combo at baskets ${c.baskets}, combo ${c.combo}, mult ${c.mult}, score ${c.score}`);
      await shot(page, '06-combo', size);

      await stepUntilPhase(page, ['aim']);
      await press(page, 'Escape');
      await stepUntilScene(page, 'pause');
      await settle(page, SETTLE);
      await shot(page, '07-pause', size);
      await press(page, 'Escape');
      await stepUntilScene(page, 'play');

      await weakFlick(page);
      await stepUntilScene(page, 'over');
      await settle(page, SETTLE + 10);
      await shot(page, '08-over', size);
      await ctx.close();
    }
  } catch (e) {
    failed = true;
    console.error(`[${size.width}x${size.height}]`, e.message);
  }
  if (errors.length) { failed = true; console.error(`[${size.width}x${size.height}] page errors:`, errors); }
}

await browser.close();
console.log(`${written.length} screenshots written to ${OUT}`);
process.exit(failed ? 1 : 0);
