// Rare Answer Dive tuning numbers, from design/game-brief.md. Rules read these; play may too.

export const CFG = {
  /** Canvas width the rules lay out for (kit W). */
  width: 720,

  // Round shape
  promptsPerRound: 5,
  introSec: 1.5,
  promptSec: 12.0,
  diveSec: 1.5, // transition between prompts
  sinkingSec: 0.6, // after the 3rd wrong tap, before the round is over
  timerRedSec: 3.0, // last seconds of the prompt timer shown red

  // Per prompt bubble mix
  bubblesPerPrompt: 12,
  spawnEverySec: 1.0,
  pick: { common: 3, uncommon: 2, rare: 1, decoy: 6 },
  /** Decoys come from a window of this many, sliding from obvious (prompt 1) to near-miss (prompt 5). */
  decoyWindow: 7,
  /** Spawn slots the rare answer may never take: the first 3 and the last 1. */
  rareBannedSlots: [0, 1, 2, 11],
  /** Longest allowed run of same-tier neighbours in the spawn order. */
  maxTierRun: 2,

  // Bubbles (px, px/s, s)
  bubbleMarginX: 110,
  bubbleMinGapX: 160,
  spawnBelow: 90, // spawn y = H + 90
  escapeAbove: -90, // escape at y < -90
  riseBase: 170,
  risePerPrompt: 25,
  rareRiseMul: 1.5,
  swayAmp: 30,
  swayPeriod: 2.4,
  bubbleDiameter: 150,
  rareDiameter: 124,
  hitPad: 12, // hit radius = display radius + 12

  // Scoring (metres)
  depth: { common: 20, uncommon: 50, rare: 120 },
  streakStep: 0.1,
  streakCap: 5, // multiplier 1 + 0.1 * min(streak - 1, 5): x1.5 at streak 6+
  cleanDiveBonus: 50,
  hearts: 3,

  // Gems
  gemEvery: 250,
  gemBonus: 100,
  gemSize: 96,
  gemCrossSec: 4.0,
  gemHitRadius: 70,
  gemYFrac: 0.5,
  gemMaxQueued: 1,

  // Sub
  subYFrac: 0.22,
  lampSize: 96,
  sinkTweenMs: 600,
  darkAtDepth: 1500,
} as const;

export type Tier = 'common' | 'uncommon' | 'rare' | 'decoy';
