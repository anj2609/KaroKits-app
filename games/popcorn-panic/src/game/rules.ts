// Popcorn Panic rules: plain TypeScript, no Phaser, so Vitest runs them in Node.
// The play scene owns a State from newState(seed), calls step(state, dtMs) from the scene clock
// and tap(state, c, r) on a press, and animates the events both return. Logic is instant
// (gravity, refill); falls, bursts and flights are drawn by the scene from the events.
import {
  ALL_COLORS, AUTO_K, BLAST_HEAT, BUCKET_CAP, BUCKET_POINTS, BUCKET_TIME_S, CAN_SLOW_FACTOR, CAN_SLOW_MS,
  CAN_STEP, CAN_TAP_N, CHAIN_DELAY_MS, CHAIN_K, COIN_ONE_N, COIN_TWO_N, COLLECT_POINTS, COLS, FLIGHT_MS,
  GOLD_JOINS_S, HEAT_T_MIN, HEAT_T_SLOPE, HEAT_T_START, ROUND_MAX_S, ROUND_S, ROWS, START_COLORS, STAR_STEP,
  SUBSTEP_MS, TAP_K, WAVES_S, WOBBLE_MS,
  type CollectKind, type KernelColor,
} from './config';

export type { CollectKind, KernelColor } from './config';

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

export interface Kernel {
  id: number;
  color: KernelColor;
  /** 0..1 */
  heat: number;
  /** True once it reached heat 1 and an auto-pop is waiting for it. */
  scheduled: boolean;
}

/** A kernel with its place: column c (0 left), row r (0 top). */
export interface Cell { c: number; r: number; id: number; color: KernelColor }

interface Pending { at: number; id: number; chain: number; step: number }
interface Chain { id: number; maxStep: number; can: boolean; lastC: number; lastR: number; lastAt: number }

export interface Flight {
  id: number;
  kind: CollectKind;
  /** Ms (round clock) it spawned and lands. */
  at: number;
  landAt: number;
  /** Pop point in grid units (column, row; floats); ticket: c = 3, r = -1 (drops from the top). */
  c: number;
  r: number;
}

export type Ev =
  | { type: 'tapPop'; cells: Cell[]; n: number; points: number; color: KernelColor }
  | { type: 'lone'; c: number; r: number; id: number }
  | { type: 'wobble'; id: number; c: number; r: number; chain: number; step: number; popAt: number }
  | { type: 'autoPop'; cells: Cell[]; n: number; points: number; chainBonus: number; chain: number; step: number; color: KernelColor }
  | { type: 'blast'; ids: number[] }
  | { type: 'fall'; moves: { id: number; c: number; fromR: number; toR: number }[]; spawns: { id: number; c: number; r: number; fromR: number; color: KernelColor }[] }
  | { type: 'recolour'; id: number; c: number; r: number; color: KernelColor }
  | { type: 'spawn'; flight: Flight }
  | { type: 'collect'; id: number; kind: CollectKind; points: number }
  | { type: 'bucketFull'; points: number; timeAdded: number }
  | { type: 'wave'; wave: number }
  | { type: 'gold' }
  | { type: 'chainEnd'; chain: number; step: number }
  | { type: 'over'; score: number };

export interface State {
  /** Round clock, ms since the round started. */
  now: number;
  /** grid[r][c], row 0 at the top; always full between calls. */
  grid: Kernel[][];
  nextId: number;
  rngState: number;
  score: number;
  /** Pieces in the bucket now (0..BUCKET_CAP-1). */
  bucket: number;
  /** Bucket payouts so far. */
  fills: number;
  /** Kernels popped in all (tap + auto). */
  popped: number;
  /** Kernels the player tapped off. */
  tapped: number;
  /** Bonus seconds added by bucket payouts. */
  bonusS: number;
  /** Seconds left on the timer. */
  timeLeft: number;
  over: boolean;
  /** Current wave, 1..4. */
  wave: number;
  pending: Pending[];
  chains: Chain[];
  nextChain: number;
  flights: Flight[];
  nextFlight: number;
  /** Heat rises at half speed until this ms. */
  slowUntil: number;
  /** Longest chain step this round. */
  bestChain: number;
}

// ---------- random ----------

/** Next random in [0, 1) from the state's own mulberry32 (so a State stays plain data). */
export function rand(s: State): number {
  s.rngState = (s.rngState + 0x6d2b79f5) >>> 0;
  let t = s.rngState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- formulas ----------

/** Seconds for a kernel to go from heat 0 to 1 at round second t. */
export function heatPeriod(t: number): number {
  return Math.max(HEAT_T_MIN, HEAT_T_START - HEAT_T_SLOPE * t);
}

/** Colours new kernels can have at round second t. */
export function activeColors(t: number): readonly KernelColor[] {
  return t < GOLD_JOINS_S ? START_COLORS : ALL_COLORS;
}

export const tapPoints = (n: number): number => (n >= 2 ? TAP_K * n * n : 0);
export const autoPoints = (n: number): number => (n >= 2 ? AUTO_K * n : 0);
export const chainBonus = (step: number): number => (step >= 2 ? CHAIN_K * step : 0);
export const coinsFor = (n: number): number => (n >= COIN_TWO_N ? 2 : n >= COIN_ONE_N ? 1 : 0);

// ---------- grid ----------

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const inside = (c: number, r: number): boolean => c >= 0 && c < COLS && r >= 0 && r < ROWS;

function newKernel(s: State, colors: readonly KernelColor[]): Kernel {
  const color = colors[Math.floor(rand(s) * colors.length)];
  return { id: s.nextId++, color, heat: 0, scheduled: false };
}

/** The connected same-colour group (orthogonal) containing (c, r). */
export function groupAt(grid: Kernel[][], c: number, r: number): Cell[] {
  if (!inside(c, r) || !grid[r]?.[c]) return [];
  const color = grid[r][c].color;
  const seen = new Set<number>([r * COLS + c]);
  const stack: [number, number][] = [[c, r]];
  const out: Cell[] = [];
  while (stack.length) {
    const [x, y] = stack.pop()!;
    const k = grid[y][x];
    out.push({ c: x, r: y, id: k.id, color: k.color });
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inside(nx, ny) || seen.has(ny * COLS + nx)) continue;
      const nk = grid[ny][nx];
      if (nk && nk.color === color) { seen.add(ny * COLS + nx); stack.push([nx, ny]); }
    }
  }
  out.sort((a, b) => a.r - b.r || a.c - b.c);
  return out;
}

/** True when some group of 2+ exists. */
export function hasMove(grid: Kernel[][]): boolean {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const k = grid[r][c];
    if (!k) continue;
    if (c + 1 < COLS && grid[r][c + 1]?.color === k.color) return true;
    if (r + 1 < ROWS && grid[r + 1][c]?.color === k.color) return true;
  }
  return false;
}

/** Where kernel `id` is now, or null. */
export function cellOf(s: State, id: number): Cell | null {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const k = s.grid[r][c];
    if (k && k.id === id) return { c, r, id, color: k.color };
  }
  return null;
}

/** If no group of 2+ exists, recolour one random kernel to match a neighbour. */
export function ensureMove(s: State, ev: Ev[]): void {
  if (hasMove(s.grid)) return;
  const c = Math.floor(rand(s) * COLS), r = Math.floor(rand(s) * ROWS);
  const nbs = DIRS.map(([dx, dy]) => [c + dx, r + dy] as const).filter(([x, y]) => inside(x, y));
  const [nx, ny] = nbs[Math.floor(rand(s) * nbs.length)];
  const k = s.grid[r][c];
  k.color = s.grid[ny][nx].color;
  ev.push({ type: 'recolour', id: k.id, c, r, color: k.color });
}

/** Gravity and refill after cells were emptied (set to null); then no dead board. */
function settle(s: State, ev: Ev[]): void {
  const moves: { id: number; c: number; fromR: number; toR: number }[] = [];
  const spawns: { id: number; c: number; r: number; fromR: number; color: KernelColor }[] = [];
  const colors = activeColors(s.now / 1000);
  const g = s.grid as (Kernel | null)[][];
  for (let c = 0; c < COLS; c++) {
    let write = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const k = g[r][c];
      if (!k) continue;
      if (r !== write) { g[write][c] = k; g[r][c] = null; moves.push({ id: k.id, c, fromR: r, toR: write }); }
      write--;
    }
    const missing = write + 1;
    for (let r = write; r >= 0; r--) {
      const k = newKernel(s, colors);
      g[r][c] = k;
      spawns.push({ id: k.id, c, r, fromR: r - missing, color: k.color });
    }
  }
  if (moves.length || spawns.length) ev.push({ type: 'fall', moves, spawns });
  ensureMove(s, ev);
}

function removeCells(s: State, cells: Cell[]): void {
  const g = s.grid as (Kernel | null)[][];
  for (const cell of cells) g[cell.r][cell.c] = null;
}

// ---------- round ----------

/** A fresh round: full 7 x 7 pan in the start colours, heat 0, 60 s. */
export function newState(seed: number): State {
  const s: State = {
    now: 0, grid: [], nextId: 1, rngState: seed >>> 0, score: 0, bucket: 0, fills: 0, popped: 0, tapped: 0,
    bonusS: 0, timeLeft: ROUND_S, over: false, wave: 1, pending: [], chains: [], nextChain: 1,
    flights: [], nextFlight: 1, slowUntil: -1, bestChain: 0,
  };
  for (let r = 0; r < ROWS; r++) {
    const row: Kernel[] = [];
    for (let c = 0; c < COLS; c++) row.push(newKernel(s, START_COLORS));
    s.grid.push(row);
  }
  ensureMove(s, []);
  return s;
}

function spawnFlight(s: State, kind: CollectKind, at: number, c: number, r: number, ev: Ev[]): void {
  const f: Flight = { id: s.nextFlight++, kind, at, landAt: at + FLIGHT_MS, c, r };
  s.flights.push(f);
  ev.push({ type: 'spawn', flight: f });
}

function addPieces(s: State, n: number, ev: Ev[]): void {
  s.popped += n;
  s.bucket += n;
  while (s.bucket >= BUCKET_CAP) {
    s.bucket -= BUCKET_CAP;
    s.fills++;
    s.score += BUCKET_POINTS;
    const add = Math.max(0, Math.min(BUCKET_TIME_S, ROUND_MAX_S - ROUND_S - s.bonusS));
    s.bonusS += add;
    ev.push({ type: 'bucketFull', points: BUCKET_POINTS, timeAdded: add });
  }
  s.timeLeft = Math.max(0, ROUND_S + s.bonusS - s.now / 1000);
}

const centre = (cells: Cell[]): [number, number] => [
  cells.reduce((a, x) => a + x.c, 0) / cells.length,
  cells.reduce((a, x) => a + x.r, 0) / cells.length,
];

/** The player taps cell (c, r): a group of 2+ pops; a lone kernel only shakes. */
export function tap(s: State, c: number, r: number): Ev[] {
  const ev: Ev[] = [];
  if (s.over || !inside(c, r)) return ev;
  const cells = groupAt(s.grid, c, r);
  if (cells.length < 2) {
    ev.push({ type: 'lone', c, r, id: s.grid[r][c].id });
    return ev;
  }
  const n = cells.length;
  const points = tapPoints(n);
  removeCells(s, cells);
  s.score += points;
  s.tapped += n;
  ev.push({ type: 'tapPop', cells, n, points, color: cells[0].color });
  addPieces(s, n, ev);
  const [pc, pr] = centre(cells);
  for (let i = 0; i < coinsFor(n); i++) spawnFlight(s, 'coin', s.now, pc, pr, ev);
  if (n >= CAN_TAP_N) spawnFlight(s, 'drink_can', s.now, pc, pr, ev);
  settle(s, ev);
  return ev;
}

function fire(s: State, p: Pending, ev: Ev[]): void {
  const at = cellOf(s, p.id);
  const chain = s.chains.find(ch => ch.id === p.chain)!;
  if (!at) return; // tapped off or already popped with its group
  const cells = groupAt(s.grid, at.c, at.r);
  const ids = new Set(cells.map(x => x.id));
  const n = cells.length;
  const points = autoPoints(n);
  const bonus = chainBonus(p.step);
  s.score += points + bonus;
  chain.maxStep = Math.max(chain.maxStep, p.step);
  s.bestChain = Math.max(s.bestChain, p.step);
  const [pc, pr] = centre(cells);
  chain.lastC = pc; chain.lastR = pr; chain.lastAt = p.at;
  ev.push({ type: 'autoPop', cells, n, points, chainBonus: bonus, chain: p.chain, step: p.step, color: cells[0].color });
  // blast: each orthogonal neighbour outside the group, once
  const blasted: Kernel[] = [];
  const seen = new Set<number>();
  for (const cell of cells) for (const [dx, dy] of DIRS) {
    const x = cell.c + dx, y = cell.r + dy;
    if (!inside(x, y)) continue;
    const k = s.grid[y][x];
    if (!k || ids.has(k.id) || seen.has(k.id)) continue;
    seen.add(k.id);
    blasted.push(k);
  }
  removeCells(s, cells);
  for (const k of blasted) {
    k.heat = Math.min(1, k.heat + BLAST_HEAT);
    if (k.heat >= 1 && !k.scheduled) {
      k.scheduled = true;
      const np: Pending = { at: p.at + CHAIN_DELAY_MS, id: k.id, chain: p.chain, step: p.step + 1 };
      s.pending.push(np);
    }
  }
  if (blasted.length) ev.push({ type: 'blast', ids: blasted.map(k => k.id) });
  addPieces(s, n, ev);
  if (p.step >= CAN_STEP && !chain.can) {
    chain.can = true;
    spawnFlight(s, 'drink_can', p.at, pc, pr, ev);
  }
  settle(s, ev);
  // wobble events for the blasted kernels that will pop (after settle, so c/r are current)
  for (const q of s.pending) {
    if (q.chain !== p.chain || q.step !== p.step + 1 || q.at !== p.at + CHAIN_DELAY_MS) continue;
    const where = cellOf(s, q.id);
    if (where && blasted.some(k => k.id === q.id)) {
      ev.push({ type: 'wobble', id: q.id, c: where.c, r: where.r, chain: q.chain, step: q.step, popAt: q.at });
    }
  }
}

function endRound(s: State, ev: Ev[]): void {
  // in-flight collectibles still count: they land as the curtain falls
  for (const f of s.flights) {
    const pts = COLLECT_POINTS[f.kind];
    s.score += pts;
    ev.push({ type: 'collect', id: f.id, kind: f.kind, points: pts });
  }
  s.flights = [];
  s.pending = [];
  s.chains = [];
  s.timeLeft = 0;
  s.over = true;
  ev.push({ type: 'over', score: s.score });
}

function substep(s: State, d: number, ev: Ev[]): void {
  const t0 = s.now;
  s.now += d;
  const now = s.now;
  const gold = GOLD_JOINS_S * 1000;
  if (t0 < gold && now >= gold) ev.push({ type: 'gold' });
  WAVES_S.forEach((w, i) => {
    const ms = w * 1000;
    if (t0 < ms && now >= ms) {
      s.wave = i + 2;
      ev.push({ type: 'wave', wave: s.wave });
      spawnFlight(s, 'ticket', ms, (COLS - 1) / 2, -1, ev);
    }
  });
  // heat
  const slow = t0 < s.slowUntil ? CAN_SLOW_FACTOR : 1;
  const rise = (d / 1000) / heatPeriod(t0 / 1000) * slow;
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const k = s.grid[r][c];
    if (k.scheduled) continue;
    k.heat = Math.min(1, k.heat + rise);
    if (k.heat >= 1) {
      k.scheduled = true;
      const chain: Chain = { id: s.nextChain++, maxStep: 0, can: false, lastC: c, lastR: r, lastAt: now };
      s.chains.push(chain);
      const p: Pending = { at: now + WOBBLE_MS, id: k.id, chain: chain.id, step: 1 };
      s.pending.push(p);
      ev.push({ type: 'wobble', id: k.id, c, r, chain: chain.id, step: 1, popAt: p.at });
    }
  }
  // auto-pops due, in time order
  for (;;) {
    let best = -1;
    for (let i = 0; i < s.pending.length; i++) {
      if (s.pending[i].at > now) continue;
      if (best < 0 || s.pending[i].at < s.pending[best].at) best = i;
    }
    if (best < 0) break;
    const [p] = s.pending.splice(best, 1);
    fire(s, p, ev);
  }
  // drop pendings whose kernel is gone (tapped or popped with a group)
  s.pending = s.pending.filter(p => cellOf(s, p.id) !== null);
  // chains with nothing left waiting are over
  for (const ch of [...s.chains]) {
    if (s.pending.some(p => p.chain === ch.id)) continue;
    s.chains.splice(s.chains.indexOf(ch), 1);
    if (ch.maxStep >= 1) ev.push({ type: 'chainEnd', chain: ch.id, step: ch.maxStep });
    if (ch.maxStep >= STAR_STEP) spawnFlight(s, 'star', Math.max(ch.lastAt, t0), ch.lastC, ch.lastR, ev);
  }
  // collectibles land
  for (const f of [...s.flights]) {
    if (f.landAt > now) continue;
    s.flights.splice(s.flights.indexOf(f), 1);
    const pts = COLLECT_POINTS[f.kind];
    s.score += pts;
    if (f.kind === 'drink_can') s.slowUntil = f.landAt + CAN_SLOW_MS;
    ev.push({ type: 'collect', id: f.id, kind: f.kind, points: pts });
  }
  s.timeLeft = Math.max(0, ROUND_S + s.bonusS - now / 1000);
  if (s.timeLeft <= 0) endRound(s, ev);
}

/** Advance the round by dtMs of scene clock (in sub-steps of at most SUBSTEP_MS). */
export function step(s: State, dtMs: number): Ev[] {
  const ev: Ev[] = [];
  let left = Math.max(0, dtMs);
  while (left > 0 && !s.over) {
    const d = Math.min(SUBSTEP_MS, left);
    substep(s, d, ev);
    left -= d;
  }
  return ev;
}

/** True while heat rises at half speed (drink can). */
export const isSlow = (s: State): boolean => s.now < s.slowUntil;

/**
 * First-play hint: a 2 x 2 red group of exactly 4 in the middle of the pan and one hot kernel (heat 0.6)
 * for the flame. Returns the group cells and the hot kernel.
 */
export function setupHint(s: State): { cells: Cell[]; hot: Cell } {
  const spots: [number, number][] = [[2, 3], [3, 3], [2, 4], [3, 4]];
  for (const [c, r] of spots) s.grid[r][c].color = 'red';
  const inGroup = (c: number, r: number) => spots.some(([x, y]) => x === c && y === r);
  for (const [c, r] of spots) for (const [dx, dy] of DIRS) {
    const x = c + dx, y = r + dy;
    if (inside(x, y) && !inGroup(x, y) && s.grid[y][x].color === 'red') s.grid[y][x].color = (x + y) % 2 ? 'blue' : 'green';
  }
  const hk = s.grid[1][5];
  hk.heat = Math.max(hk.heat, 0.6);
  return { cells: groupAt(s.grid, 2, 3), hot: { c: 5, r: 1, id: hk.id, color: hk.color } };
}
