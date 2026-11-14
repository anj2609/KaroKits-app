// Bounce Court entry point. The kit (src/kit/) starts the game: AdForge, the hub, the canvas and
// the checks' hook. Scene order is also draw order: overlays (pause, over, settings) sit above play.
import { startGame } from './kit';
import { Boot } from './game/boot';
import { Title } from './game/title';
import { Play } from './game/play';
import { Pause } from './game/pause';
import { Over } from './game/over';
import { Settings } from './game/settings';

void startGame({
  id: 'bounce-court',
  background: '#111111',
  scenes: [Boot, Title, Play, Pause, Over, Settings],
});
