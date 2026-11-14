// Throwaway: is single-texture batching in effect during play, and what does the draw counter see?
import { chromium } from '@playwright/test';
import { resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
const b = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
const p = await (await b.newContext({ viewport: { width: 412, height: 915 } })).newPage();
await p.addInitScript(() => { try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch {}
  const P = { draws: 0, binds: 0 }; window.__P = P;
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) { const o = C.prototype[n]; C.prototype[n] = function (...a) { P.draws++; return o.apply(this, a); }; }
  for (const C of [WebGL2RenderingContext, WebGLRenderingContext]) { const o = C.prototype.bindTexture; C.prototype.bindTexture = function (...a) { P.binds++; return o.apply(this, a); }; } });
await p.goto(pathToFileURL(resolve('../../../dist-single/index.html')).href);
await p.waitForFunction(() => window.game && window.game.scene === 'title');
await p.evaluate(() => window.game.press('Space'));
await p.waitForFunction(() => window.game.scene === 'play');
await p.waitForTimeout(6000);
const r = await p.evaluate(async () => {
  const g = window.game.play.game, rn = g.renderer.renderNodes;
  const keys = Object.keys(rn).filter(k => /text|unit|parallel/i.test(k));
  const vals = Object.fromEntries(keys.map(k => [k, typeof rn[k] === 'object' ? '[obj]' : rn[k]]));
  const proto = Object.getOwnPropertyNames(Object.getPrototypeOf(rn)).filter(k => /unit|parallel|texture/i.test(k));
  const count = () => new Promise(res => { let n = 0, d0 = window.__P.draws, b0 = window.__P.binds, t0 = performance.now(); const f = () => { if (++n < 120) requestAnimationFrame(f); else res({ drawsPerFrame: (window.__P.draws - d0) / n, bindsPerFrame: (window.__P.binds - b0) / n, hz: n / ((performance.now() - t0) / 1000) }); }; requestAnimationFrame(f); });
  const now = await count();
  rn.setMaxParallelTextureUnits(16); const at16 = await count();
  rn.setMaxParallelTextureUnits(1); const at1 = await count();
  return { vals, proto, maxTextures: g.renderer.maxTextures, now, at16, at1, objs: window.game.state.objects };
});
console.log(JSON.stringify(r, null, 1)); await b.close();
