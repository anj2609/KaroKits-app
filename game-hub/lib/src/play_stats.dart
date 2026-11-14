import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Per-game play count and last-played time, shown on the hub cards.
class PlayStats extends ChangeNotifier {
  PlayStats._(this._prefs);

  static Future<PlayStats> load() async => PlayStats._(await SharedPreferences.getInstance());

  final SharedPreferences _prefs;

  int plays(String id) => _prefs.getInt('plays.$id') ?? 0;

  DateTime? lastPlayed(String id) {
    final ms = _prefs.getInt('last.$id');
    return ms == null ? null : DateTime.fromMillisecondsSinceEpoch(ms);
  }

  Future<void> recordLaunch(String id) async {
    await _prefs.setInt('plays.$id', plays(id) + 1);
    await _prefs.setInt('last.$id', DateTime.now().millisecondsSinceEpoch);
    notifyListeners();
  }
}
