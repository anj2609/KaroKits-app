// Screens for npm run shots, each from fresh storage, reached through the hook.
const toHowto = async g => { await g.until('title'); await g.press('Space'); await g.until('howto'); };
const toPlay = async g => { await toHowto(g); await g.tapNamed('play'); await g.until('play'); await g.frames(30); };
// one correct pour of the first needed block (level state read from the hook)
const pourNext = g => g.eval(() => {
  const w = window.game;
  const p = w.play, s = w.state;
  const bi = s.bottles.findIndex(b => b.filled.length < b.target.length);
  if (bi < 0) return;
  const need = s.bottles[bi].target[s.bottles[bi].filled.length];
  const blk = p.blocks.find(b => b.color === need), v = p.views[bi];
  w.swipe([[blk.hx, blk.hy], [v.fx, v.fy + 40]]);
  w.step(50);
});
const solve = async g => { for (let i = 0; i < 40; i++) { if (await g.eval(() => window.game.state.won)) break; await pourNext(g); } };
export default [
  { name: 'title', run: async g => { await g.until('title'); } },
  { name: 'howto', run: toHowto },
  { name: 'play-hint', run: toPlay },
  { name: 'play-mid', run: async g => { await toPlay(g); await pourNext(g); await g.frames(30); await g.settle(500); } },
  { name: 'play-mud', run: async g => { await toPlay(g);
      await g.eval(() => { const w = window.game; const p = w.play, s = w.state; const need = s.bottles[0].target[0];
        const blk = p.blocks.find(b => b.color !== need), v = p.views[0];
        w.swipe([[blk.hx, blk.hy], [v.fx, v.fy + 40]]); w.step(60); }); await g.settle(500); } },
  { name: 'pause', run: async g => { await toPlay(g); await g.back(); await g.settle(); } },
  { name: 'won-card', run: async g => { await toPlay(g); await solve(g); await g.frames(40); await g.settle(1200); } },
  { name: 'over', run: async g => { await toPlay(g);
      await g.eval(() => { window.game.play.scene.start('over', { score: 2450, best: 2450, stars: 3 }); }); await g.until('over'); } },
];
