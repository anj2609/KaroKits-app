# Games

The Game Hub app and every game in it.

- `game-hub/`: the Flutter hub app that goes to the Play Store / App Store. Games are packed inside it
  (`game-hub/assets/games/*.zip`, built by `dart tool/sync_games.dart` from the sources below, listed in `game-hub/games.json`).
- `games/`: one folder per game.
  - Built by the studio: `pop-rush`, `slice` (Lantern Slash), `stack-tower`, `pipe-pour`, `bounce-court`.
  - Brought in from their own repos: `brick-breaker`, `alley-parkour` (with history), `fruit-match` (Flame web game, with history).

Ads and analytics come from AdForge (separate repo, `adforge`); every game reaches it only through the AdForge game SDK
copied to `game-hub/assets/hub/adforge.js`.

## Put the hub on a phone

Plug the phone in (USB debugging on), then from `game-hub/`:

    python tool/install_hub.py          # packs every game, builds the hub, installs and opens it (AdForge over Wi-Fi)
    python tool/install_hub.py --usb    # AdForge through the USB cable instead

It uses the Flutter SDK as installed and never changes it.
