// Lantern Slash rules (story 001): cut test, speed threshold, miss rule, toss apex and drift.
// Values come from data/config.json through the game's accessor, so a retune re-checks the brief.
import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/game/config';
import {
  apexY, costsLife, flightTime, gravity, isCut, isGone, isMissed, landingX, makeRng, pickLanternType,
  rollToss, sampleSpeed, segmentHits, segmentPointDist2, spawnY, tossVy, tossY, volleyGap, volleySize, type Toss,
} from '../../src/game/rules';

const cfg = readConfig();
const W = 720;
/** The kit's H range (W x 1.6 .. W x 2.2). */
const HEIGHTS = [Math.round(W * 1.6), Math.round(W * 2.2)];
const SLOT = cfg.lanternSlot;
const FRAME_MS = 1000 / 60;

describe('seeded rng', () => {
  it('repeats for the same seed and stays in [0, 1)', () => {
    const a = makeRng(42), b = makeRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
  });
  it('picks every lantern type', () => {
    const rng = makeRng(7), seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(pickLanternType(rng));
    expect([...seen].sort()).toEqual(['gold', 'red', 'teal', 'violet']);
  });
});

describe('cut test (segment to circle)', () => {
  const r = cfg.hitRadiusFrac * SLOT;
  it('a segment through the centre hits', () => {
    expect(segmentHits(100, 300, 500, 300, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(true);
  });
  it('a segment just inside the radius hits, just outside misses', () => {
    expect(segmentHits(100, 300 - r + 1, 500, 300 - r + 1, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(true);
    expect(segmentHits(100, 300 - r - 1, 500, 300 - r - 1, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(false);
  });
  it('a segment that stops short of the circle misses (distance to the end point, not the line)', () => {
    expect(segmentHits(0, 300, 300 - r - 5, 300, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(false);
    expect(segmentPointDist2(0, 0, 10, 0, 20, 0)).toBe(100);
  });
  it('a zero-length segment counts as a point', () => {
    expect(segmentPointDist2(3, 4, 3, 4, 0, 0)).toBe(25);
  });
});

describe('speed threshold', () => {
  const across = (dx: number, dtMs: number) => {
    const speed = sampleSpeed(300 - dx / 2, 300, 300 + dx / 2, 300, dtMs, cfg.sampleDtFloorMs);
    return isCut(speed, cfg.minCutSpeed, 300 - dx / 2, 300, 300 + dx / 2, 300, 300, 300, SLOT, cfg.hitRadiusFrac);
  };
  it('a fast sample through a lantern cuts', () => {
    expect(across(60, FRAME_MS)).toBe(true); // 3600 px/s
  });
  it('a slow sample through the same lantern never cuts', () => {
    expect(across(10, FRAME_MS)).toBe(false); // 600 px/s
  });
  it('the boundary: exactly min_cut_speed cuts, just under does not', () => {
    const dx = (cfg.minCutSpeed * FRAME_MS) / 1000;
    expect(sampleSpeed(0, 0, dx, 0, FRAME_MS, cfg.sampleDtFloorMs)).toBeCloseTo(cfg.minCutSpeed, 6);
    expect(isCut(cfg.minCutSpeed, cfg.minCutSpeed, 290, 300, 310, 300, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(true);
    expect(isCut(cfg.minCutSpeed - 1, cfg.minCutSpeed, 290, 300, 310, 300, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(false);
  });
  it('a resting finger (no movement) never cuts, even inside the lantern', () => {
    const speed = sampleSpeed(300, 300, 300, 300, 0, cfg.sampleDtFloorMs);
    expect(speed).toBe(0);
    expect(isCut(speed, cfg.minCutSpeed, 300, 300, 300, 300, 300, 300, SLOT, cfg.hitRadiusFrac)).toBe(false);
  });
  it('a zero-dt sample uses the floor, so speed stays finite', () => {
    expect(Number.isFinite(sampleSpeed(0, 0, 10, 0, 0, cfg.sampleDtFloorMs))).toBe(true);
  });
});

describe('miss rule', () => {
  for (const h of HEIGHTS) {
    const below = spawnY(h, SLOT) + 1;
    it(`H=${h}: an uncut lantern past its apex below H + slot/2 is missed`, () => {
      expect(isMissed('lantern', false, 100, below, h, SLOT)).toBe(true);
    });
    it(`H=${h}: a rising lantern at the spawn line is not missed`, () => {
      expect(isMissed('lantern', false, -100, below, h, SLOT)).toBe(false);
      expect(isGone(-100, below, h, SLOT)).toBe(false);
    });
    it(`H=${h}: a falling lantern still on screen is not missed`, () => {
      expect(isMissed('lantern', false, 100, h - 10, h, SLOT)).toBe(false);
    });
    it(`H=${h}: a cut lantern, a koi or a firecracker never cost a life`, () => {
      expect(isMissed('lantern', true, 100, below, h, SLOT)).toBe(false);
      expect(isMissed('koi', false, 100, below, h, SLOT)).toBe(false);
      expect(isMissed('firecracker', false, 100, below, h, SLOT)).toBe(false);
    });
  }
  it('only lanterns cost a life', () => {
    expect(costsLife('lantern')).toBe(true);
    expect(costsLife('koi')).toBe(false);
    expect(costsLife('firecracker')).toBe(false);
  });
});

describe('toss physics', () => {
  for (const h of HEIGHTS) {
    const g = gravity(cfg, h), y0 = spawnY(h, SLOT);
    it(`H=${h}: the apex lands in 0.30H..0.75H for the min and max launch speeds`, () => {
      for (const v of [cfg.launchSpeedMinH * h, cfg.launchSpeedMaxH * h]) {
        const apex = apexY(y0, v, g);
        expect(apex).toBeGreaterThanOrEqual(0.3 * h);
        expect(apex).toBeLessThanOrEqual(0.75 * h);
      }
    });
    it(`H=${h}: the analytic flight peaks at the apex and returns to the spawn line`, () => {
      const v = cfg.launchSpeedMaxH * h, tApex = v / g;
      expect(tossVy(v, g, tApex)).toBeCloseTo(0, 9);
      expect(tossY(y0, v, g, tApex)).toBeCloseTo(apexY(y0, v, g), 6);
      expect(tossY(y0, v, g, flightTime(v, g))).toBeCloseTo(y0, 6);
    });
    it(`H=${h}: the drift keeps the landing x in 0.12W..0.88W`, () => {
      const out: Toss = { x0: 0, y0: 0, vx: 0, vy0: 0 };
      for (let seed = 1; seed <= 300; seed++) {
        const rng = makeRng(seed);
        for (let i = 0; i < 10; i++) {
          rollToss(rng, cfg, W, h, SLOT, out);
          const lx = landingX(out.x0, out.vx, out.vy0, g);
          expect(lx).toBeGreaterThanOrEqual(cfg.landingXMinW * W);
          expect(lx).toBeLessThanOrEqual(cfg.landingXMaxW * W);
          expect(Math.abs(out.vx)).toBeLessThanOrEqual(cfg.driftMaxW * W);
          expect(out.x0).toBeGreaterThanOrEqual(cfg.spawnXMinW * W);
          expect(out.x0).toBeLessThanOrEqual(cfg.spawnXMaxW * W);
          expect(out.y0).toBe(y0);
        }
      }
    });
  }
  it('the drift falls back to straight up when every re-roll lands outside', () => {
    const out: Toss = { x0: 0, y0: 0, vx: 0, vy0: 0 };
    // Spawn at the far left edge with a pull that always rolls hard left: only vx = 0 is valid.
    const edge = { ...cfg, spawnXMinW: cfg.landingXMinW, spawnXMaxW: cfg.landingXMinW, driftMaxW: 0.6 };
    const leftRng = (() => { let i = 0; return () => (i++ < 2 ? 0.5 : 0); })();
    rollToss(leftRng, edge, W, HEIGHTS[0], SLOT, out);
    expect(out.vx).toBe(0);
  });
});

describe('volleys at r = 0 (story 001)', () => {
  it('one lantern per volley, gap_start_s apart', () => {
    expect(volleySize(0, cfg)).toBe(1);
    expect(volleyGap(0, cfg)).toBe(cfg.gapStartS);
  });
});

// ---- Story 002: firecracker hazard ------------------------------------------------------------
import {
  firecrackerChance, halfAngle, hitRadiusFracFor, pickKind, slotFor,
} from '../../src/game/rules';

describe('firecracker chance (brief: 0 before start, then lerp p_start..p_cap)', () => {
  it('is 0 before firecracker_start_s', () => {
    expect(firecrackerChance(0, cfg)).toBe(0);
    expect(firecrackerChance(cfg.firecrackerStartS - 0.01, cfg)).toBe(0);
  });
  it('starts at p_start and caps at p_cap at ramp_seconds and beyond', () => {
    expect(firecrackerChance(cfg.firecrackerStartS, cfg)).toBeCloseTo(cfg.firecrackerPStart, 9);
    expect(firecrackerChance(cfg.rampSeconds, cfg)).toBeCloseTo(cfg.firecrackerPCap, 9);
    expect(firecrackerChance(cfg.rampSeconds * 3, cfg)).toBeCloseTo(cfg.firecrackerPCap, 9);
  });
  it('is the midpoint halfway between start and ramp_seconds', () => {
    const mid = (cfg.firecrackerStartS + cfg.rampSeconds) / 2;
    expect(firecrackerChance(mid, cfg)).toBeCloseTo((cfg.firecrackerPStart + cfg.firecrackerPCap) / 2, 9);
  });
});

describe('pickKind (volley rules)', () => {
  const always = () => 0; // rng that always rolls a firecracker when one is allowed
  const late = cfg.rampSeconds + 10;
  it('the first object of a volley is always a lantern', () => {
    expect(pickKind(always, late, 0, 0, cfg)).toBe('lantern');
  });
  it('never a firecracker before firecracker_start_s, and draws no rng then', () => {
    let draws = 0;
    const counting = () => { draws++; return 0; };
    for (let i = 1; i < 6; i++) expect(pickKind(counting, cfg.firecrackerStartS - 1, i, 0, cfg)).toBe('lantern');
    expect(draws).toBe(0);
  });
  it('at most firecracker_per_volley_max per volley', () => {
    let crackers = 0;
    for (let i = 0; i < 10; i++) if (pickKind(always, late, i, crackers, cfg) === 'firecracker') crackers++;
    expect(crackers).toBe(cfg.firecrackerPerVolleyMax);
  });
  it('rolls against the chance: just below p is a firecracker, at p is a lantern', () => {
    const p = firecrackerChance(late, cfg);
    expect(pickKind(() => p - 1e-6, late, 1, 0, cfg)).toBe('firecracker');
    expect(pickKind(() => p, late, 1, 0, cfg)).toBe('lantern');
  });
  it('over many seeded volleys the rate is near the cap, and no volley breaks the rules', () => {
    const rng = makeRng(11);
    let crackers = 0, eligible = 0;
    for (let v = 0; v < 4000; v++) {
      let inVolley = 0;
      for (let i = 0; i < cfg.volleyMax; i++) {
        const k = pickKind(rng, late, i, inVolley, cfg);
        if (i === 0) expect(k).toBe('lantern');
        if (inVolley < cfg.firecrackerPerVolleyMax && i > 0) eligible++;
        if (k === 'firecracker') { inVolley++; crackers++; }
      }
      expect(inVolley).toBeLessThanOrEqual(cfg.firecrackerPerVolleyMax);
    }
    expect(crackers / eligible).toBeGreaterThan(cfg.firecrackerPCap - 0.02);
    expect(crackers / eligible).toBeLessThan(cfg.firecrackerPCap + 0.02);
  });
});

describe('firecracker cut and miss', () => {
  it('uses firecracker_hit_radius_frac and firecracker_slot', () => {
    expect(hitRadiusFracFor('firecracker', cfg)).toBe(cfg.firecrackerHitRadiusFrac);
    expect(hitRadiusFracFor('lantern', cfg)).toBe(cfg.hitRadiusFrac);
    expect(slotFor('firecracker', cfg)).toBe(cfg.firecrackerSlot);
    expect(slotFor('lantern', cfg)).toBe(cfg.lanternSlot);
  });
  it('a firecracker is cut within its own (tighter) radius only', () => {
    const s = cfg.firecrackerSlot, r = cfg.firecrackerHitRadiusFrac * s, fast = cfg.minCutSpeed + 1;
    expect(isCut(fast, cfg.minCutSpeed, 100, 300 - r + 1, 500, 300 - r + 1, 300, 300, s, hitRadiusFracFor('firecracker', cfg))).toBe(true);
    expect(isCut(fast, cfg.minCutSpeed, 100, 300 - r - 1, 500, 300 - r - 1, 300, 300, s, hitRadiusFracFor('firecracker', cfg))).toBe(false);
  });
  it('a firecracker falling off-screen never costs a life', () => {
    expect(costsLife('firecracker')).toBe(false);
    for (const h of HEIGHTS) expect(isMissed('firecracker', false, 500, h + cfg.firecrackerSlot, h, cfg.firecrackerSlot)).toBe(false);
  });
});

describe('half angle (story 001 fix)', () => {
  it('is 0 at the cut and grows from age, in opposite directions for opposite spins', () => {
    expect(halfAngle(cfg.halfSpinDps, 0)).toBe(0);
    expect(halfAngle(-cfg.halfSpinDps, 0.5)).toBe(-halfAngle(cfg.halfSpinDps, 0.5));
  });
});

// ---- Story 003: combo bonus, stroke state machine, koi; story 004: paceAt -----------------------
import {
  comboBonus, cutScore, frameDt, koiAllowed, newStroke, paceAt, rollKoi, strokeBegin, strokeCut,
  strokeEnd, strokeFast, strokeIdle,
} from '../../src/game/rules';

describe('combo bonus (brief: step x (n-2)(n-1)/2 for n >= combo_min)', () => {
  it('matches the brief table', () => {
    const table: [number, number][] = [[0, 0], [1, 0], [2, 0], [3, 2], [4, 6], [5, 12], [6, 20]];
    for (const [n, bonus] of table) expect(comboBonus(n, cfg)).toBe(bonus);
  });
  it('pays nothing below combo_min', () => {
    expect(comboBonus(cfg.comboMin - 1, cfg)).toBe(0);
  });
});

describe('stroke state machine', () => {
  const IDLE = cfg.strokeIdleMs;
  it('counts lantern and koi cuts and pays the bonus at the end', () => {
    const s = newStroke();
    strokeBegin(s, 0);
    strokeCut(s, 'lantern'); strokeCut(s, 'koi'); strokeCut(s, 'lantern');
    expect(s.n).toBe(3);
    expect(strokeEnd(s, cfg)).toBe(2);
    expect(s.phase).toBe('idle');
    expect(strokeEnd(s, cfg)).toBe(0); // ending an idle stroke pays nothing
  });
  it('ends by idle only after stroke_idle_ms below min_cut_speed', () => {
    const s = newStroke();
    strokeBegin(s, 1000);
    strokeFast(s, 1050);
    expect(strokeIdle(s, 1050 + IDLE, cfg)).toBe(false);
    expect(strokeIdle(s, 1050 + IDLE + 1, cfg)).toBe(true);
    strokeEnd(s, cfg);
    expect(strokeIdle(s, 1050 + IDLE * 10, cfg)).toBe(false); // idle phase never ends again
  });
  it('a fast sample starts a new stroke when idle, with n reset', () => {
    const s = newStroke();
    strokeFast(s, 500);
    expect(s.phase).toBe('active');
    expect(s.n).toBe(0);
    expect(s.lastFastMs).toBe(500);
  });
  it('a firecracker in the stroke voids the bonus but not the count', () => {
    const s = newStroke();
    strokeBegin(s, 0);
    for (let i = 0; i < 4; i++) strokeCut(s, 'lantern');
    strokeCut(s, 'firecracker');
    expect(s.n).toBe(4);
    expect(strokeEnd(s, cfg)).toBe(0);
  });
  it('cuts outside a stroke do not count', () => {
    const s = newStroke();
    strokeCut(s, 'lantern');
    expect(s.n).toBe(0);
  });
});

describe('koi', () => {
  it('is never allowed before koi_start_s', () => {
    expect(koiAllowed(cfg.koiStartS - 0.01, -1, cfg)).toBe(false);
    expect(koiAllowed(cfg.koiStartS, -1, cfg)).toBe(true);
  });
  it('keeps koi_min_gap_s between two koi', () => {
    const last = cfg.koiStartS + 1;
    expect(koiAllowed(last + cfg.koiMinGapS - 0.01, last, cfg)).toBe(false);
    expect(koiAllowed(last + cfg.koiMinGapS, last, cfg)).toBe(true);
  });
  it('rolls koi_chance only while allowed, and spawns at most one per gap', () => {
    let draws = 0;
    const always = () => { draws++; return 0; };
    expect(rollKoi(always, 0, -1, cfg)).toBe(false);
    expect(draws).toBe(0);
    let last = -1, count = 0;
    for (let t = cfg.koiStartS; t < cfg.koiStartS + 3 * cfg.koiMinGapS; t += 0.1) {
      if (rollKoi(always, t, last, cfg)) { if (last >= 0) expect(t - last).toBeGreaterThanOrEqual(cfg.koiMinGapS); last = t; count++; }
    }
    expect(count).toBe(3);
    expect(rollKoi(() => cfg.koiChance, cfg.koiStartS, -1, cfg)).toBe(false); // rng >= chance
  });
  it('pays score_koi, uses koi_slot, and never costs a life', () => {
    expect(cutScore('koi', cfg)).toBe(cfg.scoreKoi);
    expect(cutScore('lantern', cfg)).toBe(cfg.scoreLantern);
    expect(slotFor('koi', cfg)).toBe(cfg.koiSlot);
    expect(costsLife('koi')).toBe(false);
  });
});

describe('paceAt (story 004: the brief ramp)', () => {
  const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 9);
  it('t = 0: one object, gap_start_s, no firecrackers', () => {
    const p = paceAt(0, cfg);
    expect(p.size).toBe(1); close(p.gap, cfg.gapStartS); expect(p.crackerP).toBe(0);
  });
  it('t = 30: size 2, firecrackers start at p_start', () => {
    const p = paceAt(30, cfg), r = 30 / cfg.rampSeconds;
    expect(p.size).toBe(1 + Math.floor(r * (cfg.volleyMax - 1)));
    expect(p.size).toBe(2);
    close(p.gap, cfg.gapStartS + (cfg.gapMinS - cfg.gapStartS) * r);
    close(p.crackerP, cfg.firecrackerPStart);
  });
  it('t = 60: size 4', () => {
    const p = paceAt(60, cfg);
    expect(p.size).toBe(4);
    close(p.crackerP, cfg.firecrackerPStart + (cfg.firecrackerPCap - cfg.firecrackerPStart) * (30 / (cfg.rampSeconds - 30)));
  });
  it('t = 80 and t = 200: full ramp (size 6, gap_min_s, cap)', () => {
    for (const t of [80, 200]) {
      const p = paceAt(t, cfg);
      expect(p.size).toBe(6); close(p.gap, cfg.gapMinS); close(p.crackerP, cfg.firecrackerPCap);
    }
  });
  it('gap 1.6 -> 0.7 and chance never decrease/increase the wrong way', () => {
    let prev = paceAt(0, cfg);
    close(prev.gap, 1.6); close(paceAt(80, cfg).gap, 0.7);
    for (let t = 1; t <= 200; t++) {
      const p = paceAt(t, cfg);
      expect(p.gap).toBeLessThanOrEqual(prev.gap + 1e-12);
      expect(p.size).toBeGreaterThanOrEqual(prev.size);
      expect(p.crackerP).toBeGreaterThanOrEqual(prev.crackerP);
      prev = p;
    }
  });
  it('writes into out without allocating', () => {
    const out = { gap: 0, size: 0, crackerP: 0 };
    expect(paceAt(40, cfg, out)).toBe(out);
  });
  it('frameDt caps a long frame at max_frame_ms (t counts only running time)', () => {
    expect(frameDt(FRAME_MS, cfg)).toBeCloseTo(FRAME_MS / 1000, 12);
    expect(frameDt(60_000, cfg)).toBe(cfg.maxFrameMs / 1000);
    expect(frameDt(-5, cfg)).toBe(0);
  });
});
