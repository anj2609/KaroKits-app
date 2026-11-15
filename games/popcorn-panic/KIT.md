# Base kit

The base every Game Hub game starts from: the studio's Phaser 4 + TypeScript + Vite project, plus
a **kit** in `src/kit/` that holds **only what is the same for every game**: how it reaches
AdForge, how it lives inside the Game Hub, saving, and the hook the checks drive. Nothing a player
sees or hears is in the kit.

**Every game designs its own title screen, menus, buttons, typography, sounds, effects, pause and
game-over screens**, from its own brief and art bible, so no two games in the hub look or feel
alike. Do not copy another game's UI or feel code.

The project ships as a tiny placeholder game ("Tap Demo", deliberately plain) to show the wiring.
**Replace everything in `src/game/`, `assets/`, `adforge/` and `data/`.**

## What the kit does

| File | What it does |
|---|---|
| `src/kit/start.ts` | `startGame({ id, scenes, home?, background?, phaser? })`: waits for AdForge (at most ~1.5 s), starts Phaser portrait at `W` = 720 by `H` (from the phone's shape), scaled to fit, with the game's own scenes; then the lifecycle and the hook. `W`, `H`, `currentGameId()`. |
| `src/kit/adforge.ts` | Awaits `window.AdForge.ready()` and calls `patchPhaser(Phaser)`, so every `this.load.image(key, url)` whose key carries an ad loads that ad, fitted to the sprite's size. Fails open. `hasAd(key)`, `isBrandPicture(key)`. **Measurement** (AdForge measures ad sprites, screens, pauses, errors and fps by itself; the game adds a few calls, all safe no-ops without `window.AdForge`): `levelStart(level)`, `levelEnd(level, result, score, durMs, moves?)` (`result` `'win'`/`'lose'`/`'quit'`), `runEnd(score, durMs, reason?)` for endless games, `adEvent(key, kind, n?)` for each player interaction with an ad sprite (`kind` `popped`, `sliced`, `broke`, `collected`, `stacked`, `served`, `tapped`, `used`; `key` = the whole piece's sprite key), `track(name, props)`. |
| `src/kit/hub.ts` | When the hub app (or the tab) goes to the background: stops the loop and Phaser's sound and emits **`'hub-pause'`** on `game.events` (**`'hub-resume'`** on return), so the game can open its own pause screen. **Owns Android's Back** (see contract 9). `inHub()`, `exitToHub()`. |
| `src/kit/save.ts` | `Store<T>` over localStorage (fails soft); `vibrate(ms)`. |
| `src/kit/testing.ts` | `window.game` for the checks: `scene` (top running scene's key), `state` (that scene's `state`, or what `exposeState()` gave), `play` (the scene object), `press(code)`, `hold(code, on)`, `tap(x, y)`, `swipe([[x, y], ...])`, `back()` (Android's back button), `exited` (true once the game asked to leave), `step(n)` (with `?manual=1` only `step` advances the game). |
| `src/kit/index.ts` | What games import: `import { startGame, W, H, Store, vibrate, inHub, exitToHub, exposeState, hasAd } from './kit'`. |
| `src/hook.ts` | The studio's hook types and `?manual=1` / `?seed=`. |
| `tools/check.mjs` | **`npm run check`**: types, unit, build, single build, browser tests, AdForge check, one line each; full output in `production/qa/check.log`. `npm run check -- e2e` runs one step. |
| `tools/shots.mjs` | **`npm run shots`**: every screen listed in `tools/shots.config.mjs` at 720×1280 into `production/qa/evidence/<id>/`, plus **`sheet.png`**, all screens on one small image (the one to review). |
| `tools/browser.mjs` | Finds the installed Chrome/Edge for the checks (WebGL in software). |
| `tools/adforge-check.mjs` | The ad-able sprites check (`node tools/adforge-check.mjs .`). |

## What a game must do (the contract)

1. **`src/main.ts`**: `startGame({ id: '<hub id = AdForge app id>', scenes: [...] })` with the game's
   own scenes, first one first.
2. **Load ad-able sprites by key** in the game's loading scene with `this.load.image('<key>', url)`,
   the same key as `adforge/adforge-game.json`; draw them with `setDisplaySize` at their slot size.
   (Rules: `.claude/docs/hub-rules.md` §2 in the hub studio.)
3. **Keep the round's public state** in the play scene's `state` property (or call `exposeState`),
   so checks can read it. Make the game drivable by the hook: key input via Phaser's keyboard or
   window listeners, touch via Phaser pointer events.
4. **Run game logic on the scene clock**, never on animation completion: moves, win checks,
   timers and sequences use `update(time, delta)` or `this.time.delayedCall`, and tweens are only
   visual. Tweens follow real time, so with `?manual=1` a check could not step through them.
5. **Handle `'hub-pause'`**: when the app goes to the background mid-round, the round must come
   back paused (with the game's own pause screen), never already lost.
10. **Measurement:** levelled games call `levelStart` / `levelEnd` (every way a level ends: win, lose, quit), endless
   games `runEnd` at game over; every player interaction with an ad sprite calls `adEvent(key, kind)` (a balloon
   popped, a lantern sliced, a block stacked, a cup served). Banners and posters have none. From `./kit/adforge`.
6. **Rules as plain functions** in `src/game/` with Vitest tests in `tests/unit/`; randomness only
   through a seeded rng.
7. **A scripted run** of a real round in `tests/integration/<game>.spec.ts`, driven through the
   hook, asserting on `window.game.state`. Keep the kit's `@boot` test. Headless browsers render
   in software and are slow: step in larger chunks and give polls a 30 s timeout.
9. **Back (kit-owned, identical in every game):** never call `GameHub.on('backButton')`. A scene may
   define `onBack(): boolean` and return true when it handled Back. Play: Back opens the pause
   overlay; with the overlay open, Back resumes. Every other screen defines no handler: the kit
   returns to `home` (default `'title'`), and Back on `home` leaves to the hub. The title shows a
   back-to-hub button when `inHub()`. The kit's @boot Back test checks it.
8. **Art** in `assets/`; each ad-able sprite's file also in `adforge/sprites/`, at exactly its asset type's size (`tools/asset-types.json`; set `asset_type`, and `variant` / `part` when it has them, in `adforge/adforge-game.json`).
   Record every file in `assets/provenance.yaml`.

## Core files: do not change

`src/kit/**`, `src/hook.ts`, `vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, and the
`@boot` test in `tests/integration/boot.spec.ts`. If a game needs something new that *every* game
would need (a platform or AdForge matter, not a look or feel), log a decision; it is then added
to the kit in `D:/game-studio/kits/base`.

## Commands

```bash
npm ci                 # once
npm run dev            # play while working (http://localhost:5173)
npm run build          # dist/: what the hub packages
npm run test:unit      # the rules
npm run test:e2e       # @boot + the game's scripted run (headless browser)
npm run check          # everything, one line per step
npm run shots          # every screen + sheet.png
node tools/adforge-check.mjs .   # the ad-able sprites
```
