// Play: one dive. Rules (src/game/rules.ts) own the round; this scene steps them on the scene clock,
// sends taps to them and turns their events into the dive's look and feel (style.ts only).
// Public state for the checks is this.state (publicState + paused), refreshed every frame.
import * as Phaser from 'phaser';
import { H, W, Store, adEvent, isBrandPicture, runEnd } from '../kit';
import { seedFrom } from '../hook';
import { CFG } from './config';
import { createRound, publicState, step, tap, timerRed, type Bubble, type Gem, type RoundEvent, type RoundState } from './rules';
import {
  C, EASE, EDGE, HEX, ICON, SIZE, UI_MS, LifeRing, attachAudio, buzz, fitText, gemGlow, glow, glowAt, iconButton, label, panel,
  pauseOverlay, porthole, rareTag, records, setMusicDepth, sfx, type PauseOverlay,
} from './style';

type PublicState = ReturnType<typeof publicState> & { paused: boolean; gemsCollected: number; raresFound: number };

interface BubbleView {
  root: Phaser.GameObjects.Container;
  tween?: Phaser.Tweens.Tween;
}

const hintStore = new Store<{ seen: boolean }>('rare-answer-dive.hint', { seen: false });

const SUB_W = 300;
const SUB_H = 150;
const PILOT = 76;
const DEPTH_LAYER = { backdrop: -100, dark: -90, plankton: -80, sub: 10, gem: 20, bubbles: 30, fx: 40, hud: 100, hint: 150, flash: 200 };

export class Play extends Phaser.Scene {
  state: PublicState = { ...publicState(createRound(1, 1280)), paused: false, gemsCollected: 0, raresFound: 0 };

  private round!: RoundState;
  private paused = false;
  private finished = false;
  private overlay: PauseOverlay | null = null;
  private elapsedMs = 0;

  private views = new Map<number, BubbleView>();
  private gemView: Phaser.GameObjects.Container | null = null;

  // world
  private backdrop!: Phaser.GameObjects.Image;
  private dark!: Phaser.GameObjects.Rectangle;
  private plankton: Phaser.GameObjects.Arc[] = [];
  private vis = { depth: 0 };
  private lastVis = 0;

  // sub
  private subY = 0;
  private subRoot!: Phaser.GameObjects.Container;
  private subBody!: Phaser.GameObjects.Container;
  private pilot!: Phaser.GameObjects.Image;
  private lampGlow!: Phaser.GameObjects.Graphics;
  private cone!: Phaser.GameObjects.Graphics;

  // HUD
  private lives: LifeRing[] = [];
  private depthText!: Phaser.GameObjects.Text;
  private card!: Phaser.GameObjects.Container;
  private promptText!: Phaser.GameObjects.Text;
  private timerG!: Phaser.GameObjects.Graphics;
  private dotsG!: Phaser.GameObjects.Graphics;
  private dotsText!: Phaser.GameObjects.Text;
  private gauge!: Phaser.GameObjects.Graphics;

  // first-play hint
  private hint: { finger: Phaser.GameObjects.Container; text: Phaser.GameObjects.Container } | null = null;

  constructor() { super('play'); }

  create() {
    this.paused = false;
    this.finished = false;
    this.overlay = null;
    this.elapsedMs = 0;
    this.views = new Map();
    this.gemView = null;
    this.plankton = [];
    this.lives = [];
    this.hint = null;
    this.vis = { depth: 0 };
    this.lastVis = 0;

    this.round = createRound(seedFrom((Date.now() ^ Math.floor(this.time.now * 1000)) >>> 0 || 1), H, W);
    this.syncState();

    attachAudio(this);
    setMusicDepth(0);
    this.cameras.main.setBackgroundColor(C.abyss);

    this.buildWorld();
    this.buildSub();
    this.buildHud();
    if (!hintStore.load().seen) this.buildHint();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return; // a button (pause) or the overlay took it
      this.onTap(p.x, p.y);
    });
    this.game.events.on('hub-pause', this.onHubPause, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.game.events.off('hub-pause', this.onHubPause, this));
  }

  // ------------------------------------------------------------------ loop
  update(_time: number, delta: number) {
    const dt = Math.min(delta, 100) / 1000;
    if (!this.paused && !this.finished) {
      this.elapsedMs += dt * 1000;
      this.handle(step(this.round, dt));
    }
    if (!this.paused) this.drift(dt);
    this.syncViews();
    this.drawTimer();
    this.drawGauge();
    this.syncState();
  }

  private syncState(): void {
    const r = this.round;
    this.state = { ...publicState(r), paused: this.paused, gemsCollected: r.gemsCollected, raresFound: r.raresFound };
  }

  private handle(events: RoundEvent[]): void {
    for (const e of events) {
      switch (e.type) {
        case 'promptStart': this.onPromptStart(e.index, e.text); break;
        case 'spawn': this.spawnView(e.bubble); break;
        case 'escape': this.removeView(e.bubble.id, 160); break;
        case 'promptEnd': this.onPromptEnd(e.faded); break;
        case 'gemSpawn': this.spawnGem(e.gem); break;
        case 'gemGone': this.fadeGem(); break;
        case 'clean': this.popup(W / 2, this.subY + 140, `Clean dive +${e.gain} m`, 'mint', 40); this.setDepth(); break;
        case 'over': this.onOver(e.reason); break;
      }
    }
  }

  // ------------------------------------------------------------------ world
  private buildWorld(): void {
    this.backdrop = this.add.image(0, 0, 'backdrop').setOrigin(0, 0).setDisplaySize(W, 1600).setDepth(DEPTH_LAYER.backdrop);
    this.dark = this.add.rectangle(W / 2, H / 2, W, H, C.abyss, 1).setAlpha(0).setDepth(DEPTH_LAYER.dark);
    for (let i = 0; i < 24; i++) {
      const s = this.add.circle(Phaser.Math.Between(0, W), Phaser.Math.Between(0, H), Phaser.Math.FloatBetween(1.5, 3.5),
        i % 3 === 0 ? C.cyan : C.foam, Phaser.Math.FloatBetween(0.15, 0.4)).setDepth(DEPTH_LAYER.plankton);
      s.setData('vy', Phaser.Math.FloatBetween(6, 18));
      s.setData('ph', Phaser.Math.FloatBetween(0, Math.PI * 2));
      this.plankton.push(s);
    }
  }

  /** Visual only: plankton drift, rushing up when the sub sinks; backdrop scroll and darkening by depth. */
  private drift(dt: number): void {
    const dv = this.vis.depth - this.lastVis;
    this.lastVis = this.vis.depth;
    for (const s of this.plankton) {
      s.y -= s.getData('vy') * dt + dv * 1.4;
      const ph = (s.getData('ph') as number) + dt * 0.8;
      s.setData('ph', ph);
      s.x += Math.sin(ph) * 0.2;
      if (s.y < -10) { s.y = H + 10; s.x = Phaser.Math.Between(0, W); }
    }
    const t = Math.min(this.vis.depth / CFG.darkAtDepth, 1);
    this.backdrop.y = -(1600 - H) * t;
    this.dark.setAlpha(0.6 * t);
  }

  // ------------------------------------------------------------------ sub, pilot, lamp
  private buildSub(): void {
    this.subY = Math.max(H * CFG.subYFrac, 430);
    this.subRoot = this.add.container(W / 2, this.subY).setDepth(DEPTH_LAYER.sub);
    this.subBody = this.add.container(0, 0);
    this.subRoot.add(this.subBody);

    // lamp: light cone (additive) and glow behind the lantern, cable to the nose
    const lx = 176, ly = 50;
    this.cone = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    this.cone.fillStyle(C.yellow, 0.07).fillTriangle(lx, ly, lx + 220, ly + 300, lx - 120, ly + 300);
    this.cone.fillStyle(C.foam, 0.05).fillTriangle(lx, ly, lx + 130, ly + 260, lx - 40, ly + 260);
    this.lampGlow = glowAt(this, lx, ly + 8, 46, C.yellow, 0.8);
    const cable = this.add.graphics();
    cable.lineStyle(3, C.shade, 1).beginPath();
    cable.moveTo(SUB_W * 0.44, 8);
    cable.lineTo(lx, ly - CFG.lampSize * 0.42);
    cable.strokePath();

    const hull = this.add.image(0, 0, 'sub').setDisplaySize(SUB_W, SUB_H);

    // pilot in the hatch porthole (ring hidden for a brand's own picture)
    const px = 0, py = -64;
    const pilotBrand = isBrandPicture('mascot');
    const pilotGlow = glowAt(this, px, py, 40, C.cyan, 0.5);
    const parts: Phaser.GameObjects.GameObject[] = [this.cone, this.lampGlow, cable, hull, pilotGlow];
    if (!pilotBrand) parts.push(porthole(this, px, py, 46, 0.9));
    this.pilot = this.add.image(px, py, 'mascot').setDisplaySize(PILOT, PILOT);
    parts.push(this.pilot);
    if (!pilotBrand) {
      const shine = this.add.graphics();
      shine.lineStyle(4, C.white, 0.3).beginPath().arc(px, py, 30, Math.PI * 1.15, Math.PI * 1.7).strokePath();
      parts.push(shine);
    }
    const lamp = this.add.image(lx, ly, 'lantern').setDisplaySize(CFG.lampSize, CFG.lampSize);
    parts.push(lamp);
    this.subBody.add(parts);

    this.tweens.add({ targets: this.subBody, y: 4, duration: 1500, yoyo: true, repeat: -1, ease: EASE.drift });
    this.tweens.add({ targets: lamp, angle: { from: -5, to: 5 }, duration: 1800, yoyo: true, repeat: -1, ease: EASE.drift });
  }

  private subDive(px: number): void {
    this.tweens.killTweensOf(this.subRoot);
    this.subRoot.y = this.subY;
    this.tweens.add({ targets: this.subRoot, y: this.subY + px, duration: CFG.sinkTweenMs / 2, yoyo: true, ease: EASE.drift });
  }

  private lampFlare(rare: boolean): void {
    this.tweens.killTweensOf([this.lampGlow, this.cone]);
    this.lampGlow.setScale(1);
    this.cone.setScale(1).setAlpha(1);
    this.tweens.add({ targets: this.lampGlow, scale: rare ? 2.2 : 1.5, duration: rare ? 300 : 160, yoyo: true, ease: EASE.ui });
    this.tweens.add({ targets: this.cone, alpha: rare ? 2.5 : 1.6, duration: rare ? 300 : 160, yoyo: true, ease: EASE.ui });
  }

  private cheer(): void {
    this.tweens.killTweensOf(this.pilot);
    this.pilot.setPosition(0, -64).setAngle(0);
    this.tweens.add({ targets: this.pilot, y: -78, angle: { from: -8, to: 8 }, duration: 140, yoyo: true, ease: EASE.ui });
  }

  // ------------------------------------------------------------------ HUD
  private buildHud(): void {
    const top = EDGE + ICON / 2; // 72
    for (let i = 0; i < CFG.hearts; i++) {
      this.lives.push(new LifeRing(this, EDGE + 26 + i * 60, top, 24).setDepth(DEPTH_LAYER.hud));
    }
    this.depthText = label(this, W - EDGE - ICON - 20, top, '0 m', { font: 'mono', size: SIZE.depth + 8, color: 'foam', originX: 1 })
      .setDepth(DEPTH_LAYER.hud);
    iconButton(this, W - EDGE - ICON / 2, top, 'pause', () => this.openPause(), { name: 'pause' }).setDepth(DEPTH_LAYER.hud);

    // prompt card
    const cy = 190;
    this.card = this.add.container(W / 2, cy).setDepth(DEPTH_LAYER.hud);
    const slab = panel(this, 0, 0, W - EDGE * 2, 120);
    this.promptText = label(this, 0, 0, 'Get ready to dive', { size: SIZE.prompt, wrap: W - EDGE * 2 - 60, color: 'mist' });
    this.card.add([slab, this.promptText]);
    this.timerG = this.add.graphics().setDepth(DEPTH_LAYER.hud);
    this.dotsG = this.add.graphics().setDepth(DEPTH_LAYER.hud);
    this.dotsText = label(this, W / 2 + 100, 300, '', { font: 'mono', size: SIZE.small, color: 'mist', originX: 0 }).setDepth(DEPTH_LAYER.hud);
    this.drawDots();
    this.gauge = this.add.graphics().setDepth(DEPTH_LAYER.hud - 1);
  }

  private drawTimer(): void {
    const r = this.round;
    const w = 560, h = 10, x = W / 2 - w / 2, y = 266;
    const g = this.timerG;
    g.clear();
    g.fillStyle(C.abyss, 0.7).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, (h + 4) / 2);
    const k = r.phase === 'prompt' ? r.promptTimeLeft / CFG.promptSec : r.phase === 'intro' ? 1 : 0;
    if (k > 0) g.fillStyle(timerRed(r) ? C.coral : C.cyan, 1).fillRoundedRect(x, y, Math.max(h, w * k), h, h / 2);
  }

  private drawDots(): void {
    const r = this.round;
    const g = this.dotsG;
    const n = CFG.promptsPerRound, gap = 30, y = 300;
    const x0 = W / 2 - ((n - 1) * gap) / 2;
    g.clear();
    for (let i = 0; i < n; i++) {
      const x = x0 + i * gap;
      const started = r.phase !== 'intro' && i <= r.promptIndex;
      if (i < r.promptIndex || (started && r.phase !== 'prompt' && i === r.promptIndex)) g.fillStyle(C.cyan, 0.8).fillCircle(x, y, 7);
      else if (started) { g.fillStyle(C.yellow, 1).fillCircle(x, y, 9); }
      else g.lineStyle(2, C.mist, 0.8).strokeCircle(x, y, 7);
    }
    this.dotsText.setPosition(x0 + (n - 1) * gap + 24, y);
    this.dotsText.setText(`${Math.min(r.promptIndex + 1, n)}/${n}`);
  }

  /** Depth gauge: a thin ruler on the left edge, ticks every 50 m, a small yellow marker. */
  private drawGauge(): void {
    const g = this.gauge;
    const x = EDGE + 8, top = 340, bottom = H - 60, mid = (top + bottom) / 2, ppm = 1.4;
    g.clear();
    g.lineStyle(2, C.mist, 0.35).lineBetween(x, top, x, bottom);
    const v = this.vis.depth;
    const lo = Math.ceil((v - (mid - top) / ppm) / 50) * 50;
    for (let m = Math.max(0, lo); m <= v + (bottom - mid) / ppm; m += 50) {
      const y = mid + (m - v) * ppm;
      const major = m % 250 === 0;
      g.lineStyle(2, major ? C.cyan : C.mist, major ? 0.7 : 0.4).lineBetween(x, y, x + (major ? 18 : 10), y);
    }
    g.fillStyle(C.yellow, 1).fillTriangle(x + 4, mid, x + 20, mid - 8, x + 20, mid + 8);
  }

  private setDepth(): void {
    const d = this.round.depth;
    this.depthText.setText(`${d} m`);
    this.tweens.killTweensOf(this.depthText);
    this.depthText.setScale(1);
    this.tweens.add({ targets: this.depthText, scale: 1.18, duration: 110, yoyo: true, ease: EASE.ui });
    this.tweens.killTweensOf(this.vis);
    this.tweens.add({ targets: this.vis, depth: d, duration: CFG.sinkTweenMs, ease: EASE.ui });
    setMusicDepth(d);
  }

  // ------------------------------------------------------------------ prompts
  private onPromptStart(index: number, text: string): void {
    this.tweens.killTweensOf(this.card);
    this.promptText.setText(text).setColor(HEX.foam).setFontSize(SIZE.prompt);
    fitText(this.promptText, W - EDGE * 2 - 60, 28, 104);
    this.card.setPosition(W * 1.5, 190).setAlpha(1);
    this.tweens.add({ targets: this.card, x: W / 2, duration: UI_MS * 2, ease: EASE.ui });
    this.drawDots();
    sfx.ping();
    // sonar ring from the sub
    const ring = this.add.circle(W / 2, this.subY, 40).setStrokeStyle(3, C.cyan, 0.7).setDepth(DEPTH_LAYER.fx);
    this.tweens.add({ targets: ring, radius: 520, alpha: 0, duration: 900, ease: EASE.ui, onComplete: () => ring.destroy() });
    void index;
  }

  private onPromptEnd(faded: Bubble[]): void {
    for (const b of faded) this.removeView(b.id, 300);
    this.drawDots();
    if (this.round.promptIndex < CFG.promptsPerRound - 1) {
      this.tweens.add({ targets: this.card, x: -W / 2, duration: UI_MS * 2, delay: 500, ease: EASE.ui });
    }
  }

  // ------------------------------------------------------------------ bubbles
  private spawnView(b: Bubble): void {
    const brand = isBrandPicture('balloon');
    const d = b.r * 2;
    const root = this.add.container(b.x, b.y).setDepth(DEPTH_LAYER.bubbles);
    const parts: Phaser.GameObjects.GameObject[] = [];
    const gl = this.add.graphics().setBlendMode(Phaser.BlendModes.ADD);
    glow(gl, 0, 0, b.r * 0.85, C.cyan, 0.55);
    parts.push(gl);
    if (!brand) parts.push(this.add.circle(0, 0, b.r, C.abyss, 0.3));
    parts.push(this.add.image(0, 0, 'balloon').setDisplaySize(d, d));
    if (!brand) {
      const ring = this.add.graphics();
      ring.lineStyle(3, C.cyan, 0.7).strokeCircle(0, 0, b.r);
      ring.lineStyle(5, C.white, 0.3).beginPath().arc(0, 0, b.r - 10, Math.PI * 1.1, Math.PI * 1.45).strokePath();
      if (b.tier === 'rare') ring.lineStyle(3, C.yellow, 0.45).strokeCircle(0, 0, b.r + 6);
      parts.push(ring);
    }
    // the word plate on the lower part, word on top (never inside the sprite)
    const t = label(this, 0, b.r * 0.34, b.word, { size: SIZE.answer, color: 'foam' });
    const ph = 44, pad = 28;
    // widest plate the bubble holds at the plate's lower edge (the chord there), so the plate stays inside
    const edgeY = b.r * 0.34 + ph / 2;
    const maxPw = 2 * Math.sqrt(Math.max(0, b.r * b.r - edgeY * edgeY)) - 8;
    fitText(t, maxPw - pad, SIZE.answerMin);
    if (t.width > maxPw - pad) t.setScale((maxPw - pad) / t.width); // last resort: never spill past the plate
    const pw = Math.min(maxPw, t.displayWidth + pad);
    const plate = this.add.graphics();
    plate.fillStyle(C.deep, 0.8).fillRoundedRect(-pw / 2, b.r * 0.34 - ph / 2, pw, ph, ph / 2);
    parts.push(plate);
    if (!brand) {
      const frame = this.add.graphics();
      frame.lineStyle(2, C.cyan, 0.5).strokeRoundedRect(-pw / 2, b.r * 0.34 - ph / 2, pw, ph, ph / 2);
      parts.push(frame);
    }
    parts.push(t);
    root.add(parts);
    const tween = this.tweens.add({ targets: root, scale: 1.03, duration: 1200, yoyo: true, repeat: -1, ease: EASE.drift });
    this.views.set(b.id, { root, tween });
  }

  private removeView(id: number, fadeMs: number): void {
    const v = this.views.get(id);
    if (!v) return;
    this.views.delete(id);
    v.tween?.stop();
    this.tweens.add({ targets: v.root, alpha: 0, duration: fadeMs, onComplete: () => v.root.destroy() });
  }

  private syncViews(): void {
    for (const b of this.round.bubbles) this.views.get(b.id)?.root.setPosition(b.x, b.y);
    const g = this.round.gem;
    if (g && this.gemView) this.gemView.setPosition(g.x, g.y + Math.sin(g.age * 3) * 8);
    if (this.hint) {
      const target = this.hintTarget();
      this.hint.finger.setVisible(!!target);
      if (target) this.hint.finger.setPosition(target.x, target.y);
    }
  }

  // ------------------------------------------------------------------ gem
  private spawnGem(g: Gem): void {
    this.gemView?.destroy();
    const brand = isBrandPicture('gem');
    const root = this.add.container(g.x, g.y).setDepth(DEPTH_LAYER.gem);
    const parts: Phaser.GameObjects.GameObject[] = [gemGlow(this, 0, 0, 58)];
    if (!brand) parts.push(this.add.circle(0, 0, 56, C.abyss, 0.3));
    parts.push(this.add.image(0, 0, 'gem').setDisplaySize(CFG.gemSize, CFG.gemSize));
    if (!brand) parts.push(this.add.circle(0, 0, 58).setStrokeStyle(4, C.cyan, 0.9));
    root.add(parts);
    root.setScale(0.4);
    this.tweens.add({ targets: root, scale: 1, duration: 360, ease: EASE.pop });
    this.gemView = root;
    for (let i = 0; i < 4; i++) {
      this.time.delayedCall(i * 500, () => { if (this.gemView === root) this.sparkle(root.x, root.y, C.violet, 3, 40); });
    }
  }

  private fadeGem(): void {
    const v = this.gemView;
    if (!v) return;
    this.gemView = null;
    this.tweens.add({ targets: v, alpha: 0, duration: 200, onComplete: () => v.destroy() });
  }

  // ------------------------------------------------------------------ taps
  private onTap(x: number, y: number): void {
    if (this.paused || this.finished) return;
    if (this.hint) this.hint.text.setAlpha(0.5);
    const res = tap(this.round, x, y);
    if (res.kind === 'none') return;
    if (this.hint) this.dropHint(res.kind === 'valid');

    if (res.kind === 'valid') {
      const b = res.bubble;
      const rare = b.tier === 'rare';
      adEvent('balloon', 'popped');
      adEvent('mascot', 'cheered');
      this.popGood(b, rare);
      this.popup(b.x, b.y - 30, `+${res.gain} m`, rare ? 'violet' : 'mint', rare ? 52 : 40);
      if (res.streak >= 2) this.popup(b.x, b.y + 20, `x${(1 + CFG.streakStep * Math.min(res.streak - 1, CFG.streakCap)).toFixed(1)}`, 'cyan', 28, 120);
      this.cheer();
      this.lampFlare(rare);
      if (rare) {
        adEvent('lantern', 'lit');
        sfx.rare();
        buzz([20, 30, 40]);
        this.cameras.main.shake(260, 0.004);
        this.subDive(90);
        const tag = rareTag(this, b.x, b.y - 90).setDepth(DEPTH_LAYER.fx).setScale(0.6);
        this.tweens.add({ targets: tag, scale: 1, y: b.y - 120, duration: 300, ease: EASE.pop });
        this.tweens.add({ targets: tag, alpha: 0, delay: 800, duration: 300, onComplete: () => tag.destroy() });
      } else {
        sfx.pop();
        buzz(15);
        this.subDive(b.tier === 'uncommon' ? 50 : 24);
      }
      this.setDepth();
      this.handle(res.events);
    } else if (res.kind === 'decoy') {
      const b = res.bubble;
      adEvent('balloon', 'popped');
      this.popBad(b);
      sfx.wrong();
      buzz([30, 40, 30]);
      this.cameras.main.shake(180, 0.007);
      this.flash(C.coral, 0.08, 120);
      const lost = this.lives[res.hearts];
      if (lost) {
        lost.setBroken(true);
        this.tweens.add({ targets: lost, scale: 1.3, duration: 120, yoyo: true, ease: EASE.ui });
      }
      if (res.sinking) {
        for (const f of res.faded) this.removeView(f.id, 250);
        sfx.dive();
        this.tweens.killTweensOf(this.subRoot);
        this.tweens.add({ targets: this.subRoot, y: this.subY + 180, alpha: 0.5, duration: CFG.sinkingSec * 1000, ease: 'Sine.easeIn' });
      }
    } else if (res.kind === 'gem') {
      adEvent('gem', 'collected');
      sfx.gem();
      buzz(25);
      const v = this.gemView;
      this.gemView = null;
      if (v) {
        this.tweens.add({ targets: v, x: this.depthText.x - 60, y: this.depthText.y, scale: 0.3, alpha: 0, duration: 420, ease: EASE.ui, onComplete: () => v.destroy() });
      }
      this.sparkle(res.gem.x, res.gem.y, C.violet, 10, 90);
      this.sparkle(res.gem.x, res.gem.y, C.cyan, 6, 70);
      this.popup(res.gem.x, res.gem.y - 50, `+${res.gain} m`, 'violet', 48);
      this.setDepth();
      this.handle(res.events);
    }
  }

  /** Correct pop: swell 1.0 -> 1.15 in 70 ms, burst into 8 cyan micro-bubbles, mint ring 220 ms. */
  private popGood(b: Bubble, rare: boolean): void {
    const v = this.views.get(b.id);
    this.views.delete(b.id);
    if (v) {
      v.tween?.stop();
      this.tweens.add({
        targets: v.root, scale: 1.15, duration: 70, ease: EASE.ui,
        onComplete: () => this.tweens.add({ targets: v.root, alpha: 0, scale: 1.3, duration: 90, onComplete: () => v.root.destroy() }),
      });
    }
    const col = rare ? C.violet : C.cyan;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const m = this.add.circle(b.x + Math.cos(a) * b.r * 0.6, b.y + Math.sin(a) * b.r * 0.6, Phaser.Math.Between(5, 10))
        .setStrokeStyle(2, col, 0.9).setDepth(DEPTH_LAYER.fx);
      this.tweens.add({
        targets: m, x: m.x + Math.cos(a) * 50, y: m.y + Math.sin(a) * 40 - 110, alpha: 0, scale: 0.5,
        duration: Phaser.Math.Between(500, 800), ease: EASE.ui, onComplete: () => m.destroy(),
      });
    }
    const ring = this.add.circle(b.x, b.y, b.r).setStrokeStyle(5, C.mint, 0.9).setDepth(DEPTH_LAYER.fx);
    this.tweens.add({ targets: ring, scale: 1.5, alpha: 0, duration: 220, ease: EASE.ui, onComplete: () => ring.destroy() });
    if (rare) {
      const gl = glowAt(this, b.x, b.y, b.r, C.violet, 1).setDepth(DEPTH_LAYER.fx);
      this.tweens.add({ targets: gl, scale: 2, alpha: 0, duration: 500, ease: EASE.ui, onComplete: () => gl.destroy() });
      this.sparkle(b.x, b.y, C.violet, 10, 120);
    }
  }

  /** Wrong pop: the bubble pops into coral specks. */
  private popBad(b: Bubble): void {
    const v = this.views.get(b.id);
    this.views.delete(b.id);
    if (v) {
      v.tween?.stop();
      this.tweens.add({ targets: v.root, scale: 0.7, alpha: 0, duration: 140, ease: EASE.ui, onComplete: () => v.root.destroy() });
    }
    for (let i = 0; i < 12; i++) {
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const s = this.add.circle(b.x, b.y, Phaser.Math.Between(3, 6), C.coral, 1).setDepth(DEPTH_LAYER.fx);
      const dist = Phaser.Math.Between(50, 110);
      this.tweens.add({
        targets: s, x: b.x + Math.cos(a) * dist, y: b.y + Math.sin(a) * dist + 30, alpha: 0,
        duration: Phaser.Math.Between(300, 500), ease: EASE.ui, onComplete: () => s.destroy(),
      });
    }
    const ring = this.add.circle(b.x, b.y, b.r * 0.8).setStrokeStyle(4, C.coral, 0.9).setDepth(DEPTH_LAYER.fx);
    this.tweens.add({ targets: ring, scale: 1.4, alpha: 0, duration: 220, ease: EASE.ui, onComplete: () => ring.destroy() });
  }

  private sparkle(x: number, y: number, col: number, n: number, spread: number): void {
    for (let i = 0; i < n; i++) {
      const a = Phaser.Math.FloatBetween(0, Math.PI * 2);
      const d = Phaser.Math.FloatBetween(spread * 0.4, spread);
      const s = this.add.star(x, y, 4, 2, 7, col, 1).setDepth(DEPTH_LAYER.fx).setBlendMode(Phaser.BlendModes.ADD);
      this.tweens.add({
        targets: s, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, angle: 90, alpha: 0, scale: 0.4,
        duration: Phaser.Math.Between(400, 700), ease: EASE.ui, onComplete: () => s.destroy(),
      });
    }
  }

  private popup(x: number, y: number, text: string, color: 'mint' | 'violet' | 'cyan' | 'foam', size: number, delay = 0): void {
    const t = label(this, Phaser.Math.Clamp(x, 140, W - 140), y, text, { font: 'mono', size, color }).setDepth(DEPTH_LAYER.fx + 1);
    t.setStroke('#040B1F', 6).setScale(0.6).setAlpha(0);
    this.tweens.add({ targets: t, scale: 1, alpha: 1, duration: 180, delay, ease: EASE.pop });
    this.tweens.add({ targets: t, y: y - 90, duration: 900, delay, ease: EASE.ui });
    this.tweens.add({ targets: t, alpha: 0, duration: 300, delay: delay + 650, onComplete: () => t.destroy() });
  }

  private flash(col: number, alpha: number, ms: number): void {
    const r = this.add.rectangle(W / 2, H / 2, W, H, col, 1).setAlpha(0).setDepth(DEPTH_LAYER.flash);
    this.tweens.add({ targets: r, alpha, duration: ms / 2, yoyo: true, onComplete: () => r.destroy() });
  }

  // ------------------------------------------------------------------ first-play hint
  private buildHint(): void {
    const finger = this.add.container(0, 0).setDepth(DEPTH_LAYER.hint).setVisible(false);
    const ring = this.add.circle(0, 0, 34).setStrokeStyle(4, C.cyan, 0.9);
    const hand = this.add.graphics();
    // a simple pointing finger drawn in foam lines, tip at the bubble centre
    hand.fillStyle(C.abyss, 0.5).fillRoundedRect(10, 14, 30, 74, 15);
    hand.fillStyle(C.foam, 1).fillRoundedRect(6, 8, 26, 70, 13);
    hand.fillStyle(C.foam, 1).fillRoundedRect(-2, 46, 50, 52, 18);
    hand.lineStyle(2, C.mist, 1).strokeRoundedRect(6, 8, 26, 70, 13);
    finger.add([ring, hand]);
    this.tweens.add({ targets: ring, scale: 1.35, alpha: 0.2, duration: 700, yoyo: true, repeat: -1, ease: EASE.drift });
    this.tweens.add({ targets: hand, x: 6, y: 8, duration: 700, yoyo: true, repeat: -1, ease: EASE.drift });

    const y = H - EDGE - 70;
    const text = this.add.container(W / 2, y).setDepth(DEPTH_LAYER.hint);
    const t = label(this, 0, 0, 'Tap right answers', { size: 36 });
    text.add([panel(this, 0, 0, t.width + 80, 84, { radius: 42 }), t]);
    this.tweens.add({ targets: text, scale: 1.04, duration: 900, yoyo: true, repeat: -1, ease: EASE.drift });
    this.hint = { finger, text };
  }

  private hintTarget(): Bubble | null {
    if (this.round.promptIndex !== 0 || this.round.phase !== 'prompt') return null;
    for (const b of this.round.bubbles) {
      if (b.tier !== 'decoy' && b.y < H - 120 && b.y > 340) return b;
    }
    return null;
  }

  private dropHint(learned: boolean): void {
    const h = this.hint;
    if (!h) return;
    this.hint = null;
    if (learned) hintStore.save({ seen: true });
    this.tweens.add({ targets: [h.finger, h.text], alpha: 0, duration: UI_MS, onComplete: () => { h.finger.destroy(); h.text.destroy(); } });
  }

  // ------------------------------------------------------------------ pause, Back
  onBack(): boolean {
    if (this.overlay) this.resume();
    else if (!this.finished) this.openPause();
    return true;
  }

  private onHubPause(): void {
    if (!this.finished && !this.overlay && this.scene.isActive()) this.openPause();
  }

  private openPause(): void {
    if (this.overlay || this.finished) return;
    this.paused = true;
    this.syncState();
    this.overlay = pauseOverlay(this, { onResume: () => this.resume(), onHome: () => this.quitHome() });
  }

  private resume(): void {
    const o = this.overlay;
    this.overlay = null;
    o?.close();
    this.paused = false;
    this.syncState();
  }

  private quitHome(): void {
    this.overlay = null;
    if (!this.finished) {
      this.finished = true;
      runEnd(this.round.depth, Math.round(this.elapsedMs), 'quit');
    }
    this.scene.start('title');
  }

  // ------------------------------------------------------------------ round end
  private onOver(reason: 'prompts' | 'hearts'): void {
    if (this.finished) return;
    this.finished = true;
    this.dropHint(false);
    const r = this.round;
    const prev = records.load();
    const newBest = r.depth > 0 && r.depth > prev.best;
    const best = Math.max(prev.best, r.depth);
    records.save({ best, dives: prev.dives + 1 });
    runEnd(r.depth, Math.round(this.elapsedMs), reason);
    sfx.over();
    this.fadeGem();
    for (const id of [...this.views.keys()]) this.removeView(id, 300);
    if (reason === 'prompts') {
      this.tweens.killTweensOf(this.subRoot);
      this.tweens.add({ targets: this.subRoot, y: this.subY + 120, duration: 900, ease: EASE.drift });
    }
    this.tweens.add({ targets: this.card, alpha: 0, duration: 400 });
    this.time.delayedCall(1100, () => {
      this.scene.start('over', { score: r.depth, best, newBest, prevBest: prev.best, gems: r.gemsCollected, rares: r.raresFound, reason });
    });
  }
}
