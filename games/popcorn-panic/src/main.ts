// Popcorn Panic entry point. The kit (src/kit/) starts the game: AdForge, the hub, the canvas and
// the checks' hook. The scenes are the game's own.
import { startGame } from './kit';
import { Boot } from './game/boot';
import { Title } from './game/title';
import { Play } from './game/play';
import { Over } from './game/over';

void startGame({
  id: 'popcorn-panic',
  background: '#2A0711',
  scenes: [Boot, Title, Play, Over],
  home: 'title',
});
