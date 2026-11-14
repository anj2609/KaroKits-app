import { describe, expect, it } from 'vitest';
import levels from '../../data/levels.json';
import { E, N, S, W, canSlide, flow, generate, moves, parse, serialise, slide, solve, solved, stars, type LevelData } from '../../src/game/rules';

// tap at top middle, a vertical pipe, one empty cell, cup at the bottom middle (3×3)
const tiny: LevelData = { n: 3, best: 1, rows: ['0 T4 0', '0 . 5', '0 C1 0'] };

describe('board', () => {
  it('parses and serialises round trip', () => {
    expect(serialise(parse(tiny))).toEqual(tiny.rows);
  });
  it('lists slides into empty cells only, and never moves fixed pieces', () => {
    const b = parse(tiny);
    expect(moves(b).map(m => [m.from, m.to]).sort()).toEqual([[3, 4], [5, 4]]);
    expect(canSlide(b, 1)).toBeNull(); // the tap
    expect(canSlide(b, 5)).toBe(4);
  });
  it('water flows from the tap through matching openings into the cup', () => {
    const b = parse(tiny);
    expect(solved(b)).toBe(false);
    expect(flow(b).path).toEqual([1]); // stops: the cell below the tap is empty
    const done = slide(b, { from: 5, to: 4 });
    expect(flow(done)).toEqual({ path: [1, 4, 7], solved: true });
  });
  it('a pipe that does not match the opening blocks the water', () => {
    const b = parse({ n: 3, best: 0, rows: ['0 T4 0', '0 a .', '0 C1 0'] }); // a = E|W: no N opening
    expect(solved(b)).toBe(false);
  });
});

describe('solver and scoring', () => {
  it('finds the fewest slides', () => {
    expect(solve(parse(tiny))).toEqual([{ from: 5, to: 4 }]);
  });
  it('awards 3 stars at best, 2 within half as many again plus one, else 1', () => {
    expect(stars(5, 5)).toBe(3);
    expect(stars(9, 5)).toBe(2);
    expect(stars(10, 5)).toBe(1);
  });
  it('generates a solvable level whose best matches the solver', () => {
    const l = generate({ n: 4, seed: 7, scramble: 12, minBest: 2, maxBest: 10 })!;
    expect(l).not.toBeNull();
    const b = parse(l);
    expect(solved(b)).toBe(false);
    expect(solve(b)!.length).toBe(l.best);
  });
  it('uses all four directions consistently', () => {
    expect([N, E, S, W]).toEqual([1, 2, 4, 8]);
  });
});

describe('the shipped levels', () => {
  const list = (levels as { levels: LevelData[] }).levels;
  it('there are 20, each unsolved at the start and solvable in exactly its stored best', () => {
    expect(list).toHaveLength(20);
    for (const l of list) {
      const b = parse(l);
      expect(solved(b)).toBe(false);
      expect(solve(b)!.length).toBe(l.best);
    }
  }, 60_000);
  it('start gentle: the first three levels take at most 4 slides', () => {
    for (const l of list.slice(0, 3)) expect(l.best).toBeLessThanOrEqual(4);
  });
  it('board size never shrinks as levels go on', () => {
    for (let i = 1; i < list.length; i++) expect(list[i].n).toBeGreaterThanOrEqual(list[i - 1].n);
  });
});
