// THROWAWAY performance probe for Lantern Slash (/team-polish Phase 1). Not a test.
// Usage: node production/polish/probe/probe.mjs --mode=swiftshader|gpu --throttle=1|4 --seconds=90 [--dpr=1]
// Plays a real-time round (no ?manual) with an in-page bot that slices lanterns and avoids firecrackers,
// and records frame times, JS heap, WebGL draw calls, particle counts and time-to-title.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const arg = (k, d) => (process.argv.find(a => a.startsWith(`--${k}=`)) ?? `--${k}=${d}`).split('=')[1];
const mode = arg('mode', 'swiftshader'), throttle = Number(arg('throttle', 1)), seconds = Number(arg('seconds', 90));
const dpr = Number(arg('dpr', 1));
const tag = `${mode}-x${throttle}${dpr !== 1 ? `-dpr${dpr}` : ''}`;
const url = pathToFileURL(resolve('dist-single/index.html')).href;
const exe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const args = ['--enable-precise-memory-info', '--js-flags=--expose-gc', '--disable-background-timer-throttling',
  '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows'];
if (mode === 'swiftshader') args.push('--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader');
else args.push('--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=d3d11');

const browser = await chromium.launch({ executablePath: exe, headless: true, args });
const ctx = await browser.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: dpr, hasTouch: false });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.addInitScript(() => {
  try { localStorage.setItem('slice.progress', JSON.stringify({ best: 0, plays: 1, tutorialSeen: true })); } catch { /* */ }
  // draw-call counters
  const P = { draws: 0, tris: 0 };
  window.__P = P;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const o = C.prototype[n];
      C.prototype[n] = function (...a) { P.draws++; return o.apply(this, a); };
    }
  }
  // first title frame: first rAF at which the game reports the title scene
  window.__titleAt = -1;
  const poll = () => {
    const g = window.game;
    if (window.__titleAt < 0 && g && g.scene === 'title') window.__titleAt = performance.now();
    else if (window.__titleAt < 0) requestAnimationFrame(poll);
  };
  requestAnimationFrame(poll);
});

if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
await page.goto(url);
await page.waitForFunction(() => window.__titleAt > 0, null, { timeout: 60000 });
const info = await page.evaluate(() => {
  const g = window.game.play ? null : null;
  const c = document.createElement('canvas'); const gl = c.getContext('webgl2');
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const nav = performance.getEntriesByType('navigation')[0];
  return {
    titleMs: window.__titleAt, // ms since navigation start (timeOrigin)
    domContentLoaded: nav.domContentLoadedEventEnd, loadEvent: nav.loadEventEnd,
    renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a',
    maxTexUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS),
    maxTexSize: gl.getParameter(gl.MAX_TEXTURE_SIZE), dpr: devicePixelRatio,
    inner: [innerWidth, innerHeight],
  };
});
// heap after load, post-GC
await cdp.send('HeapProfiler.collectGarbage');
await page.waitForTimeout(500);
const heapTitle = await page.evaluate(() => performance.memory.usedJSHeapSize);

// start a round (Space is the kit's main action) and install the bot + recorders
await page.evaluate(() => window.game.press('Space'));
await page.waitForFunction(() => window.game.scene === 'play', null, { timeout: 15000 });

await page.evaluate(({ seconds }) => {
  const W = 720;
  const g = window.game, play = g.play, phaser = play.game;
  const H = phaser.config.height;
  const canvas = phaser.canvas;
  const ptr = (type, x, y) => {
    const r = canvas.getBoundingClientRect();
    const init = { clientX: r.left + (x / W) * r.width, clientY: r.top + (y / H) * r.height, bubbles: true, cancelable: true,
      pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, buttons: type.endsWith('up') ? 0 : 1 };
    canvas.dispatchEvent(new PointerEvent(type, init));
    const mouse = type === 'pointerdown' ? 'mousedown' : type === 'pointerup' ? 'mouseup' : 'mousemove';
    (type === 'pointerup' ? window : canvas).dispatchEvent(new MouseEvent(mouse, init));
  };
  // wrap the Phaser step to time JS-side work per frame
  const R = { frames: [], work: [], samples: [], heap: [], endedAt: null, cuts: 0, aborts: 0, strokes: 0 };
  window.__R = R;
  const loop = phaser.loop, cb = loop.callback;
  loop.callback = (t, d) => { const s = performance.now(); cb(t, d); R.work.push(performance.now() - s); };
  // bot
  const DANGER = 135, HALF = 150;
  let st = null; // { k, target }
  const crackers = () => g.state.items.filter(o => o.alive && !o.cut && o.kind === 'firecracker');
  const segDist = (ax, ay, bx, by, cx, cy) => {
    const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
    let t = ((cx - ax) * dx + (cy - ay) * dy) / l2; t = Math.max(0, Math.min(1, t));
    return Math.hypot(cx - (ax + t * dx), cy - (ay + t * dy));
  };
  const danger = (ax, ay, bx, by) => crackers().some(c => segDist(ax, ay, bx, by, c.x, c.y + c.vy * 0.05) < DANGER);
  const pick = () => {
    const c = g.state.items.filter(o => o.alive && !o.cut && o.kind !== 'firecracker' && o.y > 200 && o.y < H - 60
      && !(o.x > W - 140 && o.y < 160));
    c.sort((a, b) => (b.vy > 0) - (a.vy > 0) || b.y - a.y);
    for (const o of c) if (!danger(o.x - HALF, o.y, o.x + HALF, o.y)) return o;
    return null;
  };
  let last = performance.now(), lastDraws = 0, lastHeap = performance.memory.usedJSHeapSize, lastSample = 0, tStart = performance.now();
  const tick = now => {
    const s = g.state;
    const dt = now - last; last = now;
    const draws = window.__P.draws; const dd = draws - lastDraws; lastDraws = draws;
    const hp = performance.memory.usedJSHeapSize;
    R.heap.push(hp - lastHeap); lastHeap = hp;
    if (s && !s.over) R.frames.push([s.t, dt, dd]);
    if (s && s.over && R.endedAt === null) { R.endedAt = { t: s.t, by: s.endedBy, score: s.score }; }
    if (now - lastSample > 250 && s) {
      lastSample = now;
      const kids = play.children.list;
      let emitters = 0, aliveP = 0, visible = 0;
      for (const c of kids) {
        if (c.visible) visible++;
        if (c.type === 'ParticleEmitter') { emitters++; aliveP += c.getAliveParticleCount ? c.getAliveParticleCount() : 0; }
      }
      R.samples.push({ t: s.t, objs: s.objects, halves: s.halves, listLen: kids.length, visible, emitters, aliveP,
        budgetP: play.fx.liveParticles(), tweens: phaser.scene.getScene('play').tweens.getTweens().length, heap: hp });
    }
    // ---- bot ----
    if (s && !s.over) {
      if (st) {
        const t = st.target, it = t.item;
        st.k++;
        if (st.k <= 3) {
          const nx = it.x - 150 + 100 * st.k, ny = it.y;
          if (danger(st.px, st.py, nx, ny)) { ptr('pointerup', st.px, st.py); st = null; R.aborts++; }
          else { ptr('pointermove', nx, ny); st.px = nx; st.py = ny; }
        } else { ptr('pointerup', st.px, st.py); if (it.cut) R.cuts++; st = null; }
      } else {
        const o = pick();
        if (o) { st = { k: 0, target: { item: o }, px: o.x - 150, py: o.y }; ptr('pointerdown', st.px, st.py); R.strokes++; }
      }
    }
    if (performance.now() - tStart < (seconds + 5) * 1000 && !(s && s.over) && s.t < seconds) requestAnimationFrame(tick);
    else R.done = true;
  };
  requestAnimationFrame(tick);
}, { seconds });

await page.waitForFunction(() => window.__R && window.__R.done, null, { timeout: (seconds + 120) * 1000, polling: 1000 });
await cdp.send('HeapProfiler.collectGarbage');
await page.waitForTimeout(300);
const out = await page.evaluate(() => {
  const R = window.__R, g = window.game.play.game;
  let texBytes = 0, texN = 0, biggest = 0;
  for (const k of Object.keys(g.textures.list)) {
    const t = g.textures.list[k]; const s = t.source && t.source[0]; if (!s) continue;
    texN++; texBytes += s.width * s.height * 4; biggest = Math.max(biggest, s.width, s.height);
  }
  return { R, heapEnd: performance.memory.usedJSHeapSize, heapLimit: performance.memory.jsHeapSizeLimit,
    texN, texMB: texBytes / 1048576, biggestTex: biggest,
    renderKeys: Object.keys(g.renderer).slice(0, 60), cfgRender: g.config.render ? { ...g.config.render } : null,
    maxTextures: g.renderer.maxTextures ?? g.renderer.config?.maxTextures ?? null,
    batchSize: g.config.batchSize ?? g.renderer.config?.batchSize ?? null };
});

const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const win = (lo, hi) => out.R.frames.filter(f => f[0] >= lo && f[0] < hi);
const stat = fr => fr.length ? {
  n: fr.length, p50: pct(fr.map(f => f[1]), 0.5), p95: pct(fr.map(f => f[1]), 0.95), p99: pct(fr.map(f => f[1]), 0.99),
  max: Math.max(...fr.map(f => f[1])), over33: fr.filter(f => f[1] > 33.4).length, over16_7: fr.filter(f => f[1] > 16.7 * 1.5).length,
  drawsP50: pct(fr.map(f => f[2]), 0.5), drawsP95: pct(fr.map(f => f[2]), 0.95), drawsMax: Math.max(...fr.map(f => f[2])),
} : null;
const ws = (lo, hi) => {
  // JS work per frame, by index proportional to frames (work[] has one entry per Phaser step)
  const n = out.R.work.length, total = out.R.frames.length || 1;
  const a = out.R.work.slice(Math.floor(n * lo / total), Math.floor(n * hi / total));
  return a.length ? { n: a.length, p50: pct(a, 0.5), p95: pct(a, 0.95), max: Math.max(...a) } : null;
};
const idx = (lo, hi) => { const f = out.R.frames; let a = f.findIndex(x => x[0] >= lo); let b = f.findIndex(x => x[0] >= hi); if (a < 0) a = f.length; if (b < 0) b = f.length; return [a, b]; };
const wk = (lo, hi) => { const [a, b] = idx(lo, hi); const w = out.R.work.slice(a, b); return w.length ? { n: w.length, p50: pct(w, 0.5), p95: pct(w, 0.95), max: Math.max(...w) } : null; };
const samp = (lo, hi) => out.R.samples.filter(s => s.t >= lo && s.t < hi);
const mx = (a, k) => a.length ? Math.max(...a.map(x => x[k])) : null;
const heapInc = out.R.heap.filter(d => d > 0).reduce((a, b) => a + b, 0);
const drops = out.R.heap.filter(d => d < -200000).length; // GC events (>200 KB drop)
const lastT = out.R.frames.length ? out.R.frames[out.R.frames.length - 1][0] : 0;
const result = {
  tag, mode, throttle, dpr, info, errors,
  endedAt: out.R.endedAt, lastT, strokes: out.R.strokes, cuts: out.R.cuts, aborts: out.R.aborts,
  early: stat(win(2, 30)), peak: stat(win(70, 1e9)), mid: stat(win(30, 70)), all: stat(win(0, 1e9)),
  jsWorkEarly: wk(2, 30), jsWorkPeak: wk(70, 1e9),
  heapTitleMB: heapTitle / 1048576, heapEndMB: out.heapEnd / 1048576, heapLimitMB: out.heapLimit / 1048576,
  heapAllocMBperSecAfterEarly: heapInc / 1048576 / Math.max(1, lastT), gcEvents: drops,
  heapPeakSampledMB: mx(out.R.samples, 'heap') / 1048576,
  texN: out.texN, texMB: out.texMB, biggestTex: out.biggestTex,
  sampEarly: { listLen: mx(samp(2, 30), 'listLen'), visible: mx(samp(2, 30), 'visible'), emitters: mx(samp(2, 30), 'emitters'), aliveP: mx(samp(2, 30), 'aliveP'), budgetP: mx(samp(2, 30), 'budgetP'), tweens: mx(samp(2, 30), 'tweens'), objs: mx(samp(2, 30), 'objs'), halves: mx(samp(2, 30), 'halves') },
  sampPeak: { listLen: mx(samp(70, 1e9), 'listLen'), visible: mx(samp(70, 1e9), 'visible'), emitters: mx(samp(70, 1e9), 'emitters'), aliveP: mx(samp(70, 1e9), 'aliveP'), budgetP: mx(samp(70, 1e9), 'budgetP'), tweens: mx(samp(70, 1e9), 'tweens'), objs: mx(samp(70, 1e9), 'objs'), halves: mx(samp(70, 1e9), 'halves') },
  renderKeys: out.renderKeys, cfgRender: out.cfgRender, maxTextures: out.maxTextures, batchSize: out.batchSize,
};
writeFileSync(resolve(`production/polish/probe/result-${tag}.json`), JSON.stringify(result, null, 1));
console.log(JSON.stringify(result, null, 1));
await browser.close();
