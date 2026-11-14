// Tests for src/game/rules.ts (design/game-brief.md "## Rules").
import { describe, expect, it } from 'vitest';
import { CONFIG, type RulesConfig } from '../../src/game/config';
import { createRun, pickTarget, riseSpeed, spawnInterval, step, tap, type Balloon, type RunState } from '../../src/game/rules';

const W = 720;
const H = 1400;
const DT = 1 / 60;

const cfgWith = (over: Partial<RulesConfig> = {}): RulesConfig => ({ ...CONFIG, ...over });
const newRun = (cfg: RulesConfig = CONFIG, seed = CONFIG.seed, tutorial = false) =>
  createRun(cfg, { seed, width: W, height: H, tutorial });
const runFor = (s: RunState, cfg: RulesConfig, seconds: number, each?: (t: number) => void) => {
  const n = Math.round(seconds / DT);
  for (let i = 0; i < n; i++) { step(s, cfg, DT); each?.(i * DT); }
};
const balloonAt = (s: RunState, id: number, x: number, y: number): Balloon => {
  const b: Balloon = { id, x, baseX: x, y, speed: 0, kind: 'normal', radius: CONFIG.balloonHitRadius, colorIndex: 0, swayPhase: 0, age: 0 };
  s.balloons.push(b);
  return b;
};

describe('difficulty formulas', () => {
  it('spawn interval ramps down and clamps at the floor', () => {
    expect(spawnInterval(CONFIG, 0)).toBeCloseTo(CONFIG.spawnIntervalStart);
    expect(spawnInterval(CONFIG, 45)).toBeCloseTo(CONFIG.spawnIntervalStart - CONFIG.spawnIntervalSlope * 45);
    expect(spawnInterval(CONFIG, 100)).toBeCloseTo(CONFIG.spawnIntervalMin);
    expect(spawnInterval(CONFIG, -10)).toBeCloseTo(CONFIG.spawnIntervalStart);
  });
  it('rise speed ramps up and clamps at the cap', () => {
    expect(riseSpeed(CONFIG, 0)).toBeCloseTo(CONFIG.riseSpeedStart);
    expect(riseSpeed(CONFIG, 45)).toBeCloseTo(CONFIG.riseSpeedStart + CONFIG.riseSpeedSlope * 45);
    expect(riseSpeed(CONFIG, 100)).toBeCloseTo(CONFIG.riseSpeedMax);
  });
});

describe('determinism', () => {
  it('the same seed replays the same balloons after 10 s', () => {
    const a = newRun(), b = newRun();
    runFor(a, CONFIG, 10);
    runFor(b, CONFIG, 10);
    expect(a.balloons.length).toBeGreaterThan(0);
    expect(a.balloons).toEqual(b.balloons);
    expect(a.rngState).toBe(b.rngState);
  });
  it('a different seed gives different balloons', () => {
    const a = newRun(), b = newRun(CONFIG, CONFIG.seed + 1);
    runFor(a, CONFIG, 3);
    runFor(b, CONFIG, 3);
    expect(a.balloons.map(x => x.baseX)).not.toEqual(b.balloons.map(x => x.baseX));
  });
});

describe('tap', () => {
  const OFFSET = CONFIG.balloonHitRadius / 2; // two balloons overlapping by most of their radius
  const overlapping = () => {
    const s = newRun();
    balloonAt(s, 10, W / 2, H / 2);
    balloonAt(s, 11, W / 2 + OFFSET, H / 2);
    return s;
  };
  it('of overlapping balloons, pops only the one whose centre is nearest the tap', () => {
    const s = overlapping();
    const pop = tap(s, CONFIG, W / 2 + OFFSET / 4, H / 2); // inside both, nearer id 10
    expect(pop).toMatchObject({ id: 10, kind: 'normal', points: CONFIG.scoreNormal });
    expect(s.balloons.map(b => b.id)).toEqual([11]);
    expect(s.score).toBe(CONFIG.scoreNormal);
  });
  it('a tap at the exact midpoint of two overlapping balloons pops the higher id', () => {
    const s = overlapping();
    expect(tap(s, CONFIG, W / 2 + OFFSET / 2, H / 2)?.id).toBe(11);
    expect(s.balloons.map(b => b.id)).toEqual([10]);
  });
  it('a golden pop scores score_golden', () => {
    const s = newRun();
    balloonAt(s, 5, W / 2, H / 2).kind = 'golden';
    expect(tap(s, CONFIG, W / 2, H / 2)?.points).toBe(CONFIG.scoreGolden);
    expect(s.score).toBe(CONFIG.scoreGolden);
  });
  it('a tap on empty sky returns null and changes nothing', () => {
    const s = newRun();
    balloonAt(s, 3, W / 2, H / 2);
    const before = structuredClone(s);
    expect(tap(s, CONFIG, W / 2, H / 2 - CONFIG.balloonHitRadius - 1)).toBeNull();
    expect(s).toEqual(before);
  });
  it('the hit edge is inclusive (distance == radius)', () => {
    const s = newRun();
    balloonAt(s, 3, W / 2, H / 2);
    expect(tap(s, CONFIG, W / 2 + CONFIG.balloonHitRadius, H / 2)).not.toBeNull();
  });
});

describe('escapes and game over', () => {
  it('an escape counts a miss and is reported', () => {
    const s = newRun();
    balloonAt(s, 99, W / 2, -CONFIG.balloonHitRadius + 0.5).speed = 100;
    const res = step(s, CONFIG, DT);
    expect(res.escaped).toEqual([99]);
    expect(s.misses).toBe(1);
    expect(s.over).toBe(false);
  });
  it('misses_max escapes end the run; nothing spawns or moves after', () => {
    const s = newRun();
    for (let i = 0; i < CONFIG.missesMax; i++) balloonAt(s, 100 + i, W / 2, -CONFIG.balloonHitRadius - 1);
    step(s, CONFIG, DT);
    expect(s.misses).toBe(CONFIG.missesMax);
    expect(s.over).toBe(true);
    const snapshot = structuredClone(s.balloons), nextId = s.nextId;
    runFor(s, CONFIG, 5);
    expect(s.nextId).toBe(nextId);
    expect(s.balloons).toEqual(snapshot);
    expect(tap(s, CONFIG, W / 2, H / 2)).toBeNull();
  });
});

describe('golden balloons', () => {
  const goldenSpawns = (cfg: RulesConfig, seconds: number) => {
    const s = newRun(cfg);
    const times: number[] = [];
    let maxOnScreen = 0;
    runFor(s, cfg, seconds, () => {
      for (const id of s.result.spawned) if (s.balloons.find(b => b.id === id)?.kind === 'golden') times.push(s.elapsed);
      maxOnScreen = Math.max(maxOnScreen, s.balloons.filter(b => b.kind === 'golden').length);
    });
    return { times, maxOnScreen };
  };
  it('none before golden_min_elapsed, even at 100% chance', () => {
    const { times } = goldenSpawns(cfgWith({ goldenChance: 1, goldenMinGap: 0, missesMax: 1000 }), 20);
    expect(times.length).toBeGreaterThan(0);
    expect(Math.min(...times)).toBeGreaterThanOrEqual(CONFIG.goldenMinElapsed);
  });
  it('pity forces one when chance is 0', () => {
    const { times } = goldenSpawns(cfgWith({ goldenChance: 0, missesMax: 1000 }), 60);
    expect(times.length).toBeGreaterThan(0);
  });
  it('never two on screen at once', () => {
    const { maxOnScreen } = goldenSpawns(cfgWith({ goldenChance: 1, goldenMinGap: 0, missesMax: 1000 }), 60);
    expect(maxOnScreen).toBe(1);
  });
});

describe('tutorial', () => {
  it('the balloon hovers at H * tutorial_hover_y; no spawns, escapes or elapsed', () => {
    const s = newRun(CONFIG, CONFIG.seed, true);
    expect(s.balloons).toHaveLength(1);
    runFor(s, CONFIG, 30);
    expect(s.balloons).toHaveLength(1);
    expect(s.balloons[0].y).toBeCloseTo(H * CONFIG.tutorialHoverY);
    expect(s.balloons[0].x).toBe(W / 2);
    expect(s.elapsed).toBe(0);
    expect(s.misses).toBe(0);
  });
  it('popping it ends the tutorial and starts the run', () => {
    const s = newRun(CONFIG, CONFIG.seed, true);
    runFor(s, CONFIG, 30);
    const b = s.balloons[0];
    expect(tap(s, CONFIG, b.x, b.y)).not.toBeNull();
    expect(s.tutorial).toBe(false);
    expect(s.spawnTimer).toBe(CONFIG.firstSpawnDelay);
    expect(s.score).toBe(0);
    runFor(s, CONFIG, CONFIG.firstSpawnDelay + DT * 2);
    expect(s.balloons.length).toBe(1);
    expect(s.elapsed).toBeGreaterThan(0);
  });
});

describe('bots', () => {
  it('a perfect bot (pops the top-most every 0.25 s) survives 30 s with no misses', () => {
    const s = newRun();
    const TAP_EVERY = 0.25;
    let sinceTap = 0;
    runFor(s, CONFIG, 30, () => {
      sinceTap += DT;
      if (sinceTap >= TAP_EVERY) {
        sinceTap -= TAP_EVERY;
        const t = pickTarget(s);
        if (t) tap(s, CONFIG, t.x, t.y);
      }
    });
    expect(s.over).toBe(false);
    expect(s.misses).toBe(0);
    expect(s.score).toBeGreaterThan(0);
  });
  it('a bot that never taps loses within 20 s', () => {
    const s = newRun();
    runFor(s, CONFIG, 20);
    expect(s.over).toBe(true);
    expect(s.misses).toBe(CONFIG.missesMax);
  });
  it('pickTarget returns null on an empty sky', () => {
    expect(pickTarget(newRun())).toBeNull();
  });
});
