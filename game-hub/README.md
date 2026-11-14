# Game Hub

A Flutter app that bundles any number of HTML5 games and plays them inside
itself. Each game runs full-screen in a WebView, served from a tiny HTTP server
inside the app (no internet needed).

Bundled today:

| Game | Source | Port |
|---|---|---|
| Brick Breaker | [kanankotwani28/brick-breaker-PSI](https://github.com/kanankotwani28/brick-breaker-PSI) | 47801 |
| Alley Parkour | [mohdabdullahmeraj/alley-parkour](https://github.com/mohdabdullahmeraj/alley-parkour) | 47802 |

## Run it

```bash
flutter pub get
flutter run            # Android or iOS device/emulator
```

### Building on this Windows machine

Two environment quirks, both caused by the user folder `C:\Users\Mohd. Abdullah Meraj`:

- **Gradle "Unable to establish loopback connection"**: the JDK can't create its
  socket in the default `%TEMP%` (`MOHD~1.ABD`). Point TEMP at a plain folder:

  ```bash
  TMP='D:\game-hub\build\tmp' TEMP='D:\game-hub\build\tmp' flutter build apk
  ```

- **"Building native assets failed"**: FFI plugins' build hooks break on the space
  in the Flutter SDK path. `pubspec.yaml` pins `path_provider_android` /
  `path_provider_foundation` to channel-based versions under `dependency_overrides`.

### AdForge on a real phone (over Wi-Fi)

The default AdForge address, `http://10.0.2.2:8000`, only works in an Android emulator. On a phone, point
the build at the PC's Wi-Fi address and run AdForge's backend with `--host 0.0.0.0`:

```bash
flutter run --dart-define=ADFORGE_URL=http://192.168.1.38:8000
```

The phone and PC must be on the same Wi-Fi. If the PC's address changes (another network, or the router
assigns a new one), rebuild with the new address; reserving the address in the router avoids that. Ads
already downloaded keep showing when AdForge can't be reached.

## Add a game

1. Add an entry to [`games.json`](games.json):

   ```json
   {
     "id": "my-game",
     "title": "My Game",
     "description": "One line for the hub card.",
     "source": { "git": "https://github.com/me/my-game" },
     "build": [["npm", "ci"], ["npm", "run", "build"]],
     "output": "dist",
     "icon": "public/icon.png",
     "port": 47803,
     "orientation": "portrait",
     "color": "#22C55E"
   }
   ```

   | Field | Meaning |
   |---|---|
   | `source` | `{"git": url}` (optionally `"ref": "branch"`) or `{"path": "D:/local/folder"}` |
   | `build` | Commands run in the source folder; `[]` if the game is already static |
   | `output` | Folder (relative to the source) holding the built `index.html` |
   | `entry` | Page to open, default `index.html` |
   | `icon` | Image in the source repo shown on the hub card (optional) |
   | `port` | **Unique and permanent.** It is the game's web origin, so it scopes its saves (localStorage). Changing it later wipes players' progress. |
   | `orientation` | `portrait`, `landscape` or `any` |
   | `color` | Accent colour for the card and loading screen |

2. Package it:

   ```bash
   dart tool/sync_games.dart              # all games (pulls latest)
   dart tool/sync_games.dart my-game      # just one
   dart tool/sync_games.dart --no-pull    # rebuild from existing checkouts
   ```

   This clones into `.games_src/`, runs the build, and writes
   `assets/games/<id>.zip`, `assets/games/icons/` and `assets/games/catalog.json`.
   No Dart code changes are needed.

   > Use `dart tool/...`, not `dart run tool/...`: `dart run` triggers the
   > Flutter plugins' native build hooks, which fail when the Windows user
   > path contains a space.

3. Rebuild the app.

To try a packaged game in a desktop browser exactly as the app serves it:

```bash
dart tool/serve_game.dart my-game     # then open http://127.0.0.1:<port>/index.html
```

### Unity games

Unity projects are built to WebGL by [`tool/unity_webgl_build.dart`](tool/unity_webgl_build.dart):

```json
"build": [["dart", "{hub}/tool/unity_webgl_build.dart", "Build/GameHubWebGL"]],
"output": "Build/GameHubWebGL",
```

It needs a Unity editor of the project's major.minor version with **WebGL Build
Support** (found automatically under `D:\Unity\Editors`, Unity Hub's install
folders, or `UNITY_EDITOR=<path to Unity.exe>`), and a signed-in Unity license.
In the checkout only, it adds `Assets/GameHub/`, which:

- builds uncompressed (the hub's server sends no `Content-Encoding`), and
- turns `Application.Quit()` into "back to the hub".

The first build imports the whole project and can take a long time; later
builds reuse the checkout's `Library/` cache.

## What a game needs to support

Any static web build works. The game should:

- use **relative** asset paths (Vite: `base: './'`), and
- not depend on a server of its own (network calls that fail are fine if the game falls back).

The hub injects `/__gamehub/bridge.js` into every page. It provides the same
`window.Capacitor.Plugins.App` API that Capacitor games already use, so they
work unmodified:

| Game calls | In the hub |
|---|---|
| `App.exitApp()` / `minimizeApp()` | Returns to the hub |
| `App.addListener('appStateChange', cb)` | Fired when the hub app is backgrounded/resumed |
| `App.addListener('backButton', cb)` | Android back is delivered to the game instead of the "Leave game?" prompt |

Games written for the hub can call `window.GameHub.exit()` and
`GameHub.on('pause' | 'resume' | 'backButton', cb)` directly.

## How it works

```
games.json ──tool/sync_games.dart──▶ assets/games/{<id>.zip, icons/, catalog.json}
                                              │  (bundled in the app)
HubScreen ── tap ──▶ GameInstaller: unzip to app storage once per version
                     GameServer:   http://127.0.0.1:<port>, injects bridge.js
                     GameScreen:   WebView + JS channel + back/lifecycle/orientation
```

- `lib/src/catalog.dart` - reads `catalog.json`
- `lib/src/installer.dart` - unzips each game once per version (in a background isolate); the hub pre-unpacks all games on start
- `lib/src/game_server.dart` - loopback static server (MIME types, range requests, path-traversal guard, bridge injection)
- `lib/src/game_screen.dart` - WebView host, loading/error screen, back button, pause/resume
- `lib/src/hub_screen.dart` - hub UI: featured carousel, Continue Playing, banner row, Games/Library tabs, search
- `assets/hub/bridge.js` - the Capacitor-compatible bridge

A local server is used instead of `file://` because ES-module builds (Vite)
don't load from `file://` in Android WebView, and because a separate origin per game keeps each game's
saves apart. Android allows cleartext only to `127.0.0.1`/`localhost`
(`android/app/src/main/res/xml/network_security_config.xml`); iOS uses
`NSAllowsLocalNetworking`. Debug builds override this with
`android/app/src/debug/res/xml/network_security_config.xml`, which allows plain HTTP to any host so a
phone can reach AdForge on the development PC.
