import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import 'adforge.dart';
import 'catalog.dart';
import 'game_server.dart';
import 'installer.dart';

/// Hosts one game full-screen in a WebView served from [GameServer].
class GameScreen extends StatefulWidget {
  const GameScreen({super.key, required this.game, required this.bridgeJs});

  final GameEntry game;
  final String bridgeJs;

  @override
  State<GameScreen> createState() => _GameScreenState();
}

enum _Phase { installing, loading, ready, failed }

class _GameScreenState extends State<GameScreen> with WidgetsBindingObserver {
  WebViewController? _controller;
  GameServer? _server;
  _Phase _phase = _Phase.installing;
  int _progress = 0;
  String? _error;
  bool _active = true;
  bool _leaving = false;

  GameEntry get game => widget.game;

  /// An iPhone has no Back button, so the hub shows its own Back above every game (see build).
  static bool get _ios => defaultTargetPlatform == TargetPlatform.iOS;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    SystemChrome.setPreferredOrientations(switch (game.orientation) {
      'landscape' => [DeviceOrientation.landscapeLeft, DeviceOrientation.landscapeRight],
      'portrait' => [DeviceOrientation.portraitUp],
      _ => <DeviceOrientation>[],
    });
    // Not immersive: the status bar and the navigation buttons stay visible and the game sits between
    // them (see the SafeArea in build), so they can never slide over a game's buttons or score.
    // On iPhone the status bar gives way to the hub's own bar with Back (the strip beside the camera).
    if (_ios) {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.manual, overlays: [SystemUiOverlay.bottom]);
    } else {
      SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    }
    SystemChrome.setSystemUIOverlayStyle(SystemUiOverlayStyle.light);
    _start();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _server?.close();
    SystemChrome.setPreferredOrientations([DeviceOrientation.portraitUp]);
    SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
    super.dispose();
  }

  Future<void> _start() async {
    setState(() {
      _phase = _Phase.installing;
      _error = null;
      _progress = 0;
    });
    try {
      final dir = await GameInstaller.instance.ensureInstalled(game);
      await _server?.close();
      _server = await GameServer.start(root: dir, port: game.port, bridgeJs: adForgeConfigJs(game.id) + widget.bridgeJs);
      if (!mounted) return;
      final controller = _controller ??= _createController();
      setState(() => _phase = _Phase.loading);
      await controller.loadRequest(_server!.origin.replace(path: '/${game.entry}'));
    } catch (e) {
      if (mounted) {
        setState(() {
          _phase = _Phase.failed;
          _error = '$e';
        });
      }
    }
  }

  WebViewController _createController() {
    final PlatformWebViewControllerCreationParams params =
        WebViewPlatform.instance is WebKitWebViewPlatform
            ? WebKitWebViewControllerCreationParams(
                allowsInlineMediaPlayback: true,
                mediaTypesRequiringUserAction: const <PlaybackMediaTypes>{},
              )
            : const PlatformWebViewControllerCreationParams();

    final controller = WebViewController.fromPlatformCreationParams(params)
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.black)
      ..addJavaScriptChannel('GameHubChannel', onMessageReceived: _onGameMessage)
      ..setNavigationDelegate(NavigationDelegate(
        onProgress: (p) => mounted ? setState(() => _progress = p) : null,
        onPageFinished: (_) {
          if (mounted && _phase == _Phase.loading) setState(() => _phase = _Phase.ready);
        },
        onWebResourceError: (err) {
          // Only a failed main page is fatal; games often probe optional
          // network endpoints (telemetry, remote art) that are expected to fail.
          if (err.isForMainFrame == true && mounted && _phase != _Phase.ready) {
            setState(() {
              _phase = _Phase.failed;
              _error = err.description;
            });
          }
        },
        onNavigationRequest: (req) {
          final origin = _server?.origin.toString();
          final local = origin != null && req.url.startsWith(origin);
          // Keep the player inside the game: drop links that would navigate
          // the whole WebView elsewhere.
          return local || !req.isMainFrame || req.url.startsWith('about:')
              ? NavigationDecision.navigate
              : NavigationDecision.prevent;
        },
      ));

    final platform = controller.platform;
    if (platform is AndroidWebViewController) {
      AndroidWebViewController.enableDebugging(kDebugMode);
      // Games start music on load; without this the WebView blocks it until a tap.
      platform.setMediaPlaybackRequiresUserGesture(false);
    } else if (platform is WebKitWebViewController) {
      platform.setInspectable(kDebugMode);
    }
    return controller;
  }

  void _onGameMessage(JavaScriptMessage message) {
    Map<String, dynamic> msg;
    try {
      msg = jsonDecode(message.message) as Map<String, dynamic>;
    } catch (_) {
      return;
    }
    switch (msg['type']) {
      case 'exit':
        _leave();
      case 'askLeave':
        // The game's home screen got Back: ask with the hub's own dialog, as for any game.
        _askLeave();
    }
  }

  void _leave() {
    if (_leaving || !mounted) return;
    _leaving = true;
    Navigator.of(context).pop();
  }

  Future<void> _emit(String event, Map<String, dynamic> data) async {
    if (_phase != _Phase.ready) return;
    try {
      await _controller?.runJavaScript(
          'window.GameHub && GameHub._emit(${jsonEncode(event)}, ${jsonEncode(data)});');
    } catch (_) {/* page gone */}
  }

  void _setActive(bool active) {
    if (_active == active) return;
    _active = active;
    _emit('appStateChange', {'isActive': active});
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _setActive(state == AppLifecycleState.resumed);
  }

  DateTime? _lastBack;

  Future<void> _onBack() async {
    if (_phase != _Phase.ready) return _leave();

    // A second Back within 1.5 s always offers to leave, whatever the game does with Back, so a
    // player can never get stuck in a game (older games that swallow Back on their home screen).
    final now = DateTime.now();
    final twice = _lastBack != null && now.difference(_lastBack!) < const Duration(milliseconds: 1500);
    _lastBack = now;

    // A game that registered App.addListener('backButton') handles back itself
    // (e.g. to close its own pause menu), exactly as under Capacitor.
    var handled = false;
    if (!twice) {
      try {
        final r = await _controller!.runJavaScriptReturningResult(
            'window.GameHub ? GameHub._hasListener("backButton") : false');
        handled = r == true || r.toString() == 'true';
      } catch (_) {}
    }
    if (handled) {
      return _emit('backButton', {'canGoBack': false});
    }
    _lastBack = null;
    await _askLeave();
  }

  bool _asking = false;

  /// The hub's "Leave (game title)?" dialog, the same for every game: on Back when the game does not
  /// handle Back itself, and when a game asks for it (GameHub.askLeave(), Back on its home screen).
  /// "Keep playing" resumes the game, "Back to hub" leaves.
  Future<void> _askLeave() async {
    if (!mounted || _leaving || _asking) return;
    _asking = true;
    _setActive(false); // pause while asking
    final leave = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('Leave ${game.title}?'),
        content: const Text('Your current run may be lost.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Keep playing')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Back to hub')),
        ],
      ),
    );
    _asking = false;
    if (leave == true) {
      _leave();
    } else {
      _setActive(true);
    }
  }

  @override
  Widget build(BuildContext context) {
    // iPhone: a bar at least 44 pt tall above the game for the hub's Back (the camera strip on newer phones).
    final hubBar = _ios ? math.max(MediaQuery.viewPaddingOf(context).top, 44.0) : 0.0;
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _onBack();
      },
      child: Scaffold(
        backgroundColor: Colors.black,
        body: Stack(
          fit: StackFit.expand,
          children: [
            if (_controller != null)
              Padding(
                padding: EdgeInsets.only(top: hubBar),
                child: SafeArea(top: !_ios, child: WebViewWidget(controller: _controller!)),
              ),
            // The hub's Back, the same for every game: Android has its Back button, an iPhone has this.
            if (_ios && _phase == _Phase.ready)
              Positioned(
                top: 0,
                left: 0,
                right: 0,
                height: hubBar,
                child: Align(
                  alignment: const Alignment(-1, 0.15),
                  child: _HubBackButton(onTap: _askLeave),
                ),
              ),
            if (_phase != _Phase.ready)
              _LoadingOverlay(
                game: game,
                phase: _phase,
                progress: _progress,
                error: _error,
                onRetry: _start,
                onClose: _leave,
              ),
          ],
        ),
      ),
    );
  }
}

/// The hub's Back above a game on iPhone: asks "Leave (game title)?" like Android's Back on a game's home screen.
class _HubBackButton extends StatelessWidget {
  const _HubBackButton({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 14),
      child: Semantics(
        button: true,
        label: 'Back to hub',
        child: GestureDetector(
          onTap: onTap,
          behavior: HitTestBehavior.opaque,
          child: Container(
            height: 34,
            padding: const EdgeInsets.only(left: 6, right: 14),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.14),
              borderRadius: BorderRadius.circular(17),
            ),
            child: const Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.chevron_left_rounded, color: Colors.white, size: 24),
                Text('Hub', style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w600)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _LoadingOverlay extends StatelessWidget {
  const _LoadingOverlay({
    required this.game,
    required this.phase,
    required this.progress,
    required this.error,
    required this.onRetry,
    required this.onClose,
  });

  final GameEntry game;
  final _Phase phase;
  final int progress;
  final String? error;
  final VoidCallback onRetry;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final failed = phase == _Phase.failed;
    return DecoratedBox(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color.lerp(game.color, Colors.black, 0.55)!, Colors.black],
        ),
      ),
      child: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Hero(tag: 'icon-${game.id}', child: GameIcon(game: game, size: 112)),
                const SizedBox(height: 24),
                Text(game.title,
                    style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                        color: Colors.white, fontWeight: FontWeight.w700)),
                const SizedBox(height: 24),
                if (!failed) ...[
                  SizedBox(
                    width: 180,
                    child: LinearProgressIndicator(
                      value: phase == _Phase.loading && progress > 0 ? progress / 100 : null,
                      color: game.color,
                      backgroundColor: Colors.white12,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(phase == _Phase.installing ? 'Preparing game…' : 'Loading…',
                      style: const TextStyle(color: Colors.white60)),
                ] else ...[
                  const Text("Couldn't start the game",
                      style: TextStyle(color: Colors.white, fontSize: 16)),
                  const SizedBox(height: 8),
                  Text(error ?? '',
                      textAlign: TextAlign.center,
                      maxLines: 4,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: Colors.white54, fontSize: 12)),
                  const SizedBox(height: 20),
                  Row(mainAxisSize: MainAxisSize.min, children: [
                    TextButton(onPressed: onClose, child: const Text('Back')),
                    const SizedBox(width: 8),
                    FilledButton(onPressed: onRetry, child: const Text('Retry')),
                  ]),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The game's icon on a tile of its accent colour.
class GameIcon extends StatelessWidget {
  const GameIcon({super.key, required this.game, required this.size, this.radius});

  final GameEntry game;
  final double size;
  final double? radius;

  @override
  Widget build(BuildContext context) {
    final r = radius ?? size * 0.22;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        color: game.color,
        borderRadius: BorderRadius.circular(r),
        boxShadow: [BoxShadow(color: game.color.withValues(alpha: 0.4), blurRadius: 24, offset: const Offset(0, 8))],
      ),
      clipBehavior: Clip.antiAlias,
      child: game.icon == null
          ? Center(
              child: Text(game.title.characters.first,
                  style: TextStyle(color: Colors.white, fontSize: size * 0.45, fontWeight: FontWeight.w800)))
          : Image.asset(game.icon!,
              fit: BoxFit.cover, cacheWidth: (size * MediaQuery.devicePixelRatioOf(context)).round()),
    );
  }
}
