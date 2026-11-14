// Lantern Slash: the game's entry point. The kit (src/kit/) does AdForge, the hub, title, game
// over, sound, saves and juice; this file fills in the GameDef. Design: design/game-brief.md;
// theme from design/art/art-bible.md §4.
import { startGame } from './kit/game';
import { SlicePlay } from './game/play';
import lanternRed from '../assets/sprites/lantern_red.png';
import lanternRedLeft from '../assets/sprites/lantern_red_left.png';
import lanternRedRight from '../assets/sprites/lantern_red_right.png';
import lanternTeal from '../assets/sprites/lantern_teal.png';
import lanternTealLeft from '../assets/sprites/lantern_teal_left.png';
import lanternTealRight from '../assets/sprites/lantern_teal_right.png';
import lanternGold from '../assets/sprites/lantern_gold.png';
import lanternGoldLeft from '../assets/sprites/lantern_gold_left.png';
import lanternGoldRight from '../assets/sprites/lantern_gold_right.png';
import lanternViolet from '../assets/sprites/lantern_violet.png';
import lanternVioletLeft from '../assets/sprites/lantern_violet_left.png';
import lanternVioletRight from '../assets/sprites/lantern_violet_right.png';
import bonusKoi from '../assets/sprites/bonus_koi.png';
import bgFestival from '../assets/sprites/bg_festival.png';
import bestBanner from '../assets/sprites/best_banner.png';
import hazardFirecracker from '../assets/sprites/hazard_firecracker.png';
import uiLife from '../assets/sprites/ui_life.png';

/** Background house size (9:16), drawn to cover the screen keeping that shape. */
const BG_W = 1080, BG_H = 1920;

void startGame({
  id: 'slice',
  title: 'Lantern Slash',
  tagline: 'Slash the lanterns. Spare the fuse.',
  howTo: 'Swipe fast through the lanterns',
  theme: { sky: [0x1b1640, 0x4a2347], primary: 0xff7a1f, primaryDark: 0xb4471a, accent: 0xffd34d, ink: '#120C24', paper: '#FFF3DC' },
  // Every image, keyed by its file name; ad-able keys match adforge/adforge-game.json.
  sprites: [
    { key: 'lantern_red', url: lanternRed },
    { key: 'lantern_red_left', url: lanternRedLeft },
    { key: 'lantern_red_right', url: lanternRedRight },
    { key: 'lantern_teal', url: lanternTeal },
    { key: 'lantern_teal_left', url: lanternTealLeft },
    { key: 'lantern_teal_right', url: lanternTealRight },
    { key: 'lantern_gold', url: lanternGold },
    { key: 'lantern_gold_left', url: lanternGoldLeft },
    { key: 'lantern_gold_right', url: lanternGoldRight },
    { key: 'lantern_violet', url: lanternViolet },
    { key: 'lantern_violet_left', url: lanternVioletLeft },
    { key: 'lantern_violet_right', url: lanternVioletRight },
    { key: 'bonus_koi', url: bonusKoi },
    { key: 'bg_festival', url: bgFestival },
    { key: 'best_banner', url: bestBanner },
    { key: 'hazard_firecracker', url: hazardFirecracker },
    { key: 'ui_life', url: uiLife },
  ],
  bestBanner: 'best_banner',
  backdrop(scene) {
    const { width: w, height: h } = scene.scale;
    // Cover the screen at the background's house shape, so a 9:16 ad lands where the art was.
    const s = Math.max(w / BG_W, h / BG_H);
    scene.add.image(w / 2, h / 2, 'bg_festival').setDisplaySize(BG_W * s, BG_H * s);
    // Non-ad dim layer (art bible §4: #0B0820 at 35 %), so a busy ad cannot hide lanterns.
    scene.add.rectangle(w / 2, h / 2, w, h, 0x0b0820, 0.35);
  },
  play: SlicePlay,
});
