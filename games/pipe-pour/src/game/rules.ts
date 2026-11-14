// Pipe Pour's rules: plain TypeScript, no Phaser, no imports, so Vitest runs it in Node and the
// level generator (tools/make-levels.ts) runs it with plain `node`.
//
// The board is an n×n grid. A cell is empty (null) or holds a piece. Pipes are a 4-bit mask of
// openings: N=1, E=2, S=4, W=8. Sliding tiles move into an orthogonally adjacent empty cell; the
// tap, the cup, fixed pipes and stones never move. The level is solved when the water can flow
// from the tap's opening, through matching openings, into the cup.

export const N = 1, E = 2, S = 4, W = 8;
export const DIRS = [N, E, S, W] as const;
const DR: Record<number, number> = { [N]: -1, [E]: 0, [S]: 1, [W]: 0 };
const DC: Record<number, number> = { [N]: 0, [E]: 1, [S]: 0, [W]: -1 };
export const opposite = (d: number): number => (d === N ? S : d === S ? N : d === E ? W : E);

export type Piece =
  | { kind: 'tile'; pipe: number }   // slides; pipe 0 = plain tile
  | { kind: 'fixed'; pipe: number }  // never moves
  | { kind: 'stone' }                // never moves, no pipe
  | { kind: 'tap'; out: number }     // water leaves through `out`
  | { kind: 'cup'; in: number };     // water must arrive through `in`

export interface Board { n: number; cells: (Piece | null)[] }
export interface Move { from: number; to: number }

export const rc = (b: Board, i: number): [number, number] => [Math.floor(i / b.n), i % b.n];
export const idx = (b: Board, r: number, c: number): number => r * b.n + c;
export const inside = (b: Board, r: number, c: number): boolean => r >= 0 && c >= 0 && r < b.n && c < b.n;

export function neighbour(b: Board, i: number, d: number): number | null {
  const [r, c] = rc(b, i);
  const nr = r + DR[d], nc = c + DC[d];
  return inside(b, nr, nc) ? idx(b, nr, nc) : null;
}

export function clone(b: Board): Board {
  return { n: b.n, cells: b.cells.map(p => (p ? { ...p } : null)) };
}

/** Openings a piece offers to water. */
export function openings(p: Piece | null): number {
  if (!p) return 0;
  if (p.kind === 'tile' || p.kind === 'fixed') return p.pipe;
  if (p.kind === 'tap') return p.out;
  if (p.kind === 'cup') return p.in;
  return 0;
}

/** Every legal slide: a sliding tile next to an empty cell. */
export function moves(b: Board): Move[] {
  const out: Move[] = [];
  b.cells.forEach((p, to) => {
    if (p) return;
    for (const d of DIRS) {
      const from = neighbour(b, to, d);
      if (from !== null && b.cells[from]?.kind === 'tile') out.push({ from, to });
    }
  });
  return out;
}

export function canSlide(b: Board, from: number): number | null {
  if (b.cells[from]?.kind !== 'tile') return null;
  for (const d of DIRS) {
    const to = neighbour(b, from, d);
    if (to !== null && b.cells[to] === null) return to;
  }
  return null;
}

export function slide(b: Board, m: Move): Board {
  const next = clone(b);
  next.cells[m.to] = next.cells[m.from];
  next.cells[m.from] = null;
  return next;
}

/** The cells the water passes through, from the tap, and whether it reaches the cup. */
export function flow(b: Board): { path: number[]; solved: boolean } {
  const tap = b.cells.findIndex(p => p?.kind === 'tap');
  if (tap < 0) return { path: [], solved: false };
  const path = [tap];
  let at = tap, dir = (b.cells[tap] as { out: number }).out;
  for (let guard = 0; guard < b.n * b.n + 1; guard++) {
    const next = neighbour(b, at, dir);
    if (next === null) return { path, solved: false };
    const p = b.cells[next];
    const into = opposite(dir);
    if (!(openings(p) & into)) return { path, solved: false };
    path.push(next);
    if (p!.kind === 'cup') return { path, solved: true };
    const exits = openings(p) & ~into;
    if (!exits || (exits & (exits - 1))) return { path, solved: false }; // a dead end, or a junction
    at = next; dir = exits;
  }
  return { path, solved: false };
}

export const solved = (b: Board): boolean => flow(b).solved;

/** A compact key for the board's arrangement. */
export function key(b: Board): string {
  return b.cells.map(p => (p === null ? '.' : p.kind === 'tile' ? p.pipe.toString(16) : '#')).join('');
}

/**
 * Fewest slides to solve, by breadth-first search. Returns the moves, or null when no solution is
 * found within `limit` explored positions.
 */
export function solve(b: Board, limit = 400_000): Move[] | null {
  if (solved(b)) return [];
  const seen = new Map<string, { prev: string | null; move: Move | null }>();
  const start = key(b);
  seen.set(start, { prev: null, move: null });
  let frontier: Board[] = [b];
  while (frontier.length && seen.size < limit) {
    const next: Board[] = [];
    for (const cur of frontier) {
      const ck = key(cur);
      for (const m of moves(cur)) {
        const nb = slide(cur, m), nk = key(nb);
        if (seen.has(nk)) continue;
        seen.set(nk, { prev: ck, move: m });
        if (solved(nb)) {
          const path: Move[] = [];
          for (let k: string | null = nk; k !== null && seen.get(k)!.move; k = seen.get(k)!.prev) path.unshift(seen.get(k)!.move!);
          return path;
        }
        next.push(nb);
      }
    }
    frontier = next;
  }
  return null;
}

/** 3 stars at the solver's best, 2 within half as many again plus one, else 1. */
export function stars(movesUsed: number, best: number): 1 | 2 | 3 {
  if (movesUsed <= best) return 3;
  if (movesUsed <= Math.ceil(best * 1.5) + 1) return 2;
  return 1;
}

// ---- Levels -----------------------------------------------------------------------------------

/** A level as stored in data/levels.json: rows of characters (see `parse`). */
export interface LevelData { n: number; rows: string[]; best: number }

/**
 * Cell codes: '.' empty, '0'..'f' a sliding tile with that pipe mask (hex), 'F0'..'Ff' is not used:
 * fixed pipes are upper-case 'A'..'P' (mask = code - 'A'), '#' stone, 'T'+dir tap, 'C'+dir cup.
 * Rows are space-separated tokens, one per cell.
 */
export function parse(level: LevelData): Board {
  const cells: (Piece | null)[] = [];
  for (const row of level.rows) {
    for (const t of row.trim().split(/\s+/)) {
      if (t === '.') cells.push(null);
      else if (t === '#') cells.push({ kind: 'stone' });
      else if (t[0] === 'T') cells.push({ kind: 'tap', out: Number(t.slice(1)) });
      else if (t[0] === 'C') cells.push({ kind: 'cup', in: Number(t.slice(1)) });
      else if (/^[A-P]$/.test(t)) cells.push({ kind: 'fixed', pipe: t.charCodeAt(0) - 65 });
      else cells.push({ kind: 'tile', pipe: parseInt(t, 16) });
    }
  }
  if (cells.length !== level.n * level.n) throw new Error(`level has ${cells.length} cells, expected ${level.n * level.n}`);
  return { n: level.n, cells };
}

export function serialise(b: Board): string[] {
  const rows: string[] = [];
  for (let r = 0; r < b.n; r++) {
    const t: string[] = [];
    for (let c = 0; c < b.n; c++) {
      const p = b.cells[idx(b, r, c)];
      t.push(p === null ? '.' : p.kind === 'tile' ? p.pipe.toString(16) : p.kind === 'fixed' ? String.fromCharCode(65 + p.pipe)
        : p.kind === 'stone' ? '#' : p.kind === 'tap' ? `T${p.out}` : `C${p.in}`);
    }
    rows.push(t.join(' '));
  }
  return rows;
}

/** Seeded random in [0, 1) (mulberry32): gameplay and generation never use Math.random. */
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

export interface GenOptions {
  n: number; seed: number; scramble: number; minBest: number; maxBest: number;
  fixed?: number; stones?: number; empties?: number;
}

/**
 * Makes a solvable level: lays a random pipe path from a tap on the top row to a cup on the bottom
 * row, fills the rest with plain and decoy tiles, then scrambles it with random legal slides and
 * keeps it if its fewest-moves solution falls between minBest and maxBest.
 */
export function generate(o: GenOptions): LevelData | null {
  const rng = makeRng(o.seed);
  const pick = <T>(xs: T[]): T => xs[Math.floor(rng() * xs.length)];
  const n = o.n;
  for (let attempt = 0; attempt < 200; attempt++) {
    const b: Board = { n, cells: new Array(n * n).fill(null) };
    const tc = 1 + Math.floor(rng() * (n - 2)), cc = 1 + Math.floor(rng() * (n - 2));
    const tap = idx(b, 0, tc), cup = idx(b, n - 1, cc);
    b.cells[tap] = { kind: 'tap', out: S };
    b.cells[cup] = { kind: 'cup', in: N };
    // random self-avoiding path through the inner rows, from below the tap to above the cup
    const startI = idx(b, 1, tc), endI = idx(b, n - 2, cc);
    const path = randomPath(b, startI, endI, rng);
    if (!path) continue;
    const full = [tap, ...path, cup];
    for (let k = 1; k < full.length - 1; k++) {
      const din = dirBetween(b, full[k], full[k - 1]), dout = dirBetween(b, full[k], full[k + 1]);
      b.cells[full[k]] = { kind: 'tile', pipe: din | dout };
    }
    const onPath = new Set(full);
    const free = b.cells.map((p, i) => (p === null ? i : -1)).filter(i => i >= 0);
    const decoys = [N | S, E | W, N | E, E | S, S | W, W | N, 0, 0];
    for (const i of free) b.cells[i] = { kind: 'tile', pipe: pick(decoys) };
    // fixed path pieces and stones (harder levels)
    const pathTiles = path.slice();
    for (let k = 0; k < (o.fixed ?? 0) && pathTiles.length > 2; k++) {
      const i = pathTiles.splice(1 + Math.floor(rng() * (pathTiles.length - 2)), 1)[0];
      b.cells[i] = { kind: 'fixed', pipe: (b.cells[i] as { pipe: number }).pipe };
    }
    const offPath = free.filter(i => !onPath.has(i));
    for (let k = 0; k < (o.stones ?? 0) && offPath.length > (o.empties ?? 1) + 1; k++) {
      const i = offPath.splice(Math.floor(rng() * offPath.length), 1)[0];
      b.cells[i] = { kind: 'stone' };
    }
    for (let k = 0; k < (o.empties ?? 1) && offPath.length; k++) {
      const i = offPath.splice(Math.floor(rng() * offPath.length), 1)[0];
      b.cells[i] = null;
    }
    if (!solved(b)) continue;
    // scramble with random slides, never undoing the last one
    let s = b, last: Move | null = null;
    for (let k = 0; k < o.scramble; k++) {
      const ms = moves(s).filter(m => !last || !(m.from === last.to && m.to === last.from));
      if (!ms.length) break;
      last = pick(ms); s = slide(s, last);
    }
    if (solved(s)) continue;
    const best = solve(s);
    if (!best || best.length < o.minBest || best.length > o.maxBest) continue;
    return { n, rows: serialise(s), best: best.length };
  }
  return null;
}

function dirBetween(b: Board, from: number, to: number): number {
  for (const d of DIRS) if (neighbour(b, from, d) === to) return d;
  throw new Error('not adjacent');
}

function randomPath(b: Board, start: number, end: number, rng: () => number): number[] | null {
  const n = b.n, seen = new Set<number>([start]), path = [start];
  const ok = (i: number) => { const [r] = rc(b, i); return r >= 1 && r <= n - 2 && b.cells[i] === null && !seen.has(i); };
  let budget = 4000;
  const go = (at: number): boolean => {
    if (at === end) return path.length >= Math.min(n, 3);
    if (--budget < 0) return false;
    const ds = [...DIRS].sort(() => rng() - 0.5);
    for (const d of ds) {
      const nx = neighbour(b, at, d);
      if (nx === null || !ok(nx)) continue;
      seen.add(nx); path.push(nx);
      if (go(nx)) return true;
      seen.delete(nx); path.pop();
    }
    return false;
  };
  return go(start) ? path : null;
}
