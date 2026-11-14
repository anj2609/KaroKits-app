import 'dart:io';
import 'dart:isolate';

import 'package:archive/archive.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import 'catalog.dart';

/// Unpacks a game's bundled zip to app storage the first time it is played
/// (and again whenever its version changes), so it can be served from disk.
class GameInstaller {
  GameInstaller._();
  static final instance = GameInstaller._();

  final _pending = <String, Future<Directory>>{};

  /// Returns the directory holding the extracted game, extracting if needed.
  ///
  /// The whenComplete callback must not return the removed future: whenComplete
  /// awaits a Future returned by its callback, and that future is itself, so an
  /// arrow body here deadlocks.
  Future<Directory> ensureInstalled(GameEntry game) =>
      _pending[game.id] ??= _install(game).whenComplete(() {
        _pending.remove(game.id);
      });

  Future<Directory> _install(GameEntry game) async {
    final base = Directory(p.join((await getApplicationSupportDirectory()).path, 'games', game.id));
    final target = Directory(p.join(base.path, game.version));
    final marker = File(p.join(target.path, '.installed'));
    if (marker.existsSync()) return target;

    final data = await rootBundle.load(game.archive);
    final bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
    // Decompressing ~15 MB on the UI isolate would freeze the spinner.
    await Isolate.run(() => _extract(bytes, target.path));
    marker.writeAsStringSync(game.version);

    // Drop older versions of this game.
    for (final old in base.listSync().whereType<Directory>()) {
      if (old.path != target.path) {
        try {
          old.deleteSync(recursive: true);
        } on FileSystemException {
          // Best effort; a leftover copy only costs disk space.
        }
      }
    }
    return target;
  }

  static void _extract(Uint8List bytes, String dest) {
    final root = Directory(dest);
    if (root.existsSync()) root.deleteSync(recursive: true); // partial previous attempt
    root.createSync(recursive: true);
    final rootPath = p.normalize(root.absolute.path);
    for (final file in ZipDecoder().decodeBytes(bytes)) {
      final out = p.normalize(p.join(rootPath, file.name));
      if (!p.isWithin(rootPath, out)) continue; // zip-slip guard
      if (file.isFile) {
        File(out)
          ..createSync(recursive: true)
          ..writeAsBytesSync(file.content);
      } else {
        Directory(out).createSync(recursive: true);
      }
    }
  }
}
