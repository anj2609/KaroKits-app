// Throwaway: CDP sampling heap profile, 5 s of idle play and of idle title; top allocating frames.
import { chromium } from '@playwright/test';
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const ctx = await b.newContext({ viewport: { width: 412, height: 915 } }); const p = await ctx.newPage(); const s = await ctx.newCDPSession(p);
await p.addInitScript(() => { try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch {} });
await p.goto(pathToFileURL(resolve('../../../dist-single/index.html')).href);
await p.waitForFunction(() => window.game && window.game.scene === 'title');
await s.send('HeapProfiler.enable');
const sample = async label => {
  await s.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
  await p.waitForTimeout(5000);
  const { profile } = await s.send('HeapProfiler.stopSampling');
  const self = new Map();
  const walk = (n, stack) => { const fr = `${n.callFrame.functionName || '(anon)'}:${n.callFrame.lineNumber}:${n.callFrame.columnNumber}`;
    const st = [...stack, fr]; if (n.selfSize) { const k = st.slice(-4).join(' < '); self.set(k, (self.get(k) || 0) + n.selfSize); } for (const c of n.children) walk(c, st); };
  walk(profile.head, []);
  const tot = [...self.values()].reduce((a, b) => a + b, 0);
  console.log(`\n== ${label}: sampled ${(tot / 1048576).toFixed(1)} MB in 5 s`);
  for (const [k, v] of [...self].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(`${(v / 1048576).toFixed(2)} MB  ${k}`);
};
await p.waitForTimeout(1000); await sample('title idle');
await p.evaluate(() => window.game.press('Space')); await p.waitForFunction(() => window.game.scene === 'play'); await p.waitForTimeout(300);
await sample('play idle');
await b.close();
