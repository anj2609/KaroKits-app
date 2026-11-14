import 'dart:convert';

import 'analytics.dart';

/// Where games reach AdForge. Debug builds on an Android emulator use the host machine (10.0.2.2); set
/// --dart-define=ADFORGE_URL=https://ads.example.com for a real server.
const adForgeUrl = String.fromEnvironment('ADFORGE_URL', defaultValue: 'http://10.0.2.2:8000');

/// Prepended to the injected hub script, so AdForge's game library (assets/hub/adforge.js, a copy of
/// AdForge's sdk/js/adforge-game.js) knows the server, this game's AdForge app ID (the game's hub id), the
/// hub's install id (loaded at startup by [HubAnalytics.init]) and the hub version.
String adForgeConfigJs(String appId) => 'window.ADFORGE_CONFIG = ${jsonEncode({
      'server': adForgeUrl,
      'appId': appId,
      'install': HubAnalytics.instance?.install,
      'hub_version': hubVersion,
      'child': false,
    })};\n';
