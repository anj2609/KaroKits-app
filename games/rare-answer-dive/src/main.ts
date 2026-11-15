// Rare Answer Dive: entry point. The kit (src/kit/) starts the game (AdForge, hub, canvas, hook);
// every scene below is the game's own.
import { startGame } from './kit';
import { Boot } from './game/boot';
import { Title } from './game/title';
import { Howto } from './game/howto';
import { Play } from './game/play';
import { Over } from './game/over';

void startGame({
  id: 'rare-answer-dive',
  background: '#040b1f',
  scenes: [Boot, Title, Howto, Play, Over],
  home: 'title',
});
