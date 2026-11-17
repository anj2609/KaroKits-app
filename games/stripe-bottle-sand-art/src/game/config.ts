// Tuning numbers from design/game-brief.md.
export const COLOR_IDS = ['coral', 'sun', 'sea', 'leaf', 'lilac'] as const;
export type ColorId = (typeof COLOR_IDS)[number];
export const MUD = 'mud' as const;

export const COLOR_HEX: Record<ColorId, number> = {
  coral: 0xe8604c,
  sun: 0xf4c542,
  sea: 0x2ba8b8,
  leaf: 0x6dbe6a,
  lilac: 0x9b6bc4,
};
export const MUD_HEX = 0x7a6652;
/** Pattern mark per colour so colour is never the only cue. */
export const COLOR_MARK: Record<ColorId, 'dot' | 'wave' | 'diamond' | 'bar' | 'star'> = {
  coral: 'dot',
  sun: 'wave',
  sea: 'diamond',
  leaf: 'bar',
  lilac: 'star',
};

export const CONFIG = {
  levels: 20,
  pourMs: 700,
  emptyMs: 600,
  returnMs: 200,
  hintIdleMs: 10000,
  snapRadius: 90,
  cleanBase: 100,
  streakStep: 25,
  streakCap: 100,
  fullClean: 300,
  fullMud: 100,
  giftBonus: 50,
  maxStars: 3,
  noRepeatUntilLevel: 8,
};

/** Bottles B, stripes per bottle N, colours C for a level (1-based). */
export function levelParams(level: number): { bottles: number; n: number; colors: number } {
  const l = Math.max(1, Math.min(CONFIG.levels, Math.floor(level)));
  if (l <= 3) return { bottles: 1, n: 3, colors: 3 };
  if (l <= 8) return { bottles: 1, n: 4, colors: l <= 5 ? 3 : 4 };
  if (l <= 14) return { bottles: 2, n: 4, colors: 4 };
  return { bottles: 3, n: 5, colors: 5 };
}
