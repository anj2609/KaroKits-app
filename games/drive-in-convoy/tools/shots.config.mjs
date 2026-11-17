// Drive-In Convoy screens for npm run shots (720x1280; the kit's shots tool uses that viewport).
// Each screen starts from fresh storage. Scenes are reached through the hook.
const toPlay = async (g, level) => {
  await g.until('title'); await g.press('Space'); await g.until('howto'); await g.tapNamed('play'); await g.until('play');
  if (level) { await g.eval(l => window.game.play.scene.start('play', { level: l }), level); await g.frames(10); await g.until('play'); }
  await g.frames(30);
};
const progress = (g, cleared) => g.eval(c => {
  localStorage.setItem('dic.progress', JSON.stringify({ cleared: c, stars: { 1: 3, 2: 2, 3: 1 }, best: { 1: 420, 2: 300, 3: 180 }, hintSeen: true }));
}, cleared);
const over = async (g, data) => { await toPlay(g); await g.eval(d => window.game.play.scene.start('over', d), data); await g.until('over'); await g.frames(60); };
const play = (g) => g.eval(() => {
  const s = window.game.state; const c = s.cars.filter(k => k.clear).sort((a, b) => b.group - a.group)[0];
  if (c) window.game.play.tapCar(c.id);
});

export default [
  { name: 'title', run: async (g) => { await g.until('title'); await g.frames(30); } },
  { name: 'howto', run: async (g) => { await g.until('title'); await g.press('Space'); await g.until('howto'); await g.frames(30); } },
  { name: 'levelselect', run: async (g) => { await g.until('title'); await progress(g, 3); await g.eval(() => window.game.play.scene.restart()); await g.until('title'); await g.tapNamed('level-3'); await g.frames(30); } },
  { name: 'play-hint', run: async (g) => { await toPlay(g); await g.frames(30); } },
  { name: 'play-mid', run: async (g) => { await toPlay(g); await play(g); await g.frames(150); await play(g); await g.frames(100); } },
  { name: 'play-level15', run: async (g) => { await toPlay(g, 15); await g.frames(60); } },
  { name: 'pause', run: async (g) => { await toPlay(g); await g.back(); await g.frames(30); } },
  { name: 'win', run: async (g) => { await over(g, { score: 420, best: 420, won: true, stars: 3, level: 1 }); } },
  { name: 'jam', run: async (g) => { await over(g, { score: 90, best: 180, reason: 'jam', level: 4 }); } },
  { name: 'timeup', run: async (g) => { await over(g, { score: 0, best: 0, reason: 'time', level: 2 }); } },
];
