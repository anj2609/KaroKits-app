// Pop Rush entry point. The kit (src/kit/) starts the game: AdForge, the hub, the canvas and the
// checks' hook. The scenes are the game's own: boot -> title -> play -> over.
import { startGame } from './kit';
import { Boot } from './game/boot';
import { Title } from './game/title';
import { Play } from './game/play';
import { Over } from './game/over';
import { INK_CSS } from './game/style';

void startGame({
  id: 'pop-rush',
  background: INK_CSS.sky,
  scenes: [Boot, Title, Play, Over],
});
