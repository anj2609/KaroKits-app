// The three settings toggles (sound, music, vibration) the style card puts on the title and in the
// pause ticket. Each is an iconButton; the glyph is struck when off; every change is saved.
import type * as Phaser from 'phaser';
import { buzz, iconButton, loadSave, saveSave, sound, type IconName, type UIButton } from './style';

/** Spacing between the toggle centres, px. */
export const TOGGLE_GAP = 128;

/**
 * Makes the sound / music / vibration toggles in a row centred on (x, y) at `depth`.
 * Reads the save on creation; each tap flips the setting, saves it and applies it.
 */
export function settingsToggles(scene: Phaser.Scene, x: number, y: number, depth: number): UIButton[] {
  const save = loadSave();
  const make = (dx: number, icon: IconName, on: boolean, apply: (on: boolean) => void): UIButton => {
    let state = on;
    const btn: UIButton = iconButton(scene, x + dx, y, icon, () => {
      state = !state;
      apply(state);
      btn.setIcon(icon, !state);
    }, { struck: !on });
    btn.container.setDepth(depth);
    return btn;
  };
  return [
    make(-TOGGLE_GAP, 'sound', save.sfx, (on) => { saveSave({ sfx: on }); sound.setSfxOn(on); }),
    make(0, 'music', save.music, (on) => { saveSave({ music: on }); sound.setMusicOn(on); }),
    make(TOGGLE_GAP, 'vibrate', save.vibration, (on) => { saveSave({ vibration: on }); if (on) buzz(30); }),
  ];
}
