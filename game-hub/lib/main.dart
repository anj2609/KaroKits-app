import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'src/analytics.dart';
import 'src/catalog.dart';
import 'src/hub_screen.dart';
import 'src/play_stats.dart';
import 'src/remote_games.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
  SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);

  // HubAnalytics loads the install id before any game can open (it goes into ADFORGE_CONFIG).
  final (games, stats, bridge, adforge, _, _) = await (
    loadCatalog(),
    PlayStats.load(),
    rootBundle.loadString('assets/hub/bridge.js'),
    rootBundle.loadString('assets/hub/adforge.js'),
    HubAnalytics.init(),
    RemoteGames.instance.loadSaved(),
  ).wait;
  // One injected script: the hub bridge, then AdForge's game library (the per-game config is prepended later).
  final bridgeJs = '$bridge\n;\n$adforge';

  runApp(GameHubApp(games: games, stats: stats, bridgeJs: bridgeJs));
}

class GameHubApp extends StatelessWidget {
  const GameHubApp({super.key, required this.games, required this.stats, required this.bridgeJs});

  final List<GameEntry> games;
  final PlayStats stats;
  final String bridgeJs;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Game Hub',
      debugShowCheckedModeBanner: false,
      themeMode: ThemeMode.dark,
      darkTheme: ThemeData(
        brightness: Brightness.dark,
        colorSchemeSeed: const Color(0xFF7C4DFF),
        scaffoldBackgroundColor: Colors.black,
        useMaterial3: true,
      ),
      home: HubScreen(games: games, stats: stats, bridgeJs: bridgeJs),
    );
  }
}
