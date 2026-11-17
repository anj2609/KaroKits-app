# Releasing the Game Hub

The Game Hub works on a development computer out of the box. A store release needs three things more.

## 1. The Android release key (once, and keep it forever)

The Play Store refuses apps signed with the debug key, and every update must be signed with the same key as the
first release: lose the key and the app can never be updated. Make it once, outside the repository:

```bash
keytool -genkey -v -keystore ~/game-hub-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias game-hub
```

Then create `android/key.properties` (never committed; `android/.gitignore` keeps it out):

```
storeFile=/Users/<you>/game-hub-release.jks
storePassword=<the store password you chose>
keyAlias=game-hub
keyPassword=<the key password you chose>
```

Back up the `.jks` file and both passwords somewhere safe, apart from this computer.
Turning on Play App Signing in the Play Console also lets Google keep a copy of the app's signing key.

## 2. AdForge on the internet

Players' phones fetch ads from AdForge, so it must run on a server with an `https://` address. On that server
set `ENVIRONMENT=production`, a random `SECRET_KEY` of 32+ characters, a strong `ADMIN_PASSWORD` and
`PUBLIC_BASE_URL=https://<its address>` (AdForge's `.env.example`); with test values it refuses to start.

## 3. Build with that address

```bash
ADFORGE_URL=https://ads.example.com tool/build_release.sh android
ADFORGE_URL=https://ads.example.com tool/build_release.sh ios
```

Without `ADFORGE_URL` a build points at a development address no phone can reach, and the games show no ads.
Raise `version:` in `pubspec.yaml` (and `hubVersion` in `lib/src/analytics.dart`) for every store update.

The app's permanent IDs are `com.gamehub.game_hub` (Play Store) and `com.gamehub.gameHub` (App Store); once
released they can never change. Before the first iPhone release set the Apple team in Xcode (Runner → Signing &
Capabilities).

## 4. New games without a store release

A new game (or a new build of one) doesn't need a store update. Once the studio has built and shipped it, open the
game's page in AdForge and click **Publish to Game Hub** (**Publish update** for a newer build). Every hub lists it
the next time it opens, downloads it the first time it is played, and checks it against the SHA-256 AdForge lists.
**Take out** removes it from the list. Only changes to the hub app itself need a store release.
