// Drive-In Convoy rules: plain TypeScript, no Phaser. Grid, facing, convoys, exit-road queue,
// scoring, stars, the level generator (with a solver check) and the 15 levels.
import {
  COIN_BONUS, GEN_ATTEMPTS, LEVEL_COUNT, MAX_CARS, MAX_FILL, POINTS_PER_CAR, POPCORN_BONUS,
  NEIGHBOUR_CELL_CHANCE, NEIGHBOUR_FACING_CHANCE, QUEUE_SLOTS, SAME_COLOUR_CHANCE, SESSION_SECONDS, SOLVER_NODE_BUDGET, SOLVER_TAP_MS,
  STAR2_SECONDS, STAR3_SECONDS, TIME_BONUS_PER_SEC,
} from './config';

export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIRS: Dir[] = ['up', 'down', 'left', 'right'];
const DELTA: Record<Dir, [number, number]> = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

/** A car: colour index 0..4 (red, blue, yellow, green, purple); row 0 is the top. */
export interface Car { id: number; col: number; row: number; dir: Dir; color: number }

export interface LevelDef {
  level: number; cols: number; rows: number; colors: number;
  drainMs: number; seconds: number; seed: number; cars: Car[];
}

/** Seeded random in [0, 1): gameplay never calls Math.random (mulberry32). */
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

/** Seconds left of a round that started at `start` ms and lasts `seconds`. */
export function timeLeft(start: number, now: number, seconds: number): number {
  return Math.max(0, seconds - (now - start) / 1000);
}

// ---------- difficulty ----------

export interface LevelParams { level: number; cols: number; rows: number; cars: number; colors: number; drainMs: number; seconds: number }

export function levelParams(level: number): LevelParams {
  const l = Math.max(1, Math.min(LEVEL_COUNT, Math.floor(level)));
  const cols = l <= 4 ? 5 : 6;
  const rows = Math.min(9, 6 + Math.floor((l - 1) / 3));
  const cars = Math.min(MAX_CARS, 8 + 2 * l, Math.floor(cols * rows * MAX_FILL));
  const colors = l <= 4 ? 3 : l <= 9 ? 4 : 5;
  const drainMs = l <= 6 ? 2000 : l <= 11 ? 2500 : 3000;
  return { level: l, cols, rows, cars, colors, drainMs, seconds: SESSION_SECONDS };
}

// ---------- grid helpers ----------

export function inGrid(def: { cols: number; rows: number }, col: number, row: number): boolean {
  return col >= 0 && row >= 0 && col < def.cols && row < def.rows;
}

/** Cells a car travels to be fully outside the lot (1 = it is on the edge row/col facing out). */
export function exitCells(def: { cols: number; rows: number }, car: Car): number {
  switch (car.dir) {
    case 'up': return car.row + 1;
    case 'down': return def.rows - car.row;
    case 'left': return car.col + 1;
    default: return def.cols - car.col;
  }
}

export function carAt(cars: Car[], col: number, row: number): Car | undefined {
  return cars.find(c => c.col === col && c.row === row);
}

/** The tapped car plus every car joined by touching sides with the same colour and facing. */
export function groupOf(cars: Car[], id: number): Car[] {
  const start = cars.find(c => c.id === id);
  if (!start) return [];
  const out: Car[] = [start];
  const seen = new Set<number>([start.id]);
  for (let i = 0; i < out.length; i++) {
    const c = out[i];
    for (const d of DIRS) {
      const [dx, dy] = DELTA[d];
      const n = carAt(cars, c.col + dx, c.row + dy);
      if (n && !seen.has(n.id) && n.color === start.color && n.dir === start.dir) { seen.add(n.id); out.push(n); }
    }
  }
  return out;
}

/** True when every car of the group has an empty straight path to the edge (group cars do not block each other). */
export function groupClear(def: { cols: number; rows: number }, cars: Car[], group: Car[]): boolean {
  const ids = new Set(group.map(c => c.id));
  for (const c of group) {
    const [dx, dy] = DELTA[c.dir];
    let x = c.col + dx, y = c.row + dy;
    while (inGrid(def, x, y)) {
      const o = carAt(cars, x, y);
      if (o && !ids.has(o.id)) return false;
      x += dx; y += dy;
    }
  }
  return true;
}

// ---------- scoring ----------

export interface ConvoyReward { perCar: number; carPoints: number; popcorn: number; coin: number; total: number }

/** 10 x n per car (n cars), +20 popcorn for n >= 2, +50 coin for n >= 3. */
export function convoyReward(n: number): ConvoyReward {
  const perCar = POINTS_PER_CAR * n;
  const carPoints = perCar * n;
  const popcorn = n >= 2 ? POPCORN_BONUS : 0;
  const coin = n >= 3 ? COIN_BONUS : 0;
  return { perCar, carPoints, popcorn, coin, total: carPoints + popcorn + coin };
}

export function timeBonus(secondsLeft: number): number {
  return Math.max(0, Math.floor(secondsLeft)) * TIME_BONUS_PER_SEC;
}

/** 1 on a win, 2 with >= 15 s left, 3 with >= 30 s left; 0 when not won. */
export function starsFor(won: boolean, secondsLeft: number): number {
  if (!won) return 0;
  return secondsLeft >= STAR3_SECONDS ? 3 : secondsLeft >= STAR2_SECONDS ? 2 : 1;
}

// ---------- the round ----------

export interface Convoy { id: number; carIds: number[]; color: number; dir: Dir; size: number }
export type Status = 'playing' | 'won' | 'lost';
export type LoseReason = 'jam' | 'time' | null;

export interface Game {
  def: LevelDef;
  cars: Car[];            // still in the lot
  moving: Convoy[];       // left the lot, not yet on the road
  queue: Convoy[];        // exit road, head first (max 6)
  drainElapsed: number;   // ms the head has waited
  timeLeftMs: number;
  score: number;
  carsOut: number;
  convoys: number;        // convoys of 2+ made
  biggest: number;        // largest convoy size
  status: Status;
  reason: LoseReason;
  stars: number;
  bonus: number;          // win time bonus (already in score)
  nextConvoyId: number;
  taps: number;
}

export function newGame(def: LevelDef): Game {
  return {
    def, cars: def.cars.map(c => ({ ...c })), moving: [], queue: [], drainElapsed: 0,
    timeLeftMs: def.seconds * 1000, score: 0, carsOut: 0, convoys: 0, biggest: 0,
    status: 'playing', reason: null, stars: 0, bonus: 0, nextConvoyId: 1, taps: 0,
  };
}

export type TapResult =
  | { kind: 'none' }                                   // no such car in the lot, or the round is over
  | { kind: 'bump'; ids: number[] }                    // the group is blocked: shake, honk, no penalty
  | { kind: 'go'; convoy: Convoy; cars: Car[]; exit: number[]; reward: ConvoyReward; points: number };

/** Tap a car. A clear group leaves the lot at once (scored here); call `arrive` when it reaches the road. */
export function tap(g: Game, id: number): TapResult {
  if (g.status !== 'playing') return { kind: 'none' };
  const group = groupOf(g.cars, id);
  if (group.length === 0) return { kind: 'none' };
  g.taps++;
  if (!groupClear(g.def, g.cars, group)) return { kind: 'bump', ids: group.map(c => c.id) };
  const ids = new Set(group.map(c => c.id));
  g.cars = g.cars.filter(c => !ids.has(c.id));
  const convoy: Convoy = { id: g.nextConvoyId++, carIds: group.map(c => c.id), color: group[0].color, dir: group[0].dir, size: group.length };
  g.moving.push(convoy);
  const reward = convoyReward(group.length);
  g.score += reward.total;
  g.carsOut += group.length;
  if (group.length >= 2) g.convoys++;
  g.biggest = Math.max(g.biggest, group.length);
  return { kind: 'go', convoy, cars: group.map(c => ({ ...c })), exit: group.map(c => exitCells(g.def, c)), reward, points: reward.total };
}

export type ArriveResult =
  | { kind: 'none' }
  | { kind: 'queued'; slot: number }   // slot index on the road (0 = head)
  | { kind: 'jam' }                    // road full: round lost
  | { kind: 'win'; slot: number };     // queued and the lot is empty: round won (stars, bonus set)

/** A convoy reached the road. Fills one slot; a full road is a jam; the last one in wins. */
export function arrive(g: Game, convoyId: number): ArriveResult {
  const i = g.moving.findIndex(c => c.id === convoyId);
  if (i < 0 || g.status !== 'playing') return { kind: 'none' };
  const [convoy] = g.moving.splice(i, 1);
  if (g.queue.length >= QUEUE_SLOTS) { g.status = 'lost'; g.reason = 'jam'; return { kind: 'jam' }; }
  if (g.queue.length === 0) g.drainElapsed = 0;
  g.queue.push(convoy);
  const slot = g.queue.length - 1;
  if (g.cars.length === 0 && g.moving.length === 0) {
    const secs = g.timeLeftMs / 1000;
    g.status = 'won';
    g.bonus = timeBonus(secs);
    g.score += g.bonus;
    g.stars = starsFor(true, secs);
    return { kind: 'win', slot };
  }
  return { kind: 'queued', slot };
}

export interface TickResult { drained: Convoy[]; timeUp: boolean }

/** Advance the scene clock by dt ms: the timer runs, the road head drains. Nothing else ever happens by itself. */
export function tick(g: Game, dtMs: number): TickResult {
  const out: TickResult = { drained: [], timeUp: false };
  if (g.status !== 'playing') return out;
  g.timeLeftMs = Math.max(0, g.timeLeftMs - dtMs);
  if (g.queue.length > 0) {
    g.drainElapsed += dtMs;
    while (g.queue.length > 0 && g.drainElapsed >= g.def.drainMs) {
      out.drained.push(g.queue.shift()!);
      g.drainElapsed -= g.def.drainMs;
    }
    if (g.queue.length === 0) g.drainElapsed = 0;
  }
  if (g.timeLeftMs <= 0) { g.status = 'lost'; g.reason = 'time'; out.timeUp = true; }
  return out;
}

/** Road lights lit (0..6); the 5th and 6th are the red warning. */
export function slotsUsed(g: Game): number { return g.queue.length; }

/** Cars that can leave right now (their whole group is clear), with the group size, best first. */
export function tappable(g: Game): { id: number; size: number }[] {
  const seen = new Set<number>();
  const out: { id: number; size: number }[] = [];
  for (const c of g.cars) {
    if (seen.has(c.id)) continue;
    const grp = groupOf(g.cars, c.id);
    grp.forEach(m => seen.add(m.id));
    if (groupClear(g.def, g.cars, grp)) out.push({ id: Math.min(...grp.map(m => m.id)), size: grp.length });
  }
  return out.sort((a, b) => b.size - a.size || a.id - b.id);
}

/** The car to point the first-play finger at: the one that starts the biggest convoy that can leave now. */
export function hintCar(g: Game): number | null {
  const t = tappable(g);
  return t.length ? t[0].id : null;
}

// ---------- solver ----------

/** Queue length and head wait after `dt` ms (same rule as `tick`). */
function advanceQueue(q: number, t: number, dt: number, drain: number): [number, number] {
  if (q === 0) return [0, 0];
  t += dt;
  while (q > 0 && t >= drain) { q--; t -= drain; }
  return [q, q === 0 ? 0 : t];
}

/**
 * Finds a winning order of taps (car ids) for a lot: a quick player taps every SOLVER_TAP_MS, the road
 * drains as in `tick`, never more than 6 slots, inside the level timer. Null if none is found
 * (depth-first, biggest convoy first, limited by SOLVER_NODE_BUDGET).
 */
export function solve(def: LevelDef, tapMs: number = SOLVER_TAP_MS, budget: number = SOLVER_NODE_BUDGET): number[] | null {
  let nodes = 0;
  const failed = new Set<string>();
  const plan: number[] = [];
  const maxTaps = Math.floor((def.seconds * 1000) / tapMs);

  const dfs = (cars: Car[], q: number, t: number): boolean => {
    if (cars.length === 0) return true;
    if (plan.length >= maxTaps || ++nodes > budget) return false;
    const key = cars.map(c => c.id).join(',') + '|' + q + '|' + t;
    if (failed.has(key)) return false;
    const seen = new Set<number>();
    const opts: { id: number; grp: Car[] }[] = [];
    for (const c of cars) {
      if (seen.has(c.id)) continue;
      const grp = groupOf(cars, c.id);
      grp.forEach(m => seen.add(m.id));
      if (groupClear(def, cars, grp)) opts.push({ id: c.id, grp });
    }
    opts.sort((a, b) => b.grp.length - a.grp.length || a.id - b.id);
    for (const o of opts) {
      let [nq, nt] = advanceQueue(q, t, tapMs, def.drainMs);
      if (nq >= QUEUE_SLOTS) continue;
      if (nq === 0) nt = 0;
      nq++;
      const ids = new Set(o.grp.map(m => m.id));
      plan.push(o.id);
      if (dfs(cars.filter(c => !ids.has(c.id)), nq, nt)) return true;
      plan.pop();
      if (nodes > budget) return false;
    }
    failed.add(key);
    return false;
  };

  return dfs(def.cars, 0, 0) ? plan.slice() : null;
}

// ---------- levels ----------

function paramsToDef(p: LevelParams, seed: number, cars: Car[]): LevelDef {
  return { level: p.level, cols: p.cols, rows: p.rows, colors: p.colors, drainMs: p.drainMs, seconds: p.seconds, seed, cars };
}

/** Level 1, set by hand: 5 x 6, 8 cars, 3 colours; one convoy of 3 (the red column) once the blue car at (1,1) has left. */
export function levelOne(): LevelDef {
  const c = (id: number, col: number, row: number, dir: Dir, color: number): Car => ({ id, col, row, dir, color });
  const cars = [
    c(1, 1, 3, 'up', 0), c(2, 1, 4, 'up', 0), c(3, 1, 5, 'up', 0),
    c(4, 1, 1, 'left', 1),
    c(5, 3, 2, 'right', 2),
    c(6, 3, 4, 'down', 1),
    c(7, 4, 4, 'right', 2),
    c(8, 2, 0, 'up', 1),
  ];
  return paramsToDef(levelParams(1), 0, cars);
}

/**
 * One lot, deterministic for the seed: removal order 1..n, cars placed n down to 1 on free cells with a
 * random facing whose straight path is clear of the cars already placed; colours biased to neighbours.
 */
export function generateCars(p: LevelParams, seed: number): Car[] | null {
  const rng = makeRng(seed);
  const grid: (Car | null)[] = new Array(p.cols * p.rows).fill(null);
  const at = (x: number, y: number) => (inGrid(p, x, y) ? grid[y * p.cols + x] : null);
  const shuffle = <T,>(a: T[]): T[] => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cars: Car[] = [];
  for (let k = p.cars; k >= 1; k--) {
    const free: number[] = [];
    grid.forEach((v, i) => { if (!v) free.push(i); });
    shuffle(free);
    const nbrs = (cell: number) => DIRS.map(d => at((cell % p.cols) + DELTA[d][0], Math.floor(cell / p.cols) + DELTA[d][1])).filter((n): n is Car => !!n);
    // cells beside a placed car first (most of the time), so same-facing pairs and chains appear
    if (k < p.cars && rng() < NEIGHBOUR_CELL_CHANCE) free.sort((a, b) => nbrs(b).length - nbrs(a).length);
    let placed: Car | null = null;
    for (const cell of free) {
      const col = cell % p.cols, row = Math.floor(cell / p.cols);
      const order = shuffle(DIRS.slice());
      if (rng() < NEIGHBOUR_FACING_CHANCE) {
        const want = nbrs(cell).map(n => n.dir);
        order.sort((a, b) => Number(want.includes(b)) - Number(want.includes(a)));
      }
      for (const dir of order) {
        const [dx, dy] = DELTA[dir];
        let x = col + dx, y = row + dy, clear = true;
        while (inGrid(p, x, y)) { if (at(x, y)) { clear = false; break; } x += dx; y += dy; }
        if (!clear) continue;
        const mates = DIRS.map(d => at(col + DELTA[d][0], row + DELTA[d][1])).filter((n): n is Car => !!n && n.dir === dir);
        const color = mates.length && rng() < SAME_COLOUR_CHANCE
          ? mates[Math.floor(rng() * mates.length)].color
          : Math.floor(rng() * p.colors);
        placed = { id: k, col, row, dir, color };
        break;
      }
      if (placed) break;
    }
    if (!placed) return null;
    grid[placed.row * p.cols + placed.col] = placed;
    cars.push(placed);
  }
  return cars.sort((a, b) => a.id - b.id);
}

/** Level `level` (1..15). Level 1 is hand-set; the rest are generated and kept only when the solver finds a win, else the next seed is tried. */
export function makeLevel(level: number, baseSeed = 1): LevelDef {
  const p = levelParams(level);
  if (p.level === 1) return levelOne();
  let last: LevelDef | null = null;
  for (let attempt = 0; attempt < GEN_ATTEMPTS; attempt++) {
    const seed = (Math.imul(baseSeed, 1000003) + p.level * 7919 + attempt * 104729) >>> 0;
    const cars = generateCars(p, seed);
    if (!cars) continue;
    const def = paramsToDef(p, seed, cars);
    last = def;
    if (solve(def)) return def;
  }
  return last ?? levelOne();
}

/** Level that is open for play: level 1, or the one after the last cleared. */
export function isUnlocked(level: number, cleared: number): boolean {
  return level <= 1 || level <= cleared + 1;
}
