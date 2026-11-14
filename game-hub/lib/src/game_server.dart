import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:path/path.dart' as p;

/// A minimal static file server bound to 127.0.0.1 that serves one game.
///
/// Why a server rather than file:// URLs: Vite/ES-module builds refuse to load
/// from file:// in Android WebView (module scripts need a real origin), and a
/// distinct http origin per game keeps each game's localStorage separate.
///
/// Every HTML page served gets [bridgeScriptPath] injected as its first
/// script, which provides the Capacitor-compatible `GameHub` bridge.
class GameServer {
  GameServer._(this._server, this.root, this._bridgeJs);

  static const bridgeScriptPath = '/__gamehub/bridge.js';

  final HttpServer _server;
  final Directory root;
  final String _bridgeJs;

  int get port => _server.port;
  Uri get origin => Uri(scheme: 'http', host: '127.0.0.1', port: port);

  /// Starts serving [root] on 127.0.0.1:[port].
  static Future<GameServer> start({
    required Directory root,
    required int port,
    required String bridgeJs,
  }) async {
    final server = await _bindWithRetry(port);
    final gs = GameServer._(server, root, bridgeJs);
    server.listen(gs._handle, onError: (_) {});
    return gs;
  }

  /// The previous game's socket can linger briefly after close (or the OS may
  /// not have released it after a hot restart), so retry a few times.
  static Future<HttpServer> _bindWithRetry(int port) async {
    for (var attempt = 0;; attempt++) {
      try {
        return await HttpServer.bind(InternetAddress.loopbackIPv4, port);
      } on SocketException {
        if (attempt >= 5) rethrow;
        await Future<void>.delayed(Duration(milliseconds: 200 * (attempt + 1)));
      }
    }
  }

  Future<void> close() => _server.close(force: true);

  Future<void> _handle(HttpRequest req) async {
    final res = req.response;
    try {
      res.headers
        ..set(HttpHeaders.cacheControlHeader, 'no-cache')
        ..set('Access-Control-Allow-Origin', '*');

      if (req.method != 'GET' && req.method != 'HEAD') {
        return _status(res, HttpStatus.methodNotAllowed);
      }

      final path = req.uri.path;
      if (path == bridgeScriptPath) {
        res.headers.contentType = ContentType('application', 'javascript', charset: 'utf-8');
        return _send(req, utf8.encode(_bridgeJs));
      }

      final file = _resolve(path);
      if (file == null) return _status(res, HttpStatus.notFound);

      final ext = p.extension(file.path).toLowerCase();
      res.headers.contentType = _mime[ext] ?? ContentType.binary;

      if (ext == '.html' || ext == '.htm') {
        return _send(req, utf8.encode(_injectBridge(await file.readAsString())));
      }
      return _sendFile(req, file);
    } catch (_) {
      try {
        _status(res, HttpStatus.internalServerError);
      } catch (_) {/* headers already sent */}
    }
  }

  File? _resolve(String urlPath) {
    var rel = Uri.decodeComponent(urlPath);
    if (rel.endsWith('/')) rel += 'index.html';
    final rootPath = p.normalize(root.absolute.path);
    final full = p.normalize(p.join(rootPath, rel.replaceFirst(RegExp(r'^/+'), '')));
    if (full != rootPath && !p.isWithin(rootPath, full)) return null; // traversal
    var f = File(full);
    if (FileSystemEntity.isDirectorySync(full)) f = File(p.join(full, 'index.html'));
    return f.existsSync() ? f : null;
  }

  String _injectBridge(String html) {
    const tag = '<script src="$bridgeScriptPath"></script>';
    // As early as possible, before any game script runs.
    final head = RegExp(r'<head[^>]*>', caseSensitive: false).firstMatch(html);
    if (head != null) return html.replaceRange(head.end, head.end, tag);
    final htmlTag = RegExp(r'<html[^>]*>', caseSensitive: false).firstMatch(html);
    if (htmlTag != null) return html.replaceRange(htmlTag.end, htmlTag.end, tag);
    return tag + html;
  }

  Future<void> _send(HttpRequest req, List<int> body) async {
    req.response.contentLength = body.length;
    if (req.method != 'HEAD') req.response.add(body);
    await req.response.close();
  }

  /// Streams a file, honouring single-range requests (media elements seek
  /// with Range and some WebViews refuse to play audio without it).
  Future<void> _sendFile(HttpRequest req, File file) async {
    final res = req.response;
    final length = await file.length();
    res.headers.set(HttpHeaders.acceptRangesHeader, 'bytes');

    var start = 0, end = length - 1;
    final range = req.headers.value(HttpHeaders.rangeHeader);
    final m = range == null ? null : RegExp(r'^bytes=(\d*)-(\d*)$').firstMatch(range.trim());
    if (m != null && length > 0) {
      final s = m.group(1)!, e = m.group(2)!;
      if (s.isEmpty && e.isNotEmpty) {
        start = (length - int.parse(e)).clamp(0, length - 1);
      } else if (s.isNotEmpty) {
        start = int.parse(s);
        if (e.isNotEmpty) end = int.parse(e).clamp(start, length - 1);
      }
      if (start >= length) {
        res.headers.set(HttpHeaders.contentRangeHeader, 'bytes */$length');
        return _status(res, HttpStatus.requestedRangeNotSatisfiable);
      }
      res.statusCode = HttpStatus.partialContent;
      res.headers.set(HttpHeaders.contentRangeHeader, 'bytes $start-$end/$length');
    }

    res.contentLength = end - start + 1;
    if (req.method == 'HEAD' || length == 0) return res.close();
    await res.addStream(file.openRead(start, end + 1));
    await res.close();
  }

  Future<void> _status(HttpResponse res, int code) {
    res.statusCode = code;
    res.contentLength = 0;
    return res.close();
  }

  static final _mime = <String, ContentType>{
    '.html': ContentType.html,
    '.htm': ContentType.html,
    '.js': ContentType('application', 'javascript', charset: 'utf-8'),
    '.mjs': ContentType('application', 'javascript', charset: 'utf-8'),
    '.css': ContentType('text', 'css', charset: 'utf-8'),
    '.json': ContentType.json,
    '.map': ContentType.json,
    '.txt': ContentType.text,
    '.xml': ContentType('application', 'xml'),
    '.wasm': ContentType('application', 'wasm'),
    '.png': ContentType('image', 'png'),
    '.jpg': ContentType('image', 'jpeg'),
    '.jpeg': ContentType('image', 'jpeg'),
    '.gif': ContentType('image', 'gif'),
    '.webp': ContentType('image', 'webp'),
    '.svg': ContentType('image', 'svg+xml'),
    '.ico': ContentType('image', 'x-icon'),
    '.mp3': ContentType('audio', 'mpeg'),
    '.ogg': ContentType('audio', 'ogg'),
    '.wav': ContentType('audio', 'wav'),
    '.m4a': ContentType('audio', 'mp4'),
    '.mp4': ContentType('video', 'mp4'),
    '.webm': ContentType('video', 'webm'),
    '.ttf': ContentType('font', 'ttf'),
    '.otf': ContentType('font', 'otf'),
    '.woff': ContentType('font', 'woff'),
    '.woff2': ContentType('font', 'woff2'),
  };
}
