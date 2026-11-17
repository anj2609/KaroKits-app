import { describe, expect, it } from 'vitest';
import {
  arrive, convoyReward, exitCells, generateCars, groupClear, groupOf, hintCar, isUnlocked, levelOne,
  levelParams, makeLevel, makeRng, newGame, slotsUsed, solve, starsFor, tap, tick, timeBonus, timeLeft,
  type Car, type Game, type LevelDef,
} from '../../src/game/rules';
import { SOLVER_TAP_MS } from '../../src/game/config';

function def(cars: Car[], over: Partial<LevelDef> = {}): LevelDef {
  return { level: 2, cols: 5, rows: 6, colors: 3, drainMs: 2000, seconds: 60, seed: 0, cars, ...over };
}
const car = (id: number, col: number, row: number, dir: Car['dir'], color: number): Car => ({ id, col, row, dir, color });

/** Taps `id` and lets the convoy reach the road at once. */
function go(g: Game, id: number) {
  const r = tap(g, id);
  if (r.kind === 'go') arrive(g, r.convoy.id);
  return r;
}

describe('rng', () => {
  it('repeats for the same seed and stays in [0, 1)', () => {
    const a = makeRng(42), b = makeRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
  });
  it('timeLeft counts down and stops at zero', () => {
    expect(timeLeft(0, 5000, 15)).toBe(10);
    expect(timeLeft(0, 20000, 15)).toBe(0);
  });
});

describe('tap, bump and convoy grouping', () => {
  it('a car with a clear path leaves; a blocked car only bumps with no penalty', () => {
    const g = newGame(def([car(1, 0, 0, 'right', 0), car(2, 2, 0, 'down', 1)]));
    const b = tap(g, 1);
    expect(b.kind).toBe('bump');
    expect(g.score).toBe(0);
    expect(g.cars.length).toBe(2);
    expect(g.status).toBe('playing');
    const r = tap(g, 2);
    expect(r.kind).toBe('go');
    expect(g.cars.length).toBe(1);
    expect(tap(g, 2).kind).toBe('none'); // already moving
  });
  it('exit cells count to the edge', () => {
    const d = def([]);
    expect(exitCells(d, car(1, 2, 3, 'up', 0))).toBe(4);
    expect(exitCells(d, car(1, 2, 3, 'down', 0))).toBe(3);
    expect(exitCells(d, car(1, 2, 3, 'left', 0))).toBe(3);
    expect(exitCells(d, car(1, 2, 3, 'right', 0))).toBe(3);
  });
  it('a group is same colour AND same facing, joined by sides (not corners)', () => {
    const cars = [car(1, 1, 3, 'up', 0), car(2, 1, 4, 'up', 0), car(3, 2, 4, 'up', 1), car(4, 2, 3, 'down', 0), car(5, 2, 5, 'up', 0)];
    expect(groupOf(cars, 1).map(c => c.id).sort()).toEqual([1, 2]);
    expect(groupOf(cars, 5).map(c => c.id)).toEqual([5]);
  });
  it('cars of a group do not block each other, but one blocked member bumps the whole group', () => {
    const lot = [car(1, 1, 3, 'up', 0), car(2, 1, 4, 'up', 0), car(3, 1, 5, 'up', 0)];
    expect(groupClear(def(lot), lot, groupOf(lot, 3))).toBe(true);
    const lot2 = [...lot, car(4, 1, 1, 'left', 1)];
    const g = newGame(def(lot2));
    expect(tap(g, 2).kind).toBe('bump');
    expect(go(g, 4).kind).toBe('go');
    const r = tap(g, 3);
    expect(r.kind).toBe('go');
    if (r.kind === 'go') expect(r.convoy.size).toBe(3);
  });
  it('a side chain facing up with one member under an obstacle bumps', () => {
    const lot = [car(1, 0, 2, 'up', 0), car(2, 1, 2, 'up', 0), car(3, 1, 0, 'right', 1)];
    const g = newGame(def(lot));
    const r = tap(g, 1);
    expect(r.kind).toBe('bump');
    if (r.kind === 'bump') expect(r.ids.sort()).toEqual([1, 2]);
  });
});

describe('scoring and stars', () => {
  it('10 x n per car, +20 popcorn at 2+, +50 coin at 3+', () => {
    expect(convoyReward(1).total).toBe(10);
    expect(convoyReward(2).total).toBe(2 * 20 + 20);
    expect(convoyReward(3)).toMatchObject({ perCar: 30, carPoints: 90, popcorn: 20, coin: 50, total: 160 });
    expect(convoyReward(5).carPoints).toBe(250);
    expect(convoyReward(5).total).toBe(320);
  });
  it('a convoy of 3 adds 160 to the score', () => {
    const g = newGame(levelOne());
    go(g, 4);
    const r = go(g, 1);
    expect(r.kind === 'go' && r.points).toBe(160);
    expect(g.score).toBe(10 + 160);
    expect(g.biggest).toBe(3);
    expect(g.convoys).toBe(1);
  });
  it('win bonus is 5 per second left; stars 1 / 2 (>= 15 s) / 3 (>= 30 s)', () => {
    expect(timeBonus(30)).toBe(150);
    expect(timeBonus(12.9)).toBe(60);
    expect(starsFor(false, 50)).toBe(0);
    expect(starsFor(true, 5)).toBe(1);
    expect(starsFor(true, 15)).toBe(2);
    expect(starsFor(true, 29.9)).toBe(2);
    expect(starsFor(true, 30)).toBe(3);
  });
  it('clearing the lot wins with bonus and stars', () => {
    const g = newGame(def([car(1, 0, 0, 'up', 0)]));
    tick(g, 20000);
    const r = go(g, 1);
    expect(g.status).toBe('won');
    expect(r.kind).toBe('go');
    expect(g.bonus).toBe(40 * 5);
    expect(g.stars).toBe(3);
    expect(g.score).toBe(10 + 200);
  });
  it('a win waits for convoys still driving', () => {
    const g = newGame(def([car(1, 0, 0, 'up', 0), car(2, 3, 3, 'up', 1)]));
    const a = tap(g, 1), b = tap(g, 2);
    if (a.kind !== 'go' || b.kind !== 'go') throw new Error('expected go');
    expect(arrive(g, a.convoy.id).kind).toBe('queued');
    expect(g.status).toBe('playing');
    expect(arrive(g, b.convoy.id).kind).toBe('win');
  });
});

describe('exit road and lose conditions', () => {
  const lone = (n: number) => Array.from({ length: n }, (_, i) => car(i + 1, i % 5, Math.floor(i / 5) * 2, 'up', i % 3));
  it('a convoy takes one slot; the head drains every 2000 ms', () => {
    const g = newGame(def([...lone(3), car(10, 4, 5, 'up', 0), car(11, 4, 4, 'up', 0), car(12, 4, 3, 'up', 0)]));
    go(g, 12);
    expect(slotsUsed(g)).toBe(1);
    expect(g.queue[0].size).toBe(3);
    tick(g, 1999);
    expect(slotsUsed(g)).toBe(1);
    const t = tick(g, 1);
    expect(t.drained.length).toBe(1);
    expect(slotsUsed(g)).toBe(0);
  });
  it('the 7th arrival on a full road is a jam and loses', () => {
    const g = newGame(def(Array.from({ length: 7 }, (_, i) => car(i + 1, i, 0, 'up', i % 2)), { cols: 8 }));
    for (let i = 1; i <= 6; i++) { const r = go(g, i); expect(r.kind).toBe('go'); }
    expect(slotsUsed(g)).toBe(6);
    expect(g.status).toBe('playing');
    const r = tap(g, 7);
    expect(r.kind).toBe('go');
    if (r.kind === 'go') expect(arrive(g, r.convoy.id).kind).toBe('jam');
    expect(g.status).toBe('lost');
    expect(g.reason).toBe('jam');
  });
  it('the timer ending loses with time-up', () => {
    const g = newGame(def([car(1, 0, 0, 'up', 0), car(2, 4, 4, 'up', 1)]));
    go(g, 1);
    const t = tick(g, 60000);
    expect(t.timeUp).toBe(true);
    expect(g.status).toBe('lost');
    expect(g.reason).toBe('time');
    expect(tap(g, 2).kind).toBe('none');
  });
});

describe('if the player does nothing', () => {
  it('nothing leaves, nothing scores, the road stays empty, and the 60 s timer ends the round lost', () => {
    for (const lv of [1, 5, 15]) {
      const g = newGame(makeLevel(lv));
      const n = g.cars.length;
      let drained = 0;
      for (let t = 0; t < 70000; t += 100) drained += tick(g, 100).drained.length;
      expect(g.score).toBe(0);
      expect(g.cars.length).toBe(n);
      expect(g.queue.length).toBe(0);
      expect(drained).toBe(0);
      expect(g.status).toBe('lost');
      expect(g.reason).toBe('time');
      expect(g.stars).toBe(0);
    }
  });
});

describe('difficulty curve', () => {
  it('follows the brief', () => {
    const ps = Array.from({ length: 15 }, (_, i) => levelParams(i + 1));
    expect(ps[0]).toMatchObject({ cols: 5, rows: 6, colors: 3, drainMs: 2000, seconds: 60 });
    expect(ps.slice(0, 4).every(p => p.cols === 5 && p.colors === 3)).toBe(true);
    expect(ps.slice(4).every(p => p.cols === 6)).toBe(true);
    expect(ps.slice(4, 9).every(p => p.colors === 4)).toBe(true);
    expect(ps.slice(9).every(p => p.colors === 5)).toBe(true);
    expect(ps.map(p => p.rows)).toEqual([6, 6, 6, 7, 7, 7, 8, 8, 8, 9, 9, 9, 9, 9, 9]);
    expect(ps.slice(0, 6).every(p => p.drainMs === 2000)).toBe(true);
    expect(ps.slice(6, 11).every(p => p.drainMs === 2500)).toBe(true);
    expect(ps.slice(11).every(p => p.drainMs === 3000)).toBe(true);
    expect(ps[2].cars).toBe(14);
    expect(ps[13].cars).toBeLessThanOrEqual(36);
    for (const p of ps) expect(p.cars).toBeLessThanOrEqual(Math.floor(p.cols * p.rows * 0.65));
    for (let i = 1; i < 15; i++) expect(ps[i].cars).toBeGreaterThanOrEqual(ps[i - 1].cars);
  });
});

describe('levels', () => {
  it('level 1 is hand-set: 8 cars and a convoy of 3 is possible', () => {
    const d = makeLevel(1);
    expect(d.cars.length).toBe(8);
    const g = newGame(d);
    expect(groupOf(g.cars, 1).length).toBe(3);
    expect(tap(g, 1).kind).toBe('bump');
    expect(hintCar(g)).not.toBeNull();
    go(g, 4);
    expect(hintCar(g)).toBe(1);
    const r = tap(g, 1);
    expect(r.kind === 'go' && r.convoy.size).toBe(3);
  });
  it('generation is deterministic for a seed and respects the grid and fill', () => {
    const p = levelParams(9);
    const a = generateCars(p, 123), b = generateCars(p, 123);
    expect(a).toEqual(b);
    expect(a!.length).toBe(p.cars);
    expect(new Set(a!.map(c => c.col + ',' + c.row)).size).toBe(p.cars);
    expect(a!.every(c => c.col < p.cols && c.row < p.rows && c.color < p.colors)).toBe(true);
    expect(makeLevel(8, 7)).toEqual(makeLevel(8, 7));
  });
  it('generated lots can always be emptied one car after another (removal order 1..n) when no groups interfere', () => {
    const p = levelParams(6);
    const cars = generateCars(p, 5)!;
    for (let k = 1; k <= cars.length; k++) {
      const rest = cars.filter(c => c.id >= k);
      const c = rest.find(x => x.id === k)!;
      expect(groupClear(p, rest, [c])).toBe(true);
    }
  });
  it('all 15 levels have a win within 6 queue slots, and the plan replays through the real rules', () => {
    for (let lv = 1; lv <= 15; lv++) {
      const d = makeLevel(lv);
      const plan = solve(d);
      expect(plan, `level ${lv}`).not.toBeNull();
      const g = newGame(d);
      for (const id of plan!) {
        tick(g, SOLVER_TAP_MS);
        expect(g.status).toBe('playing');
        const r = tap(g, id);
        expect(r.kind, `level ${lv} tap ${id}`).toBe('go');
        if (r.kind === 'go') arrive(g, r.convoy.id);
      }
      expect(g.status, `level ${lv}`).toBe('won');
      expect(g.cars.length).toBe(0);
      expect(g.stars).toBeGreaterThanOrEqual(1);
    }
  }, 120000);
  it('levels unlock one after another', () => {
    expect(isUnlocked(1, 0)).toBe(true);
    expect(isUnlocked(2, 0)).toBe(false);
    expect(isUnlocked(2, 1)).toBe(true);
    expect(isUnlocked(4, 2)).toBe(false);
  });
});
