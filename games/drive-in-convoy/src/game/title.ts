// Title: night drive-in marquee, progress chip, level select (15 cells, stars, locks), Play, `?`,
// sound / music / vibration row, back-to-hub (top left, in the hub). Selected level lives in
// localStorage 'dic.level' (see progress.ts). Space starts play like the Play button.
import * as Phaser from 'phaser';
import { H, W, exitToHub, inHub, openHowto, playOrHowto } from '../kit';
import { LEVEL_COUNT } from './config';
import { bestOf, clearedCount, selectedLevel, setSelectedLevel, starsOf, totalStars } from './progress';
import {
  C, EDGE, HEX, bindHubAudio, chip, drawIcon, iconButton, label, mainButton, marquee, nightLot, sfx, startMusic,
  starPoints, toggleRow, tubeRect,
} from './style';

const CELL = 112;
const PITCH = 126;

export class Title extends Phaser.Scene {
  constructor() { super('title'); }

  create() {
    bindHubAudio(this);
    startMusic();
    nightLot(this);
    const cleared = clearedCount();
    let sel = selectedLevel();

    if (inHub()) iconButton(this, EDGE + 50, EDGE + 50, 'back', 'back', () => exitToHub());
    iconButton(this, W - EDGE - 50, EDGE + 50, { text: '?' }, 'help', () => openHowto(this));

    marquee(this, W / 2, 200, 'Drive-In Convoy', 92);
    const chipBox = chip(this, W / 2, 284, 460, `Cleared ${cleared}/${LEVEL_COUNT}  -  ${totalStars()} stars`, C.amber);
    this.tweens.add({ targets: chipBox, scale: 1.03, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // level select grid
    const gridTop = 384 + Math.max(0, H - 1000) * 0.12;
    const cells: { level: number; g: Phaser.GameObjects.Graphics; num: Phaser.GameObjects.Text }[] = [];
    const drawCell = (c: { level: number; g: Phaser.GameObjects.Graphics; num: Phaser.GameObjects.Text }) => {
      const open = c.level <= cleared + 1;
      const on = c.level === sel;
      const g = c.g;
      g.clear();
      g.fillStyle(open ? C.screen : C.night, 1).fillRoundedRect(-CELL / 2, -CELL / 2, CELL, CELL, 20);
      tubeRect(g, 0, 0, CELL, CELL, 20, on ? C.lime : open ? C.violet : C.stall, on ? 6 : 3);
      if (!open) {
        drawIcon(g, 'lock', 56, C.dim);
        c.num.setVisible(false);
        return;
      }
      c.num.setVisible(true).setColor(on ? HEX.lime : HEX.cream);
      const earned = starsOf(c.level);
      for (let i = 0; i < 3; i++) {
        const pts = starPoints((i - 1) * 30, 36, 12);
        if (i < earned) g.fillStyle(C.amber, 1).fillPoints(pts, true);
        else g.lineStyle(2, C.stall, 1).strokePoints(pts, true, true);
      }
    };
    for (let l = 1; l <= LEVEL_COUNT; l++) {
      const col = (l - 1) % 5, row = Math.floor((l - 1) / 5);
      const x = W / 2 + (col - 2) * PITCH, y = gridTop + row * PITCH;
      const g = this.add.graphics({ x, y });
      const num = label(this, x, y - 10, String(l), { size: 42 });
      const c = { level: l, g, num };
      cells.push(c);
      const zone = this.add.zone(x, y, CELL, CELL).setName(`level-${l}`).setInteractive({ useHandCursor: true });
      zone.on('pointerup', () => {
        if (l > cleared + 1) { sfx.blocked(); this.tweens.add({ targets: [g, num], x: '+=8', duration: 50, yoyo: true, repeat: 2 }); return; }
        sel = l;
        setSelectedLevel(l);
        sfx.tap();
        cells.forEach(drawCell);
        this.tweens.add({ targets: g, scale: 1.12, duration: 90, yoyo: true });
        info.setText(this.info(l));
      });
      drawCell(c);
    }
    const info = label(this, W / 2, gridTop + 2 * PITCH + CELL / 2 + 30, this.info(sel), { size: 26, color: HEX.dim });

    const start = () => playOrHowto(this, 'play', {});
    mainButton(this, W / 2, H - 220, 'Play', 'play', start);
    toggleRow(this, W / 2, H - 90);
    this.input.keyboard?.once('keydown-SPACE', start);
  }

  private info(level: number): string {
    const best = bestOf(level);
    return best > 0 ? `Level ${level}  -  best ${best}` : `Level ${level}`;
  }
}
