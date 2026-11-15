// Rare Answer Dive's screens for npm run shots. Each starts from fresh storage (Play opens the how-to first).
const toPlay = async (g) => { await g.until('title'); await g.press('Space'); await g.until('howto'); await g.tapNamed('play'); await g.until('play'); };
// the bot's tap: the deepest valid bubble on screen
const tapBest = (g) => g.eval(() => {
  const s = window.game.state; if (!s || !s.bubbles) return; const rank = { rare: 3, uncommon: 2, common: 1 };
  const ok = s.bubbles.filter(b => b.tier !== 'decoy' && b.y > 170 && b.y < 1200).sort((a, b) => rank[b.tier] - rank[a.tier]);
  if (ok.length) window.game.tap(ok[0].x, ok[0].y);
});
const mid = async (g) => { await toPlay(g); for (let i = 0; i < 14; i++) { await g.frames(30); await tapBest(g); } await g.frames(40); };
export default [
  { name: 'title', run: async (g) => { await g.until('title'); } },
  { name: 'howto', run: async (g) => { await g.until('title'); await g.press('Space'); await g.until('howto'); } },
  { name: 'play-hint', run: async (g) => { await toPlay(g); await g.frames(240); } },
  { name: 'play-mid', run: mid },
  { name: 'pause', run: async (g) => { await mid(g); await g.back(); await g.settle(); } },
  { name: 'gameover', run: async (g) => {
    await toPlay(g);
    for (let i = 0; i < 80 && (await g.eval(() => window.game.scene)) === 'play'; i++) { await g.frames(60); await tapBest(g); await g.frames(10); }
    await g.until('over', 1200); await g.frames(60);
  } },
];
