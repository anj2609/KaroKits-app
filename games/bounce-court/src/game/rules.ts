// Bounce Court rules: pure TypeScript, no Phaser (design/game-brief.md: "Core loop", "Fail state",
// "Rules and numbers", "Progression"). Units: canvas px (W = 720, y down), seconds, px/s.
// Every number comes from a Config (src/game/config.ts); randomness only from a seeded rng.
// The scene steps `stepBall` on a fixed dt from update(); the solver and the e2e bot use the same
// step through `simulateShot` / `findFlick`, so what the solver proves reachable is what plays.

import type { Config } from './config';

/** Court width in canvas px (the kit's W). */
export const COURT_W = 720;

const DEG = Math.PI / 180;

// ---------------------------------------------------------------- rng and small maths

/** Seeded random in [0, 1) (mulberry32). Gameplay never calls Math.random. */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** `v` limited to [lo, hi]. */
export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Linear interpolation from a (t = 0) to b (t = 1). */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function uniform(rng: () => number, a: number, b: number): number {
  return a + (b - a) * rng();
}

// ---------------------------------------------------------------- types

/** Hoop side relative to the ball: +1 hoop right of the ball, -1 left. Backboard on the far side. */
export type Side = 1 | -1;

/** A sliding hoop: hx(tau) = hx0 + A sin(2 pi tau / P). */
export interface Slide {
  A: number;
  P: number;
}

/** One hoop spot and the ball's launch x for it. */
export interface Placement {
  /** Rim centre x at rest (the slide's centre). */
  hx0: number;
  /** Rim y. */
  ry: number;
  side: Side;
  /** Ball launch x (launch y is floor_y - ball_r). */
  ballX: number;
  slide: Slide | null;
  /** Baskets made before this placement. */
  n: number;
  /** A sawtooth breather (t = 0, no slide). */
  breather: boolean;
}

/** Ball position and velocity. */
export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** A velocity, px/s. */
export interface Velocity {
  vx: number;
  vy: number;
}

/** A swipe vector d = up - down, canvas px. */
export interface Swipe {
  dx: number;
  dy: number;
}

/** How a shot ended. */
export type ShotResult = 'swish' | 'basket' | 'miss';

/** Why a shot missed. */
export type MissReason = 'floor' | 'side' | 'rest' | 'timeout';

/** What happened in the last step, for juice (impact speeds px/s, 0 = none). */
export interface ShotEvents {
  rim: number;
  board: number;
  floor: number;
  net: boolean;
}

/** One shot in flight. Mutated in place by stepBall (no allocation per step). */
export interface Shot {
  ball: Ball;
  /** Seconds since launch. */
  t: number;
  /** Rim or backboard touched since launch (net does not count). */
  contact: boolean;
  /** Crossed the rim line upward between the points: this shot cannot score. */
  crossedUp: boolean;
  /** Seconds spent below rest_speed. */
  restT: number;
  result: ShotResult | null;
  missReason: MissReason | null;
  /** Shot time t when the result was decided. */
  resolvedAt: number;
  /** This step's events. */
  ev: ShotEvents;
}

/** Run phases: aiming (input open), ball in flight, basket made (waiting reset_delay), over. */
export type Phase = 'aim' | 'flight' | 'scored' | 'over';

/** Score and combo of one run. */
export interface RunState {
  score: number;
  best: number;
  /** Combo meter c. */
  combo: number;
  mult: number;
  baskets: number;
  lastResult: ShotResult | null;
  lastPoints: number;
  phase: Phase;
}

/** A swipe that scores, with its velocity and the verified outcome. */
export interface Flick extends Swipe, Velocity {
  result: 'swish' | 'basket';
}

// ---------------------------------------------------------------- geometry

/** Floor y for canvas height H. */
export function floorY(cfg: Config, H: number): number {
  return H - cfg.floorMargin;
}

/** The ball's launch spot for a placement. */
export function launchSpot(pl: Placement, cfg: Config, H: number): { x: number; y: number } {
  return { x: pl.ballX, y: floorY(cfg, H) - cfg.ballR };
}

/** Rim centre x at hoop time tau (seconds since the hoop settled). */
export function hoopX(pl: Placement, tau: number): number {
  return pl.slide ? pl.hx0 + pl.slide.A * Math.sin((2 * Math.PI * tau) / pl.slide.P) : pl.hx0;
}

/** Rim horizontal velocity at hoop time tau, px/s. */
export function hoopVX(pl: Placement, tau: number): number {
  if (!pl.slide) return 0;
  const w = (2 * Math.PI) / pl.slide.P;
  return pl.slide.A * w * Math.cos(w * tau);
}

/** Backboard x for a rim centre hx. */
export function boardX(pl: Placement, hx: number, cfg: Config): number {
  return hx + pl.side * (cfg.rimHalf + cfg.boardGap);
}

// ---------------------------------------------------------------- flick

/**
 * Swipe vector -> launch velocity (brief "Flick"). Null if |d| < swipe_min or the swipe does not
 * point up (dy >= 0). Angle clamped to [angle_min, 180 - angle_min], speed to [speed_min, speed_max].
 */
export function flickToVelocity(dx: number, dy: number, cfg: Config): Velocity | null {
  const L = Math.hypot(dx, dy);
  if (L < cfg.swipeMin || dy >= 0) return null;
  const amin = cfg.angleMin * DEG;
  const th = clamp(Math.atan2(-dy, dx), amin, Math.PI - amin);
  const v = clamp(cfg.speedMin + (L - cfg.swipeMin) * cfg.speedPerPx, cfg.speedMin, cfg.speedMax);
  return { vx: v * Math.cos(th), vy: -v * Math.sin(th) };
}

/** The (unrounded) swipe that gives launch speed v at angle deg, both clamped. Inverse of flickToVelocity. */
export function swipeFor(deg: number, v: number, cfg: Config): Swipe {
  const th = clamp(deg, cfg.angleMin, 180 - cfg.angleMin) * DEG;
  const L = cfg.swipeMin + (clamp(v, cfg.speedMin, cfg.speedMax) - cfg.speedMin) / cfg.speedPerPx;
  return { dx: L * Math.cos(th), dy: -L * Math.sin(th) };
}

// ---------------------------------------------------------------- physics

/** A fresh shot from the launch spot (or `at`) with velocity `vel`. */
export function newShot(pl: Placement, vel: Velocity, cfg: Config, H: number, at?: { x: number; y: number }): Shot {
  const p = at ?? launchSpot(pl, cfg, H);
  return {
    ball: { x: p.x, y: p.y, vx: vel.vx, vy: vel.vy },
    t: 0, contact: false, crossedUp: false, restT: 0,
    result: null, missReason: null, resolvedAt: 0,
    ev: { rim: 0, board: 0, floor: 0, net: false },
  };
}

/**
 * Ball (radius r) vs a circle (cx, cy, cr) moving at (cvx, 0). Pushes the ball out along the normal,
 * then on approach v_n <- -e v_n, v_t <- friction v_t in the obstacle's frame.
 * Returns -1 if no overlap, else the approach speed (0 if already separating).
 */
export function collideCircle(
  b: Ball, r: number, cx: number, cy: number, cr: number, cvx: number, e: number, friction: number,
): number {
  const dx = b.x - cx, dy = b.y - cy, minD = r + cr;
  const d2 = dx * dx + dy * dy;
  if (d2 >= minD * minD) return -1;
  const d = Math.sqrt(d2);
  let nx = 0, ny = -1;
  if (d > 1e-9) { nx = dx / d; ny = dy / d; }
  b.x = cx + nx * minD;
  b.y = cy + ny * minD;
  const rvx = b.vx - cvx, rvy = b.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) return 0;
  const tx = rvx - vn * nx, ty = rvy - vn * ny;
  b.vx = -e * vn * nx + friction * tx + cvx;
  b.vy = -e * vn * ny + friction * ty;
  return -vn;
}

/**
 * Advances a shot by one fixed step cfg.dt (brief "Ball", "Hoop", "Basket", "Miss").
 * `t0` is the hoop time tau at launch (sliding hoops move kinematically with tau = t0 + shot.t).
 * Physics keeps running after the shot is resolved (for visuals); the result never changes.
 */
export function stepBall(shot: Shot, pl: Placement, t0: number, cfg: Config, H: number): void {
  const b = shot.ball, dt = cfg.dt, r = cfg.ballR, ev = shot.ev;
  ev.rim = 0; ev.board = 0; ev.floor = 0; ev.net = false;
  const tauPrev = t0 + shot.t;
  shot.t += dt;
  const tau = t0 + shot.t;
  const hxPrev = hoopX(pl, tauPrev), hx = hoopX(pl, tau), hvx = hoopVX(pl, tau);
  const ry = pl.ry, fy = floorY(cfg, H);
  const xPrev = b.x, yPrev = b.y;

  // Integrate (semi-implicit Euler).
  b.vy += cfg.gravity * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;

  // Rim points.
  for (let k = -1; k <= 1; k += 2) {
    const hit = collideCircle(b, r, hx + k * cfg.rimHalf, ry, cfg.rimPtR, hvx, cfg.rimBounce, cfg.friction);
    if (hit >= 0) { shot.contact = true; if (hit > ev.rim) ev.rim = hit; }
  }
  // Backboard segment: nearest point on it, radius 0.
  const bx = boardX(pl, hx, cfg);
  const by = clamp(b.y, ry - cfg.boardAbove, ry + cfg.boardBelow);
  const bh = collideCircle(b, r, bx, by, 0, hvx, cfg.boardBounce, cfg.friction);
  if (bh >= 0) { shot.contact = true; ev.board = bh; }

  // Floor.
  let floorDown = false;
  if (b.y + r > fy) {
    b.y = fy - r;
    if (b.vy > 0) {
      floorDown = true;
      ev.floor = b.vy;
      b.vy = -cfg.floorBounce * b.vy;
      b.vx *= cfg.friction;
    }
  }

  // Net sensor: drag only, not contact.
  if (b.x > hx - cfg.rimHalf && b.x < hx + cfg.rimHalf && b.y > ry && b.y < ry + cfg.netDepth) {
    b.vx *= cfg.netDrag;
    b.vy *= cfg.netDrag;
    ev.net = true;
  }

  if (shot.result !== null) return;

  // Rim line crossings (interpolated x, relative to the moving rim).
  if (yPrev < ry && b.y >= ry && b.vy > 0) {
    const f = (ry - yPrev) / (b.y - yPrev);
    const xc = xPrev + f * (b.x - xPrev), hc = hxPrev + f * (hx - hxPrev);
    if (Math.abs(xc - hc) < cfg.rimHalf && !shot.crossedUp) {
      resolve(shot, shot.contact ? 'basket' : 'swish', null);
      return;
    }
  } else if (yPrev >= ry && b.y < ry) {
    const f = (yPrev - ry) / (yPrev - b.y);
    const xc = xPrev + f * (b.x - xPrev), hc = hxPrev + f * (hx - hxPrev);
    if (Math.abs(xc - hc) < cfg.rimHalf) shot.crossedUp = true;
  }

  // Misses, first of.
  if (floorDown) { resolve(shot, 'miss', 'floor'); return; }
  if (b.x < -r || b.x > COURT_W + r) { resolve(shot, 'miss', 'side'); return; }
  if (Math.hypot(b.vx, b.vy) < cfg.restSpeed) {
    shot.restT += dt;
    if (shot.restT >= cfg.restTime) { resolve(shot, 'miss', 'rest'); return; }
  } else shot.restT = 0;
  if (shot.t >= cfg.shotTimeout) resolve(shot, 'miss', 'timeout');
}

function resolve(shot: Shot, result: ShotResult, why: MissReason | null): void {
  shot.result = result;
  shot.missReason = why;
  shot.resolvedAt = shot.t;
}

/** Runs a shot to its result with the same step function. Returns the final Shot. */
export function runShot(pl: Placement, vel: Velocity, t0: number, cfg: Config, H: number): Shot {
  const shot = newShot(pl, vel, cfg, H);
  while (shot.result === null) stepBall(shot, pl, t0, cfg, H);
  return shot;
}

/** The outcome of launching `vel` from the placement's launch spot at hoop time t0. */
export function simulateShot(pl: Placement, vel: Velocity, t0: number, cfg: Config, H: number): ShotResult {
  return runShot(pl, vel, t0, cfg, H).result as ShotResult;
}

// ---------------------------------------------------------------- solver

/** Seed arc: through the rim centre (where it will be at arrival) with apex `clear` px above the rim. */
function seedArc(pl: Placement, t0: number, cfg: Config, H: number, clear: number): { deg: number; v: number } | null {
  const g = cfg.gravity;
  const by = floorY(cfg, H) - cfg.ballR;
  const hA = by - (pl.ry - clear);
  if (hA <= 0 || clear <= 0) return null;
  const ta = Math.sqrt((2 * hA) / g), T = ta + Math.sqrt((2 * clear) / g);
  const vx = (hoopX(pl, t0 + T) - pl.ballX) / T, vy = -g * ta;
  return { deg: Math.atan2(-vy, vx) / DEG, v: Math.hypot(vx, vy) };
}

function spiral(ka: number, kv: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = -ka; i <= ka; i++) for (let j = -kv; j <= kv; j++) out.push([i, j]);
  out.sort((p, q) => (p[0] / ka) ** 2 + (p[1] / kv) ** 2 - ((q[0] / ka) ** 2 + (q[1] / kv) ** 2));
  return out;
}
/** Fine grid around a seed, in solver steps (+-3 angle steps x +-3 speed steps). */
const NEAR = spiral(3, 3);
/** Coarse grid around the main seed, in 4x solver steps (+-8 deg x +-200 px/s at the defaults). */
const WIDE = spiral(4, 5);

/**
 * The solver's simulation: the same stepBall, with two early exits that cannot turn a score into
 * a miss in practice: the ball hits the rim or board while still rising below the rim line
 * (blocked on the way up), or it is falling clear below the rim and board (only the floor is left).
 */
function solverShot(pl: Placement, vel: Velocity, t0: number, cfg: Config, H: number): ShotResult {
  const shot = newShot(pl, vel, cfg, H);
  const b = shot.ball, low = pl.ry + cfg.ballR + Math.max(cfg.rimPtR, cfg.boardBelow);
  while (shot.result === null) {
    stepBall(shot, pl, t0, cfg, H);
    if (shot.result !== null) break;
    if (b.vy < 0 && b.y > pl.ry && (shot.ev.rim > 0 || shot.ev.board > 0)) return 'miss';
    if (b.vy > 0 && b.y > low) return 'miss';
  }
  return shot.result as ShotResult;
}

/**
 * A swipe (integer canvas px, within the clamps) that scores from this placement when launched at
 * hoop time t0, swish preferred; null if none found. Seeds with the ballistic arc through the rim
 * centre where it will be at arrival (apex `clear` above the rim, plus four other apex heights),
 * searches a fine grid (solver_angle_step x solver_speed_step) around the first two seeds, then a
 * coarse grid (4x steps) around the main seed. Every candidate is verified by simulation using the
 * rounded swipe the bot actually makes (results agree with simulateShot). For a sliding hoop some
 * hoop times have no answer (the hoop swings into the rising ball): a caller can wait and ask again.
 */
export function findFlick(pl: Placement, t0: number, cfg: Config, H: number): Flick | null {
  const tried = new Set<number>();
  let basket: Flick | null = null;
  const tryOne = (deg: number, v: number): Flick | null => {
    const s = swipeFor(deg, v, cfg);
    const dx = Math.round(s.dx), dy = Math.round(s.dy);
    const key = (dx + 2048) * 4096 + (dy + 2048);
    if (tried.has(key)) return null;
    tried.add(key);
    const vel = flickToVelocity(dx, dy, cfg);
    if (!vel) return null;
    const res = solverShot(pl, vel, t0, cfg, H);
    if (res === 'miss') return null;
    const f: Flick = { dx, dy, vx: vel.vx, vy: vel.vy, result: res };
    if (res === 'swish') return f;
    if (!basket) basket = f;
    return null;
  };
  const seeds: Array<{ deg: number; v: number }> = [];
  for (const c of [cfg.clear, cfg.clear - 40, cfg.clear + 40, cfg.clear + 80, cfg.clear - 60]) {
    const s = seedArc(pl, t0, cfg, H, c);
    if (s) seeds.push(s);
  }
  if (seeds.length === 0) return null;
  const as = cfg.solverAngleStep, vs = cfg.solverSpeedStep;
  for (const s of seeds) { const f = tryOne(s.deg, s.v); if (f) return f; }
  for (const s of seeds.slice(0, 2)) for (const [i, j] of NEAR) { const f = tryOne(s.deg + i * as, s.v + j * vs); if (f) return f; }
  if (basket) return basket;
  const s0 = seeds[0];
  for (const [i, j] of WIDE) { const f = tryOne(s0.deg + i * 4 * as, s0.v + j * 4 * vs); if (f) return f; }
  return basket;
}

// ---------------------------------------------------------------- placement

/** Optional counters the generator fills (for tests and tuning). */
export interface PlacementStats {
  rejected: number;
  unsolvable: number;
  fallbacks: number;
}

/** The hoop times at which a placement must be solvable: 0, plus quarter phases for a slide. */
export function checkTimes(pl: Placement): number[] {
  return pl.slide ? [0, pl.slide.P / 4, pl.slide.P / 2, (3 * pl.slide.P) / 4] : [0];
}

/** Highest rim above the floor that keeps the backboard top below the HUD on this canvas. */
export function maxHeight(cfg: Config, H: number): number {
  return floorY(cfg, H) - cfg.boardAbove - (cfg.hudBottom + cfg.hudGap);
}

/**
 * One random placement candidate (brief "Placement"), or null if the reject rules refuse it.
 * Short phones: the height range is capped at maxHeight(cfg, H) so the hud_bottom rule still
 * yields spots (at H = 1000 the range tops out at 490 px instead of 720).
 */
export function rollPlacement(
  rng: () => number, n: number, cfg: Config, H: number, recentSides: readonly Side[], breather: boolean,
): Placement | null {
  const W = COURT_W;
  const t = breather ? 0 : clamp(n / cfg.rampShots, 0, 1);
  let side: Side = rng() < 0.5 ? -1 : 1;
  const k = recentSides.length;
  if (k >= 2 && recentSides[k - 1] === side && recentSides[k - 2] === side) side = -side as Side;
  const off = uniform(rng, cfg.hoopXNear, cfg.hoopXFar);
  let hx = side === 1 ? W - off : off;
  let dx = uniform(rng, lerp(cfg.dxLo0, cfg.dxLo1, t), lerp(cfg.dxHi0, cfg.dxHi1, t));
  const hMax = maxHeight(cfg, H);
  const hHi = Math.min(lerp(cfg.hHi0, cfg.hHi1, t), hMax);
  const hLo = Math.min(lerp(cfg.hLo0, cfg.hLo1, t), hHi);
  const h = uniform(rng, hLo, hHi);
  const ry = floorY(cfg, H) - h;
  if (ry - cfg.boardAbove < cfg.hudBottom + cfg.hudGap) return null;
  let slide: Slide | null = null;
  if (!breather && n >= cfg.slideFrom) {
    const u = clamp((n - cfg.slideFrom) / cfg.slideRamp, 0, 1);
    if (rng() < lerp(cfg.slideP0, cfg.slideP1, u)) {
      slide = { A: lerp(cfg.slideA0, cfg.slideA1, u), P: lerp(cfg.slidePeriod0, cfg.slidePeriod1, u) };
      hx = clamp(hx, cfg.slideEdge + slide.A, W - cfg.slideEdge - slide.A);
      dx = Math.max(dx, slide.A + cfg.slideClear);
    }
  }
  const ballX = clamp(hx - side * dx, cfg.ballXMargin, W - cfg.ballXMargin);
  const gap = side * (hx - ballX);
  if (gap <= 0) return null;
  if (slide && gap < slide.A + cfg.slideClear) return null;
  return { hx0: hx, ry, side, ballX, slide, n, breather };
}

/** A placement together with the flick that proves it reachable (at hoop time 0). */
export interface PlacementResult {
  placement: Placement;
  flick: Flick;
}

/**
 * The placement after `n` baskets (brief "Placement" + "Simulator"): every breather_every-th
 * placement uses t = 0 and never slides; never the same side 3 times running (`recentSides` =
 * sides of earlier placements, oldest first). Rerolls up to reroll_max times when a candidate is
 * rejected or has no scoring flick (checked at every checkTimes phase), then falls back to
 * breather spots. Every returned spot is reachable by construction.
 */
export function generatePlacement(
  rng: () => number, n: number, cfg: Config, H: number, recentSides: readonly Side[] = [], stats?: PlacementStats,
): PlacementResult {
  const breather = n > 0 && n % cfg.breatherEvery === 0;
  for (let attempt = 0; attempt < cfg.rerollMax + 50; attempt++) {
    const fallback = attempt >= cfg.rerollMax;
    if (fallback && stats && attempt === cfg.rerollMax) stats.fallbacks++;
    const pl = rollPlacement(rng, n, cfg, H, recentSides, breather || fallback);
    if (!pl) { if (stats) stats.rejected++; continue; }
    let first: Flick | null = null, ok = true;
    for (const t0 of checkTimes(pl)) {
      const f = findFlick(pl, t0, cfg, H);
      if (!f) { ok = false; break; }
      if (!first) first = f;
    }
    if (ok && first) return { placement: pl, flick: first };
    if (stats) stats.unsolvable++;
  }
  throw new Error(`no reachable hoop spot for n=${n}, H=${H}: check the tuning`);
}

/** The next hoop spot (see generatePlacement). */
export function nextPlacement(
  rng: () => number, n: number, cfg: Config, H: number, recentSides: readonly Side[] = [], stats?: PlacementStats,
): Placement {
  return generatePlacement(rng, n, cfg, H, recentSides, stats).placement;
}

// ---------------------------------------------------------------- scoring

/** A fresh run. */
export function newRun(best = 0): RunState {
  return { score: 0, best, combo: 0, mult: 1, baskets: 0, lastResult: null, lastPoints: 0, phase: 'aim' };
}

/**
 * Scores a basket (brief "Scoring"): c <- c + (swish ? combo_swish : combo_basket);
 * mult = min(1 + floor(c / combo_step), mult_max); points = (swish ? pts_swish : pts_basket) * mult.
 * Returns the new state (phase 'scored'); best follows the score.
 */
export function scoreBasket(run: RunState, swish: boolean, cfg: Config): RunState {
  const combo = run.combo + (swish ? cfg.comboSwish : cfg.comboBasket);
  const mult = Math.min(1 + Math.floor(combo / cfg.comboStep), cfg.multMax);
  const points = (swish ? cfg.ptsSwish : cfg.ptsBasket) * mult;
  const score = run.score + points;
  return {
    score, best: Math.max(run.best, score), combo, mult, baskets: run.baskets + 1,
    lastResult: swish ? 'swish' : 'basket', lastPoints: points, phase: 'scored',
  };
}

/** A miss ends the run (phase 'over'); best keeps the higher score. */
export function missShot(run: RunState): RunState {
  return { ...run, best: Math.max(run.best, run.score), lastResult: 'miss', lastPoints: 0, phase: 'over' };
}

/** At mult_max the ball burns ("On fire"). */
export function onFire(run: RunState, cfg: Config): boolean {
  return run.mult >= cfg.multMax;
}
