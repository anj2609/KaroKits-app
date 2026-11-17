// Pure rules for Stripe Bottle Sand Art. No Phaser.
import { CONFIG, COLOR_IDS, MUD, levelParams, type ColorId } from './config';

export type Stripe = ColorId | typeof MUD;
export interface Bottle {
  target: ColorId[];
  filled: Stripe[];
  muds: number;
}
export interface State {
  level: number;
  palette: ColorId[];
  bottles: Bottle[];
  starsLeft: number;
  mudsMade: number;
  score: number;
  streak: number;
  coins: number;
  emptyUsed: boolean;
  pouring: boolean;
  pourLeft: number;
  won: boolean;
  giftTaken: boolean;
}
export interface PourResult {
  bottle: number;
  slot: number;
  clean: boolean;
  points: number;
  coin: boolean;
  full: boolean;
  won: boolean;
}

export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rnd: () => number): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Labels for a level, seeded by the level number: identical every play. */
export function generateLevel(level: number): { palette: ColorId[]; targets: ColorId[][] } {
  const { bottles, n, colors } = levelParams(level);
  const rnd = makeRng(level * 7919 + 13);
  const palette = shuffle([...COLOR_IDS], rnd).slice(0, colors);
  const noRepeat = level <= CONFIG.noRepeatUntilLevel;
  const targets: ColorId[][] = [];
  for (let b = 0; b < bottles; b++) {
    // start from a permutation so every palette colour is used (and none repeats adjacent)
    const row = shuffle(palette, rnd).slice(0, n);
    while (row.length < n) {
      const prev = row[row.length - 1];
      const pool = noRepeat ? palette.filter((c) => c !== prev) : palette;
      row.push(pool[Math.floor(rnd() * pool.length)]);
    }
    // later bottles: reshuffle the whole row for variety, keep the rule
    if (b > 0) {
      for (let tries = 0; tries < 20; tries++) {
        const r = shuffle(row, rnd);
        if (!noRepeat || r.every((c, i) => i === 0 || c !== r[i - 1])) {
          targets.push(r);
          break;
        }
        if (tries === 19) targets.push(row);
      }
    } else targets.push(row);
  }
  return { palette, targets };
}

export function newLevel(level: number): State {
  const l = Math.max(1, Math.min(CONFIG.levels, Math.floor(level)));
  const { palette, targets } = generateLevel(l);
  return {
    level: l,
    palette,
    bottles: targets.map((target) => ({ target, filled: [], muds: 0 })),
    starsLeft: CONFIG.maxStars,
    mudsMade: 0,
    score: 0,
    streak: 0,
    coins: 0,
    emptyUsed: false,
    pouring: false,
    pourLeft: 0,
    won: false,
    giftTaken: false,
  };
}

export const isFull = (b: Bottle): boolean => b.filled.length >= b.target.length;
export const starsFor = (mudsMade: number): number => Math.max(1, CONFIG.maxStars - mudsMade);

export function canPour(s: State, bottle: number): boolean {
  const b = s.bottles[bottle];
  return !!b && !s.pouring && !s.won && !isFull(b);
}

/** Pour a block of `color` into a bottle. Null when ignored. Starts the pour lock. */
export function pour(s: State, bottle: number, color: ColorId): PourResult | null {
  if (!canPour(s, bottle)) return null;
  const b = s.bottles[bottle];
  const slot = b.filled.length;
  const clean = b.target[slot] === color;
  let points = 0;
  if (clean) {
    points = CONFIG.cleanBase + Math.min(CONFIG.streakCap, CONFIG.streakStep * s.streak);
    s.streak += 1;
    s.coins += 1;
    b.filled.push(color);
  } else {
    s.streak = 0;
    s.mudsMade += 1;
    b.muds += 1;
    b.filled.push(MUD);
    s.starsLeft = starsFor(s.mudsMade);
  }
  const full = isFull(b);
  if (full) points += b.muds === 0 ? CONFIG.fullClean : CONFIG.fullMud;
  s.score += points;
  s.pouring = true;
  s.pourLeft = CONFIG.pourMs;
  if (full && s.bottles.every(isFull)) s.won = true;
  return { bottle, slot, clean, points, coin: clean, full, won: s.won };
}

/** Advance the pour lock on the scene clock. */
export function tick(s: State, dtMs: number): void {
  if (!s.pouring) return;
  s.pourLeft -= dtMs;
  if (s.pourLeft <= 0) {
    s.pourLeft = 0;
    s.pouring = false;
  }
}

export function canEmpty(s: State, bottle?: number): boolean {
  if (s.emptyUsed || s.won || s.pouring) return false;
  if (bottle === undefined) return s.bottles.some((b) => b.filled.length > 0);
  const b = s.bottles[bottle];
  return !!b && b.filled.length > 0;
}

/** Tip a bottle: tube back to 0, mud cleared, lost stars stay lost. Once per level. */
export function emptyBottle(s: State, bottle: number): boolean {
  if (!canEmpty(s, bottle)) return false;
  const b = s.bottles[bottle];
  b.filled = [];
  b.muds = 0;
  s.emptyUsed = true;
  return true;
}

/** Gift box on the win card: +50 once. */
export function takeGift(s: State): number {
  if (!s.won || s.giftTaken) return 0;
  s.giftTaken = true;
  s.score += CONFIG.giftBonus;
  return CONFIG.giftBonus;
}

/** The next needed block and funnel (hint, visual only). */
export function nextNeeded(s: State): { bottle: number; color: ColorId } | null {
  for (let i = 0; i < s.bottles.length; i++) {
    const b = s.bottles[i];
    if (!isFull(b)) return { bottle: i, color: b.target[b.filled.length] };
  }
  return null;
}

/** Nearest snap circle within radius, else -1. */
export function nearestFunnel(
  x: number,
  y: number,
  funnels: { x: number; y: number }[],
  radius: number = CONFIG.snapRadius,
): number {
  let best = -1;
  let bd = radius * radius;
  funnels.forEach((f, i) => {
    const d = (f.x - x) ** 2 + (f.y - y) ** 2;
    if (d <= bd) {
      bd = d;
      best = i;
    }
  });
  return best;
}

export interface Progress {
  bestStars: Record<number, number>;
  bestScore: Record<number, number>;
  coins: number;
  unlocked: number;
}
export const emptyProgress = (): Progress => ({ bestStars: {}, bestScore: {}, coins: 0, unlocked: 1 });

/** Fold a won level into the saved progress (pure; returns a new object). */
export function recordWin(p: Progress, s: State): Progress {
  return {
    bestStars: { ...p.bestStars, [s.level]: Math.max(p.bestStars[s.level] ?? 0, starsFor(s.mudsMade)) },
    bestScore: { ...p.bestScore, [s.level]: Math.max(p.bestScore[s.level] ?? 0, s.score) },
    coins: p.coins + s.coins,
    unlocked: Math.max(p.unlocked, Math.min(CONFIG.levels, s.level + 1)),
  };
}
