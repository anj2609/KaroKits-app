// Throwaway: time to first title frame, N cold launches per throttle rate (hardware GL).
import { chromium } from '@playwright/test';
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const url = pathToFileURL(resolve('dist-single/index.html')).href;
for (const rate of [1, 4]) {
  const res = [];
  for (let i = 0; i < 5; i++) {
    const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
      args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
    const c = await b.newContext({ viewport: { width: 412, height: 915 } }); const p = await c.newPage();
    await p.addInitScript(() => { window.__t = -1; const f = () => { const g = window.game; if (window.__t < 0 && g && g.scene === 'title') window.__t = performance.now(); else if (window.__t < 0) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const s = await c.newCDPSession(p); if (rate > 1) await s.send('Emulation.setCPUThrottlingRate', { rate });
    await p.goto(url); await p.waitForFunction(() => window.__t > 0, null, { timeout: 60000 });
    res.push(Math.round(await p.evaluate(() => window.__t))); await b.close();
  }
  console.log(`gpu x${rate} title ms:`, res.join(' '));
}
