// The printed sky behind every Pop Rush scene: the ad-able `sky_backdrop` sprite scaled to COVER
// the canvas (aspect kept, overflow cropped by the canvas edge), a light paper scrim so spot inks
// read on any ad, and the card's paper grain over the top.
import * as Phaser from 'phaser';
import { INK, grainOverlay } from './style';

/** Depths every scene shares for its sky layers. */
export const SKY_DEPTH = { image: 0, scrim: 1, grain: 2 } as const;

/** The objects drawSky makes, in case a scene wants to tint or move them. */
export interface Sky {
  image: Phaser.GameObjects.Image;
  scrim: Phaser.GameObjects.Rectangle;
  grain: Phaser.GameObjects.TileSprite;
}

/**
 * Draws the sky for `scene`: `sky_backdrop` covering the whole canvas, a 16% paper scrim and the
 * grain overlay. Sizes come from the texture's own pixels, so an ad fitted to 1080 x 1920 lands
 * exactly where the original was.
 */
export function drawSky(scene: Phaser.Scene): Sky {
  const w = scene.scale.width;
  const h = scene.scale.height;
  const image = scene.add.image(w / 2, h / 2, 'sky_backdrop').setDepth(SKY_DEPTH.image);
  const src = scene.textures.get('sky_backdrop').getSourceImage() as { width: number; height: number };
  const tw = src.width || 1080;
  const th = src.height || 1920;
  const s = Math.max(w / tw, h / th);
  image.setDisplaySize(tw * s, th * s);
  const scrim = scene.add.rectangle(w / 2, h / 2, w, h, INK.paper, 0.16).setDepth(SKY_DEPTH.scrim);
  const grain = grainOverlay(scene, w / 2, h / 2, w, h, 0.1).setDepth(SKY_DEPTH.grain);
  return { image, scrim, grain };
}

/** Fades the scene in from paper over `ms` (nothing appears in one frame). */
export function fadeInPaper(scene: Phaser.Scene, ms = 200): void {
  scene.cameras.main.fadeIn(ms, (INK.paper >> 16) & 0xff, (INK.paper >> 8) & 0xff, INK.paper & 0xff);
}
