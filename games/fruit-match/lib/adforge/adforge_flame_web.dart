import 'dart:convert';
import 'dart:js_interop';
import 'dart:js_interop_unsafe';
import 'dart:ui' as ui;

import 'package:flame/cache.dart';

/// window.AdForge, injected by the game hub (AdForge's sdk/js/adforge-game.js).
@JS('AdForge')
external _AdForge? get _adForge;

extension type _AdForge(JSObject _) implements JSObject {
  external JSPromise<JSAny?> ready();
  external bool has(String key);
  external String? sprite(String key);
  external String? arm(String key);
}

Future<int> apply(Images images, Iterable<String> keys) async {
  final af = _adForge;
  if (af == null) return 0;
  await af.ready().toDart;
  var shown = 0;
  for (final key in keys) {
    if (!af.has(key)) continue;
    final url = af.sprite(key);
    final comma = url?.indexOf(',') ?? -1;
    if (url == null || !url.startsWith('data:') || comma < 0) continue;
    try {
      final codec = await ui.instantiateImageCodec(base64Decode(url.substring(comma + 1)));
      final frame = await codec.getNextFrame();
      images.add(key, frame.image); // loadSprite(key) now returns the ad (fitted to the sprite's own size)
      shown++;
    } catch (_) {
      // a bad image: this sprite keeps the game's own picture
    }
  }
  return shown;
}

// ---- analytics (analytics-spec.md section 1). Each method may be missing on an older SDK: feature-check, never throw.

final Map<String, bool> _hasCache = {};

/// True when [key] shows an ad or is held out of one (measured either way; cached once [apply] has run).
bool hasAd(String key) {
  final cached = _hasCache[key];
  if (cached != null) return cached;
  try {
    final af = _adForge;
    if (af == null) return false; // not cached: AdForge may still arrive
    var on = af.has(key);
    if (!on) {
      // held out of a brand campaign: the game's own candy shows, but its exposure is still measured (arm "holdout")
      try {
        on = af.arm(key) == 'holdout';
      } catch (_) {}
    }
    return _hasCache[key] = on;
  } catch (_) {
    return false;
  }
}

void _call(String method, List<JSAny?> args) {
  try {
    final af = _adForge;
    if (af == null) return;
    final fn = af.getProperty(method.toJS);
    if (fn == null || !fn.typeofEquals('function')) return;
    af.callMethodVarArgs(method.toJS, args);
  } catch (_) {
    // analytics must never break the game
  }
}

void track(String name, Map<String, Object?> props) => _call('track', [name.toJS, props.jsify()]);

void adEvent(String key, String kind, int n) => _call('adEvent', [key.toJS, kind.toJS, n.toJS]);

void exposure(String key, double inViewFraction, double screenShare, String? objectId) =>
    _call('exposure', [key.toJS, inViewFraction.toJS, screenShare.toJS, if (objectId != null) objectId.toJS]);

void exposureEnd(String key, String? objectId) => _call('exposureEnd', [key.toJS, if (objectId != null) objectId.toJS]);

void screen(String name) => _call('screen', [name.toJS]);

void setPaused(bool paused) => _call('setPaused', [paused.toJS]);
