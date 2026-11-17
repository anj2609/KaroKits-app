// Drive-In Convoy entry point: scenes boot, title, howto, play, over.
import { startGame } from './kit';
import { Boot } from './game/boot';
import { Title } from './game/title';
import { Howto } from './game/howto';
import { Play } from './game/play';
import { Over } from './game/over';

void startGame({
  id: 'drive-in-convoy',
  background: '#120b26',
  scenes: [Boot, Title, Howto, Play, Over],
  home: 'title',
});
