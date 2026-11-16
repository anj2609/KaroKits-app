// Fetches, builds and packages every game listed in games.json into
// assets/games/, and regenerates assets/games/catalog.json.
//
//   dart run tool/sync_games.dart                 # all games
//   dart run tool/sync_games.dart alley-parkour   # only the named games
//   dart run tool/sync_games.dart --no-pull       # reuse existing checkouts
//
// A game's source is either {"git": "<url>"} (cloned into .games_src/<id>)
// or {"path": "<local folder>"} (used in place, never modified except by
// its own build commands).
import 'dart:convert';
import 'dart:io';

import 'package:archive/archive.dart';
import 'package:path/path.dart' as p;

final root = p.dirname(p.dirname(p.absolute(Platform.script.toFilePath())));
final assetsDir = p.join(root, 'assets', 'games');
final srcCache = p.join(root, '.games_src');

/// Files that are never shipped, whatever folder they appear in.
final _excluded = RegExp(r'(\.bak$|\.map$|(^|/)\.DS_Store$|(^|/)Thumbs\.db$)');

Future<void> main(List<String> args) async {
  final pull = !args.contains('--no-pull');
  final only = args.where((a) => !a.startsWith('--')).toSet();

  final registry = jsonDecode(File(p.join(root, 'games.json')).readAsStringSync())
      as Map<String, dynamic>;
  final games = (registry['games'] as List).cast<Map<String, dynamic>>();
  _validate(games);

  Directory(assetsDir).createSync(recursive: true);
  final catalogFile = File(p.join(assetsDir, 'catalog.json'));
  final previous = <String, Map<String, dynamic>>{
    if (catalogFile.existsSync())
      for (final g in (jsonDecode(catalogFile.readAsStringSync())['games'] as List))
        (g as Map<String, dynamic>)['id'] as String: g,
  };

  final catalog = <Map<String, dynamic>>[];
  for (final game in games) {
    final id = game['id'] as String;
    if (only.isNotEmpty && !only.contains(id)) {
      // Keep the previously packaged build of games we were told to skip.
      if (previous[id] != null) catalog.add(_entry(game, previous[id]!['version'] as String));
      continue;
    }
    stdout.writeln('\n=== $id');
    final src = await _fetch(id, game['source'] as Map<String, dynamic>, pull);
    for (final cmd in (game['build'] as List? ?? const []).cast<List>()) {
      // {hub} lets build steps call the hub's own tools (e.g. the Unity builder).
      await _run([for (final a in cmd.cast<String>()) a.replaceAll('{hub}', root)], src);
    }
    final out = Directory(p.join(src, game['output'] as String? ?? '.'));
    if (!File(p.join(out.path, game['entry'] as String? ?? 'index.html')).existsSync()) {
      _fail('$id: ${game['entry'] ?? 'index.html'} not found in ${out.path}');
    }

    final version = _pack(id, out);
    final icon = game['icon'] as String;
    final iconSrc = File(p.join(src, icon));
    if (!iconSrc.existsSync()) _fail('$id: icon $icon not found');
    Directory(p.join(assetsDir, 'icons')).createSync(recursive: true);
    iconSrc.copySync(p.join(assetsDir, 'icons', '$id${p.extension(icon)}'));
    catalog.add(_entry(game, version));
  }

  catalogFile.writeAsStringSync(
      '${const JsonEncoder.withIndent('  ').convert({'games': catalog})}\n');
  stdout.writeln('\nWrote ${p.relative(catalogFile.path, from: root)} '
      '(${catalog.length} games)');
}

Map<String, dynamic> _entry(Map<String, dynamic> game, String version) {
  final id = game['id'] as String;
  final icon = game['icon'] as String?;
  return {
    'id': id,
    'title': game['title'],
    'description': game['description'] ?? '',
    'version': version,
    'archive': 'assets/games/$id.zip',
    'entry': game['entry'] ?? 'index.html',
    if (icon != null) 'icon': 'assets/games/icons/$id${p.extension(icon)}',
    'port': game['port'],
    'orientation': game['orientation'] ?? 'portrait',
    'color': game['color'] ?? '#7C4DFF',
  };
}

void _validate(List<Map<String, dynamic>> games) {
  final ids = <String>{}, ports = <int>{};
  for (final g in games) {
    final id = g['id'];
    if (id is! String || !RegExp(r'^[a-z0-9][a-z0-9_-]*$').hasMatch(id)) {
      _fail('invalid id: $id (lowercase letters, digits, - and _)');
    }
    if (!ids.add(id)) _fail('duplicate id: $id');
    final port = g['port'];
    if (port is! int || port < 1024 || port > 65535) _fail('$id: port must be 1024-65535');
    // Each game is its own web origin, so its localStorage (saves, settings)
    // can't collide with another game's. That only holds if ports are unique
    // AND stable across releases - changing one wipes that game's saves.
    if (!ports.add(port)) _fail('$id: port $port already used by another game');
    if (g['source'] is! Map) _fail('$id: source must be {"git": url} or {"path": dir}');
    // Every game has its own picture on the hub's cards; without one the hub could only show the
    // title's first letter. Studio games draw it as icon.png (kit tools/icon_kit.py).
    if (g['icon'] is! String) _fail('$id: "icon" (the game\'s app icon, e.g. "icon.png") is required');
  }
}

Future<String> _fetch(String id, Map<String, dynamic> source, bool pull) async {
  if (source['path'] != null) {
    final dir = p.normalize(p.absolute(root, source['path'] as String));
    if (!Directory(dir).existsSync()) _fail('$id: path $dir does not exist');
    return dir;
  }
  final url = source['git'] as String;
  final dir = p.join(srcCache, id);
  // core.longpaths: game repos with node_modules easily exceed MAX_PATH on Windows.
  final git = ['git', '-c', 'core.longpaths=true'];
  if (!Directory(p.join(dir, '.git')).existsSync()) {
    Directory(srcCache).createSync(recursive: true);
    await _run([...git, 'clone', '--depth', '1',
      if (source['ref'] != null) ...['--branch', source['ref'] as String], url, dir], root);
    await _run(['git', 'config', 'core.longpaths', 'true'], dir);
  } else if (pull) {
    // .games_src is a cache owned by this tool, and builds (Unity especially)
    // rewrite tracked files, which would make a plain pull refuse. Move to the
    // latest remote commit, keeping untracked build caches (node_modules, Library).
    await _run([...git, 'fetch', '--depth', '1', 'origin',
      if (source['ref'] != null) source['ref'] as String], dir);
    await _run([...git, 'reset', '--hard', 'FETCH_HEAD'], dir);
  }
  return dir;
}

/// Zips [dir] into `assets/games/<id>.zip` and returns a content hash used as
/// the version, so the app re-extracts only when the game actually changed.
String _pack(String id, Directory dir) {
  final archive = Archive();
  final files = dir.listSync(recursive: true).whereType<File>().toList()
    ..sort((a, b) => a.path.compareTo(b.path));
  var hash = 0xcbf29ce484222325; // FNV-1a 64
  var total = 0;
  for (final f in files) {
    final rel = p.relative(f.path, from: dir.path).replaceAll(r'\', '/');
    if (_excluded.hasMatch(rel)) continue;
    final bytes = f.readAsBytesSync();
    // Dart VM ints are 64-bit and wrap on overflow, which is what FNV wants.
    for (final chunk in [utf8.encode(rel), const [0], bytes]) {
      for (final b in chunk) {
        hash = (hash ^ b) * 0x100000001b3;
      }
    }
    archive.addFile(ArchiveFile(rel, bytes.length, bytes));
    total += bytes.length;
  }
  final zip = ZipEncoder().encode(archive);
  File(p.join(assetsDir, '$id.zip')).writeAsBytesSync(zip);
  stdout.writeln('packed ${archive.length} files, '
      '${(total / 1e6).toStringAsFixed(1)} MB -> ${(zip.length / 1e6).toStringAsFixed(1)} MB zip');
  String hex32(int v) => (v & 0xFFFFFFFF).toRadixString(16).padLeft(8, '0');
  return hex32(hash >>> 32) + hex32(hash);
}

Future<void> _run(List<String> cmd, String cwd) async {
  stdout.writeln('> ${cmd.join(' ')}');
  final proc = await Process.start(cmd.first, cmd.sublist(1),
      workingDirectory: cwd, runInShell: Platform.isWindows, mode: ProcessStartMode.inheritStdio);
  final code = await proc.exitCode;
  if (code != 0) _fail('"${cmd.join(' ')}" exited with $code');
}

Never _fail(String msg) {
  stderr.writeln('error: $msg');
  exit(1);
}
