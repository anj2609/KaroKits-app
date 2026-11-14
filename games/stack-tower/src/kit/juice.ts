// KIT CORE. "Juice": the feedback that makes a casual game feel premium. Every game uses these
// instead of inventing its own, so timings and feel stay consistent across the hub.
import * as Phaser from 'phaser';

type Target = Phaser.GameObjects.Components.Transform & Phaser.GameObjects.GameObject;

/** Makes the shared particle textures once per game: a soft dot and a 4-point spark. */
export function makeKitTextures(scene: Phaser.Scene): void {
  if (!scene.textures.exists('kit-dot')) {
    const g = scene.make.graphics({}, false);
    for (let r = 16; r > 0; r--) { g.fillStyle(0xffffff, (1 - r / 16) * 0.25 + 0.04); g.fillCircle(16, 16, r); }
    g.fillStyle(0xffffff, 1); g.fillCircle(16, 16, 7);
    g.generateTexture('kit-dot', 32, 32); g.destroy();
  }
  if (!scene.textures.exists('kit-spark')) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(16, 0, 19, 16, 13, 16); g.fillTriangle(16, 32, 19, 16, 13, 16);
    g.fillTriangle(0, 16, 16, 13, 16, 19); g.fillTriangle(32, 16, 16, 13, 16, 19);
    g.generateTexture('kit-spark', 32, 32); g.destroy();
  }
  if (!scene.textures.exists('kit-px')) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0xffffff, 1); g.fillRect(0, 0, 4, 4); g.generateTexture('kit-px', 4, 4); g.destroy();
  }
}

/** A quick scale pop: 1 -> amount -> 1. Use on every tap target and every score change. */
export function pop(scene: Phaser.Scene, t: Target & { scaleX: number; scaleY: number }, amount = 1.12, ms = 110): void {
  const sx = t.scaleX, sy = t.scaleY;
  scene.tweens.add({ targets: t, scaleX: sx * amount, scaleY: sy * amount, duration: ms, yoyo: true, ease: 'Quad.easeOut',
    onComplete: () => { t.scaleX = sx; t.scaleY = sy; } });
}

/** Squash on landing: wide and short, then springs back. */
export function squash(scene: Phaser.Scene, t: Target & { scaleX: number; scaleY: number }, amount = 0.12): void {
  const sx = t.scaleX, sy = t.scaleY;
  scene.tweens.add({ targets: t, scaleX: sx * (1 + amount), scaleY: sy * (1 - amount), duration: 70, yoyo: true, ease: 'Sine.easeOut',
    onComplete: () => { t.scaleX = sx; t.scaleY = sy; } });
}

export function shake(scene: Phaser.Scene, strength = 0.006, ms = 140): void {
  scene.cameras.main.shake(ms, strength);
}

export function flash(scene: Phaser.Scene, color = 0xffffff, alpha = 0.35, ms = 160): void {
  const cam = scene.cameras.main;
  const r = scene.add.rectangle(cam.scrollX + cam.width / 2, cam.scrollY + cam.height / 2, cam.width * 2, cam.height * 2, color, alpha)
    .setDepth(10_000).setScrollFactor(0);
  scene.tweens.add({ targets: r, alpha: 0, duration: ms, ease: 'Quad.easeOut', onComplete: () => r.destroy() });
}

/** Text that pops in, floats up and fades: "PERFECT!", "+10", "x3 COMBO". */
export function floatText(scene: Phaser.Scene, x: number, y: number, text: string, opts: {
  size?: number; color?: string; stroke?: string; rise?: number; ms?: number; depth?: number;
} = {}): Phaser.GameObjects.Text {
  const t = scene.add.text(x, y, text, {
    fontFamily: FONT, fontSize: `${opts.size ?? 44}px`, fontStyle: '900', color: opts.color ?? '#ffffff',
    stroke: opts.stroke ?? '#1b1f3a', strokeThickness: Math.round((opts.size ?? 44) / 6),
  }).setOrigin(0.5).setDepth(opts.depth ?? 1000).setScale(0.4);
  scene.tweens.add({ targets: t, scale: 1, duration: 180, ease: 'Back.easeOut' });
  scene.tweens.add({ targets: t, y: y - (opts.rise ?? 90), alpha: 0, delay: 250, duration: opts.ms ?? 650, ease: 'Quad.easeIn',
    onComplete: () => t.destroy() });
  return t;
}

/** A burst of particles at a point: matches, landings, slices. */
export function burst(scene: Phaser.Scene, x: number, y: number, opts: {
  color?: number | number[]; count?: number; speed?: number; texture?: string; scale?: number; life?: number; gravity?: number; depth?: number;
} = {}): void {
  const colors = Array.isArray(opts.color) ? opts.color : [opts.color ?? 0xffffff];
  const em = scene.add.particles(x, y, opts.texture ?? 'kit-dot', {
    speed: { min: (opts.speed ?? 320) * 0.35, max: opts.speed ?? 320 },
    angle: { min: 0, max: 360 },
    scale: { start: opts.scale ?? 0.7, end: 0 },
    lifespan: { min: (opts.life ?? 600) * 0.5, max: opts.life ?? 600 },
    gravityY: opts.gravity ?? 700,
    tint: colors,
    emitting: false,
  }).setDepth(opts.depth ?? 900);
  em.explode(opts.count ?? 18);
  scene.time.delayedCall((opts.life ?? 600) + 100, () => em.destroy());
}

/** Rolls a number up to its new value, with a pop: the score counter. */
export function countTo(scene: Phaser.Scene, text: Phaser.GameObjects.Text, from: number, to: number, ms = 220): void {
  const o = { v: from };
  scene.tweens.add({ targets: o, v: to, duration: ms, ease: 'Quad.easeOut', onUpdate: () => text.setText(String(Math.round(o.v))) });
  pop(scene, text, 1.18, 90);
}

export const FONT = '"Arial Rounded MT Bold", "Nunito", "Segoe UI", Roboto, system-ui, sans-serif';
