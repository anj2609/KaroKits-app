import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:ui';

import 'package:flutter/widgets.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'adforge.dart';

/// The hub's own version, sent with every hub event. Keep in step with `version:` in pubspec.yaml.
const hubVersion = '1.0.0';

/// A brand-lift poll offered by AdForge (analytics spec §3).
class HubPoll {
  const HubPoll({required this.id, required this.question, required this.options, this.arm});

  /// The poll id exactly as the server sent it (sent back unchanged in `poll_answer`).
  final Object id;
  final String question;
  final List<String> options;
  final Object? arm;
}

/// First-party hub analytics for AdForge (analytics spec §1, app key `game-hub`): a random install id, one
/// session per app foreground, and batched hub events. Network failures are ignored; unsent events stay in
/// memory (capped) and go out with the next flush.
class HubAnalytics {
  HubAnalytics._(this._prefs, this.install);

  static HubAnalytics? _instance;

  /// Set by [init]; null only before startup finishes.
  static HubAnalytics? get instance => _instance;

  static const _installKey = 'adforge.install';
  static const _pollDayKey = 'adforge.poll_day';
  static const _maxQueued = 500;
  static const _timeout = Duration(seconds: 5);

  /// Loads (or creates once) the install id, starts the first session and watches the app lifecycle.
  static Future<HubAnalytics> init() async {
    if (_instance != null) return _instance!;
    final prefs = await SharedPreferences.getInstance();
    var id = prefs.getString(_installKey);
    if (id == null || id.isEmpty) {
      id = _uuidV4();
      await prefs.setString(_installKey, id);
    }
    final a = _instance = HubAnalytics._(prefs, id);
    a._startForeground();
    a._lifecycle = AppLifecycleListener(onStateChange: a._onLifecycle);
    return a;
  }

  final SharedPreferences _prefs;

  /// Random per-install id (UUID v4), kept in shared_preferences.
  final String install;

  late final AppLifecycleListener _lifecycle;
  final _client = HttpClient()
    ..connectionTimeout = _timeout
    ..idleTimeout = const Duration(seconds: 15);

  /// Queued events, each tagged with the session it belongs to.
  final _queue = <(String, Map<String, Object?>)>[];
  bool _flushing = false;
  bool _flushAgain = false;

  String _session = '';
  bool _foreground = false;
  DateTime _foregroundSince = DateTime.now();

  Uri get _eventsUri => Uri.parse('$adForgeUrl/api/v1/runtime/game-hub/events');

  // ─────────────────────────── events ───────────────────────────

  void gameOpened(String game) {
    _track('game_open', {'game': game, 'from': 'list'});
    flush();
  }

  void gameClosed(String game, Duration played) {
    _track('game_close', {'game': game, 'dur_ms': played.inMilliseconds});
    flush();
  }

  void pollAnswered(HubPoll poll, int answer) {
    _track('poll_answer', {'poll': poll.id, 'answer': answer, 'arm': poll.arm});
    flush();
  }

  void _startForeground() {
    _foreground = true;
    _session = _uuidV4();
    _foregroundSince = DateTime.now();
    _track('hub_open', const {});
  }

  void _onLifecycle(AppLifecycleState state) {
    switch (state) {
      case AppLifecycleState.paused || AppLifecycleState.hidden || AppLifecycleState.detached:
        if (!_foreground) return;
        _foreground = false;
        _track('hub_close', {'dur_ms': DateTime.now().difference(_foregroundSince).inMilliseconds});
        flush();
      case AppLifecycleState.resumed:
        if (!_foreground) _startForeground();
      case AppLifecycleState.inactive:
        break;
    }
  }

  void _track(String e, Map<String, Object?> fields) {
    _queue.add((_session, {'e': e, 't': DateTime.now().millisecondsSinceEpoch, ...fields}));
    if (_queue.length > _maxQueued) _queue.removeRange(0, _queue.length - _maxQueued);
  }

  /// Sends queued events, one request per session. Never throws; whatever was not accepted stays queued.
  Future<void> flush() async {
    if (_flushing) {
      _flushAgain = true;
      return;
    }
    _flushing = true;
    try {
      do {
        _flushAgain = false;
        while (_queue.isNotEmpty) {
          final session = _queue.first.$1;
          final batch = _queue.takeWhile((q) => q.$1 == session).take(_maxQueued).toList();
          if (!await _post(session, [for (final q in batch) q.$2])) return;
          // Remove exactly what was sent (new events may have been appended meanwhile).
          for (final q in batch) {
            _queue.remove(q);
          }
        }
      } while (_flushAgain);
    } finally {
      _flushing = false;
    }
  }

  Future<bool> _post(String session, List<Map<String, Object?>> events) async {
    try {
      final body = utf8.encode(jsonEncode({
        'install': install,
        'session': session,
        'hub_version': hubVersion,
        'device': _device(),
        'flags': {'webdriver': false, 'in_hub': true, 'child': false},
        'events': events,
      }));
      final req = await _client.postUrl(_eventsUri).timeout(_timeout);
      req.headers.contentType = ContentType.json;
      req.contentLength = body.length;
      req.add(body);
      final res = await req.close().timeout(_timeout);
      await res.drain<void>().timeout(_timeout);
      return res.statusCode >= 200 && res.statusCode < 300;
    } catch (_) {
      return false;
    }
  }

  static Map<String, Object?> _device() {
    final dispatcher = PlatformDispatcher.instance;
    final view = dispatcher.implicitView ?? dispatcher.views.firstOrNull;
    final size = view?.physicalSize ?? Size.zero;
    final ratio = view?.devicePixelRatio ?? 1;
    final short = min(size.width, size.height);
    final long = max(size.width, size.height);
    return {
      'os': Platform.operatingSystem,
      'class': short / ratio >= 600 ? 'tablet' : 'phone',
      'screen': '${short.round()}x${long.round()}',
      'lang': dispatcher.locale.toLanguageTag(),
    };
  }

  // ─────────────────────────── brand-lift poll ───────────────────────────

  /// Asks AdForge for a poll, at most once per day (the day counts only when the server answered 200).
  /// Returns null when there is none, it was already asked today, or anything fails.
  Future<HubPoll?> fetchPoll() async {
    final today = _today();
    if (_prefs.getString(_pollDayKey) == today) return null;
    try {
      final uri = Uri.parse('$adForgeUrl/api/v1/runtime/game-hub/poll?install=${Uri.encodeQueryComponent(install)}');
      final req = await _client.getUrl(uri).timeout(_timeout);
      final res = await req.close().timeout(_timeout);
      final text = await res.transform(utf8.decoder).join().timeout(_timeout);
      if (res.statusCode != 200) return null;
      await _prefs.setString(_pollDayKey, today);
      final json = jsonDecode(text);
      if (json is! Map) return null;
      final id = json['poll'];
      final question = json['question'];
      final options = json['options'];
      if (id == null || question is! String || options is! List || options.isEmpty) return null;
      return HubPoll(
        id: id as Object,
        question: question,
        options: [for (final o in options) '$o'],
        arm: json['arm'],
      );
    } catch (_) {
      return null;
    }
  }

  static String _today() {
    final d = DateTime.now();
    return '${d.year}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';
  }

  /// Stops lifecycle tracking (not needed in the app; for completeness/tests).
  void dispose() {
    _lifecycle.dispose();
    _client.close(force: true);
    if (identical(_instance, this)) _instance = null;
  }
}

/// A random UUID v4 string from a cryptographically secure source.
String _uuidV4() {
  final rnd = Random.secure();
  final b = List<int>.generate(16, (_) => rnd.nextInt(256));
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // RFC 4122 variant
  final h = b.map((x) => x.toRadixString(16).padLeft(2, '0')).join();
  return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20)}';
}
