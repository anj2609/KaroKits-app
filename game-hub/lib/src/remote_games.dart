import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import 'adforge.dart';
import 'catalog.dart';

/// Games published from AdForge after this hub was built (AdForge → the app's page → Publish to Game Hub), so a new
/// game reaches players with no store release. The list is kept on the phone, so they show at once on the next start,
/// and refreshed from AdForge in the background; icons are downloaded with the list, and each game's zip the first time
/// it is played (GameInstaller).
class RemoteGames {
  RemoteGames._();
  static final instance = RemoteGames._();

  List<GameEntry> _games = const [];

  Uri get _listUri => Uri.parse('$adForgeUrl/api/v1/runtime/game-hub/games');

  Future<Directory> _dir() async => Directory(p.join((await getApplicationSupportDirectory()).path, 'remote_games'));

  /// The list saved by the last [refresh]; call once at start-up before [merged].
  Future<void> loadSaved() async {
    try {
      final dir = await _dir();
      final file = File(p.join(dir.path, 'games.json'));
      if (file.existsSync()) _games = _parse(jsonDecode(file.readAsStringSync()), dir);
    } catch (_) {
      // A damaged copy only means the published games show after the next refresh.
    }
  }

  /// The bundled games plus the published ones: a published game with the id of a bundled one replaces it when its
  /// build differs (an update), and a published game whose port a bundled game already uses is left out (the port is
  /// a game's web origin, where its saves live).
  List<GameEntry> merged(List<GameEntry> bundled) {
    final out = [...bundled];
    for (final g in _games) {
      final i = out.indexWhere((b) => b.id == g.id);
      if (i >= 0) {
        if (out[i].version != g.version && out[i].port == g.port) out[i] = g;
      } else if (out.every((b) => b.port != g.port)) {
        out.add(g);
      }
    }
    return out;
  }

  /// Fetches AdForge's list and the icons it needs, and saves it. Returns whether the list changed; false (keeping
  /// the saved list) when AdForge can't be reached.
  Future<bool> refresh() async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 10);
    try {
      final res = await (await client.getUrl(_listUri)).close().timeout(const Duration(seconds: 15));
      if (res.statusCode != 200) return false;
      final raw = await res.transform(utf8.decoder).join();
      final json = jsonDecode(raw) as Map<String, dynamic>;
      final dir = await _dir();
      final icons = Directory(p.join(dir.path, 'icons'))..createSync(recursive: true);
      for (final g in (json['games'] as List).cast<Map<String, dynamic>>()) {
        final url = g['icon_url'] as String?;
        final file = File(p.join(icons.path, '${g['id']}-${g['version']}.png'));
        if (url != null && !file.existsSync()) await _save(client, url, file);
      }
      final before = _games.map((g) => '${g.id}@${g.version}').join(',');
      _games = _parse(json, dir);
      File(p.join(dir.path, 'games.json')).writeAsStringSync(raw);
      return before != _games.map((g) => '${g.id}@${g.version}').join(',');
    } catch (_) {
      return false;
    } finally {
      client.close(force: true);
    }
  }

  static Future<void> _save(HttpClient client, String url, File file) async {
    try {
      final res = await (await client.getUrl(Uri.parse(url))).close().timeout(const Duration(seconds: 15));
      if (res.statusCode != 200) return;
      final tmp = File('${file.path}.part');
      await res.pipe(tmp.openWrite());
      tmp.renameSync(file.path);
    } catch (_) {
      // No icon: the hub shows the title's first letter.
    }
  }

  static List<GameEntry> _parse(Object? json, Directory dir) {
    final games = <GameEntry>[];
    for (final g in ((json as Map<String, dynamic>)['games'] as List).cast<Map<String, dynamic>>()) {
      try {
        final icon = File(p.join(dir.path, 'icons', '${g['id']}-${g['version']}.png'));
        games.add(GameEntry.fromJson({
          ...g,
          'archive': '',
          'icon': null,
        }).withDownload(
          archiveUrl: g['archive_url'] as String,
          archiveSha256: g['sha256'] as String?,
          iconFile: icon.existsSync() ? icon.path : null,
        ));
      } catch (_) {
        // A game the hub can't read is skipped, never fatal.
      }
    }
    return games;
  }
}
