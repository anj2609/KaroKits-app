// The board: tap (or swipe) a tile next to a gap to slide it. When the grooves link the tap to the
// cup, the water flows through them tile by tile, the cup fills, and the win card opens.
import * as Phaser from 'phaser';
import { W, H } from '../kit';
import { adEvent, levelEnd, levelStart } from '../kit/adforge';
import { backdrop } from './backdrop';
import { LEVELS, progress } from './progress';
import { E, N, S, W as WEST, canSlide, flow, key, neighbour, parse, rc, slide, solve, stars, type Board, type Move } from './rules';
import { C, block, iconButton, label, sfx, star } from './style';
import { fixedKey, tileKey } from './tiles';

type Piece = Phaser.GameObjects.Image | Phaser.GameObjects.Container;

export class Play extends Phaser.Scene {
  state = { level: 0, moves: 0, best: 0, solved: false, board: '' };
  private board!: Board;
  private cell = 0;
  private ox = 0;
  private oy = 0;
  private pieces = new Map<number, Piece>();
  private busy = false;
  private movesText!: Phaser.GameObjects.Text;
  private levelStartedAt = 0;
  private water!: Phaser.GameObjects.Graphics;
  private hintRing?: Phaser.GameObjects.Graphics;
  private tutorial?: Phaser.GameObjects.Container;
  private pour: { t: number; ms: number; draw: (t: number) => void; cup: number } | null = null;

  constructor() { super('play'); }

  create(data: { level: number }) {
    const level = Phaser.Math.Clamp(data.level ?? 0, 0, LEVELS.length - 1);
    const def = LEVELS[level];
    this.board = parse(def);
    this.state = { level, moves: 0, best: def.best, solved: false, board: key(this.board) };
    this.busy = false;
    // Measurement: a level left without solving it (home, levels, restart) ends as 'quit'.
    const startedAt = Date.now();
    levelStart(level + 1);
    this.events.once('shutdown', () => {
      if (!this.state.solved) levelEnd(level + 1, 'quit', 0, Date.now() - startedAt, this.state.moves);
    });
    this.levelStartedAt = startedAt;
    this.pour = null;
    this.pieces.clear();

    backdrop(this, 0.35);
    const n = this.board.n;
    this.cell = Math.floor(Math.min(620, W - 80) / n);
    const size = this.cell * n;
    this.ox = (W - size) / 2;
    this.oy = H * 0.5 - size / 2 + 10;

    // the walnut tray
    const tray = this.add.graphics();
    const pad = 20;
    tray.fillStyle(C.walnutD, 1); tray.fillRoundedRect(this.ox - pad, this.oy - pad + 12, size + pad * 2, size + pad * 2, 36);
    tray.fillStyle(C.walnut, 1); tray.fillRoundedRect(this.ox - pad, this.oy - pad, size + pad * 2, size + pad * 2, 36);
    for (let i = 0; i < n * n; i++) {
      const { x, y } = this.cellCenter(i);
      this.add.image(x, y, 'cell').setDisplaySize(this.cell, this.cell);
    }
    this.water = this.add.graphics().setDepth(5);
    this.board.cells.forEach((p, i) => { if (p) this.pieces.set(i, this.makePiece(i)); });

    // HUD: level, moves, target
    label(this, 150, 90, `Level ${level + 1}`, 42, C.walnut, C.cream).setOrigin(0.5);
    this.movesText = label(this, W / 2 + 40, 90, 'Moves 0', 34, C.ink).setOrigin(0.5);
    const tg = this.add.graphics();
    for (let k = 0; k < 3; k++) star(tg, W - 150 + k * 40, 78, 16, true);
    label(this, W - 110, 120, `in ${def.best}`, 24, C.walnut);

    // bottom bar: home, levels, restart, hint
    const by = H - 110;
    iconButton(this, W / 2 - 210, by, 'home', () => this.leave('title'), { face: C.walnut, edge: C.walnutD });
    iconButton(this, W / 2 - 70, by, 'levels', () => this.leave('select'), { face: C.walnut, edge: C.walnutD });
    iconButton(this, W / 2 + 70, by, 'restart', () => { if (!this.busy) this.scene.restart({ level }); });
    iconButton(this, W / 2 + 210, by, 'hint', () => this.showHint(), { face: C.sage, edge: C.sageD });

    // input: tap a tile, or swipe it toward the gap
    let down: { i: number; x: number; y: number } | null = null;
    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: unknown[]) => {
      if (over.length) return;
      const i = this.cellAt(p.x, p.y);
      down = i === null ? null : { i, x: p.x, y: p.y };
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!down || this.busy) { down = null; return; }
      const { i, x, y } = down; down = null;
      const dx = p.x - x, dy = p.y - y;
      let to: number | null = null;
      if (Math.hypot(dx, dy) > 24) {
        const d = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? E : WEST) : (dy > 0 ? S : N);
        const nb = neighbour(this.board, i, d);
        if (nb !== null && this.board.cells[nb] === null && this.board.cells[i]?.kind === 'tile') to = nb;
      } else to = canSlide(this.board, i);
      if (to === null) this.bump(i); else this.doMove({ from: i, to });
    });

    const onHubPause = () => { if (this.scene.isActive() && !this.state.solved) { this.scene.pause(); this.scene.launch('pause', { level }); } };
    this.openPause = onHubPause;
    this.game.events.on('hub-pause', onHubPause);
    this.events.once('shutdown', () => this.game.events.off('hub-pause', onHubPause));

    if (level === 0 && !progress.tutorialSeen) this.showTutorial();
    this.cameras.main.fadeIn(180, 0xfb, 0xf3, 0xe6);
  }

  /** Opens the pause screen (the hub going to the background, or Back). */
  private openPause: () => void = () => {};

  /** Android's Back (and Escape), from the kit: the pause screen; the pause screen's own Back resumes. */
  onBack(): boolean {
    this.openPause();
    return true;
  }

  update(_time: number, delta: number) {
    if (!this.pour) return;
    this.pour.t += delta;
    const f = Math.min(1, this.pour.t / this.pour.ms);
    this.pour.draw(f);
    if (f >= 1) { const cup = this.pour.cup; this.pour = null; this.fillCup(cup); }
  }

  /** Centre of a cell in game units (for drawing, and for the checks' taps). */
  cellCenter(i: number) {
    const [r, c] = rc(this.board, i);
    return { x: this.ox + (c + 0.5) * this.cell, y: this.oy + (r + 0.5) * this.cell };
  }

  /** The solver's next best slide from here (the hint; also used by the checks). */
  hintMove(): Move | null {
    const s = solve(this.board);
    return s && s.length ? s[0] : null;
  }

  private cellAt(x: number, y: number): number | null {
    const c = Math.floor((x - this.ox) / this.cell), r = Math.floor((y - this.oy) / this.cell);
    if (r < 0 || c < 0 || r >= this.board.n || c >= this.board.n) return null;
    return r * this.board.n + c;
  }

  private makePiece(i: number): Piece {
    const p = this.board.cells[i]!;
    const { x, y } = this.cellCenter(i);
    const s = this.cell;
    if (p.kind === 'tile') return this.add.image(x, y, tileKey(p.pipe)).setDisplaySize(s, s).setDepth(2);
    if (p.kind === 'fixed') return this.add.image(x, y, fixedKey(p.pipe)).setDisplaySize(s, s).setDepth(2);
    if (p.kind === 'stone') return this.add.image(x, y, 'stone').setDisplaySize(s, s).setDepth(2);
    // tap and cup: an AdForge sprite on a sage plate the game draws (bigger than the sprite), so
    // they always read as start and end whatever a sponsor's picture is
    const ct = this.add.container(x, y).setDepth(p.kind === 'cup' ? 6 : 3);
    const plate = this.add.image(0, 0, 'plate').setDisplaySize(s, s);
    const sprite = this.add.image(0, -s * 0.04, p.kind).setDisplaySize(s * 0.8, s * 0.8);
    ct.add([plate, sprite]);
    if (p.kind === 'cup') ct.setData('sprite', sprite);
    return ct;
  }

  private doMove(m: Move) {
    const obj = this.pieces.get(m.from)!;
    this.clearHint();
    this.tutorial?.destroy(); this.tutorial = undefined;
    if (this.state.level === 0) progress.markTutorialSeen();
    this.board = slide(this.board, m);
    this.pieces.delete(m.from); this.pieces.set(m.to, obj);
    this.state.moves += 1; this.state.board = key(this.board);
    this.movesText.setText(`Moves ${this.state.moves}`);
    this.tweens.add({ targets: this.movesText, scale: 1.15, duration: 80, yoyo: true });
    sfx.tock(this.state.moves);
    // Game logic runs on the scene clock (update delta / this.time), never on tween completion:
    // tweens follow real time, so ?manual=1 checks could not step through them. Tweens are visual.
    const { x, y } = this.cellCenter(m.to);
    const sx = this.cell / (obj instanceof Phaser.GameObjects.Image ? obj.width : 1);
    this.tweens.killTweensOf(obj);
    if (obj instanceof Phaser.GameObjects.Image) obj.setScale(sx);
    this.tweens.add({
      targets: obj, x, y, duration: 120, ease: 'Quad.easeOut',
      onComplete: () => this.tweens.add({ targets: obj, scaleX: obj.scaleX * 1.06, scaleY: obj.scaleY * 0.94, duration: 50, yoyo: true }),
    });
    if (flow(this.board).solved) { this.busy = true; this.time.delayedCall(140, () => this.win()); }
  }

  private bump(i: number) {
    const obj = this.pieces.get(i);
    if (!obj || this.board.cells[i]?.kind === 'tap' || this.board.cells[i]?.kind === 'cup') return;
    sfx.bump();
    const x = obj.x;
    this.tweens.add({ targets: obj, x: x + 6, duration: 40, yoyo: true, repeat: 1, onComplete: () => { obj.x = x; } });
  }

  private showHint() {
    if (this.busy) return;
    const m = this.hintMove();
    if (!m) return;
    this.clearHint();
    const { x, y } = this.cellCenter(m.from);
    const g = this.add.graphics({ x, y }).setDepth(4);
    g.lineStyle(8, C.gold, 1); g.strokeRoundedRect(-this.cell / 2 + 4, -this.cell / 2 + 4, this.cell - 8, this.cell - 8, this.cell * 0.2);
    this.tweens.add({ targets: g, alpha: 0.25, duration: 420, yoyo: true, repeat: -1 });
    this.hintRing = g;
  }
  private clearHint() { this.hintRing?.destroy(); this.hintRing = undefined; }

  private showTutorial() {
    const m = this.hintMove();
    const below = this.oy + this.cell * this.board.n + 90, roomBelow = below + 50 < H - 170;
    const ct = this.add.container(W / 2, roomBelow ? below : this.oy - 74).setDepth(20);
    const card = this.add.graphics();
    block(card, -300, -44, 600, 96, C.cream, C.latte, C.cream, 30);
    ct.add([card, label(this, 0, -6, 'Tap a tile next to the gap to slide it', 30, C.walnut)]);
    this.tutorial = ct;
    if (m) this.showHint();
  }

  /** Water runs from the tap through each tile into the cup; then the cup fills and the card opens. */
  private win() {
    this.state.solved = true;
    const { path } = flow(this.board);
    const yo = this.cell * (0.46 - 0.5);
    const pts: Phaser.Math.Vector2[] = [];
    path.forEach((i, k) => {
      const c = this.cellCenter(i);
      if (k > 0) {
        const p = this.cellCenter(path[k - 1]);
        pts.push(new Phaser.Math.Vector2((p.x + c.x) / 2, (p.y + c.y) / 2 + yo));
      }
      pts.push(new Phaser.Math.Vector2(c.x, c.y + yo));
    });
    const lengths = pts.slice(1).map((p, k) => Phaser.Math.Distance.BetweenPoints(pts[k], p));
    const total = lengths.reduce((a, b) => a + b, 0);
    const seconds = 0.3 * path.length;
    sfx.pour(seconds);
    const draw = (t: number) => {
      this.water.clear();
      let left = total * t;
      const line: Phaser.Math.Vector2[] = [pts[0]];
      for (let k = 0; k < lengths.length && left > 0; k++) {
        const f = Math.min(1, left / lengths[k]);
        line.push(new Phaser.Math.Vector2(Phaser.Math.Linear(pts[k].x, pts[k + 1].x, f), Phaser.Math.Linear(pts[k].y, pts[k + 1].y, f)));
        left -= lengths[k];
      }
      this.water.lineStyle(this.cell * 0.16, C.water, 1); this.water.strokePoints(line, false, false);
      this.water.lineStyle(this.cell * 0.05, C.waterL, 1); this.water.strokePoints(line, false, false);
      for (const p of [line[0], line[line.length - 1]]) { this.water.fillStyle(C.water, 1); this.water.fillCircle(p.x, p.y, this.cell * 0.08); }
    };
    this.pour = { t: 0, ms: seconds * 1000, draw, cup: path[path.length - 1] };
  }

  private fillCup(cupIndex: number) {
    sfx.plop();
    const cup = this.pieces.get(cupIndex) as Phaser.GameObjects.Container;
    this.tweens.add({ targets: cup, scale: 1.18, duration: 160, yoyo: true, ease: 'Back.easeOut' });
    const { x, y } = this.cellCenter(cupIndex);
    const em = this.add.particles(x, y - this.cell * 0.3, 'drop', {
      speed: { min: 120, max: 320 }, angle: { min: 220, max: 320 }, gravityY: 900, lifespan: 700,
      scale: { start: 0.9, end: 0.2 }, tint: [C.water, C.waterL, 0xffffff], emitting: false,
    }).setDepth(30);
    em.explode(26);
    const got = stars(this.state.moves, this.state.best);
    adEvent('cup', 'served');
    levelEnd(this.state.level + 1, 'win', got, Date.now() - this.levelStartedAt, this.state.moves);
    const newBest = progress.record(this.state.level, got);
    this.time.delayedCall(650, () => this.scene.launch('win', { level: this.state.level, moves: this.state.moves, best: this.state.best, stars: got, newBest }));
  }

  private leave(to: 'title' | 'select') {
    this.cameras.main.fadeOut(160, 0xfb, 0xf3, 0xe6);
    this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(to));
  }
}

