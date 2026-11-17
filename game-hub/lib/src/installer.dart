import 'dart:io';
import 'dart:isolate';
import 'dart:typed_data';

import 'package:archive/archive.dart';
import 'package:crypto/crypto.dart';
import 'package:flutter/services.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

import 'catalog.dart';

/// Unpacks a game's zip to app storage the first time it is played (and again
/// whenever its version changes), so it can be served from disk. A bundled game's
/// zip is in the app; a game published from AdForge is downloaded first.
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

    final Uint8List bytes;
    if (game.archiveUrl != null) {
      bytes = await _download(game);
    } else {
      final data = await rootBundle.load(game.archive);
      bytes = data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes);
    }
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

  /// A published game's zip, refused unless it matches the SHA-256 AdForge listed for it.
  static Future<Uint8List> _download(GameEntry game) async {
    final client = HttpClient()..connectionTimeout = const Duration(seconds: 15);
    try {
      final res = await (await client.getUrl(Uri.parse(game.archiveUrl!))).close().timeout(const Duration(seconds: 30));
      if (res.statusCode != 200) throw HttpException('Download failed (${res.statusCode})');
      final builder = BytesBuilder(copy: false);
      await for (final chunk in res.timeout(const Duration(seconds: 30))) {
        builder.add(chunk);
      }
      final bytes = builder.takeBytes();
      if (game.archiveSha256 != null && sha256.convert(bytes).toString() != game.archiveSha256) {
        throw const FormatException('The downloaded game is damaged; try again');
      }
      return bytes;
    } finally {
      client.close(force: true);
    }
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
