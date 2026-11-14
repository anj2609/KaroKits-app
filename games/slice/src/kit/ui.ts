// KIT CORE. Buttons, panels and labels with consistent feel: rounded, chunky, a drop shadow, a
// press that squishes, a sound on release. Sizes are in game units (the canvas is 720 wide).
import * as Phaser from 'phaser';
import { audio } from './audio';
import { FONT } from './juice';

export interface Theme {
  /** Background gradient, top to bottom. */
  sky: [number, number];
  primary: number;      // main button
  primaryDark: number;  // its shadow/edge
  accent: number;       // highlights, combo text
  ink: string;          // dark text
  paper: string;        // light text
}

export const text = (scene: Phaser.Scene, x: number, y: number, s: string, size = 40, color = '#ffffff', stroke = '#1b1f3a') =>
  scene.add.text(x, y, s, {
    fontFamily: FONT, fontSize: `${size}px`, fontStyle: '900', color, stroke, strokeThickness: Math.max(0, Math.round(size / 7)),
    align: 'center',
  }).setOrigin(0.5);

export function roundedPanel(scene: Phaser.Scene, x: number, y: number, w: number, h: number, fill: number, alpha = 1, radius = 28): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(0x000000, 0.18 * alpha); g.fillRoundedRect(-w / 2 + 4, -h / 2 + 10, w, h, radius);
  g.fillStyle(fill, alpha); g.fillRoundedRect(-w / 2, -h / 2, w, h, radius);
  g.fillStyle(0xffffff, 0.12 * alpha); g.fillRoundedRect(-w / 2 + 8, -h / 2 + 6, w - 16, h * 0.42, radius * 0.7);
  return g;
}

/** A chunky button. Press: squish down; release inside: sound + action. */
export function button(scene: Phaser.Scene, x: number, y: number, label: string, onClick: () => void, opts: {
  w?: number; h?: number; fill?: number; edge?: number; size?: number; color?: string;
} = {}): Phaser.GameObjects.Container {
  const w = opts.w ?? 360, h = opts.h ?? 112, fill = opts.fill ?? 0x34c77b, edge = opts.edge ?? 0x1f8f55;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  const draw = (down: boolean) => {
    g.clear();
    g.fillStyle(0x000000, 0.2); g.fillRoundedRect(-w / 2 + 3, -h / 2 + 14, w, h, h * 0.32);
    g.fillStyle(edge, 1); g.fillRoundedRect(-w / 2, -h / 2 + (down ? 4 : 10), w, h - 4, h * 0.32);
    g.fillStyle(fill, 1); g.fillRoundedRect(-w / 2, -h / 2 + (down ? 4 : 0), w, h - 8, h * 0.32);
    g.fillStyle(0xffffff, 0.22); g.fillRoundedRect(-w / 2 + 12, -h / 2 + (down ? 10 : 6), w - 24, (h - 8) * 0.38, h * 0.22);
  };
  draw(false);
  const t = text(scene, 0, -4, label, opts.size ?? 46, opts.color ?? '#ffffff', '#00000033');
  c.add([g, t]);
  c.setSize(w, h).setInteractive({ useHandCursor: true });
  let pressed = false;
  c.on('pointerdown', () => { pressed = true; draw(true); t.y = 0; audio.sfx('tap'); });
  c.on('pointerout', () => { if (pressed) { pressed = false; draw(false); t.y = -4; } });
  c.on('pointerup', () => {
    if (!pressed) return;
    pressed = false; draw(false); t.y = -4; audio.sfx('ui');
    scene.tweens.add({ targets: c, scale: 1.06, duration: 80, yoyo: true, ease: 'Quad.easeOut' });
    onClick();
  });
  return c;
}

/** A round icon toggle (sound, music, vibration). Draws a simple glyph and a slash when off. */
export function iconToggle(scene: Phaser.Scene, x: number, y: number, glyph: 'sound' | 'music' | 'vibe' | 'pause' | 'home',
  on: boolean, onChange: (on: boolean) => void, theme: Theme): Phaser.GameObjects.Container {
  const r = 46, c = scene.add.container(x, y), g = scene.add.graphics();
  let state = on;
  const draw = () => {
    g.clear();
    g.fillStyle(0x000000, 0.18); g.fillCircle(2, 7, r);
    g.fillStyle(theme.primaryDark, 1); g.fillCircle(0, 4, r);
    g.fillStyle(theme.primary, 1); g.fillCircle(0, 0, r);
    g.fillStyle(0xffffff, 1); g.lineStyle(7, 0xffffff, 1);
    if (glyph === 'sound') { g.fillRect(-20, -9, 12, 18); g.fillTriangle(-10, -9, 6, -22, 6, 22); g.fillTriangle(-10, 9, 6, -22, 6, 22);
      g.beginPath(); g.arc(8, 0, 14, -0.9, 0.9); g.strokePath(); }
    if (glyph === 'music') { g.fillCircle(-10, 14, 9); g.fillCircle(14, 8, 9); g.fillRect(-4, -20, 6, 34); g.fillRect(20, -26, 6, 34); g.fillRect(-4, -26, 30, 8); }
    if (glyph === 'vibe') { g.strokeRoundedRect(-11, -20, 22, 40, 5); g.lineStyle(5, 0xffffff, 1);
      g.lineBetween(-22, -10, -22, 10); g.lineBetween(22, -10, 22, 10); }
    if (glyph === 'pause') { g.fillRoundedRect(-16, -18, 11, 36, 3); g.fillRoundedRect(5, -18, 11, 36, 3); }
    if (glyph === 'home') { g.fillTriangle(-22, -2, 0, -22, 22, -2); g.fillRect(-15, -4, 30, 22); g.fillStyle(theme.primary, 1); g.fillRect(-5, 6, 10, 12); }
    if (!state && glyph !== 'pause' && glyph !== 'home') { g.lineStyle(7, 0xff5a5a, 1); g.lineBetween(-26, 26, 26, -26); }
  };
  draw();
  c.add(g).setSize(r * 2, r * 2).setInteractive({ useHandCursor: true });
  c.on('pointerdown', () => { audio.sfx('tap'); scene.tweens.add({ targets: c, scale: 0.9, duration: 60, yoyo: true }); });
  c.on('pointerup', () => { state = !state; draw(); onChange(state); });
  return c;
}

/** Vertical gradient sky, drawn once into a texture so it costs nothing per frame. */
export function skyTexture(scene: Phaser.Scene, key: string, w: number, h: number, top: number, bottom: number): string {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  const grd = ctx.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, `#${top.toString(16).padStart(6, '0')}`);
  grd.addColorStop(1, `#${bottom.toString(16).padStart(6, '0')}`);
  ctx.fillStyle = grd; ctx.fillRect(0, 0, w, h);
  tex.refresh();
  return key;
}
