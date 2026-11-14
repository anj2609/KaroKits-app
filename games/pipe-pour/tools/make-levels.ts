// Writes data/levels.json: 20 solvable levels, easy to hard. Run with `node tools/make-levels.ts`
// (Node strips the types). Every level is generated from a solved board scrambled backwards, then
// the solver records its fewest-moves solution as `best` (the 3-star target).
import { writeFileSync } from 'node:fs';
import { generate, type GenOptions, type LevelData } from '../src/game/rules.ts';

const plan: { stage: number; o: Omit<GenOptions, 'seed'> }[] = [];
let stage = 0;
const add = (count: number, o: Omit<GenOptions, 'seed'>) => { stage++; for (let i = 0; i < count; i++) plan.push({ stage, o }); };
add(3, { n: 4, scramble: 6, minBest: 2, maxBest: 4 });                       // 1-3: learn to slide
add(5, { n: 4, scramble: 14, minBest: 5, maxBest: 9 });                      // 4-8
add(4, { n: 5, scramble: 16, minBest: 6, maxBest: 10, fixed: 1 });           // 9-12: fixed pipes
add(2, { n: 5, scramble: 20, minBest: 8, maxBest: 12, fixed: 1, stones: 2 }); // 13-14: stones
add(6, { n: 5, scramble: 24, minBest: 9, maxBest: 14, fixed: 2, stones: 2, empties: 2 }); // 15-20

const made: { stage: number; l: LevelData }[] = [];
let seed = 1000;
for (const { stage, o } of plan) {
  let l: LevelData | null = null;
  while (!l) l = generate({ ...o, seed: seed++ });
  made.push({ stage, l });
}
// stages stay in order (each brings a new idea); within a stage, easiest first
made.sort((a, b) => a.stage - b.stage || a.l.best - b.l.best);
const levels = made.map(m => m.l);
levels.forEach((l, i) => console.log(`level ${i + 1}: ${l.n}x${l.n}, best ${l.best}`));
writeFileSync(new URL('../data/levels.json', import.meta.url), JSON.stringify({ levels }, null, 1) + '\n');
console.log('wrote data/levels.json');
