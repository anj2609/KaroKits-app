// Serves a packaged game exactly as the app does (same GameServer, same
// injected bridge), so you can try it in a desktop browser:
//
//   dart tool/serve_game.dart alley-parkour
//   -> http://127.0.0.1:47802/index.html
//
// In a browser there is no Flutter side, so GameHub.exit() just logs.
import 'dart:convert';
import 'dart:io';

import 'package:archive/archive.dart';
import 'package:path/path.dart' as p;

import 'package:game_hub/src/game_server.dart';

Future<void> main(List<String> args) async {
  final root = p.dirname(p.dirname(p.absolute(Platform.script.toFilePath())));
  if (args.isEmpty) {
    stderr.writeln('usage: dart tool/serve_game.dart <game-id>');
    exit(64);
  }
  final catalog = jsonDecode(File(p.join(root, 'assets/games/catalog.json')).readAsStringSync());
  final game = (catalog['games'] as List).cast<Map<String, dynamic>>().firstWhere(
      (g) => g['id'] == args.first,
      orElse: () => throw ArgumentError('no game "${args.first}" in catalog.json'));

  final dir = Directory(p.join(Directory.systemTemp.path, 'game_hub_preview', game['id'] as String));
  if (dir.existsSync()) dir.deleteSync(recursive: true);
  for (final f in ZipDecoder().decodeBytes(File(p.join(root, game['archive'] as String)).readAsBytesSync())) {
    final out = p.normalize(p.join(dir.path, f.name));
    if (!p.isWithin(dir.path, out)) continue;
    if (f.isFile) File(out)..createSync(recursive: true)..writeAsBytesSync(f.content);
  }

  final server = await GameServer.start(
    root: dir,
    port: game['port'] as int,
    bridgeJs: File(p.join(root, 'assets/hub/bridge.js')).readAsStringSync(),
  );
  stdout.writeln('${game['title']} -> ${server.origin}/${game['entry']}   (Ctrl+C to stop)');
}
