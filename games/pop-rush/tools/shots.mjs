// Screenshots of every Pop Rush screen, for production/qa/evidence/pop-rush/.
// Opens dist-single/index.html (run `npm run build:single` first) with ?manual=1 in the same local
// browser and SwiftShader flags as playwright.config.ts, at 720x1280 and 720x1000 (DPR 1), and
// saves title, play-tutorial, play-mid, pause and over (with New best) as <screen>-<w>x<h>.png.
// Tweens run on real time, so before each shot frames are stepped with real time between them.
// Usage: node tools/shots.mjs
import { chromium } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const OUT = 'production/qa/evidence/pop-rush';
const URL = `${pathToFileURL(resolve('dist-single/index.html')).href}?manual=1`;
const VIEWPORTS = [[720, 1280], [720, 1000]];
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader'];

function bash() {
  if (process.platform !== 'win32') return 'bash';
  const found = [
    process.env.CLAUDE_CODE_GIT_BASH_PATH,
    join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Git', 'bin', 'bash.exe'),
    join(process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)', 'Git', 'bin', 'bash.exe'),
    join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Git', 'bin', 'bash.exe'),
  ].find(p => p && existsSync(p));
  return found ?? 'bash';
}

function checkBrowser() {
  const script = '.claude/scripts/page-shot.sh';
  if (!existsSync(script)) return process.env.PAGE_SHOT_BROWSER || undefined;
  const r = spawnSync(bash(), [script, '--which'], { encoding: 'utf8' });
  return r.status === 0 && r.stdout.trim() ? r.stdout.trim() : undefined;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function waitFor(fn, what, timeout = 60_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await sleep(20);
  }
  throw new Error(`timed out: ${what}`);
}

async function shoot(page, name, w, h) {
  // let tweens settle: one frame per ~40 ms of real time
  for (let i = 0; i < 30; i++) {
    await sleep(40);
    await page.evaluate(() => window.game.step(1));
  }
  const path = `${OUT}/${name}-${w}x${h}.png`;
  await page.screenshot({ path });
  console.log('saved', path);
}

const stepUntil = (page, scene) => waitFor(() => page.evaluate(s => {
  for (let i = 0; i < 12 && window.game.scene !== s; i++) window.game.step(10);
  return window.game.scene === s;
}, scene), `scene ${scene}`);

async function run(browser, w, h) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await waitFor(() => page.evaluate(() => typeof window.game?.step === 'function'), 'hook');

  await stepUntil(page, 'title');
  await shoot(page, 'title', w, h);

  await page.evaluate(() => window.game.press('Space'));
  await stepUntil(page, 'play');
  // the tutorial balloon rises, then hovers: step until it stops moving
  await waitFor(() => page.evaluate(() => {
    const s = window.game.state;
    const y0 = s.balloons[0]?.y ?? 1e9;
    window.game.step(30);
    const y1 = s.balloons[0]?.y ?? 1e9;
    return s.tutorial && Math.abs(y1 - y0) < 0.5;
  }), 'tutorial hover');
  await shoot(page, 'play-tutorial', w, h);

  await page.evaluate(() => { const b = window.game.state.balloons[0]; window.game.tap(b.x, b.y); });
  // play: pop only balloons in the top quarter, so several stay on screen; stop when a golden is in view
  await waitFor(() => page.evaluate(() => {
    const g = window.game;
    for (let c = 0; c < 6; c++) {
      g.step(10);
      const s = g.state;
      for (const b of s.balloons) if (b.y < s.height * 0.25) { g.tap(b.x, b.y); break; }
    }
    const s = g.state;
    const vis = s.balloons.filter(b => b.y > s.height * 0.3 && b.y < s.height - 40);
    return s.score > 0 && vis.length >= 3 && vis.some(b => b.kind === 'golden');
  }), 'golden balloon in view', 180_000);
  await shoot(page, 'play-mid', w, h);

  await page.evaluate(() => window.game.play.game.events.emit('hub-pause'));
  await shoot(page, 'pause', w, h);
  await page.evaluate(() => { window.game.press('Escape'); window.game.step(1); });

  // stop tapping: three escapes end the run; score > 0 and no best yet -> New best
  await stepUntil(page, 'over');
  const over = await page.evaluate(() => window.game.state);
  if (!over.newBest) throw new Error(`expected New best on the over screen, got ${JSON.stringify(over)}`);
  await shoot(page, 'over', w, h);

  await context.close();
  if (errors.length) throw new Error(`page errors at ${w}x${h}: ${errors.join(' | ')}`);
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: checkBrowser(), args: ARGS });
try {
  for (const [w, h] of VIEWPORTS) await run(browser, w, h);
} finally {
  await browser.close();
}
