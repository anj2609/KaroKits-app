import { describe, expect, it } from 'vitest';
import { cropFor, drop, fitZoom, makeRng, overlap, points, skyAt, slide, speed, type Tuning } from '../../src/game/rules';

/** A fixed tuning fixture, so the tests do not move when data/config.json is re-tuned. */
const T: Tuning = {
  startWidth: 400, perfectTolerance: 6, perfectGrow: 20, perfectsToGrow: 3,
  speedStart: 300, speedPerBlock: 10, speedMax: 700, perfectBonus: 1, minOverlap: 1,
};
const below = { x: 100, w: 400 };

describe('seeded rng', () => {
  it('repeats for the same seed and stays in [0, 1)', () => {
    const a = makeRng(42), b = makeRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
  });
});

describe('drop', () => {
  it('cuts the right overhang and keeps the overlap', () => {
    const r = drop(below, { x: 150, w: 400 }, 2, T);
    expect(r.kind).toBe('cut');
    if (r.kind !== 'cut') return;
    expect(r.placed).toEqual({ x: 150, w: 350 });
    expect(r.cut).toEqual({ x: 500, w: 50 });
    expect(r.combo).toBe(0);
  });
  it('cuts the left overhang', () => {
    const r = drop(below, { x: 40, w: 400 }, 0, T);
    if (r.kind !== 'cut') throw new Error(r.kind);
    expect(r.placed).toEqual({ x: 100, w: 340 });
    expect(r.cut).toEqual({ x: 40, w: 60 });
  });
  it('placed + cut always add up to the dropped block', () => {
    for (const x of [-250, -100, 0, 107, 300, 499]) {
      const r = drop(below, { x, w: 400 }, 0, T);
      if (r.kind === 'cut') expect(r.placed.w + r.cut.w).toBeCloseTo(400, 9);
    }
  });
  it('within the tolerance is perfect: snaps onto the block below and adds to the combo', () => {
    const r = drop(below, { x: 106, w: 400 }, 0, T);
    expect(r).toMatchObject({ kind: 'perfect', placed: { x: 100, w: 400 }, combo: 1, grew: false });
    expect(drop(below, { x: 94, w: 400 }, 0, T).kind).toBe('perfect');
    expect(drop(below, { x: 107, w: 400 }, 0, T).kind).toBe('cut');
  });
  it('every third perfect in a row grows the block, centred, capped at the start width', () => {
    const narrow = { x: 200, w: 200 };
    const r = drop(narrow, { x: 202, w: 200 }, 2, T);
    expect(r).toMatchObject({ kind: 'perfect', combo: 3, grew: true, placed: { x: 190, w: 220 } });
    const nearFull = { x: 100, w: 390 };
    const capped = drop(nearFull, { x: 100, w: 390 }, 5, T);
    expect(capped).toMatchObject({ grew: true, placed: { w: 400, x: 95 } });
    const full = drop(below, { x: 100, w: 400 }, 2, T);
    expect(full).toMatchObject({ grew: false, placed: { w: 400 } });
  });
  it('no overlap, or under 1 px, is a miss', () => {
    expect(drop(below, { x: 500, w: 400 }, 4, T).kind).toBe('miss');
    expect(drop(below, { x: -300, w: 400 }, 0, T).kind).toBe('miss');
    expect(drop(below, { x: 499.5, w: 400 }, 0, T).kind).toBe('miss');
    expect(overlap(below, { x: 499, w: 400 })).toBe(1);
    expect(drop(below, { x: 499, w: 400 }, 0, T).kind).toBe('cut');
  });
});

describe('score and speed', () => {
  it('scores 1 a block, 1 + bonus on a perfect whatever the combo, 0 on a miss', () => {
    expect(points(drop(below, { x: 150, w: 400 }, 0, T), T)).toBe(1);
    expect(points(drop(below, { x: 100, w: 400 }, 2, T), T)).toBe(2);
    expect(points(drop(below, { x: 100, w: 400 }, 0, T), T)).toBe(2);
    expect(points(drop(below, { x: 900, w: 400 }, 2, T), T)).toBe(0);
  });
  it('speeds up with height and stops at the cap', () => {
    expect(speed(0, T)).toBe(300);
    expect(speed(10, T)).toBe(400);
    expect(speed(1000, T)).toBe(700);
  });
});

describe('slide', () => {
  it('moves by speed x dt', () => {
    expect(slide(100, 1, 300, 0.1, 0, 500)).toEqual({ x: 130, dir: 1 });
    expect(slide(100, -1, 300, 0.1, 0, 500)).toEqual({ x: 70, dir: -1 });
  });
  it('bounces off both ends without leaving the range', () => {
    expect(slide(490, 1, 300, 0.1, 0, 500)).toEqual({ x: 480, dir: -1 });
    expect(slide(10, -1, 300, 0.1, 0, 500)).toEqual({ x: 20, dir: 1 });
    const r = slide(250, 1, 10000, 1, 0, 500);
    expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x).toBeLessThanOrEqual(500);
  });
});

describe('sky', () => {
  const stops = [
    { height: 0, top: '#000000', bottom: '#ffffff' },
    { height: 10, top: '#ff0000', bottom: '#0000ff' },
  ];
  it('holds the end colours outside the stops and blends between', () => {
    expect(skyAt(-5, stops)).toEqual({ top: 0x000000, bottom: 0xffffff });
    expect(skyAt(50, stops)).toEqual({ top: 0xff0000, bottom: 0x0000ff });
    expect(skyAt(5, stops)).toEqual({ top: 0x800000, bottom: 0x8080ff });
  });
});

describe('skin crop and zoom', () => {
  it('shows the centred share of the skin a narrower block has: crop, never squash', () => {
    expect(cropFor(400, 400, 512)).toEqual({ x: 0, w: 512 });
    expect(cropFor(200, 400, 512)).toEqual({ x: 128, w: 256 });
    expect(cropFor(0, 400, 512).w).toBe(1);
  });
  it('zooms out to fit the tower, never in, never past the floor', () => {
    expect(fitZoom(500, 1280, 200)).toBe(1);
    expect(fitZoom(2360, 1280, 200)).toBe(0.5);
    expect(fitZoom(100000, 1280, 200)).toBe(0.2);
  });
});
