import { describe, it, expect } from 'vitest';
import { levelParams, MUD, CONFIG } from '../../src/game/config';
import {
  generateLevel, newLevel, pour, tick, emptyBottle, takeGift, nextNeeded, nearestFunnel,
  recordWin, emptyProgress, starsFor, type State,
} from '../../src/game/rules';

const fill = (s: State, bi: number, wrongAt: number[] = []) => {
  const b = s.bottles[bi];
  while (b.filled.length < b.target.length) {
    const i = b.filled.length;
    const color = wrongAt.includes(i) ? s.palette.find((c) => c !== b.target[i])! : b.target[i];
    pour(s, bi, color);
    tick(s, CONFIG.pourMs);
  }
};

describe('levels', () => {
  it('follows the difficulty table', () => {
    expect(levelParams(1)).toEqual({ bottles: 1, n: 3, colors: 3 });
    expect(levelParams(8).n).toBe(4);
    expect(levelParams(9)).toEqual({ bottles: 2, n: 4, colors: 4 });
    expect(levelParams(20)).toEqual({ bottles: 3, n: 5, colors: 5 });
  });
  it('is deterministic per level and uses every palette colour', () => {
    for (let l = 1; l <= 20; l++) {
      const a = generateLevel(l), b = generateLevel(l);
      expect(a).toEqual(b);
      expect(new Set(a.targets[0]).size).toBe(a.palette.length);
    }
  });
  it('has no adjacent repeats in levels 1 to 8', () => {
    for (let l = 1; l <= 8; l++)
      for (const t of generateLevel(l).targets)
        t.forEach((c, i) => i && expect(c).not.toBe(t[i - 1]));
  });
});

describe('scoring', () => {
  it('clean stripes build a capped streak, full clean bottle +300', () => {
    const s = newLevel(15);
    const b = s.bottles[0];
    const pts: number[] = [];
    for (let i = 0; i < 5; i++) {
      pts.push(pour(s, 0, b.target[i])!.points);
      tick(s, 700);
    }
    expect(pts).toEqual([100, 125, 150, 175, 200 + 300]);
    expect(s.coins).toBe(5);
    expect(s.won).toBe(false);
  });
  it('mud scores 0, resets streak, costs a star, bottle keeps filling', () => {
    const s = newLevel(1);
    const t = s.bottles[0].target;
    pour(s, 0, t[0]); tick(s, 700);
    const r = pour(s, 0, s.palette.find((c) => c !== t[1])!)!;
    expect(r.clean).toBe(false);
    expect(r.points).toBe(0);
    expect(s.streak).toBe(0);
    expect(s.starsLeft).toBe(2);
    expect(s.bottles[0].filled[1]).toBe(MUD);
    tick(s, 700);
    expect(pour(s, 0, t[2])!.points).toBe(100 + CONFIG.fullMud);
    expect(s.won).toBe(true);
  });
  it('stars never drop under 1', () => {
    expect(starsFor(0)).toBe(3);
    expect(starsFor(2)).toBe(1);
    expect(starsFor(9)).toBe(1);
  });
});

describe('pour and win', () => {
  it('locks input during the pour and ignores full bottles', () => {
    const s = newLevel(9);
    expect(pour(s, 0, s.bottles[0].target[0])).not.toBeNull();
    expect(pour(s, 0, s.bottles[0].target[1])).toBeNull();
    tick(s, 699);
    expect(s.pouring).toBe(true);
    tick(s, 1);
    expect(s.pouring).toBe(false);
    fill(s, 0);
    expect(pour(s, 0, 'coral')).toBeNull();
  });
  it('wins only when every bottle is full; gift gives +50 once', () => {
    const s = newLevel(10);
    fill(s, 0);
    expect(s.won).toBe(false);
    fill(s, 1);
    expect(s.won).toBe(true);
    const before = s.score;
    expect(takeGift(s)).toBe(50);
    expect(takeGift(s)).toBe(0);
    expect(s.score).toBe(before + 50);
  });
  it('nextNeeded points at the first unfinished bottle', () => {
    const s = newLevel(9);
    expect(nextNeeded(s)).toEqual({ bottle: 0, color: s.bottles[0].target[0] });
    fill(s, 0);
    expect(nextNeeded(s)!.bottle).toBe(1);
  });
  it('snap picks the nearest circle in range', () => {
    const f = [{ x: 100, y: 100 }, { x: 200, y: 100 }];
    expect(nearestFunnel(170, 100, f)).toBe(1);
    expect(nearestFunnel(400, 400, f)).toBe(-1);
  });
});

describe('empty', () => {
  it('works once per level, clears mud, stars stay lost, new bottle score is clean', () => {
    const s = newLevel(1);
    pour(s, 0, s.palette.find((c) => c !== s.bottles[0].target[0])!);
    tick(s, 700);
    expect(emptyBottle(s, 0)).toBe(true);
    expect(s.bottles[0].filled).toEqual([]);
    expect(s.bottles[0].muds).toBe(0);
    expect(s.starsLeft).toBe(2);
    expect(emptyBottle(s, 0)).toBe(false);
    fill(s, 0);
    expect(s.won).toBe(true);
    expect(starsFor(s.mudsMade)).toBe(2);
    expect(s.score).toBe(100 + 125 + 150 + CONFIG.fullClean);
  });
  it('refuses an empty bottle and a fresh level resets the use', () => {
    const s = newLevel(1);
    expect(emptyBottle(s, 0)).toBe(false);
    expect(s.emptyUsed).toBe(false);
  });
});

describe('idle and progress', () => {
  it('with no input nothing scores or progresses', () => {
    const s = newLevel(1);
    for (let i = 0; i < 100000; i += 16) tick(s, 16);
    expect(s.score).toBe(0);
    expect(s.won).toBe(false);
    expect(s.bottles[0].filled).toEqual([]);
    expect(s.starsLeft).toBe(3);
    expect(s.coins).toBe(0);
  });
  it('is deterministic: same actions, same state', () => {
    const run = () => { const s = newLevel(12); fill(s, 0, [1]); fill(s, 1); return s; };
    expect(run()).toEqual(run());
  });
  it('recordWin keeps bests, coins and unlocks', () => {
    const s = newLevel(3);
    fill(s, 0);
    const p = recordWin(emptyProgress(), s);
    expect(p.bestStars[3]).toBe(3);
    expect(p.unlocked).toBe(4);
    expect(p.coins).toBe(3);
    const s2 = newLevel(3);
    fill(s2, 0, [0]);
    const p2 = recordWin(p, s2);
    expect(p2.bestStars[3]).toBe(3);
    expect(p2.bestScore[3]).toBe(p.bestScore[3]);
  });
});
