# Base kit

The base every Game Hub game is made from: a Phaser 4 + TypeScript + Vite project (the studio's
web starter) with a **kit** in `src/kit/` that already does everything that is the same in every
casual game. A game only writes its own play scene, rules, art and level data.

It ships as a tiny working game ("Tap Demo": tap the target for 15 seconds) so you can see how the
pieces fit. **Replace the demo; never edit the kit.**

## What the kit does for you

| File | Gives the game |
|---|---|
| `src/kit/game.ts` | `startGame(def)`: waits for AdForge, starts Phaser at `W` = 720 × `H` (from the phone's shape), Boot (loads `def.sprites`), Title (backdrop, title, best, Play, sound/music/vibration toggles, Home in the hub), and the Over overlay (score count-up, best, the "New best!" banner sprite, Play again, Home). `kit.gameOver(scene, score)`, `kit.restart`, `kit.home`, `kit.best`, `kit.firstPlay` / `kit.markTutorialSeen()`, `kit.buzz(ms)`. Installs `window.game` for checks. |
| `src/kit/adforge.ts` | `startAdForge()` (called by `startGame`): `await window.AdForge.ready()` then `patchPhaser(Phaser)`, so every `this.load.image(key, url)` whose key has an ad loads that ad. Fails open. |
| `src/kit/hub.ts` | Pauses the loop and sound when the hub or tab goes to the background; `exitToHub()`, `inHub()`. |
| `src/kit/audio.ts` | Synthesised sound (no files): `audio.sfx(name, { step })` with `tap ui drop perfect cut slice whoosh grow fail best`; soft background music; `audio.define(name, preset)` for a game's own sounds. |
| `src/kit/juice.ts` | `pop`, `squash`, `shake`, `flash`, `floatText`, `burst` (particles: `kit-dot`, `kit-spark`, `kit-px` textures), `countTo`, `FONT`. Use these for all feedback. |
| `src/kit/ui.ts` | `button`, `iconToggle` (sound, music, vibe, pause, home), `roundedPanel`, `text`, `skyTexture`, the `Theme` type. |
| `src/kit/save.ts` | `Store<T>` over localStorage (fails soft), settings, `vibrate`. |
| `src/hook.ts` | The studio's game-state hook types (`window.game`). |

## Making a game from the kit

1. **`src/main.ts`**: fill the `GameDef`: `id` (the game's hub id, which is also its AdForge app ID),
   `title`, `tagline`, `howTo`, `theme`, `sprites` (every image, `{ key, url }` with `url` imported
   from `assets/`), `bestBanner` (sprite key of the "New best!" banner, an ad slot), `backdrop(scene)`,
   and `play` (your scene class).
2. **`src/game/play.ts`**: your scene, `super('play')`. Keep the round's public state in
   `this.state` (checks read it). End a round with `kit.gameOver(this, score)`. Show the
   one-line tutorial when `kit.firstPlay`, then `kit.markTutorialSeen()`. Add a pause button with
   `iconToggle(..., 'pause', ...)`.
3. **`src/game/rules.ts`** + **`tests/unit/*.test.ts`**: the game's rules as plain functions
   (no Phaser), tested with Vitest. Randomness only through a seeded rng (`makeRng`).
4. **Art** in `assets/sprites/`, loaded through `def.sprites`. Every ad-able sprite also goes in
   `adforge/sprites/` (the same file) and `adforge/adforge-game.json`, at a house size
   (`.claude/docs/adforge-hub.md` §3). Draw ad-able sprites with `setDisplaySize(slotW, slotH)`
   keeping the house shape, so an ad of any shape lands where the original was.
5. **`index.html`**: set the `<title>`. **`data/config.json`**: tuning values.
6. `assets/provenance.yaml`: one entry per art file (placeholder art: `origin: code`, `placeholder: true`).

## Core files: do not change

`src/kit/**`, `src/hook.ts`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`,
`package.json` dependencies. If a game truly needs the kit to do something new, log a decision
saying what and why; the kit is then changed in `D:/game-studio/kits/base`, for every game.

## Commands

```bash
npm ci                 # once
npm run dev            # play while working (http://localhost:5173)
npm run build          # dist/: what the hub packages
npm run test:unit      # the rules
node .claude/scripts/adforge-check.mjs .   # the ad-able sprites (from the studio)
```

To see ads in a game before it is in the hub: register it in AdForge
(`AdForge/backend/scripts/register_game.py --dir adforge`), put an ad on a sprite in the AdForge
dashboard, and open the build through a page that injects `window.ADFORGE_CONFIG` and the AdForge
library the way the hub does.
