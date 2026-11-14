// Throwaway: heap growth per frame with no bot and no per-frame recording (title idle, play idle).
import { chromium } from '@playwright/test';
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-precise-memory-info'] });
const p = await (await b.newContext({ viewport: { width: 412, height: 915 } })).newPage();
await p.addInitScript(() => { try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch {} });
await p.goto(pathToFileURL(resolve('../../../dist-single/index.html')).href);
await p.waitForFunction(() => window.game && window.game.scene === 'title');
const meas = () => p.evaluate(() => new Promise(res => { let n = 0, inc = 0, last = performance.memory.usedJSHeapSize; const t0 = performance.now();
  const f = () => { const h = performance.memory.usedJSHeapSize; if (h > last) inc += h - last; last = h; if (++n < 600) requestAnimationFrame(f); else res({ frames: n, kbPerFrame: inc / n / 1024, hz: n / ((performance.now() - t0) / 1000) }); }; requestAnimationFrame(f); }));
await p.waitForTimeout(1500);
console.log('title idle', JSON.stringify(await meas()));
await p.evaluate(() => window.game.press('Space')); await p.waitForFunction(() => window.game.scene === 'play');
await p.waitForTimeout(500);
console.log('play idle (no input)', JSON.stringify(await meas()), 'objects', await p.evaluate(() => window.game.state.objects));
await b.close();
