// Board pieces drawn into textures once at boot (no image files): terracotta sliding tiles with a
// pipe groove for each of the 16 opening masks, sage fixed pipes, stones, the tray's empty cell,
// and the sage plates the tap and cup sit on. Style: chunky blocks with a darker bottom edge.
import * as Phaser from 'phaser';
import { E, N, S, W } from './rules';
import { C, block } from './style';

export const TEX = 160; // texture size; pieces are drawn scaled to the cell size

export const tileKey = (pipe: number) => `tile_${pipe}`;
export const fixedKey = (pipe: number) => `fixed_${pipe}`;

function groove(g: Phaser.GameObjects.Graphics, mask: number, deep: number, lip: number) {
  const c = TEX / 2, w = TEX * 0.26, top = TEX * 0.46; // centre of the face (the face sits above the edge)
  const arms: [number, number, number, number][] = [];
  if (mask & N) arms.push([c - w / 2, 0, w, top]);
  if (mask & S) arms.push([c - w / 2, top, w, TEX * 0.92 - top]);
  if (mask & W) arms.push([0, top - w / 2, c, w]);
  if (mask & E) arms.push([c, top - w / 2, c, w]);
  if (!arms.length) return;
  g.fillStyle(lip, 1);
  for (const [x, y, aw, ah] of arms) g.fillRect(x - 3, y - 3, aw + 6, ah + 6);
  g.fillCircle(c, top, w / 2 + 3);
  g.fillStyle(deep, 1);
  for (const [x, y, aw, ah] of arms) g.fillRect(x, y, aw, ah);
  g.fillCircle(c, top, w / 2);
}

export function makeTileTextures(scene: Phaser.Scene) {
  const g = scene.make.graphics({}, false);
  const pad = 6, r = TEX * 0.18;
  for (let mask = 0; mask < 16; mask++) {
    g.clear(); block(g, pad, pad, TEX - pad * 2, TEX - pad * 2, C.terra, C.terraD, C.terraL, r); groove(g, mask, C.groove, C.terraL);
    g.generateTexture(tileKey(mask), TEX, TEX);
    g.clear(); block(g, pad, pad, TEX - pad * 2, TEX - pad * 2, C.sage, C.sageD, C.sageL, r); groove(g, mask, C.groove, C.sageL);
    g.fillStyle(C.cream, 0.9); for (const [x, y] of [[0.2, 0.18], [0.8, 0.18], [0.2, 0.74], [0.8, 0.74]]) g.fillCircle(TEX * x, TEX * y, 5); // bolts
    g.generateTexture(fixedKey(mask), TEX, TEX);
  }
  g.clear(); block(g, pad, pad, TEX - pad * 2, TEX - pad * 2, 0x8b6a52, C.walnutD, 0x9c7b62, r);
  g.fillStyle(C.walnutD, 0.5); for (const [x, y, s] of [[0.3, 0.3, 8], [0.62, 0.42, 11], [0.42, 0.62, 6], [0.7, 0.66, 7]]) g.fillCircle(TEX * x, TEX * y, s);
  g.generateTexture('stone', TEX, TEX);
  g.clear(); g.fillStyle(C.walnutD, 1); g.fillRoundedRect(pad, pad, TEX - pad * 2, TEX - pad * 2, r);
  g.fillStyle(0x5a3d29, 1); g.fillRoundedRect(pad + 4, pad + 8, TEX - pad * 2 - 8, TEX - pad * 2 - 12, r * 0.8);
  g.generateTexture('cell', TEX, TEX);
  g.clear(); block(g, 2, 2, TEX - 4, TEX - 4, C.sage, C.sageD, C.sageL, r * 1.1);
  g.generateTexture('plate', TEX, TEX);
  // soft drop for particles
  g.clear(); g.fillStyle(0xffffff, 1); g.fillCircle(8, 8, 8); g.generateTexture('drop', 16, 16);
  g.destroy();
}
