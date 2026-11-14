// Pipe Pour: every scene, sound and piece of UI here is this game's own (style: Cozy Café Flat).
// The kit only starts it: AdForge, the Game Hub, the canvas and the checks' hook.
import { startGame } from './kit';
import { Boot } from './game/boot';
import { Title } from './game/title';
import { Select } from './game/select';
import { Play } from './game/play';
import { Win } from './game/win';
import { Pause } from './game/pause';

void startGame({ id: 'pipe-pour', background: '#FBF3E6', scenes: [Boot, Title, Select, Play, Win, Pause] });
