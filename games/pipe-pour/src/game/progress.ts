// Saved progress (stars per level), settings, and the level list.
import { Store } from '../kit';
import data from '../../data/levels.json';
import type { LevelData } from './rules';

export const LEVELS = (data as { levels: LevelData[] }).levels;

interface Saved { stars: number[]; sound: boolean; tutorialSeen: boolean }
const store = new Store<Saved>('pipe-pour.progress', { stars: [], sound: true, tutorialSeen: false });

export const progress = {
  stars: (i: number): number => store.load().stars[i] ?? 0,
  totalStars: (): number => store.load().stars.reduce((a, b) => a + (b ?? 0), 0),
  unlocked: (i: number): boolean => i === 0 || (store.load().stars[i - 1] ?? 0) > 0,
  /** Keeps the better result. Returns true if this is a new best for the level. */
  record(i: number, stars: number): boolean {
    const s = store.load(), old = s.stars[i] ?? 0;
    if (stars > old) { s.stars[i] = stars; store.save(s); return true; }
    return false;
  },
  get sound() { return store.load().sound; },
  set sound(on: boolean) { store.update({ sound: on }); },
  get tutorialSeen() { return store.load().tutorialSeen; },
  markTutorialSeen() { store.update({ tutorialSeen: true }); },
  /** The first unlocked level without 3 stars, for "Play". */
  next(): number {
    for (let i = 0; i < LEVELS.length; i++) if (progress.unlocked(i) && progress.stars(i) === 0) return i;
    return 0;
  },
};
