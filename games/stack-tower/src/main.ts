// Stack Tower's entry point: the kit's GameDef. The kit (src/kit/) does AdForge, the hub, title,
// game over, sound, saves and juice; the game is src/game/play.ts (design/game-brief.md).
import { startGame } from './kit/game';
import { StackPlay } from './game/play';
import blockA from '../assets/sprites/block_a.png';
import blockB from '../assets/sprites/block_b.png';
import blockC from '../assets/sprites/block_c.png';
import billboard from '../assets/sprites/billboard.png';
import background from '../assets/sprites/background.png';
import bestBanner from '../assets/sprites/best_banner.png';

void startGame({
  id: 'stack-tower',
  title: 'Stack Tower',
  tagline: 'Stack it high. Drop it perfect.',
  howTo: 'Tap to drop the block',
  theme: { sky: [0x4fb8ff, 0xcdeeff], primary: 0xff6b5a, primaryDark: 0xc8473a, accent: 0xffc93c, ink: '#1b1f3a', paper: '#ffffff' },
  // Every sprite is ad-able: the keys match adforge/adforge-game.json.
  sprites: [
    { key: 'block_a', url: blockA },
    { key: 'block_b', url: blockB },
    { key: 'block_c', url: blockC },
    { key: 'billboard', url: billboard },
    { key: 'background', url: background },
    { key: 'best_banner', url: bestBanner },
  ],
  bestBanner: 'best_banner',
  backdrop(scene) {
    // Title: the street scene and a short demo tower of the three skins.
    const { width: w, height: h } = scene.scale;
    const g = scene.add.graphics();
    g.fillGradientStyle(0x4fb8ff, 0x4fb8ff, 0xcdeeff, 0xcdeeff, 1);
    g.fillRect(0, 0, w, h);
    const s = Math.max(w / 1080, h / 1920);
    scene.add.image(w / 2, h, 'background').setOrigin(0.5, 1).setDisplaySize(1080 * s, 1920 * s);
    // A leaning stack of the three skins behind the title (each at its 4:1 slot shape).
    ['block_a', 'block_b', 'block_c'].forEach((k, i) => {
      scene.add.image(w / 2 + [-8, 12, -4][i], h * 0.45 - i * 62, k).setDisplaySize(280, 70).setAlpha(0.9);
    });
  },
  play: StackPlay,
});
