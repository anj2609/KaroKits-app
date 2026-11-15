// Rare Answer Dive rules: plain TypeScript, no Phaser, so Vitest runs them in Node.
// A round: 1.5 s intro, then 5 prompts of 12 s (a 1.5 s dive between them). Each prompt spawns 12
// answer bubbles (3 common, 2 uncommon, 1 rare, 6 decoys) that rise and escape. Depth (the score)
// only ever changes on a tap: valid answers sink the sub, decoys cost a heart, every 250 m a gem
// drifts across for +100 m. The round ends after prompt 5 or on the 3rd wrong tap.
//
// The play scene owns a RoundState from createRound(), calls step(state, dtSeconds) from update()
// and tap(state, x, y) on pointer down, and reacts to the returned events with its juice.

import { CFG, type Tier } from './config';
import { QUESTIONS, type Question } from '../questions';

export type { Tier } from './config';

// ---------- seeded random ----------

function mulberry(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) >>> 0;
  let t = s.rng;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Seeded random in [0, 1): gameplay never calls Math.random (mulberry32). */
export function makeRng(seed: number): () => number {
  const s = { rng: seed >>> 0 };
  return () => mulberry(s);
}

/** Seconds left of a span that started at `start` ms and lasts `seconds`. */
export function timeLeft(start: number, now: number, seconds: number): number {
  return Math.max(0, seconds - (now - start) / 1000);
}

function shuffle<T>(arr: readonly T[], rnd: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------- prompts ----------

export interface Answer {
  word: string;
  tier: Tier;
}

export interface RoundPrompt {
  text: string;
  /** The 12 answers in spawn order. */
  answers: Answer[];
}

/** 5 different questions from the bank, shuffled. */
export function pickQuestions(rnd: () => number, bank: readonly Question[] = QUESTIONS, n: number = CFG.promptsPerRound): Question[] {
  return shuffle(bank, rnd).slice(0, n);
}

/** The decoy pool for prompt index i: a window sliding from obvious (i = 0) to near-miss (i = 4). */
export function decoyPool(q: Question, i: number): string[] {
  const n = q.decoys.length;
  const size = Math.min(n, CFG.decoyWindow);
  const last = Math.max(1, CFG.promptsPerRound - 1);
  const start = Math.round((Math.min(Math.max(i, 0), last) / last) * (n - size));
  return q.decoys.slice(start, start + size);
}

/** True when a spawn order keeps the rare out of the banned slots and has no same-tier run over 2. */
export function orderOk(tiers: readonly Tier[]): boolean {
  const banned: readonly number[] = CFG.rareBannedSlots;
  for (let i = 0; i < tiers.length; i++) {
    if (tiers[i] === 'rare' && banned.includes(i)) return false;
  }
  let run = 1;
  for (let i = 1; i < tiers.length; i++) {
    run = tiers[i] === tiers[i - 1] ? run + 1 : 1;
    if (run > CFG.maxTierRun) return false;
  }
  return true;
}

// A safe order used only if shuffling keeps failing (it practically never does).
const FALLBACK: Tier[] = ['decoy', 'common', 'decoy', 'uncommon', 'decoy', 'rare', 'common', 'decoy', 'uncommon', 'decoy', 'common', 'decoy'];

/** One prompt's 12 answers: 3 common, 2 uncommon, 1 rare, 6 decoys, in a valid spawn order. */
export function buildPrompt(q: Question, index: number, rnd: () => number): RoundPrompt {
  const words: Record<Tier, string[]> = {
    common: shuffle(q.common, rnd).slice(0, CFG.pick.common),
    uncommon: shuffle(q.uncommon, rnd).slice(0, CFG.pick.uncommon),
    rare: shuffle(q.rare, rnd).slice(0, CFG.pick.rare),
    decoy: shuffle(decoyPool(q, index), rnd).slice(0, CFG.pick.decoy),
  };
  const base: Tier[] = [];
  (Object.keys(words) as Tier[]).forEach(t => words[t].forEach(() => base.push(t)));
  let order: Tier[] | null = null;
  for (let k = 0; k < 400 && !order; k++) {
    const o = shuffle(base, rnd);
    if (orderOk(o)) order = o;
  }
  if (!order) order = FALLBACK.slice();
  const next: Record<Tier, number> = { common: 0, uncommon: 0, rare: 0, decoy: 0 };
  return { text: q.prompt, answers: order.map(tier => ({ word: words[tier][next[tier]++], tier })) };
}

// ---------- scoring ----------

/** Streak multiplier: 1 + 0.1 x min(streak - 1, 5) (streak 6+ = x1.5). */
export function streakMultiplier(streak: number): number {
  return 1 + CFG.streakStep * Math.min(Math.max(streak - 1, 0), CFG.streakCap);
}

/** Metres a valid tap of this tier earns at this streak (the streak including this tap). */
export function answerGain(tier: Exclude<Tier, 'decoy'>, streak: number): number {
  return Math.round(CFG.depth[tier] * streakMultiplier(streak));
}

/** Rise speed (px/s) for prompt index i (0..4); rare bubbles rise 1.5x faster. */
export function riseSpeed(promptIndex: number, tier: Tier): number {
  const v = CFG.riseBase + CFG.risePerPrompt * promptIndex;
  return tier === 'rare' ? v * CFG.rareRiseMul : v;
}

// ---------- round state ----------

export interface Bubble {
  id: number;
  word: string;
  tier: Tier;
  /** Current centre. */
  x: number;
  y: number;
  /** Sway centre line. */
  baseX: number;
  /** Seconds alive (drives the sway). */
  age: number;
  /** Display radius (diameter / 2) and hit radius (display + 12). */
  r: number;
  hitR: number;
  /** Rise speed px/s. */
  v: number;
}

export interface Gem {
  x: number;
  y: number;
  dir: 1 | -1;
  age: number;
}

export type Phase = 'intro' | 'prompt' | 'dive' | 'sinking' | 'over';

export interface RoundState {
  W: number;
  H: number;
  seed: number;
  rng: number;
  phase: Phase;
  /** Seconds in the current phase. */
  phaseTime: number;
  prompts: RoundPrompt[];
  promptIndex: number;
  promptText: string;
  promptTimeLeft: number;
  spawned: number;
  lastX: number | null;
  bubbles: Bubble[];
  nextId: number;
  /** Score = depth in metres. */
  depth: number;
  score: number;
  hearts: number;
  streak: number;
  bestStreak: number;
  validTaps: number;
  wrongTaps: number;
  raresFound: number;
  gemsCollected: number;
  nextMilestone: number;
  gem: Gem | null;
  gemQueued: number;
  cleanDive: boolean;
  over: boolean;
  endReason: 'prompts' | 'hearts' | null;
}

export type RoundEvent =
  | { type: 'promptStart'; index: number; text: string }
  | { type: 'spawn'; bubble: Bubble }
  | { type: 'escape'; bubble: Bubble }
  | { type: 'promptEnd'; index: number; faded: Bubble[] }
  | { type: 'gemSpawn'; gem: Gem }
  | { type: 'gemGone'; gem: Gem }
  | { type: 'clean'; gain: number }
  | { type: 'over'; depth: number; reason: 'prompts' | 'hearts' };

export type TapResult =
  | { kind: 'none' }
  | { kind: 'valid'; bubble: Bubble; gain: number; streak: number; events: RoundEvent[] }
  | { kind: 'decoy'; bubble: Bubble; hearts: number; sinking: boolean; faded: Bubble[] }
  | { kind: 'gem'; gem: Gem; gain: number; events: RoundEvent[] };

/** A new round for a canvas H tall (W = 720). Same seed, same round. */
export function createRound(seed: number, H: number, W: number = CFG.width): RoundState {
  const s: RoundState = {
    W, H, seed, rng: seed >>> 0,
    phase: 'intro', phaseTime: 0,
    prompts: [], promptIndex: 0, promptText: '', promptTimeLeft: CFG.promptSec,
    spawned: 0, lastX: null, bubbles: [], nextId: 1,
    depth: 0, score: 0, hearts: CFG.hearts, streak: 0, bestStreak: 0,
    validTaps: 0, wrongTaps: 0, raresFound: 0, gemsCollected: 0,
    nextMilestone: CFG.gemEvery, gem: null, gemQueued: 0,
    cleanDive: false, over: false, endReason: null,
  };
  const rnd = () => mulberry(s);
  s.prompts = pickQuestions(rnd).map((q, i) => buildPrompt(q, i, rnd));
  s.promptText = s.prompts[0].text;
  return s;
}

/** The time left of the current prompt's timer, and whether it shows red. */
export function timerRed(s: RoundState): boolean {
  return s.phase === 'prompt' && s.promptTimeLeft <= CFG.timerRedSec;
}

function rand(s: RoundState): number {
  return mulberry(s);
}

function spawnX(s: RoundState): number {
  const lo = CFG.bubbleMarginX, hi = s.W - CFG.bubbleMarginX;
  const prev = s.lastX;
  for (let k = 0; k < 24; k++) {
    const x = lo + rand(s) * (hi - lo);
    if (prev === null || Math.abs(x - prev) >= CFG.bubbleMinGapX) return x;
  }
  // Fallback: step 160+ away from the previous x, toward the wider side.
  const p = prev as number;
  return p - lo > hi - p ? Math.max(lo, p - CFG.bubbleMinGapX - rand(s) * (p - lo - CFG.bubbleMinGapX))
    : Math.min(hi, p + CFG.bubbleMinGapX + rand(s) * (hi - p - CFG.bubbleMinGapX));
}

function spawnBubble(s: RoundState): Bubble {
  const a = s.prompts[s.promptIndex].answers[s.spawned];
  const x = spawnX(s);
  const d = a.tier === 'rare' ? CFG.rareDiameter : CFG.bubbleDiameter;
  const b: Bubble = {
    id: s.nextId++, word: a.word, tier: a.tier,
    x, y: s.H + CFG.spawnBelow, baseX: x, age: 0,
    r: d / 2, hitR: d / 2 + CFG.hitPad, v: riseSpeed(s.promptIndex, a.tier),
  };
  s.lastX = x;
  s.spawned++;
  s.bubbles.push(b);
  return b;
}

function startPrompt(s: RoundState, i: number, ev: RoundEvent[]): void {
  s.phase = 'prompt';
  s.phaseTime = 0;
  s.promptIndex = i;
  s.promptText = s.prompts[i].text;
  s.promptTimeLeft = CFG.promptSec;
  s.spawned = 0;
  ev.push({ type: 'promptStart', index: i, text: s.promptText });
}

function spawnGem(s: RoundState, ev: RoundEvent[]): void {
  const dir: 1 | -1 = rand(s) < 0.5 ? 1 : -1;
  const half = CFG.gemSize / 2;
  s.gem = { x: dir === 1 ? -half : s.W + half, y: s.H * CFG.gemYFrac, dir, age: 0 };
  ev.push({ type: 'gemSpawn', gem: s.gem });
}

/** Adds earned depth and fires gem milestones (one gem out at a time, at most one queued). */
function addDepth(s: RoundState, gain: number, ev: RoundEvent[]): void {
  s.depth += gain;
  s.score = s.depth;
  while (s.depth >= s.nextMilestone) {
    s.nextMilestone += CFG.gemEvery;
    if (!s.gem) spawnGem(s, ev);
    else s.gemQueued = Math.min(CFG.gemMaxQueued, s.gemQueued + 1);
  }
}

function finish(s: RoundState, reason: 'prompts' | 'hearts', ev: RoundEvent[]): void {
  // Clean dive: all 5 prompts survived with every heart, and the player actually dived (idle earns 0).
  if (reason === 'prompts' && s.hearts === CFG.hearts && s.validTaps > 0) {
    s.cleanDive = true;
    s.depth += CFG.cleanDiveBonus;
    s.score = s.depth;
    ev.push({ type: 'clean', gain: CFG.cleanDiveBonus });
  }
  s.phase = 'over';
  s.over = true;
  s.endReason = reason;
  s.gem = null;
  s.gemQueued = 0;
  s.promptTimeLeft = 0;
  ev.push({ type: 'over', depth: s.depth, reason });
}

function moveGem(s: RoundState, dt: number, ev: RoundEvent[]): void {
  const g = s.gem;
  if (!g) return;
  g.age += dt;
  const span = s.W + CFG.gemSize;
  g.x = g.dir === 1 ? -CFG.gemSize / 2 + (span * g.age) / CFG.gemCrossSec : s.W + CFG.gemSize / 2 - (span * g.age) / CFG.gemCrossSec;
  if (g.age >= CFG.gemCrossSec) {
    s.gem = null;
    ev.push({ type: 'gemGone', gem: g });
    if (s.gemQueued > 0) {
      s.gemQueued--;
      spawnGem(s, ev);
    }
  }
}

function stepOnce(s: RoundState, dt: number, ev: RoundEvent[]): void {
  if (s.over) return;
  s.phaseTime += dt;
  if (s.phase === 'intro') {
    if (s.phaseTime >= CFG.introSec) startPrompt(s, 0, ev);
  } else if (s.phase === 'prompt') {
    const w = (2 * Math.PI) / CFG.swayPeriod;
    for (let i = s.bubbles.length - 1; i >= 0; i--) {
      const b = s.bubbles[i];
      b.age += dt;
      b.y -= b.v * dt;
      b.x = b.baseX + CFG.swayAmp * Math.sin(w * b.age);
      if (b.y < CFG.escapeAbove) {
        s.bubbles.splice(i, 1);
        ev.push({ type: 'escape', bubble: b });
      }
    }
    // Spawn after moving, so a new bubble starts exactly at H + 90.
    while (s.spawned < CFG.bubblesPerPrompt && s.phaseTime >= s.spawned * CFG.spawnEverySec) {
      ev.push({ type: 'spawn', bubble: spawnBubble(s) });
    }
    s.promptTimeLeft = Math.max(0, CFG.promptSec - s.phaseTime);
    if (s.phaseTime >= CFG.promptSec) {
      const faded = s.bubbles;
      s.bubbles = [];
      ev.push({ type: 'promptEnd', index: s.promptIndex, faded });
      if (s.promptIndex >= s.prompts.length - 1) finish(s, 'prompts', ev);
      else {
        s.phase = 'dive';
        s.phaseTime = 0;
      }
    }
  } else if (s.phase === 'dive') {
    if (s.phaseTime >= CFG.diveSec) startPrompt(s, s.promptIndex + 1, ev);
  } else if (s.phase === 'sinking') {
    if (s.phaseTime >= CFG.sinkingSec) finish(s, 'hearts', ev);
    return;
  }
  if (!s.over) moveGem(s, dt, ev);
}

/** Advances the round by dt seconds of scene clock (split into small steps). */
export function step(s: RoundState, dt: number): RoundEvent[] {
  const ev: RoundEvent[] = [];
  let left = Math.max(0, dt);
  while (left > 1e-9 && !s.over) {
    const d = Math.min(left, 1 / 30);
    stepOnce(s, d, ev);
    left -= d;
  }
  return ev;
}

/** A tap at game coordinates: gem first, then the nearest bubble whose hit radius holds the point. */
export function tap(s: RoundState, x: number, y: number): TapResult {
  if (s.over || s.phase === 'sinking') return { kind: 'none' };
  const g = s.gem;
  if (g && Math.hypot(g.x - x, g.y - y) <= CFG.gemHitRadius) {
    const events: RoundEvent[] = [];
    s.gem = null;
    s.gemsCollected++;
    addDepth(s, CFG.gemBonus, events);
    if (!s.gem && s.gemQueued > 0) {
      s.gemQueued--;
      spawnGem(s, events);
    }
    return { kind: 'gem', gem: g, gain: CFG.gemBonus, events };
  }
  if (s.phase !== 'prompt') return { kind: 'none' };
  let best = -1, bestD = Infinity;
  for (let i = 0; i < s.bubbles.length; i++) {
    const b = s.bubbles[i];
    const d = Math.hypot(b.x - x, b.y - y);
    if (d <= b.hitR && d < bestD) {
      best = i;
      bestD = d;
    }
  }
  if (best < 0) return { kind: 'none' };
  const b = s.bubbles.splice(best, 1)[0];
  if (b.tier === 'decoy') {
    s.hearts = Math.max(0, s.hearts - 1);
    s.streak = 0;
    s.wrongTaps++;
    let faded: Bubble[] = [];
    if (s.hearts === 0) {
      faded = s.bubbles;
      s.bubbles = [];
      s.phase = 'sinking';
      s.phaseTime = 0;
    }
    return { kind: 'decoy', bubble: b, hearts: s.hearts, sinking: s.hearts === 0, faded };
  }
  s.streak++;
  s.bestStreak = Math.max(s.bestStreak, s.streak);
  s.validTaps++;
  if (b.tier === 'rare') s.raresFound++;
  const gain = answerGain(b.tier, s.streak);
  const events: RoundEvent[] = [];
  addDepth(s, gain, events);
  return { kind: 'valid', bubble: b, gain, streak: s.streak, events };
}

/** The fields the checks read from the play scene's this.state. */
export function publicState(s: RoundState) {
  return {
    depth: s.depth,
    score: s.score,
    hearts: s.hearts,
    promptIndex: s.promptIndex,
    promptTimeLeft: s.promptTimeLeft,
    bubbles: s.bubbles.map(b => ({ id: b.id, word: b.word, tier: b.tier, x: b.x, y: b.y, r: b.r, hitR: b.hitR })),
    streak: s.streak,
    phase: s.phase,
    gem: s.gem ? { x: s.gem.x, y: s.gem.y } : null,
    over: s.over,
  };
}
