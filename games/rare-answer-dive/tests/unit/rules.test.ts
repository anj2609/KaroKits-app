import { describe, expect, it } from 'vitest';
import { CFG } from '../../src/game/config';
import { QUESTIONS } from '../../src/questions';
import {
  answerGain, buildPrompt, createRound, decoyPool, makeRng, orderOk, pickQuestions, publicState,
  riseSpeed, step, streakMultiplier, tap, type RoundState,
} from '../../src/game/rules';

const H = 1280;

/** Runs the round until a prompt is live with at least `n` bubbles on screen. */
function toBubbles(s: RoundState, n = 1): void {
  for (let k = 0; k < 2000 && !(s.phase === 'prompt' && s.bubbles.length >= n); k++) step(s, 1 / 60);
}

function tapTier(s: RoundState, want: (t: string) => boolean) {
  for (let k = 0; k < 2000; k++) {
    const b = s.bubbles.find(x => want(x.tier));
    if (b) return { b, r: tap(s, b.x, b.y) };
    step(s, 1 / 60);
  }
  throw new Error('no bubble of that tier');
}

describe('question bank', () => {
  it('has 40 prompts, each with enough answers and decoys, words at most 12 characters', () => {
    expect(QUESTIONS.length).toBe(40);
    for (const q of QUESTIONS) {
      expect(q.prompt.startsWith('Name ')).toBe(true);
      expect(q.common.length, q.prompt).toBeGreaterThanOrEqual(8);
      expect(q.uncommon.length, q.prompt).toBeGreaterThanOrEqual(5);
      expect(q.rare.length, q.prompt).toBeGreaterThanOrEqual(3);
      expect(q.decoys.length, q.prompt).toBeGreaterThanOrEqual(10);
      const all = [...q.common, ...q.uncommon, ...q.rare, ...q.decoys];
      for (const w of all) expect(w.length, `${q.prompt}: ${w}`).toBeLessThanOrEqual(12);
      const lower = all.map(w => w.toLowerCase());
      expect(new Set(lower).size, `${q.prompt} has a word twice`).toBe(lower.length);
    }
    expect(new Set(QUESTIONS.map(q => q.prompt)).size).toBe(40);
  });
});

describe('round generation', () => {
  it('picks 5 different prompts', () => {
    const qs = pickQuestions(makeRng(7));
    expect(qs.length).toBe(5);
    expect(new Set(qs.map(q => q.prompt)).size).toBe(5);
  });

  it('builds 12 bubbles: 3 common, 2 uncommon, 1 rare, 6 decoys, rare never early or last, no run over 2', () => {
    const rnd = makeRng(3);
    for (let k = 0; k < 300; k++) {
      const q = QUESTIONS[k % QUESTIONS.length];
      const p = buildPrompt(q, k % 5, rnd);
      const count = (t: string) => p.answers.filter(a => a.tier === t).length;
      expect(p.answers.length).toBe(12);
      expect([count('common'), count('uncommon'), count('rare'), count('decoy')]).toEqual([3, 2, 1, 6]);
      expect(orderOk(p.answers.map(a => a.tier))).toBe(true);
      const ri = p.answers.findIndex(a => a.tier === 'rare');
      expect([0, 1, 2, 11]).not.toContain(ri);
      for (const a of p.answers) {
        const list = a.tier === 'decoy' ? q.decoys : q[a.tier];
        expect(list).toContain(a.word);
      }
      expect(new Set(p.answers.map(a => a.word)).size).toBe(12);
    }
  });

  it('decoys slide from obvious (prompt 1) to near-miss (prompt 5)', () => {
    const q = QUESTIONS[0];
    expect(decoyPool(q, 0)).toEqual(q.decoys.slice(0, CFG.decoyWindow));
    expect(decoyPool(q, 4)).toEqual(q.decoys.slice(q.decoys.length - CFG.decoyWindow));
  });

  it('orderOk rejects runs of 3 and early rares', () => {
    expect(orderOk(['decoy', 'decoy', 'decoy', 'common'])).toBe(false);
    expect(orderOk(['rare', 'common', 'decoy'])).toBe(false);
    expect(orderOk(['decoy', 'decoy', 'common', 'decoy', 'decoy'])).toBe(true);
  });
});

describe('scoring', () => {
  it('streak multiplier grows 0.1 per tap and caps at x1.5', () => {
    expect(streakMultiplier(1)).toBe(1);
    expect(streakMultiplier(2)).toBeCloseTo(1.1);
    expect(streakMultiplier(6)).toBeCloseTo(1.5);
    expect(streakMultiplier(20)).toBeCloseTo(1.5);
  });

  it('gains by rarity, rounded to whole metres', () => {
    expect(answerGain('common', 1)).toBe(20);
    expect(answerGain('uncommon', 1)).toBe(50);
    expect(answerGain('rare', 1)).toBe(120);
    expect(answerGain('common', 3)).toBe(24);
    expect(answerGain('rare', 6)).toBe(180);
    expect(answerGain('uncommon', 4)).toBe(65);
  });

  it('a valid tap sinks the sub, builds the streak and pops the bubble for good', () => {
    const s = createRound(11, H);
    const { b, r } = tapTier(s, t => t !== 'decoy');
    expect(r.kind).toBe('valid');
    expect(s.depth).toBe(CFG.depth[b.tier as 'common']);
    expect(s.score).toBe(s.depth);
    expect(s.streak).toBe(1);
    expect(s.bubbles.find(x => x.id === b.id)).toBeUndefined();
    expect(tap(s, b.x, b.y).kind === 'valid' && s.depth > CFG.depth[b.tier as 'common'] ? 'twice' : 'once').toBe('once');
  });

  it('a decoy costs a heart, resets the streak and never changes depth', () => {
    const s = createRound(5, H);
    tapTier(s, t => t !== 'decoy');
    const depth = s.depth;
    const { r } = tapTier(s, t => t === 'decoy');
    expect(r.kind).toBe('decoy');
    expect(s.hearts).toBe(2);
    expect(s.streak).toBe(0);
    expect(s.depth).toBe(depth);
  });

  it('tapping empty water does nothing', () => {
    const s = createRound(5, H);
    toBubbles(s);
    const before = JSON.stringify(publicState(s));
    expect(tap(s, 20, 20).kind).toBe('none');
    expect(JSON.stringify(publicState(s))).toBe(before);
  });

  it('every 250 m a gem drifts across; tapping it gives +100 m; at most one queued', () => {
    const s = createRound(9, H);
    toBubbles(s);
    s.depth = 240;
    const { r } = tapTier(s, t => t !== 'decoy');
    expect(r.kind).toBe('valid');
    expect(s.gem).not.toBeNull();
    expect(s.gem!.y).toBe(H * 0.5);
    s.depth = 990; // crossing 500, 750 and 1000 while a gem is out: only one queued
    const { r: r2 } = tapTier(s, t => t !== 'decoy');
    expect(r2.kind).toBe('valid');
    expect(s.gemQueued).toBe(1);
    const before = s.depth;
    const g = s.gem!;
    const gr = tap(s, g.x, g.y);
    expect(gr.kind).toBe('gem');
    expect(s.depth).toBe(before + 100);
    expect(s.gemsCollected).toBe(1);
    expect(s.gem).not.toBeNull(); // the queued one came out
    expect(s.gemQueued).toBe(0);
  });

  it('an untapped gem leaves after 4 s', () => {
    const s = createRound(9, H);
    toBubbles(s);
    s.depth = 245;
    tapTier(s, t => t !== 'decoy');
    expect(s.gem).not.toBeNull();
    step(s, 4.05);
    expect(s.gem).toBeNull();
  });
});

describe('lose condition and round end', () => {
  it('the 3rd wrong tap sinks the sub and ends the round 0.6 s later', () => {
    const s = createRound(21, H);
    tapTier(s, t => t === 'decoy');
    tapTier(s, t => t === 'decoy');
    const { r } = tapTier(s, t => t === 'decoy');
    expect(r.kind === 'decoy' && r.sinking).toBe(true);
    expect(s.phase).toBe('sinking');
    expect(s.bubbles.length).toBe(0);
    expect(s.over).toBe(false);
    step(s, 0.5);
    expect(s.over).toBe(false);
    step(s, 0.15);
    expect(s.over).toBe(true);
    expect(s.endReason).toBe('hearts');
    expect(s.cleanDive).toBe(false);
  });

  it('surviving 5 prompts with all hearts after real taps adds the +50 m clean dive', () => {
    const s = createRound(4, H);
    const { b } = tapTier(s, t => t !== 'decoy');
    const earned = CFG.depth[b.tier as 'common'];
    for (let k = 0; k < 100 * 60 && !s.over; k++) step(s, 1 / 60);
    expect(s.over).toBe(true);
    expect(s.endReason).toBe('prompts');
    expect(s.depth).toBe(earned + 50);
  });
});

describe('if the player does nothing', () => {
  it('every bubble escapes, hearts stay, the round ends after prompt 5 with depth 0', () => {
    const s = createRound(1, H);
    let escaped = 0, overAt = -1, t = 0;
    for (let k = 0; k < 75 * 1.5 * 60; k++) {
      for (const e of step(s, 1 / 60)) {
        if (e.type === 'escape') escaped++;
        if (e.type === 'over') overAt = t;
      }
      t += 1 / 60;
      expect(s.depth).toBe(0);
    }
    expect(s.over).toBe(true);
    expect(s.endReason).toBe('prompts');
    expect(s.depth).toBe(0);
    expect(s.score).toBe(0);
    expect(s.hearts).toBe(3);
    expect(s.gemsCollected).toBe(0);
    expect(s.cleanDive).toBe(false);
    expect(s.promptIndex).toBe(4);
    expect(escaped).toBeGreaterThan(0);
    expect(overAt).toBeGreaterThan(67);
    expect(overAt).toBeLessThan(69);
  });
});

describe('bubbles and difficulty', () => {
  it('rise faster each prompt (170 to 270 px/s), rare 1.5x', () => {
    expect(riseSpeed(0, 'common')).toBe(170);
    expect(riseSpeed(4, 'decoy')).toBe(270);
    expect(riseSpeed(2, 'rare')).toBe(220 * 1.5);
  });

  it('spawn every second below the screen, spaced 160+ apart, sized by tier', () => {
    const s = createRound(8, H);
    const xs: number[] = [];
    for (let k = 0; k < 20 * 60; k++) {
      for (const e of step(s, 1 / 60)) {
        if (e.type !== 'spawn') continue;
        const b = e.bubble;
        expect(b.y).toBe(H + 90);
        expect(b.baseX).toBeGreaterThanOrEqual(110);
        expect(b.baseX).toBeLessThanOrEqual(610);
        expect(b.r).toBe(b.tier === 'rare' ? 62 : 75);
        expect(b.hitR).toBe(b.r + 12);
        if (xs.length && s.spawned > 1) expect(Math.abs(b.baseX - xs[xs.length - 1])).toBeGreaterThanOrEqual(160);
        xs.push(b.baseX);
      }
    }
    expect(xs.length).toBeGreaterThanOrEqual(12);
  });

  it('speeds are applied per prompt in a live round', () => {
    const s = createRound(2, H);
    const seen = new Map<number, number>();
    for (let k = 0; k < 70 * 60 && !s.over; k++) {
      for (const e of step(s, 1 / 60)) {
        if (e.type === 'spawn' && e.bubble.tier !== 'rare') seen.set(s.promptIndex, e.bubble.v);
      }
    }
    expect([...seen.entries()].sort((a, b) => a[0] - b[0]).map(e => e[1])).toEqual([170, 195, 220, 245, 270]);
  });
});

describe('determinism', () => {
  it('same seed, same round; different seed, different round', () => {
    const run = (seed: number) => {
      const s = createRound(seed, H);
      step(s, 6.3);
      return JSON.stringify({ p: s.prompts, b: publicState(s).bubbles });
    };
    expect(run(42)).toBe(run(42));
    expect(run(42)).not.toBe(run(43));
  });

  it('makeRng repeats and stays in [0, 1)', () => {
    const a = makeRng(42), b = makeRng(42);
    const xs = Array.from({ length: 100 }, () => a());
    expect(xs).toEqual(Array.from({ length: 100 }, () => b()));
    expect(xs.every(x => x >= 0 && x < 1)).toBe(true);
  });
});
