// Pop Rush rules (design/game-brief.md "## Rules", rules 1-8). Plain TypeScript, no Phaser, so
// Vitest runs them in Node. Pure and deterministic: every random draw comes from the run's own
// mulberry32 state; state is mutated in place so a frame allocates nothing but spawned balloons.
import type { RulesConfig } from './config';

/** Logical canvas width (brief: W = 720). */
export const LOGICAL_W = 720;
/** Logical canvas height clamp (brief: H = round(720 x aspect), clamped 1280..1560). */
export const LOGICAL_H_MIN = 1280;
export const LOGICAL_H_MAX = 1560;

/** Logical height for a phone of `aspect` = height / width (brief: Rules, Coordinates). */
export function logicalHeight(aspect: number): number {
  return Math.min(LOGICAL_H_MAX, Math.max(LOGICAL_H_MIN, Math.round(LOGICAL_W * aspect)));
}

/** A balloon kind: golden ones are worth more and rise faster. */
export type BalloonKind = 'normal' | 'golden';

/** One balloon (brief rule 1). `y` is its centre; it rises, so y decreases. */
export interface Balloon {
  id: number;
  x: number;
  baseX: number;
  y: number;
  /** Rise speed in px/s (upward). */
  speed: number;
  kind: BalloonKind;
  /** Hit radius, from config (the slot), never from the sprite's pixels. */
  radius: number;
  colorIndex: number;
  swayPhase: number;
  /** Seconds since spawn. */
  age: number;
}

/** What `step` reports for the frame: ids that escaped / spawned. Reused every step; copy if kept. */
export interface StepResult {
  escaped: number[];
  spawned: number[];
}

/** The whole run (brief rule 1). Read freely; change only through `step` and `tap`. */
export interface RunState {
  balloons: Balloon[];
  score: number;
  misses: number;
  /** Seconds of play (frozen during the tutorial). */
  elapsed: number;
  spawnTimer: number;
  nextId: number;
  /** mulberry32 state (a uint32). */
  rngState: number;
  spawnsSinceGolden: number;
  tutorial: boolean;
  over: boolean;
  width: number;
  height: number;
  /** The reused result object `step` returns. */
  readonly result: StepResult;
}

/** Options for a new run. */
export interface RunOptions {
  seed: number;
  width: number;
  height: number;
  /** First play: one hovering balloon to pop before the run starts (rule 8). */
  tutorial: boolean;
}

/** A successful pop, as returned by `tap`. */
export interface PopResult {
  id: number;
  kind: BalloonKind;
  points: number;
  x: number;
  y: number;
}

const TAU = Math.PI * 2;

/** Advances the run's mulberry32 state and returns a draw in [0, 1). */
export function nextRandom(state: RunState): number {
  const a = (state.rngState + 0x6d2b79f5) >>> 0;
  state.rngState = a;
  let t = a;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A free-standing seeded random in [0, 1) (mulberry32), for cosmetic use outside the rules. */
export function makeRng(seed: number): () => number {
  const s = { rngState: seed >>> 0 } as RunState;
  return () => nextRandom(s);
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Seconds between spawns at elapsed time `t` (rule 4). */
export function spawnInterval(cfg: RulesConfig, t: number): number {
  return clamp(cfg.spawnIntervalStart - cfg.spawnIntervalSlope * t, cfg.spawnIntervalMin, cfg.spawnIntervalStart);
}

/** Base rise speed in px/s at elapsed time `t` (rule 4). */
export function riseSpeed(cfg: RulesConfig, t: number): number {
  return clamp(cfg.riseSpeedStart + cfg.riseSpeedSlope * t, cfg.riseSpeedStart, cfg.riseSpeedMax);
}

/** Starts a run. With `tutorial`, one normal balloon rises from the bottom centre and hovers. */
export function createRun(cfg: RulesConfig, opts: RunOptions): RunState {
  const state: RunState = {
    balloons: [],
    score: 0,
    misses: 0,
    elapsed: 0,
    spawnTimer: cfg.firstSpawnDelay,
    nextId: 1,
    rngState: opts.seed >>> 0,
    spawnsSinceGolden: 0,
    tutorial: opts.tutorial,
    over: false,
    width: opts.width,
    height: opts.height,
    result: { escaped: [], spawned: [] },
  };
  if (opts.tutorial) {
    const r = cfg.balloonHitRadius;
    state.balloons.push({
      id: state.nextId++, x: opts.width / 2, baseX: opts.width / 2, y: opts.height + r,
      speed: cfg.tutorialSpeed, kind: 'normal', radius: r, colorIndex: 0, swayPhase: 0, age: 0,
    });
  }
  return state;
}

function goldenOnScreen(state: RunState): boolean {
  for (const b of state.balloons) if (b.kind === 'golden') return true;
  return false;
}

/** Spawns one balloon at the bottom (rule 4). Draw order is fixed: x, colour, sway, jitter, golden. */
function spawn(state: RunState, cfg: RulesConfig): Balloon {
  const r = cfg.balloonHitRadius;
  const baseX = cfg.spawnMarginX + nextRandom(state) * (state.width - 2 * cfg.spawnMarginX);
  const colorIndex = Math.min(cfg.ringColorCount - 1, Math.floor(nextRandom(state) * cfg.ringColorCount));
  const swayPhase = nextRandom(state) * TAU;
  const jitter = nextRandom(state);
  const goldRoll = nextRandom(state);
  const eligible = state.elapsed >= cfg.goldenMinElapsed && !goldenOnScreen(state);
  const golden = eligible && (state.spawnsSinceGolden >= cfg.goldenPitySpawns
    || (state.spawnsSinceGolden >= cfg.goldenMinGap && goldRoll < cfg.goldenChance));
  let speed = riseSpeed(cfg, state.elapsed) * (1 + cfg.riseSpeedJitter * (2 * jitter - 1));
  if (golden) { speed *= cfg.goldenSpeedMult; state.spawnsSinceGolden = 0; }
  else state.spawnsSinceGolden++;
  const b: Balloon = {
    id: state.nextId++, x: baseX + cfg.swayAmplitude * Math.sin(swayPhase), baseX, y: state.height + r,
    speed, kind: golden ? 'golden' : 'normal', radius: r, colorIndex, swayPhase, age: 0,
  };
  state.balloons.push(b);
  return b;
}

/**
 * Advances the run by `dt` seconds (rule 3; clamped to max_step_dt): moves balloons, removes
 * escapes (rule 5), spawns (rule 4). In the tutorial only the tutorial balloon moves, to its
 * hover line (rule 8). Returns the reused StepResult for this step.
 */
export function step(state: RunState, cfg: RulesConfig, dt: number): StepResult {
  const res = state.result;
  res.escaped.length = 0;
  res.spawned.length = 0;
  if (state.over) return res;
  dt = Math.min(Math.max(dt, 0), cfg.maxStepDt);

  if (state.tutorial) {
    const hoverY = state.height * cfg.tutorialHoverY;
    for (const b of state.balloons) {
      b.age += dt;
      b.y = Math.max(hoverY, b.y - b.speed * dt);
    }
    return res;
  }

  state.elapsed += dt;
  for (const b of state.balloons) {
    b.age += dt;
    b.y -= b.speed * dt;
    b.x = b.baseX + cfg.swayAmplitude * Math.sin(b.swayPhase + TAU * cfg.swayFrequency * b.age);
  }

  for (let i = 0; i < state.balloons.length; i++) {
    const b = state.balloons[i];
    if (b.y + b.radius < 0) {
      state.balloons.splice(i, 1);
      i--;
      state.misses++;
      res.escaped.push(b.id);
      if (state.misses >= cfg.missesMax) { state.over = true; return res; }
    }
  }

  state.spawnTimer -= dt;
  if (state.spawnTimer <= 0) {
    res.spawned.push(spawn(state, cfg).id);
    state.spawnTimer += spawnInterval(cfg, state.elapsed);
  }
  return res;
}

/**
 * A tap at (x, y) (rule 6): of the balloons hit, pops only the one whose centre is nearest the tap
 * (tie: highest id, the one drawn on top), so a tap aimed at a balloon behind another pops the one
 * aimed at. Returns the pop, or
 * null for empty sky or a finished run. Popping the tutorial balloon ends the tutorial (rule 8),
 * scores 0 and starts the run with spawnTimer = first_spawn_delay.
 */
export function tap(state: RunState, cfg: RulesConfig, x: number, y: number): PopResult | null {
  if (state.over) return null;
  let hit = -1;
  let hitD2 = Infinity;
  for (let i = 0; i < state.balloons.length; i++) {
    const b = state.balloons[i];
    const dx = x - b.x, dy = y - b.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > b.radius * b.radius) continue;
    if (d2 < hitD2 || (d2 === hitD2 && b.id > state.balloons[hit].id)) { hit = i; hitD2 = d2; }
  }
  if (hit < 0) return null;
  const b = state.balloons[hit];
  state.balloons.splice(hit, 1);
  let points = 0;
  if (state.tutorial) {
    state.tutorial = false;
    state.spawnTimer = cfg.firstSpawnDelay;
  } else {
    points = b.kind === 'golden' ? cfg.scoreGolden : cfg.scoreNormal;
    state.score += points;
  }
  return { id: b.id, kind: b.kind, points, x: b.x, y: b.y };
}

/** Bot helper: the balloon nearest the top edge (smallest y), or null if none. */
export function pickTarget(state: RunState): Balloon | null {
  let best: Balloon | null = null;
  for (const b of state.balloons) if (!best || b.y < best.y) best = b;
  return best;
}
