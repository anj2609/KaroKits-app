// Bounce Court rules (design/game-brief.md "Rules and numbers", "Progression").
import { describe, expect, it } from 'vitest';
import { CONFIG_KEYS, camelKey, makeConfig, type Config } from '../../src/game/config';
import {
  COURT_W, collideCircle, findFlick, flickToVelocity, floorY, generatePlacement, hoopX, makeRng,
  maxHeight, missShot, newRun, newShot, onFire, rollPlacement, runShot, scoreBasket, simulateShot,
  stepBall, swipeFor, type Placement, type PlacementStats, type Shot, type Side,
} from '../../src/game/rules';

const cfg = makeConfig();
const H = 1280;

/** A static hoop to the right of the ball, mid court. */
function staticSpot(over: Partial<Placement> = {}): Placement {
  return { hx0: 520, ry: floorY(cfg, H) - 400, side: 1, ballX: 260, slide: null, n: 0, breather: false, ...over };
}

function run(shot: Shot, pl: Placement, c: Config = cfg, t0 = 0): Shot {
  while (shot.result === null) stepBall(shot, pl, t0, c, H);
  return shot;
}

describe('config', () => {
  it('loads every knob from data/config.json as camelCase', () => {
    for (const k of CONFIG_KEYS) expect(typeof (cfg as Record<string, number>)[camelKey(k)]).toBe('number');
    expect(cfg.ballR).toBe(30);
    expect(cfg.dxLo0).toBe(140);
  });
  it('takes overrides and refuses a missing knob', () => {
    expect(makeConfig({ gravity: 1000 }).gravity).toBe(1000);
    expect(() => makeConfig({}, {})).toThrow(/missing knob/);
  });
});

describe('rng', () => {
  it('repeats for the same seed and stays in [0, 1)', () => {
    const a = makeRng(42), b = makeRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
  });
});

describe('flick', () => {
  it('ignores swipes inside the dead zone or pointing down', () => {
    expect(flickToVelocity(0, -(cfg.swipeMin - 1), cfg)).toBeNull();
    expect(flickToVelocity(100, 0, cfg)).toBeNull();
    expect(flickToVelocity(0, 200, cfg)).toBeNull();
  });
  it('maps length to speed: speed_min at the dead zone edge, linear, capped at speed_max', () => {
    const v0 = flickToVelocity(0, -cfg.swipeMin, cfg)!;
    expect(Math.hypot(v0.vx, v0.vy)).toBeCloseTo(cfg.speedMin, 6);
    const v1 = flickToVelocity(0, -(cfg.swipeMin + 100), cfg)!;
    expect(Math.hypot(v1.vx, v1.vy)).toBeCloseTo(cfg.speedMin + 100 * cfg.speedPerPx, 6);
    const v2 = flickToVelocity(0, -2000, cfg)!;
    expect(Math.hypot(v2.vx, v2.vy)).toBeCloseTo(cfg.speedMax, 6);
    expect(v1.vx).toBeCloseTo(0, 6);
    expect(v1.vy).toBeLessThan(0);
  });
  it('clamps the angle to [angle_min, 180 - angle_min]', () => {
    const r = flickToVelocity(200, -1, cfg)!;
    expect(Math.atan2(-r.vy, r.vx) * 180 / Math.PI).toBeCloseTo(cfg.angleMin, 6);
    const l = flickToVelocity(-200, -1, cfg)!;
    expect(Math.atan2(-l.vy, l.vx) * 180 / Math.PI).toBeCloseTo(180 - cfg.angleMin, 6);
  });
  it('swipeFor inverts flickToVelocity', () => {
    const s = swipeFor(70, 1500, cfg);
    const v = flickToVelocity(s.dx, s.dy, cfg)!;
    expect(Math.hypot(v.vx, v.vy)).toBeCloseTo(1500, 6);
    expect(Math.atan2(-v.vy, v.vx) * 180 / Math.PI).toBeCloseTo(70, 6);
  });
});

describe('ball physics and shot results', () => {
  it('a ball dropped through the rim centre from above is a swish', () => {
    const pl = staticSpot();
    const s = run(newShot(pl, { vx: 0, vy: 0 }, cfg, H, { x: pl.hx0, y: pl.ry - 150 }), pl);
    expect(s.result).toBe('swish');
    expect(s.contact).toBe(false);
  });
  it('a ball that clips the front rim and drops in is a basket, not a swish', () => {
    const pl = staticSpot();
    const s = run(newShot(pl, { vx: 0, vy: 0 }, cfg, H, { x: pl.hx0 - 33, y: pl.ry - 150 }), pl);
    expect(s.contact).toBe(true);
    expect(s.result).toBe('basket');
  });
  it('a ball going up through the hoop and falling back in cannot score', () => {
    const pl = staticSpot();
    const s = run(newShot(pl, { vx: 0, vy: -900 }, cfg, H, { x: pl.hx0, y: pl.ry + 60 }), pl);
    expect(s.crossedUp).toBe(true);
    expect(s.result).toBe('miss');
    expect(s.missReason).toBe('floor');
  });
  it('misses on the floor, off the side, at rest and on timeout', () => {
    const pl = staticSpot();
    const floor = runShot(pl, { vx: -100, vy: -400 }, 0, cfg, H);
    expect([floor.result, floor.missReason]).toEqual(['miss', 'floor']);
    const side = run(newShot(pl, { vx: -2000, vy: -300 }, cfg, H, { x: 60, y: 600 }), pl);
    expect([side.result, side.missReason]).toEqual(['miss', 'side']);
    const still = makeConfig({ gravity: 0 });
    const rest = run(newShot(pl, { vx: 0, vy: 0 }, still, H, { x: 100, y: 300 }), pl, still);
    expect([rest.result, rest.missReason]).toEqual(['miss', 'rest']);
    expect(rest.resolvedAt).toBeCloseTo(still.restTime, 1);
    const slow = run(newShot(pl, { vx: 30, vy: 0 }, still, H, { x: 100, y: 300 }), pl, still);
    expect([slow.result, slow.missReason]).toEqual(['miss', 'timeout']);
    expect(slow.resolvedAt).toBeCloseTo(still.shotTimeout, 1);
  });
  it('the result is fixed once decided; physics keeps going', () => {
    const pl = staticSpot();
    const s = run(newShot(pl, { vx: 0, vy: 0 }, cfg, H, { x: pl.hx0, y: pl.ry - 150 }), pl);
    for (let i = 0; i < 240; i++) stepBall(s, pl, 0, cfg, H);
    expect(s.result).toBe('swish');
    expect(s.ball.y).toBeCloseTo(floorY(cfg, H) - cfg.ballR, 0);
  });
  it('collisions respond to the velocity relative to a moving obstacle', () => {
    const b = { x: 0, y: 0, vx: 0, vy: 0 };
    // Obstacle on the left moving right at 100 px/s, overlapping the ball: normal +x.
    const hit = collideCircle(b, 30, -35, 0, 6, 100, 0.5, 1);
    expect(hit).toBeCloseTo(100, 6);
    expect(b.x).toBeCloseTo(1, 6);
    expect(b.vx).toBeCloseTo(150, 6);
    expect(b.vy).toBeCloseTo(0, 6);
  });
  it('a sliding hoop moves as hx0 + A sin(2 pi tau / P)', () => {
    const pl = staticSpot({ hx0: 400, slide: { A: 80, P: 2 } });
    expect(hoopX(pl, 0)).toBeCloseTo(400, 6);
    expect(hoopX(pl, 0.5)).toBeCloseTo(480, 6);
    expect(hoopX(pl, 1.5)).toBeCloseTo(320, 6);
  });
});

describe('scoring', () => {
  it('follows the brief\'s worked example: 2, 3, 4, 6, 9', () => {
    let r = newRun();
    const pts: number[] = [], combos: number[] = [], mults: number[] = [];
    for (const swish of [false, true, false, true, true]) {
      r = scoreBasket(r, swish, cfg);
      pts.push(r.lastPoints); combos.push(r.combo); mults.push(r.mult);
    }
    expect(pts).toEqual([2, 3, 4, 6, 9]);
    expect(combos).toEqual([1, 3, 4, 6, 8]);
    expect(mults).toEqual([1, 1, 2, 2, 3]);
    expect(r.score).toBe(24);
    expect(r.baskets).toBe(5);
    expect(r.phase).toBe('scored');
  });
  it('caps the multiplier at mult_max and sets the ball on fire there', () => {
    let r = newRun();
    for (let i = 0; i < 30; i++) r = scoreBasket(r, true, cfg);
    expect(r.mult).toBe(cfg.multMax);
    expect(r.lastPoints).toBe(cfg.ptsSwish * cfg.multMax);
    expect(onFire(r, cfg)).toBe(true);
    expect(onFire(newRun(), cfg)).toBe(false);
  });
  it('a miss ends the run and keeps the best', () => {
    let r = scoreBasket(newRun(5), true, cfg);
    r = missShot(r);
    expect(r.phase).toBe('over');
    expect(r.best).toBe(5);
    r = missShot(scoreBasket(scoreBasket(newRun(1), true, cfg), true, cfg));
    expect(r.best).toBe(r.score);
  });
});

describe('placement', () => {
  it('never puts the hoop on the same side 3 times running', () => {
    const rng = makeRng(7);
    const sides: Side[] = [];
    for (let n = 0; n < 300; n++) {
      const pl = rollPlacement(rng, n % 40, cfg, H, sides, false);
      if (pl) sides.push(pl.side);
    }
    for (let i = 2; i < sides.length; i++) expect(sides[i] === sides[i - 1] && sides[i] === sides[i - 2]).toBe(false);
    expect(sides.filter(s => s === 1).length).toBeGreaterThan(50);
    expect(sides.filter(s => s === -1).length).toBeGreaterThan(50);
  });
  it('every breather_every-th placement uses t = 0 and never slides', () => {
    const always = makeConfig({ slideP0: 1, slideP1: 1 });
    const rng = makeRng(3);
    for (let n = 1; n <= 60; n++) {
      const pl = generatePlacement(rng, n, always, H).placement;
      const isB = n % always.breatherEvery === 0;
      expect(pl.breather).toBe(isB);
      if (isB) {
        expect(pl.slide).toBeNull();
        const d = Math.abs(pl.hx0 - pl.ballX), h = floorY(always, H) - pl.ry;
        expect(d).toBeLessThanOrEqual(always.dxHi0 + 1e-9);
        expect(h).toBeLessThanOrEqual(always.hHi0 + 1e-9);
      } else if (n >= always.slideFrom) expect(pl.slide).not.toBeNull();
      else expect(pl.slide).toBeNull();
    }
  });
  it('slides only from slide_from, and keeps the swing on court and off the ball', () => {
    const rng = makeRng(11);
    for (let i = 0; i < 400; i++) {
      const n = i % 60;
      const pl = rollPlacement(rng, n, cfg, H, [], n > 0 && n % cfg.breatherEvery === 0);
      if (!pl) continue;
      if (n < cfg.slideFrom) expect(pl.slide).toBeNull();
      if (pl.slide) {
        expect(pl.hx0 - pl.slide.A).toBeGreaterThanOrEqual(cfg.slideEdge - 1e-9);
        expect(pl.hx0 + pl.slide.A).toBeLessThanOrEqual(COURT_W - cfg.slideEdge + 1e-9);
        expect(Math.abs(pl.hx0 - pl.ballX)).toBeGreaterThanOrEqual(pl.slide.A + cfg.slideClear - 1e-9);
      }
      expect(pl.ballX).toBeGreaterThanOrEqual(cfg.ballXMargin);
      expect(pl.ballX).toBeLessThanOrEqual(COURT_W - cfg.ballXMargin);
      expect(pl.side * (pl.hx0 - pl.ballX)).toBeGreaterThan(0);
    }
  });
  it('keeps the backboard below the HUD, also on a short phone (H = 1000)', () => {
    expect(maxHeight(cfg, 1000)).toBe(490);
    const rng = makeRng(5);
    for (let n = 0; n < 200; n++) {
      const pl = rollPlacement(rng, n % 60, cfg, 1000, [], false);
      expect(pl).not.toBeNull();
      expect(pl!.ry - cfg.boardAbove).toBeGreaterThanOrEqual(cfg.hudBottom + cfg.hudGap);
    }
  });
  it('findFlick prefers a swish on an easy spot, within the clamps', () => {
    const pl = staticSpot();
    const f = findFlick(pl, 0, cfg, H)!;
    expect(f).not.toBeNull();
    expect(f.result).toBe('swish');
    expect(Number.isInteger(f.dx) && Number.isInteger(f.dy)).toBe(true);
    expect(simulateShot(pl, flickToVelocity(f.dx, f.dy, cfg)!, 0, cfg, H)).toBe('swish');
  });
});

describe('reachability (every hoop spot has a scoring flick within the clamps)', () => {
  for (const [height, seeds] of [[1280, 300], [1000, 200]] as const) {
    it(`${seeds} seeds x 60 placements at H = ${height}`, () => {
      const stats: PlacementStats = { rejected: 0, unsolvable: 0, fallbacks: 0 };
      let swishes = 0, total = 0;
      for (let seed = 1; seed <= seeds; seed++) {
        const rng = makeRng(seed * 7919);
        const sides: Side[] = [];
        for (let n = 0; n < 60; n++) {
          const { placement: pl, flick } = generatePlacement(rng, n, cfg, height, sides, stats);
          sides.push(pl.side);
          const L = Math.hypot(flick.dx, flick.dy);
          expect(L).toBeGreaterThanOrEqual(cfg.swipeMin);
          expect(flick.dy).toBeLessThan(0);
          const vel = flickToVelocity(flick.dx, flick.dy, cfg)!;
          expect(Math.hypot(vel.vx, vel.vy)).toBeLessThanOrEqual(cfg.speedMax + 1e-6);
          expect(simulateShot(pl, vel, 0, cfg, height)).not.toBe('miss');
          if (flick.result === 'swish') swishes++;
          total++;
        }
      }
      // Rerolls are by design (invisible to the player). Nearly all come from big late slides
      // (A ~ 110) on high hoops: at some quarter phase the hoop swings into the rising ball, so
      // the generator rerolls that spot. No placement may fall back to a breather spot.
      expect(stats.fallbacks).toBe(0);
      expect(stats.unsolvable / total).toBeLessThan(0.15);
      expect(swishes / total).toBeGreaterThan(0.9);
    }, 60_000);
  }
});
