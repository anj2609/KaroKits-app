// Title: the seaside stall. Play (via the kit's playOrHowto), ? how-to, three toggles, back-to-hub in the hub.
import * as Phaser from 'phaser';
import { H, Store, W, exitToHub, inHub, openHowto, playOrHowto } from '../kit';
import { CONFIG } from './config';
import { emptyProgress, type Progress } from './rules';
import { CSS, awning, coinRing, iconButton, label, mainButton, stallBackdrop, toggleRow } from './style';

export const progressStore = (): Store<Progress> => new Store<Progress>('stripe-bottle-sand-art.progress', emptyProgress());

export class Title extends Phaser.Scene {
  constructor() { super('title'); }

  create(): void {
    stallBackdrop(this);
    awning(this, 0);

    label(this, W / 2, 190, 'Stripe Bottle', { kind: 'display', size: 76, color: CSS.white, stroke: true });
    label(this, W / 2, 270, 'Sand Art', { kind: 'display', size: 76, color: CSS.sun, stroke: true });

    const by = H * 0.42 + 20;
    if (this.textures.exists('drink_bottle')) {
      const b = this.add.image(W / 2, by, 'drink_bottle').setDisplaySize(200, 200);
      this.tweens.add({ targets: b, y: by - 8, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    }

    const p = progressStore().load();
    const level = Math.min(p.unlocked, CONFIG.levels);
    const iy = by + 150;
    label(this, W / 2 - 90, iy, `Level ${level} of ${CONFIG.levels}`, { kind: 'body', size: 32, color: CSS.ink });
    const cx = W / 2 + 150;
    coinRing(this, cx, iy, 44);
    if (this.textures.exists('coin')) this.add.image(cx, iy, 'coin').setDisplaySize(36, 36);
    label(this, cx + 34, iy, String(p.coins), { kind: 'body', size: 32, color: CSS.ink, origin: [0, 0.5] });

    const start = () => playOrHowto(this);
    mainButton(this, W / 2, H - 330, 'Play', start, { name: 'play' });
    this.input.keyboard?.once('keydown-SPACE', start);

    iconButton(this, W - 24 - 48, 24 + 48, 'help', () => openHowto(this), { name: 'help' });
    if (inHub()) iconButton(this, 24 + 48, 24 + 48, 'back', () => exitToHub(), { name: 'hub' });

    toggleRow(this, W / 2, H - 24 - 48);
  }
}
