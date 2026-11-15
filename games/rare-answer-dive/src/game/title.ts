// Title: sea backdrop, the sub bobbing with its pilot and lamp, best depth, Play, '?' (help),
// sound / music / vibration toggles, back-to-hub (top left, in the hub only). Play and Space go
// through the kit's playOrHowto (the how-to screen before the first round). No onBack (kit).
import * as Phaser from 'phaser';
import { H, W, openHowto, playOrHowto } from '../kit';
import {
  BTN, C, EASE, EDGE, ICON, SIZE, addBackdrop, attachAudio, backToHubButton, fitText, glowAt,
  iconButton, label, mainButton, records, togglesRow,
} from './style';

/** The sea backdrop: the game's own picture (cover-fitted) if boot loaded it, else the style gradient. */
export function seaBackdrop(scene: Phaser.Scene): void {
  if (scene.textures.exists('backdrop')) {
    const img = scene.add.image(W / 2, H / 2, 'backdrop').setDepth(-100);
    img.setScale(Math.max(W / img.width, H / img.height));
  } else {
    addBackdrop(scene, 0.15);
  }
}

/** Draw a texture scaled to fit a box (keeps its aspect); null when the texture is missing. */
export function fitImage(scene: Phaser.Scene, x: number, y: number, key: string, w: number, h: number): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(key)) return null;
  const img = scene.add.image(x, y, key);
  const k = Math.min(w / img.width, h / img.height);
  return img.setDisplaySize(img.width * k, img.height * k);
}

export class Title extends Phaser.Scene {
  constructor() { super('title'); }

  create(): void {
    attachAudio(this);
    seaBackdrop(this);

    backToHubButton(this);
    iconButton(this, W - EDGE - ICON / 2, EDGE + ICON / 2, 'help', () => openHowto(this), { name: 'help' });

    // title, two lines, clear of the corner buttons
    const t1 = fitText(label(this, W / 2, H * 0.17, 'Rare Answer', { size: 80, color: 'yellow' }), W - 2 * (EDGE + ICON + 16), 48);
    t1.setShadow(0, 6, '#040b1f', 0, false, true);
    const t2 = label(this, W / 2, t1.y + t1.height * 0.5 + 44, 'Dive', { size: SIZE.title, color: 'foam' });
    t2.setShadow(0, 6, '#040b1f', 0, false, true);

    // the sub, its pilot in the hatch and the lamp ahead, bobbing together
    const subY = H * 0.45;
    const subW = 340;
    const subH = Math.min(220, H * 0.2);
    const lampX = subW / 2 + 40;
    const rig = this.add.container(W / 2, subY);
    const lampGlow = glowAt(this, lampX, 20, 70, C.yellow, 0.7);
    const cable = this.add.graphics();
    cable.lineStyle(4, C.shade, 1).lineBetween(subW / 2 - 30, 0, lampX - 10, 10);
    const imgs = [
      fitImage(this, -20, -subH * 0.42, 'mascot', 120, 120),
      fitImage(this, 0, 0, 'sub', subW, subH),
      fitImage(this, lampX, 20, 'lantern', 80, 80),
    ].filter((o): o is Phaser.GameObjects.Image => o !== null);
    rig.add([lampGlow, cable, ...imgs]);
    rig.setScale(Math.min(1, (W / 2 - EDGE) / (lampX + 50)));
    this.tweens.add({ targets: rig, y: subY + 14, angle: 2, duration: 2400, yoyo: true, repeat: -1, ease: EASE.drift });
    this.tweens.add({ targets: lampGlow, alpha: 0.6, duration: 1600, yoyo: true, repeat: -1, ease: EASE.drift });

    // best depth
    const best = records.load().best;
    const bestY = H * 0.6;
    label(this, W / 2, bestY - 26, 'Best depth', { size: SIZE.small, color: 'mist' });
    label(this, W / 2, bestY + 18, best > 0 ? `${best} m` : '-- m', { size: 48, font: 'mono', color: 'cyan' });

    // play (button and Space both through the kit's how-to flow)
    let started = false;
    const start = () => { if (started) return; started = true; playOrHowto(this); };
    const playY = Math.min(H * 0.74, H - EDGE - ICON - 40 - BTN.h / 2 - 24);
    mainButton(this, W / 2, playY, 'Play', start, { name: 'play' });
    this.input.keyboard?.once('keydown-SPACE', start);

    // settings: one row of equal round buttons
    togglesRow(this, W / 2, H - EDGE - ICON / 2 - 16, ICON, 28);
  }
}
