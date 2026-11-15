import { describe, expect, it } from 'vitest';
import {
  activeColors, autoPoints, chainBonus, coinsFor, ensureMove, groupAt, hasMove, heatPeriod, makeRng, newState,
  setupHint, step, tap, tapPoints, timeLeft, type Ev, type KernelColor, type State,
} from '../../src/game/rules';
import { BUCKET_CAP, COLS, ROWS } from '../../src/game/config';

const L: Record<string, KernelColor> = { R: 'red', G: 'green', B: 'blue', Y: 'gold' };

/** Sets the pan from 7 strings of R/G/B/Y (row 0 on top), all heat 0. */
function paint(s: State, rows: string[]): void {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const k = s.grid[r][c];
    k.color = L[rows[r][c]];
    k.heat = 0;
    k.scheduled = false;
  }
}

// a 3-colour pattern with no two equal neighbours (a dead board)
const DEAD = ['RGBRGBR', 'GBRGBRG', 'BRGBRGB', 'RGBRGBR', 'GBRGBRG', 'BRGBRGB', 'RGBRGBR'];

const of = <T extends Ev['type']>(ev: Ev[], t: T) => ev.filter((e): e is Extract<Ev, { type: T }> => e.type === t);
const full = (s: State) => s.grid.length === ROWS && s.grid.every(row => row.length === COLS && row.every(k => !!k));

describe('formulas', () => {
  it('scores tap pops 5 n^2, auto-pops 2 n, chain steps 20 k', () => {
    expect([tapPoints(2), tapPoints(5), tapPoints(10), tapPoints(1)]).toEqual([20, 125, 500, 0]);
    expect([autoPoints(1), autoPoints(3)]).toEqual([0, 6]);
    expect([chainBonus(1), chainBonus(2), chainBonus(4)]).toEqual([0, 40, 80]);
    expect([coinsFor(4), coinsFor(5), coinsFor(8), coinsFor(9)]).toEqual([0, 1, 1, 2]);
  });
  it('difficulty curve: heat period 9 s falling to 4.5 s at 60 s, gold from 20 s', () => {
    expect(heatPeriod(0)).toBe(9);
    expect(heatPeriod(30)).toBeCloseTo(6.75);
    expect(heatPeriod(60)).toBeCloseTo(4.5);
    expect(heatPeriod(85)).toBe(4.5);
    for (let t = 0; t < 90; t += 5) expect(heatPeriod(t + 5)).toBeLessThanOrEqual(heatPeriod(t));
    expect(activeColors(19.9)).not.toContain('gold');
    expect(activeColors(20)).toContain('gold');
  });
  it('the kit rng and timer helpers still work', () => {
    const a = makeRng(42), b = makeRng(42);
    expect(Array.from({ length: 20 }, a)).toEqual(Array.from({ length: 20 }, b));
    expect(timeLeft(0, 5000, 15)).toBe(10);
  });
});

describe('grid', () => {
  it('a new pan is full, three colours, cold, with a move', () => {
    for (let seed = 1; seed < 50; seed++) {
      const s = newState(seed);
      expect(full(s)).toBe(true);
      expect(hasMove(s.grid)).toBe(true);
      expect(s.grid.flat().every(k => k.color !== 'gold' && k.heat === 0)).toBe(true);
    }
  });
  it('finds connected same-colour groups orthogonally only', () => {
    const s = newState(1);
    paint(s, ['RRGBRGB', 'RGBRGBR', 'GRGBRGB', 'BGBRGBR', 'RBRGBRG', 'GRGBRGB', 'BGBRGBR']);
    expect(groupAt(s.grid, 0, 0).length).toBe(3);
    expect(groupAt(s.grid, 1, 2).length).toBe(1); // diagonal to the red group does not join
  });
  it('a dead board gets one kernel recoloured to match a neighbour', () => {
    const s = newState(3);
    paint(s, DEAD);
    expect(hasMove(s.grid)).toBe(false);
    const ev: Ev[] = [];
    ensureMove(s, ev);
    expect(hasMove(s.grid)).toBe(true);
    expect(of(ev, 'recolour').length).toBe(1);
  });
});

describe('tapping', () => {
  it('a lone kernel only shakes, no penalty', () => {
    const s = newState(2);
    paint(s, DEAD);
    const ev = tap(s, 3, 3);
    expect(of(ev, 'lone').length).toBe(1);
    expect(s.score).toBe(0);
    expect(s.popped).toBe(0);
  });
  it('a group pops, scores, fills the bucket, and the pan refills with heat kept', () => {
    const s = newState(2);
    paint(s, DEAD);
    s.grid[0][1].color = 'red'; // (0,0) R + (1,0) R: group of 2
    s.grid[6][3].heat = 0.5;
    const keptId = s.grid[6][3].id;
    const ev = tap(s, 0, 0);
    const pop = of(ev, 'tapPop')[0];
    expect(pop.n).toBe(2);
    expect(s.score).toBe(20);
    expect(s.bucket).toBe(2);
    expect(s.tapped).toBe(2);
    expect(full(s)).toBe(true);
    expect(hasMove(s.grid)).toBe(true);
    expect(of(ev, 'fall')[0].spawns.length).toBe(2);
    expect(s.grid[6][3].id).toBe(keptId);
    expect(s.grid[6][3].heat).toBe(0.5);
  });
  it('kernels above fall into the gap', () => {
    const s = newState(4);
    paint(s, DEAD);
    s.grid[6][1].color = 'red'; // (0,6) R + (1,6) R
    const above = s.grid[5][0].id;
    const ev = tap(s, 1, 6);
    expect(s.grid[6][0].id).toBe(above);
    expect(of(ev, 'fall')[0].moves.some(m => m.id === above && m.fromR === 5 && m.toR === 6)).toBe(true);
  });
  it('big pops give coins and a drink can; a full bucket pays 200 and 3 s', () => {
    const s = newState(5);
    paint(s, Array(7).fill('RRRRRRR'));
    const ev = tap(s, 3, 3);
    expect(s.popped).toBe(49);
    expect(s.fills).toBe(1);
    expect(s.bucket).toBe(49 - BUCKET_CAP);
    expect(s.score).toBe(5 * 49 * 49 + 200);
    expect(s.timeLeft).toBe(63);
    const kinds = of(ev, 'spawn').map(e => e.flight.kind).sort();
    expect(kinds).toEqual(['coin', 'coin', 'drink_can']);
    expect(of(ev, 'bucketFull')[0].timeAdded).toBe(3);
    const later = step(s, 600);
    expect(of(later, 'collect').length).toBe(3);
    expect(s.score).toBe(5 * 49 * 49 + 200 + 25 + 25 + 150);
    expect(s.slowUntil).toBe(500 + 5000);
  });
  it('bonus time is capped at 90 s total', () => {
    const s = newState(6);
    s.bonusS = 29;
    paint(s, Array(7).fill('RRRRRRR'));
    const ev = tap(s, 0, 0);
    expect(of(ev, 'bucketFull')[0].timeAdded).toBe(1);
    expect(s.bonusS).toBe(30);
  });
});

describe('heat and chains', () => {
  it('heat rises 1 / T per second and stays under 1', () => {
    const s = newState(7);
    paint(s, DEAD);
    step(s, 1000);
    expect(s.grid[0][0].heat).toBeCloseTo(1 / 9, 3);
  });
  it('a hot group auto-pops after the wobble: 2 n points, pieces to the bucket, no adEvent kind', () => {
    const s = newState(8);
    paint(s, DEAD);
    s.grid[0][1].color = 'red';
    s.grid[0][0].heat = 0.9999; // group (0,0)+(1,0)
    const ev = step(s, 100);
    expect(of(ev, 'wobble').length).toBe(1);
    expect(of(ev, 'autoPop').length).toBe(0);
    const ev2 = step(s, 50);
    const pop = of(ev2, 'autoPop')[0];
    expect(pop.n).toBe(2);
    expect(pop.points).toBe(4);
    expect(s.popped).toBe(2);
    expect(s.tapped).toBe(0);
    expect(full(s)).toBe(true);
  });
  it('a lone kernel auto-pops for 0 points', () => {
    const s = newState(9);
    paint(s, DEAD);
    s.grid[3][3].heat = 0.9999;
    const ev = step(s, 200);
    const pop = of(ev, 'autoPop')[0];
    expect(pop.n).toBe(1);
    expect(s.score).toBe(0);
    expect(s.bucket).toBe(1);
  });
  it('blasts heat neighbours; one reaching 1 pops 250 ms later as chain step 2 and gives a star', () => {
    const s = newState(10);
    paint(s, [...DEAD.slice(0, 6), 'RGBRGRR']); // a spare pair far away: no dead-board recolour
    s.grid[3][3].heat = 0.9999;
    s.grid[3][4].heat = 0.7; // right neighbour: 0.7 + 0.35 >= 1
    s.grid[2][3].heat = 0; // top neighbour: only warms
    const ev = step(s, 200);
    expect(of(ev, 'autoPop').length).toBe(1);
    expect(of(ev, 'blast')[0].ids.length).toBe(4);
    const ev2 = step(s, 300);
    const second = of(ev2, 'autoPop')[0];
    expect(second.step).toBe(2);
    expect(second.chainBonus).toBe(40);
    expect(s.score).toBe(40);
    const stars = of(ev2, 'spawn').filter(e => e.flight.kind === 'star');
    expect(stars.length).toBe(1);
    expect(of(ev2, 'chainEnd')[0].step).toBe(2);
    step(s, 600);
    expect(s.score).toBe(90);
    expect(s.bestChain).toBe(2);
  });
  it('a tap during the wobble saves the group from the auto-pop', () => {
    const s = newState(11);
    paint(s, DEAD);
    s.grid[0][1].color = 'red';
    s.grid[0][0].heat = 0.9999;
    step(s, 50);
    tap(s, 0, 0);
    const ev = step(s, 300);
    expect(of(ev, 'autoPop').length).toBe(0);
    expect(s.score).toBe(20);
  });
  it('the drink can halves the heat speed for 5 s', () => {
    const s = newState(12);
    paint(s, DEAD);
    s.slowUntil = 5000;
    step(s, 1000);
    expect(s.grid[0][0].heat).toBeCloseTo(1 / 18, 3);
  });
});

describe('round', () => {
  it('ends at 0 s with waves, tickets and gold along the way; the pan never goes dead', () => {
    const s = newState(13);
    const all: Ev[] = [];
    let goldBefore20 = false;
    for (let i = 0; i < 1000 && !s.over; i++) {
      const ev = step(s, 100);
      all.push(...ev);
      if (s.now < 20000 && s.grid.flat().some(k => k.color === 'gold')) goldBefore20 = true;
      expect(full(s)).toBe(true);
      expect(hasMove(s.grid)).toBe(true);
    }
    expect(goldBefore20).toBe(false);
    expect(s.over).toBe(true);
    expect(s.timeLeft).toBe(0);
    expect(of(all, 'wave').map(e => e.wave)).toEqual([2, 3, 4]);
    expect(of(all, 'spawn').filter(e => e.flight.kind === 'ticket').length).toBe(3);
    expect(of(all, 'gold').length).toBe(1);
    expect(of(all, 'over').length).toBe(1);
    expect(s.grid.flat().some(k => k.color === 'gold')).toBe(true);
    expect(tap(s, 0, 0)).toEqual([]);
    expect(step(s, 1000)).toEqual([]);
  });
  it('is deterministic for a seed', () => {
    const run = (seed: number) => {
      const s = newState(seed);
      for (let i = 0; i < 300; i++) {
        step(s, 100);
        if (i % 7 === 0) tap(s, i % COLS, (i * 3) % ROWS);
      }
      return JSON.stringify(s);
    };
    expect(run(99)).toBe(run(99));
    expect(run(99)).not.toBe(run(100));
  });
  it('the first-play hint sets a group of exactly 4 and a hot kernel', () => {
    const s = newState(14);
    const h = setupHint(s);
    expect(h.cells.length).toBe(4);
    expect(s.grid[h.hot.r][h.hot.c].heat).toBeGreaterThanOrEqual(0.6);
  });
});
