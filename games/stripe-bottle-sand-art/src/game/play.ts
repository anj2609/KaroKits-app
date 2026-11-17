// Play scene: drag a sand pouch over a funnel, let go, and layer the stripes in label order.
// Rules live in rules.ts (pure); this scene draws, animates and drives them from the scene clock.
import * as Phaser from 'phaser';
import { H, W, adEvent, isBrandPicture, levelEnd, levelStart } from '../kit';
import { CONFIG, MUD, type ColorId } from './config';
import {
  canEmpty, canPour, emptyBottle, nearestFunnel, newLevel, nextNeeded, pour, recordWin, starsFor, takeGift, tick,
  type PourResult, type State, type Stripe,
} from './rules';
import {
  C, CSS, SANDS, awning, buzz, coinRing, drawStamp, iconButton, label, mainButton, panel, pauseOverlay, secondaryButton,
  sfx, starRow, type IconBtn, type Stamp,
} from './style';
import { progressStore } from './title';

const SAND_OF: Record<ColorId, { color: number; stamp: Stamp }> = {
  coral: SANDS[0],
  sun: SANDS[2],
  sea: SANDS[4],
  leaf: SANDS[3],
  lilac: SANDS[5],
};

const darker = (c: number, k = 0.72): number =>
  (Math.floor(((c >> 16) & 255) * k) << 16) | (Math.floor(((c >> 8) & 255) * k) << 8) | Math.floor((c & 255) * k);

const tipColor = (s: Stripe | undefined): number => (s === undefined || s === MUD ? C.mud : SAND_OF[s].color);

interface Block {
  color: ColorId;
  hx: number;
  hy: number;
  size: number;
  c: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Ellipse;
}
interface Layout {
  bs: number; tw: number; tubeH: number; g1: number; g2: number; xs: number[];
  slotH: number; chip: number; lw: number; shelfBot: number; total: number;
}
interface BottleView {
  root: Phaser.GameObjects.Container;
  tube: Phaser.GameObjects.Graphics;
  lab: Phaser.GameObjects.Graphics;
  funnel: Phaser.GameObjects.Graphics;
  bottle: Phaser.GameObjects.Image;
  gift: Phaser.GameObjects.Container | null;
  fx: number; // funnel / tube centre, world x
  fy: number; // funnel centre, world y
  flash: number; // ms left of the coral flash on the label
  ghost: Stripe[] | null; // contents while being tipped out
}
interface Grain { x: number; y: number; vx: number; vy: number; c: number; bi: number; life: number }

export class Play extends Phaser.Scene {
  state: State = newLevel(1);

  private lay!: Layout;
  private views: BottleView[] = [];
  private blocks: Block[] = [];
  private grains: Grain[] = [];
  private grainG!: Phaser.GameObjects.Graphics;
  private snapG!: Phaser.GameObjects.Graphics;
  private startLevel = 1;
  private paused = false;
  private ended = false;
  private pauseUI: Phaser.GameObjects.Container | null = null;
  private drag: { block: Block } | null = null;
  private hot = -1;
  private vmode: 'pour' | 'empty' = 'pour';
  private pourBottle = 0;
  private pourSlot = 0;
  private pourBlock: Block | null = null;
  private pourRes: PourResult | null = null;
  private spawnAcc = 0;
  private armed = false;
  private tipEnabled = true;
  private armRing!: Phaser.GameObjects.Graphics;
  private armText!: Phaser.GameObjects.Text;
  private emptyBtn!: IconBtn;
  private idleMs = 0;
  private hintTweens: Phaser.Tweens.Tween[] = [];
  private hintObjs: Phaser.GameObjects.GameObject[] = [];
  private playMs = 0;
  private moves = 0;
  private winTimer = -1;
  private cardOpen = false;
  private shownScore = 0;
  private coinShown = 0;
  private starMarks: Phaser.GameObjects.Graphics[] = [];
  private starsShown = 3;
  private scoreText!: Phaser.GameObjects.Text;
  private coinText!: Phaser.GameObjects.Text;
  private coinIcon!: Phaser.GameObjects.Container;
  private hand: Phaser.GameObjects.Container[] = [];
  private brandBottle = false;
  private brandGift = false;
  private brandCoin = false;
  private brandSign = false;
  private onHubPause = (): void => this.pauseRound();

  constructor() { super('play'); }

  init(data: { level?: number }): void {
    const p = progressStore().load();
    this.startLevel = Math.max(1, Math.min(CONFIG.levels, Math.floor(data?.level ?? p.unlocked)));
  }

  create(): void {
    const p = progressStore().load();
    this.state = newLevel(this.startLevel);
    this.views = []; this.blocks = []; this.grains = []; this.hintTweens = []; this.hintObjs = []; this.hand = [];
    this.starMarks = [];
    this.paused = false; this.ended = false; this.pauseUI = null; this.drag = null; this.hot = -1;
    this.vmode = 'pour'; this.pourBlock = null; this.pourRes = null; this.armed = false; this.tipEnabled = true; this.idleMs = 0;
    this.playMs = 0; this.moves = 0; this.winTimer = -1; this.cardOpen = false; this.spawnAcc = 0;
    this.shownScore = 0; this.coinShown = p.coins; this.starsShown = 3;
    this.brandBottle = isBrandPicture('drink_bottle');
    this.brandGift = isBrandPicture('gift_box');
    this.brandCoin = isBrandPicture('coin');
    this.brandSign = isBrandPicture('sign_plate');

    this.drawBackdrop();
    this.buildBottles();
    this.buildTray();
    this.buildHud();
    this.grainG = this.add.graphics().setDepth(15);
    this.snapG = this.add.graphics().setDepth(10);

    this.input.on('pointerdown', this.onDown, this);
    this.input.on('pointermove', this.onMove, this);
    this.input.on('pointerup', this.onUp, this);
    this.game.events.on('hub-pause', this.onHubPause);
    this.events.once('shutdown', () => {
      this.game.events.off('hub-pause', this.onHubPause);
      sfx.pourStop();
      if (!this.ended) { this.ended = true; levelEnd(this.state.level, 'quit', this.state.score, this.playMs, this.moves); }
    });

    sfx.unlock();
    levelStart(this.state.level);
    if (this.state.level === 1 && p.bestScore[1] === undefined) this.showHand();
  }

  // ------------------------------------------------------------------ build
  private drawBackdrop(): void {
    const g = this.add.graphics();
    g.fillGradientStyle(C.sky, C.sky, C.white, C.white, 1).fillRect(0, 0, W, H);
    g.fillStyle(C.wood, 1).fillRect(0, H - 150, W, 150);
    g.fillStyle(C.woodDark, 1).fillRect(0, H - 150, W, 10);
    g.lineStyle(2, C.woodDark, 0.5);
    for (let i = 1; i < 4; i++) g.lineBetween(0, H - 140 + i * 35, W, H - 140 + i * 35);
    // tray plate
    g.fillStyle(C.woodDark, 0.35).fillRoundedRect(28, H - 268, W - 56, 148, 24);
    g.lineStyle(3, C.ink, 0.6).strokeRoundedRect(28, H - 268, W - 56, 148, 24);
    awning(this, 0, 36, 8).setDepth(90);
    // rail the sign hangs from
    g.fillStyle(C.woodDark, 1).fillRect(24, 112, W - 24 * 2, 8);
  }

  private buildBottles(): void {
    const s = this.state;
    const B = s.bottles.length;
    const N = s.bottles[0].target.length;
    const base = B === 1
      ? { bs: 224, tw: 56, tubeH: 300, g1: 14, g2: 8, xs: [W / 2] }
      : B === 2
        ? { bs: 168, tw: 48, tubeH: 300, g1: 14, g2: 8, xs: [200, 520] }
        : { bs: 112, tw: 40, tubeH: 240, g1: 10, g2: 6, xs: [136, 360, 584] };
    const slotH = base.tubeH / N;
    const chip = Math.min(slotH - 8, s.level <= 3 ? 72 : s.level >= 9 ? 40 : 56);
    const lw = chip + 14;
    const total = base.bs + base.g1 + base.tw + base.g2 + lw;
    const zoneTop = 270;
    const zoneBot = H - 340;
    const content = base.tubeH + 70;
    const shelfBot = zoneTop + Math.max(0, (zoneBot - zoneTop - content) / 2) + content;
    this.lay = { ...base, slotH, chip, lw, shelfBot, total };
    const L = this.lay;

    // stall sign (level text on top, never inside the ad)
    const sy = 185;
    for (const dx of [-150, 150]) {
      const rope = this.add.graphics().setDepth(2);
      rope.lineStyle(4, C.woodDark, 1).lineBetween(W / 2 + dx, 118, W / 2 + dx, sy - 55);
    }
    this.add.image(W / 2, sy, 'sign_plate').setDisplaySize(440, 110).setDepth(3);
    if (!this.brandSign) {
      const fr = this.add.graphics().setDepth(4);
      fr.lineStyle(4, C.ink, 1).strokeRoundedRect(W / 2 - 220, sy - 55, 440, 110, 10);
      fr.fillStyle(C.ink, 0.9);
      for (const [rx, ry] of [[-204, -39], [204, -39], [-204, 39], [204, 39]]) fr.fillCircle(W / 2 + rx, sy + ry, 5);
    }
    const plaque = this.add.graphics().setDepth(5);
    plaque.fillStyle(C.seaDeep, 0.92).fillRoundedRect(W / 2 - 120, sy - 30, 240, 60, 16);
    label(this, W / 2, sy, `Level ${s.level}`, { kind: 'display', size: 40, color: CSS.white }).setDepth(6);

    // shelf board
    const shelf = this.add.graphics().setDepth(1);
    shelf.fillStyle(C.woodDark, 1).fillRoundedRect(24, shelfBot, W - 48, 26, 8);
    shelf.fillStyle(C.wood, 1).fillRoundedRect(24, shelfBot, W - 48, 14, 8);
    shelf.lineStyle(3, C.ink, 0.7).strokeRoundedRect(24, shelfBot, W - 48, 26, 8);

    s.bottles.forEach((_b, bi) => {
      const cx = L.xs[bi];
      const bx = -L.total / 2 + L.bs / 2;
      const tx = -L.total / 2 + L.bs + L.g1 + L.tw / 2;
      const root = this.add.container(cx, shelfBot).setDepth(5);
      const sh = this.add.graphics();
      sh.fillStyle(C.ink, 0.1).fillEllipse(bx, 2, L.bs * 1.05, 26).fillStyle(C.ink, 0.18).fillEllipse(bx, 2, L.bs * 0.9, 16);
      sh.fillStyle(C.ink, 0.12).fillEllipse(tx, 2, L.tw * 1.5, 14);
      const bottle = this.add.image(bx, -L.bs / 2, 'drink_bottle').setDisplaySize(L.bs, L.bs);
      root.add([sh, bottle]);
      if (!this.brandBottle) {
        const fr = this.add.graphics();
        fr.lineStyle(2, C.white, 0.85).strokeRoundedRect(bx - L.bs / 2 - 2, -L.bs - 2, L.bs + 4, L.bs + 4, 22);
        fr.fillStyle(C.white, 0.5).fillRoundedRect(bx - L.bs / 2 + 8, -L.bs + 14, 6, L.bs * 0.55, 3);
        fr.fillStyle(C.white, 0.35).fillRoundedRect(bx + L.bs / 2 - 18, -L.bs * 0.3, 5, L.bs * 0.18, 3);
        root.add(fr);
      }
      const tube = this.add.graphics();
      const lab = this.add.graphics();
      const funnel = this.add.graphics();
      funnel.setPosition(tx, -L.tubeH - 36);
      funnel.fillStyle(C.sky, 0.55).fillPoints([new Phaser.Math.Vector2(-36, -28), new Phaser.Math.Vector2(36, -28),
        new Phaser.Math.Vector2(13, 28), new Phaser.Math.Vector2(-13, 28)], true);
      funnel.lineStyle(3, C.ink, 1).strokePoints([new Phaser.Math.Vector2(-36, -28), new Phaser.Math.Vector2(36, -28),
        new Phaser.Math.Vector2(13, 28), new Phaser.Math.Vector2(-13, 28)], true, true);
      funnel.lineStyle(3, C.white, 0.9).lineBetween(-30, -24, -10, 20);
      root.add([tube, lab, funnel]);
      this.views.push({ root, tube, lab, funnel, bottle, gift: null, fx: cx + tx, fy: shelfBot - L.tubeH - 36, flash: 0, ghost: null });
    });
  }

  private buildTray(): void {
    const pal = this.state.palette;
    const size = pal.length >= 5 ? 112 : 128;
    const gap = pal.length >= 5 ? 14 : 24;
    const total = pal.length * size + (pal.length - 1) * gap;
    const y = H - 200;
    pal.forEach((color, i) => {
      const x = W / 2 - total / 2 + size / 2 + i * (size + gap);
      this.blocks.push(this.makeBlock(color, x, y, size));
    });
  }

  private makePouch(color: ColorId, s: number): { g: Phaser.GameObjects.Graphics } {
    const sand = SAND_OF[color];
    const g = this.add.graphics();
    g.fillStyle(darker(sand.color), 1).fillRoundedRect(-18, -s / 2 + 2, 36, 22, 6);
    g.lineStyle(4, C.ink, 1).strokeRoundedRect(-18, -s / 2 + 2, 36, 22, 6);
    g.fillStyle(sand.color, 1).fillRoundedRect(-s / 2 + 6, -s / 2 + 18, s - 12, s - 24, 28);
    g.lineStyle(4, C.ink, 1).strokeRoundedRect(-s / 2 + 6, -s / 2 + 18, s - 12, s - 24, 28);
    g.lineStyle(4, C.white, 0.6).beginPath().arc(-s / 2 + 34, -s / 2 + 46, 16, Math.PI * 1.05, Math.PI * 1.55).strokePath();
    drawStamp(g, sand.stamp, 0, 10, s * 0.42, C.ink, 0.85);
    return { g };
  }

  private makeBlock(color: ColorId, x: number, y: number, size: number): Block {
    const c = this.add.container(x, y).setDepth(20);
    const shadow = this.add.ellipse(0, size * 0.48, size * 0.8, size * 0.12, C.ink, 0.22);
    const { g } = this.makePouch(color, size);
    c.add([shadow, g]);
    return { color, hx: x, hy: y, size, c, shadow };
  }

  private buildHud(): void {
    const D = 100;
    iconButton(this, 24 + 44, 24 + 44, 'pause', () => this.pauseRound(), { w: 88, name: 'pause' }).setDepth(D);
    this.scoreText = label(this, W - 24, 50, '0', { kind: 'body', size: 44, origin: [1, 0.5] }).setDepth(D);
    this.coinText = label(this, W - 24, 94, String(this.coinShown), { kind: 'body', size: 30, origin: [1, 0.5] }).setDepth(D);
    this.coinIcon = this.add.container(0, 94).setDepth(D);
    if (!this.brandCoin) this.coinIcon.add(coinRing(this, 0, 0, 40));
    this.coinIcon.add(this.add.image(0, 0, 'coin').setDisplaySize(32, 32));
    this.placeCoinIcon();
    this.drawStars();

    this.emptyBtn = iconButton(this, W - 24 - 48, H - 24 - 48, 'empty', () => this.toggleArm(), { w: 96, name: 'empty' });
    this.emptyBtn.setDepth(D);
    this.armRing = this.add.graphics().setDepth(D - 1);
    this.armText = label(this, W / 2, 262, 'Tap a bottle to tip it out', { kind: 'script', size: 28, color: CSS.seaDeep }).setDepth(D).setVisible(false);
  }

  private placeCoinIcon(): void { this.coinIcon.x = W - 24 - this.coinText.width - 28; }

  private drawStars(): void {
    this.starMarks.forEach((m) => m.destroy());
    this.starMarks = starRow(this, W / 2, 68, this.state.starsLeft, 24, 10);
    this.starMarks.forEach((m) => m.setDepth(100));
    this.starsShown = this.state.starsLeft;
  }

  // ------------------------------------------------------------------ input
  private blockAt(x: number, y: number): Block | null {
    let best: Block | null = null;
    let bd = Infinity;
    for (const b of this.blocks) {
      if (Math.abs(x - b.hx) <= 64 && Math.abs(y - b.hy) <= 64) {
        const d = (x - b.hx) ** 2 + (y - b.hy) ** 2;
        if (d < bd) { bd = d; best = b; }
      }
    }
    return best;
  }

  private bottleAt(x: number, y: number): number {
    const L = this.lay;
    for (let i = 0; i < this.views.length; i++) {
      const cx = L.xs[i];
      if (Math.abs(x - cx) <= L.total / 2 + 12 && y >= L.shelfBot - L.tubeH - 70 && y <= L.shelfBot + 20) return i;
    }
    return -1;
  }

  private touched(): void {
    this.idleMs = 0;
    this.stopHint();
  }

  private onDown(p: Phaser.Input.Pointer): void {
    if (this.paused || this.cardOpen) return;
    this.touched();
    this.clearHand();
    if (this.state.won) return;
    if (this.armed) {
      const bi = this.bottleAt(p.x, p.y);
      if (bi >= 0) { this.tipBottle(bi); return; }
    }
    if (this.state.pouring || this.drag) return;
    const b = this.blockAt(p.x, p.y);
    if (!b) return;
    this.setArmed(false);
    this.tweens.killTweensOf(b.c);
    b.c.setDepth(60).setScale(1.1).setPosition(p.x, p.y - 40);
    b.shadow.setPosition(8, b.size * 0.62);
    this.drag = { block: b };
    sfx.tap();
    this.updateHot(p.x, p.y - 40);
  }

  private onMove(p: Phaser.Input.Pointer): void {
    if (this.paused || !this.drag) return;
    this.idleMs = 0;
    this.drag.block.c.setPosition(p.x, p.y - 40);
    this.updateHot(p.x, p.y - 40);
  }

  private onUp(p: Phaser.Input.Pointer): void {
    if (this.paused || !this.drag) return;
    const b = this.drag.block;
    this.drag = null;
    this.idleMs = 0;
    b.c.setPosition(p.x, p.y - 40);
    const target = nearestFunnel(b.c.x, b.c.y, this.views.map((v) => ({ x: v.fx, y: v.fy })));
    this.hot = -1;
    if (target >= 0 && canPour(this.state, target)) this.startPour(target, b);
    else this.sendHome(b);
  }

  private updateHot(x: number, y: number): void {
    const i = nearestFunnel(x, y, this.views.map((v) => ({ x: v.fx, y: v.fy })));
    this.hot = i >= 0 && canPour(this.state, i) ? i : -1;
  }

  private sendHome(b: Block): void {
    this.tweens.killTweensOf(b.c);
    this.tweens.add({ targets: b.c, x: b.hx, y: b.hy, scale: 1, angle: 0, duration: CONFIG.returnMs, ease: 'Cubic.easeOut',
      onComplete: () => { b.c.setDepth(20); b.shadow.setPosition(0, b.size * 0.48); } });
  }

  // ------------------------------------------------------------------ empty
  private toggleArm(): void {
    if (this.paused || this.state.won || this.state.pouring) return;
    this.setArmed(!this.armed);
  }

  private setArmed(on: boolean): void {
    this.armed = on;
    this.armText.setVisible(on);
    this.armRing.clear();
    if (on) this.armRing.lineStyle(6, C.sun, 1).strokeCircle(W - 72, H - 72, 54);
  }

  private tipBottle(bi: number): void {
    if (!canEmpty(this.state, bi)) { this.setArmed(false); return; }
    const v = this.views[bi];
    const old = this.state.bottles[bi].filled.slice();
    if (!emptyBottle(this.state, bi)) return;
    v.ghost = old;
    this.vmode = 'empty';
    this.pourBottle = bi;
    this.state.pouring = true;
    this.state.pourLeft = CONFIG.emptyMs;
    this.setArmed(false);
    this.emptyBtn.setEnabled(false);
    if (v.gift) { v.gift.destroy(); v.gift = null; }
    sfx.land();
    buzz(20);
    this.tweens.add({ targets: v.root, angle: 16, duration: CONFIG.emptyMs / 2, yoyo: true, ease: 'Sine.easeInOut' });
    for (let i = 0; i < 30; i++) {
      this.grains.push({ x: v.fx + Phaser.Math.Between(-18, 18), y: this.lay.shelfBot - this.lay.tubeH * 0.5, vx: Phaser.Math.Between(80, 260),
        vy: Phaser.Math.Between(-200, 0), c: tipColor(old[i % Math.max(1, old.length)]), bi: -1, life: 700 });
    }
  }

  // ------------------------------------------------------------------ pour
  private startPour(bi: number, b: Block): void {
    const res = pour(this.state, bi, b.color);
    if (!res) { this.sendHome(b); return; }
    this.moves += 1;
    this.vmode = 'pour';
    this.pourBottle = bi;
    this.pourSlot = res.slot;
    this.pourBlock = b;
    this.pourRes = res;
    const v = this.views[bi];
    adEvent('drink_bottle', 'poured');
    if (res.full) adEvent('drink_bottle', 'filled');
    this.tweens.killTweensOf(b.c);
    this.tweens.add({ targets: b.c, x: v.fx, y: v.fy - 52, angle: 140, scale: 1, duration: 160, ease: 'Cubic.easeOut' });
    this.tweens.add({ targets: v.bottle, angle: 4, duration: 160, yoyo: true, hold: CONFIG.pourMs - 320, ease: 'Sine.easeInOut' });
    sfx.pourStart();
    sfx.pourThickness(0.6);
    buzz(12);
  }

  private surfaceY(bi: number): number {
    const L = this.lay;
    const prog = this.state.pouring && this.vmode === 'pour' && this.pourBottle === bi ? 1 - this.state.pourLeft / CONFIG.pourMs : 1;
    const full = this.state.bottles[bi].filled.length - 1;
    return L.shelfBot - (full + prog) * L.slotH;
  }

  private onPourDone(): void {
    const L = this.lay;
    if (this.vmode === 'empty') {
      this.views[this.pourBottle].ghost = null;
      return;
    }
    sfx.pourStop();
    const res = this.pourRes;
    const v = this.views[this.pourBottle];
    if (this.pourBlock) { this.sendHome(this.pourBlock); this.pourBlock = null; }
    if (!res) return;
    sfx.land();
    this.shownScore = this.state.score;
    this.scoreText.setText(String(this.shownScore));
    this.tweens.add({ targets: this.scoreText, scale: 1.2, duration: 110, yoyo: true, ease: 'Cubic.easeOut' });
    if (res.clean) {
      sfx.success();
      this.pop(v.fx + 50, v.fy + 10, `+${res.points}`, CSS.success);
      this.flyCoin(v.fx, v.fy + 30);
      this.sparkle(v.fx, this.surfaceY(this.pourBottle), SAND_OF[this.state.bottles[this.pourBottle].target[res.slot]].color, 8);
    } else {
      sfx.fail();
      buzz([30, 40, 30]);
      v.flash = 400;
      this.pop(v.fx + 50, v.fy + 10, res.full ? `+${res.points}` : 'Muddy!', CSS.ink);
      this.cameras.main.shake(150, 0.004);
      this.tweens.add({ targets: v.root, x: v.root.x + 6, duration: 40, yoyo: true, repeat: 2, ease: 'Sine.easeInOut',
        onComplete: () => { v.root.x = L.xs[this.pourBottle]; } });
      if (this.state.starsLeft !== this.starsShown) this.drawStars();
    }
    if (res.full) this.addGift(this.pourBottle);
    if (res.won) this.winTimer = 900;
    this.pourRes = null;
  }

  private addGift(bi: number): void {
    const L = this.lay;
    const v = this.views[bi];
    if (v.gift) return;
    const bx = -L.total / 2 + L.bs / 2;
    const gs = L.bs > 200 ? 88 : L.bs > 150 ? 76 : 64;
    const c = this.add.container(bx, -L.bs - gs / 2 - 8);
    const plate = this.add.graphics();
    plate.fillStyle(C.woodDark, 0.9).fillRoundedRect(-gs / 2 - 6, gs / 2 - 4, gs + 12, 12, 5);
    c.add(plate);
    c.add(this.add.image(0, 0, 'gift_box').setDisplaySize(gs, gs));
    this.decorGift(c, gs);
    v.root.add(c);
    v.gift = c;
    c.setScale(0);
    this.tweens.add({ targets: c, scale: 1, duration: 260, ease: 'Back.easeOut' });
  }

  /** Twine, tag and frame around a gift ad; hidden when a brand's own gift picture is shown. */
  private decorGift(c: Phaser.GameObjects.Container, gs: number): void {
    if (this.brandGift) return;
    const g = this.add.graphics();
    g.lineStyle(3, C.ink, 1).strokeRoundedRect(-gs / 2 - 2, -gs / 2 - 2, gs + 4, gs + 4, 10);
    g.lineStyle(3, C.woodDark, 1).lineBetween(-gs / 2, 0, gs / 2, 0);
    g.fillStyle(C.white, 1).fillRoundedRect(gs / 2 - 20, gs / 2 - 14, 22, 16, 3);
    g.lineStyle(2, C.ink, 1).strokeRoundedRect(gs / 2 - 20, gs / 2 - 14, 22, 16, 3);
    c.add(g);
  }

  // ------------------------------------------------------------------ juice
  private pop(x: number, y: number, text: string, color: string): void {
    const t = label(this, x, y, text, { kind: 'display', size: 40, color }).setDepth(120);
    this.tweens.add({ targets: t, y: y - 70, alpha: 0, duration: 800, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  private sparkle(x: number, y: number, color: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.grains.push({ x: x + Phaser.Math.Between(-12, 12), y, vx: Phaser.Math.Between(-140, 140), vy: Phaser.Math.Between(-420, -180),
        c: i % 3 === 0 ? C.white : color, bi: -1, life: 600 });
    }
  }

  private flyCoin(x: number, y: number): void {
    const c = this.add.container(x, y).setDepth(120);
    if (!this.brandCoin) c.add(coinRing(this, 0, 0, 56));
    c.add(this.add.image(0, 0, 'coin').setDisplaySize(46, 46));
    c.setScale(0.4);
    this.tweens.add({ targets: c, scale: 1, duration: 160, ease: 'Back.easeOut' });
    this.tweens.add({
      targets: c, x: this.coinIcon.x, y: this.coinIcon.y, duration: 650, delay: 120, ease: 'Cubic.easeIn',
      onComplete: () => {
        c.destroy();
        this.coinShown += 1;
        this.coinText.setText(String(this.coinShown));
        this.placeCoinIcon();
        adEvent('coin', 'collected');
        this.tweens.add({ targets: this.coinIcon, scale: 1.3, duration: 90, yoyo: true, ease: 'Back.easeOut' });
      },
    });
  }

  // ------------------------------------------------------------------ hints
  private showHand(): void {
    const need = nextNeeded(this.state);
    if (!need) return;
    const b = this.blocks.find((k) => k.color === need.color);
    if (!b) return;
    const v = this.views[need.bottle];
    const ghost = this.add.container(b.hx, b.hy).setDepth(70).setAlpha(0.6);
    ghost.add(this.makePouch(b.color, b.size).g);
    const hand = this.add.container(b.hx + 18, b.hy + 34).setDepth(71);
    const hg = this.add.graphics();
    hg.fillStyle(C.white, 1).fillRoundedRect(-14, -10, 28, 52, 14);
    hg.lineStyle(4, C.ink, 1).strokeRoundedRect(-14, -10, 28, 52, 14);
    hg.fillStyle(C.white, 1).fillRoundedRect(-24, 18, 48, 40, 14);
    hg.lineStyle(4, C.ink, 1).strokeRoundedRect(-24, 18, 48, 40, 14);
    hand.add(hg);
    this.hand = [ghost, hand];
    const common = { duration: 1100, ease: 'Sine.easeInOut', hold: 500, repeat: -1, repeatDelay: 700 };
    this.tweens.add({ targets: ghost, x: v.fx, y: v.fy - 20, ...common });
    this.tweens.add({ targets: hand, x: v.fx + 18, y: v.fy + 14, ...common });
  }

  private clearHand(): void {
    for (const h of this.hand) { this.tweens.killTweensOf(h); h.destroy(); }
    this.hand = [];
  }

  private showHint(): void {
    const need = nextNeeded(this.state);
    if (!need) return;
    const b = this.blocks.find((k) => k.color === need.color);
    const v = this.views[need.bottle];
    const pulse = (t: Phaser.GameObjects.Container | Phaser.GameObjects.Graphics) => {
      this.hintObjs.push(t);
      this.hintTweens.push(this.tweens.add({ targets: t, scale: 1.12, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    };
    if (b) pulse(b.c);
    pulse(v.funnel);
  }

  private stopHint(): void {
    for (const t of this.hintTweens) t.stop();
    this.hintTweens = [];
    for (const o of this.hintObjs) (o as Phaser.GameObjects.Container).setScale(1);
    this.hintObjs = [];
  }

  // ------------------------------------------------------------------ pause
  private pauseRound(): void {
    if (this.paused || this.state.won || this.ended || this.cardOpen) return;
    this.paused = true;
    this.cancelDrag();
    sfx.pourStop();
    this.pauseUI = pauseOverlay(this, {
      onResume: () => this.resumeRound(),
      onHome: () => this.scene.start('title'),
      depth: 1000,
    });
  }

  private resumeRound(): void {
    if (!this.paused) return;
    this.paused = false;
    this.pauseUI?.destroy();
    this.pauseUI = null;
    this.idleMs = 0;
    if (this.state.pouring && this.vmode === 'pour') sfx.pourStart();
  }

  private cancelDrag(): void {
    if (this.drag) { this.sendHome(this.drag.block); this.drag = null; this.hot = -1; }
  }

  onBack(): boolean {
    if (this.cardOpen) return false;
    if (this.paused) { this.resumeRound(); return true; }
    this.pauseRound();
    return true;
  }

  // ------------------------------------------------------------------ win
  private win(): void {
    const s = this.state;
    this.ended = true;
    const store = progressStore();
    store.save(recordWin(store.load(), s));
    levelEnd(s.level, 'win', s.score, this.playMs, this.moves);
    sfx.win();
    buzz([40, 40, 80]);
    this.cameras.main.shake(180, 0.006);
    this.views.forEach((v) => {
      this.tweens.add({ targets: v.root, y: v.root.y - 20, duration: 260, ease: 'Cubic.easeOut' });
      this.sparkle(v.fx, this.lay.shelfBot - this.lay.tubeH, C.sun, 14);
    });
    this.time.delayedCall(450, () => this.showCard());
  }

  private showCard(): void {
    const s = this.state;
    this.cardOpen = true;
    const stars = starsFor(s.mudsMade);
    const store = progressStore();
    const best = (): number => store.load().bestScore[s.level] ?? s.score;
    const ph = Math.min(800, H - 96);
    const pw = 600;
    const cy = H / 2;
    const root = this.add.container(0, 0).setDepth(500);
    root.add(this.add.rectangle(W / 2, H / 2, W, H, C.sky, 0.7).setInteractive());
    const card = panel(this, W / 2, cy, pw, ph, 'Sold!');
    root.add(card);
    const top = -ph / 2 + 92;
    const bot = ph / 2;
    const marks = starRow(this, 0, top + 62, stars, 40, 16);
    card.add(marks);
    marks.forEach((m, i) => { m.setScale(0); this.tweens.add({ targets: m, scale: 1, delay: 250 + i * 180, duration: 260, ease: 'Back.easeOut' }); });
    const score = label(this, 0, top + 150, `${s.score}`, { kind: 'body', size: 60 });
    const bestT = label(this, 0, top + 205, `Best ${best()}`, { kind: 'body', size: 28, color: CSS.seaDeep });
    card.add([score, bestT]);

    const gy = top + 335;
    const gift = this.add.container(0, gy);
    const gp = this.add.graphics();
    gp.fillStyle(C.woodDark, 0.9).fillRoundedRect(-92, 66, 184, 14, 6);
    gift.add(gp);
    const gimg = this.add.image(0, 0, 'gift_box').setDisplaySize(140, 140);
    gift.add(gimg);
    this.decorGift(gift, 140);
    gift.setSize(160, 160).setInteractive({ useHandCursor: true }).setName('gift');
    const tag = label(this, 0, gy + 104, 'Tap to open: +50', { kind: 'script', size: 30, color: CSS.seaDeep });
    card.add([gift, tag]);
    this.tweens.add({ targets: gift, angle: 4, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    gift.on('pointerup', () => {
      const got = takeGift(s);
      if (!got) return;
      adEvent('gift_box', 'collected');
      sfx.win();
      buzz(30);
      const p = store.load();
      p.bestScore[s.level] = Math.max(p.bestScore[s.level] ?? 0, s.score);
      store.save(p);
      score.setText(String(s.score));
      bestT.setText(`Best ${best()}`);
      tag.setText(`+${got}`);
      this.tweens.killTweensOf(gift);
      gift.setAngle(0);
      this.tweens.add({ targets: gift, scale: 1.3, alpha: 0.3, duration: 260, ease: 'Back.easeOut' });
      gift.disableInteractive();
      this.sparkle(W / 2, cy + gy, C.sun, 24);
    });

    const last = s.level >= CONFIG.levels;
    const next = mainButton(this, 0, bot - 190, last ? 'Finish' : 'Next', () => {
      if (last) this.scene.start('over', { score: s.score, best: best() });
      else this.scene.restart({ level: s.level + 1 });
    }, { name: 'next' });
    const replay = secondaryButton(this, -145, bot - 70, 'Replay', () => this.scene.restart({ level: s.level }), { w: 260, h: 96, name: 'replay' });
    const home = secondaryButton(this, 145, bot - 70, 'Home', () => this.scene.start('title'), { w: 260, h: 96, name: 'home' });
    card.add([next, replay, home]);
    card.y = cy - H;
    this.tweens.add({ targets: card, y: cy, duration: 280, ease: 'Cubic.easeOut' });
  }

  // ------------------------------------------------------------------ frame
  update(_t: number, delta: number): void {
    if (this.paused) return;
    const dt = Math.min(delta, 250);
    if (!this.ended) this.playMs += dt;

    const was = this.state.pouring;
    tick(this.state, dt);
    if (was && !this.state.pouring) this.onPourDone();

    if (this.winTimer >= 0) {
      this.winTimer -= dt;
      if (this.winTimer < 0 && !this.state.pouring) this.win();
    }

    // idle hint (visual only)
    if (!this.state.pouring && !this.state.won && !this.drag) {
      this.idleMs += dt;
      if (this.idleMs >= CONFIG.hintIdleMs && this.hintTweens.length === 0) this.showHint();
    }

    // grains: the pour stream and the sparkles
    if (this.state.pouring && this.vmode === 'pour') {
      const v = this.views[this.pourBottle];
      const bs = this.state.bottles[this.pourBottle];
      const stripe = bs.filled[this.pourSlot];
      const col = stripe === MUD ? C.mud : SAND_OF[stripe as ColorId].color;
      this.spawnAcc += (dt / 1000) * 100;
      while (this.spawnAcc >= 1) {
        this.spawnAcc -= 1;
        this.grains.push({ x: v.fx + Phaser.Math.Between(-6, 6), y: v.fy + 28, vx: Phaser.Math.Between(-12, 12), vy: 120, c: col, bi: this.pourBottle, life: -1 });
      }
    }
    const sec = dt / 1000;
    for (let i = this.grains.length - 1; i >= 0; i--) {
      const g = this.grains[i];
      g.vy += 1400 * sec;
      g.x += g.vx * sec;
      g.y += g.vy * sec;
      if (g.life >= 0) g.life -= dt;
      if ((g.bi >= 0 && g.y >= this.surfaceY(g.bi)) || (g.bi < 0 && g.life <= 0) || g.y > H + 20) this.grains.splice(i, 1);
    }
    this.grainG.clear();
    for (const g of this.grains) this.grainG.fillStyle(g.c, 1).fillRect(g.x - 1.5, g.y - 1.5, 3, 3);

    // snap rings
    this.snapG.clear();
    this.views.forEach((v, i) => {
      const full = this.state.bottles[i].filled.length >= this.state.bottles[i].target.length;
      if (full) return;
      this.snapG.lineStyle(3, C.white, 0.55).strokeCircle(v.fx, v.fy, 62);
      if (this.hot === i) {
        this.snapG.fillStyle(C.sun, 0.28).fillCircle(v.fx, v.fy, CONFIG.snapRadius);
        this.snapG.lineStyle(5, C.sun, 1).strokeCircle(v.fx, v.fy, CONFIG.snapRadius);
      }
    });
    if (this.armed) {
      this.views.forEach((v, i) => {
        if (this.state.bottles[i].filled.length > 0) this.snapG.lineStyle(4, C.sun, 0.9).strokeRoundedRect(v.root.x - this.lay.total / 2 - 6, this.lay.shelfBot - this.lay.tubeH - 6, this.lay.total + 12, this.lay.tubeH + 12, 14);
      });
    }

    const canTip = !this.state.emptyUsed && !this.state.won;
    if (canTip !== this.tipEnabled) { this.tipEnabled = canTip; this.emptyBtn.setEnabled(canTip); }
    this.views.forEach((_v, i) => this.drawBottle(i, dt));
  }

  private drawBottle(bi: number, dt: number): void {
    const L = this.lay;
    const v = this.views[bi];
    const b = this.state.bottles[bi];
    const N = b.target.length;
    const tx = -L.total / 2 + L.bs + L.g1 + L.tw / 2;
    const x0 = tx - L.tw / 2;
    const sh = L.slotH;
    const g = v.tube;
    g.clear();
    g.fillStyle(C.sky, 0.35).fillRoundedRect(x0, -L.tubeH, L.tw, L.tubeH, 8);
    const emptying = v.ghost !== null;
    const items: Stripe[] = emptying ? (v.ghost as Stripe[]) : b.filled;
    const k = emptying ? Math.max(0, this.state.pourLeft / CONFIG.emptyMs) : 1;
    const pouringHere = this.state.pouring && this.vmode === 'pour' && this.pourBottle === bi;
    items.forEach((stripe, i) => {
      const frac = pouringHere && i === this.pourSlot ? 1 - this.state.pourLeft / CONFIG.pourMs : 1;
      const yBot = -i * sh * k;
      const h = sh * frac * k;
      const col = stripe === MUD ? C.mud : SAND_OF[stripe].color;
      g.fillStyle(col, 1).fillRect(x0 + 4, yBot - h, L.tw - 8, h);
      g.fillStyle(darker(col, 0.7), 1).fillRect(x0 + 4, yBot - h, L.tw - 8, Math.min(2, h));
      if (frac >= 1 && k >= 1 && sh >= 30) {
        const ms = Math.min(L.tw - 18, 22);
        if (stripe === MUD) {
          g.lineStyle(3, C.ink, 0.6).lineBetween(tx - ms / 3, yBot - sh / 2 - ms / 3, tx + ms / 3, yBot - sh / 2 + ms / 3)
            .lineBetween(tx + ms / 3, yBot - sh / 2 - ms / 3, tx - ms / 3, yBot - sh / 2 + ms / 3);
        } else drawStamp(g, SAND_OF[stripe].stamp, tx, yBot - sh / 2, ms, C.ink, 0.6);
      }
    });
    g.lineStyle(2, C.ink, 0.35).strokeRoundedRect(x0 - 1, -L.tubeH - 1, L.tw + 2, L.tubeH + 2, 9);
    g.lineStyle(2, C.white, 0.9).strokeRoundedRect(x0, -L.tubeH, L.tw, L.tubeH, 8);
    g.fillStyle(C.white, 0.5).fillRoundedRect(x0 + 5, -L.tubeH + 10, 5, L.tubeH - 30, 2);

    // label paper: stripes bottom to top in the order to pour
    const lx = tx + L.tw / 2 + L.g2 + L.lw / 2;
    const lg = v.lab;
    lg.clear();
    lg.fillStyle(C.white, 0.96).fillRoundedRect(lx - L.lw / 2, -L.tubeH, L.lw, L.tubeH, 6);
    lg.lineStyle(3, C.ink, 1).strokeRoundedRect(lx - L.lw / 2, -L.tubeH, L.lw, L.tubeH, 6);
    if (v.flash > 0) v.flash -= dt;
    for (let i = 0; i < N; i++) {
      const cy = -(i + 0.5) * sh;
      const col = SAND_OF[b.target[i]];
      const done = b.filled.length > i && b.filled[i] === b.target[i];
      lg.fillStyle(col.color, done ? 0.5 : 1).fillRoundedRect(lx - L.chip / 2, cy - L.chip / 2, L.chip, L.chip, 8);
      lg.lineStyle(2, C.ink, 1).strokeRoundedRect(lx - L.chip / 2, cy - L.chip / 2, L.chip, L.chip, 8);
      drawStamp(lg, col.stamp, lx, cy, L.chip * 0.5, C.ink, done ? 0.5 : 0.85);
      if (i === b.filled.length && !emptying) lg.lineStyle(4, C.sea, 1).strokeRoundedRect(lx - L.chip / 2 - 3, cy - L.chip / 2 - 3, L.chip + 6, L.chip + 6, 10);
      if (done) {
        lg.fillStyle(C.success, 1).fillCircle(lx + L.chip / 2 - 4, cy - L.chip / 2 + 4, 9);
        lg.lineStyle(3, C.white, 1).beginPath().moveTo(lx + L.chip / 2 - 9, cy - L.chip / 2 + 4).lineTo(lx + L.chip / 2 - 5, cy - L.chip / 2 + 8)
          .lineTo(lx + L.chip / 2 + 1, cy - L.chip / 2 - 1).strokePath();
      }
      if (v.flash > 0 && b.filled[i] === MUD) {
        lg.fillStyle(C.coral, Math.min(0.8, v.flash / 400)).fillRoundedRect(lx - L.chip / 2, cy - L.chip / 2, L.chip, L.chip, 8);
      }
    }
  }
}
