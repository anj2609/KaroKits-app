import 'package:flame/cache.dart';

/// Not on the web: there is no injected AdForge library, so no ads (the game uses its own pictures).
Future<int> apply(Images images, Iterable<String> keys) async => 0;

// Analytics: no-ops off the web.
bool hasAd(String key) => false;
void track(String name, Map<String, Object?> props) {}
void adEvent(String key, String kind, int n) {}
void exposure(String key, double inViewFraction, double screenShare, String? objectId) {}
void exposureEnd(String key, String? objectId) {}
void screen(String name) {}
void setPaused(bool paused) {}
