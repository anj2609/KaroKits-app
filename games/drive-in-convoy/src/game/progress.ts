// Saved progress, shared by title / play / over: selected level, cleared count, stars and best score per level.
import { Store } from '../kit';
import { LEVEL_COUNT } from './config';

interface Saved { cleared: number; stars: Record<string, number>; best: Record<string, number>; hintSeen: boolean }
const saved = new Store<Saved>('dic.progress', { cleared: 0, stars: {}, best: {}, hintSeen: false });
const sel = new Store<{ level: number }>('dic.level', { level: 1 });

const clamp = (l: number) => Math.max(1, Math.min(LEVEL_COUNT, Math.floor(l) || 1));

/** The level Play starts (kept in Store 'dic.level'). */
export const selectedLevel = (): number => clamp(sel.load().level);
export const setSelectedLevel = (level: number): void => { sel.save({ level: clamp(level) }); };

export const clearedCount = (): number => saved.load().cleared;
export const starsOf = (level: number): number => saved.load().stars[String(level)] ?? 0;
export const bestOf = (level: number): number => saved.load().best[String(level)] ?? 0;
export const totalStars = (): number => Object.values(saved.load().stars).reduce((a, b) => a + b, 0);
export const hintSeen = (): boolean => saved.load().hintSeen;
export const markHintSeen = (): void => { const p = saved.load(); p.hintSeen = true; saved.save(p); };

/** Save a finished level. Returns the level's best score, whether this score is a new best, and its best stars. */
export function recordResult(level: number, won: boolean, score: number, stars: number): { best: number; newBest: boolean; stars: number } {
  const p = saved.load();
  const key = String(level);
  const prev = p.best[key] ?? 0;
  const best = Math.max(prev, score);
  p.best[key] = best;
  if (won) {
    p.cleared = Math.max(p.cleared, level);
    p.stars[key] = Math.max(p.stars[key] ?? 0, stars);
  }
  saved.save(p);
  return { best, newBest: score > prev && score > 0, stars: p.stars[key] ?? 0 };
}
