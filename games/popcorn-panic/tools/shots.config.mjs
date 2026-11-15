// Popcorn Panic screens for npm run shots, each reached through the hook (720x1280; shots.mjs has no
// 720x1000 mode, that layout is the same code with H from the phone's shape).
const toPlay = async (g) => { await g.until('title'); await g.press('Space'); await g.until('play'); };
// Taps the biggest group in the pan once.
const tapBest = (game) => {
  const grid = game.state.grid, seen = new Set();
  let best = { n: 0, c: 0, r: 0 };
  for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[r].length; c++) {
    if (seen.has(`${c},${r}`)) continue;
    const st = [[c, r]]; seen.add(`${c},${r}`); let n = 0;
    while (st.length) {
      const [x, y] = st.pop(); n++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = x + dx, b = y + dy;
        if (b < 0 || b >= grid.length || a < 0 || a >= grid[0].length || seen.has(`${a},${b}`) || grid[b][a].color !== grid[y][x].color) continue;
        seen.add(`${a},${b}`); st.push([a, b]);
      }
    }
    if (n > best.n) best = { n, c, r };
  }
  if (best.n >= 2) game.tap(game.play.gx + best.c * 92 + 46, game.play.gy + best.r * 92 + 46);
};
// shots.mjs's g.eval passes only an argument (not window.game), so ship the function as source.
const run = (g, fn) => g.eval((src) => (0, eval)(src)(window.game), `(${fn})`);
const playTo = async (g, frames) => {
  for (let i = 0; i < frames; i += 40) { await g.frames(40); await run(g, tapBest); }
};
const jumpToEnd = (game) => { const s = game.state; s.now = (60 + s.bonusS) * 1000 - 500; };
export default [
  { name: 'title', run: async (g) => { await g.until('title'); } },
  { name: 'play-hint', run: async (g) => { await toPlay(g); await g.frames(40); } },
  { name: 'play-mid-heat', run: async (g) => { await toPlay(g); await playTo(g, 200); await g.frames(300); } },
  { name: 'play-chain-collectibles', run: async (g) => { await toPlay(g); await playTo(g, 480); await g.frames(500); await run(g, tapBest); await g.frames(25); } },
  { name: 'pause', run: async (g) => { await toPlay(g); await playTo(g, 200); await g.back(); await g.settle(); } },
  { name: 'game-over', run: async (g) => { await toPlay(g); await playTo(g, 200); await run(g, jumpToEnd); await g.until('over', 400); } },
];
