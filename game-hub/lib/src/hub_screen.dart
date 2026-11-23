import 'dart:async';
import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'analytics.dart';
import 'catalog.dart';
import 'game_screen.dart';
import 'installer.dart';
import 'play_stats.dart';
import 'remote_games.dart';

/// The hub: a dark, art-forward store-style home with a floating glass tab bar.
class HubScreen extends StatefulWidget {
  const HubScreen({super.key, required this.games, required this.stats, required this.bridgeJs});

  /// The games bundled in the app; the ones published from AdForge are added to them (RemoteGames).
  final List<GameEntry> games;
  final PlayStats stats;
  final String bridgeJs;

  @override
  State<HubScreen> createState() => _HubScreenState();
}

class _HubScreenState extends State<HubScreen> with WidgetsBindingObserver {
  int _tab = 0;
  int _launches = 0;
  late List<GameEntry> _games = RemoteGames.instance.merged(widget.games);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _prewarm();
    _refreshGames();
    // Debugging on a device: `--dart-define=AUTO_OPEN=<game id>` opens that game at start, no tap needed.
    const autoOpen = String.fromEnvironment('AUTO_OPEN');
    if (autoOpen.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        for (final g in _games) {
          if (g.id == autoOpen) return unawaited(_open(g));
        }
      });
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _refreshGames();
  }

  /// Games published from AdForge since the last check show up without a store release.
  Future<void> _refreshGames() async {
    if (await RemoteGames.instance.refresh() && mounted) {
      setState(() => _games = RemoteGames.instance.merged(widget.games));
    }
  }

  /// Unpack the bundled games in the background so the first tap opens instantly (published games are downloaded
  /// when first opened). Sequential, so it never competes with a game the player just opened.
  Future<void> _prewarm() async {
    for (final g in widget.games) {
      try {
        await GameInstaller.instance.ensureInstalled(g);
      } catch (_) {
        // Surfaced (with Retry) when the player opens that game.
      }
    }
  }

  Future<void> _open(GameEntry game) async {
    widget.stats.recordLaunch(game.id);
    _launches++;
    final analytics = HubAnalytics.instance;
    analytics?.gameOpened(game.id);
    final opened = DateTime.now();
    await Navigator.of(context).push(PageRouteBuilder<void>(
      transitionDuration: const Duration(milliseconds: 350),
      pageBuilder: (_, _, _) => GameScreen(game: game, bridgeJs: widget.bridgeJs),
      transitionsBuilder: (_, anim, _, child) => FadeTransition(opacity: anim, child: child),
    ));
    analytics?.gameClosed(game.id, DateTime.now().difference(opened));
    if (analytics != null) unawaited(_maybeAskPoll(analytics));
  }

  /// Back from a game: at most once a day, show AdForge's brand-lift poll if it has one for this install.
  Future<void> _maybeAskPoll(HubAnalytics analytics) async {
    final launches = _launches;
    final poll = await analytics.fetchPoll();
    // Never on top of a game the player opened while the request was in flight.
    if (poll == null || !mounted || launches != _launches) return;
    final answer = await showDialog<int>(context: context, builder: (_) => _PollDialog(poll: poll));
    if (answer != null) analytics.pollAnswered(poll, answer);
  }

  void _openSearch() {
    Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => _SearchPage(games: _games, onOpen: _open),
    ));
  }

  @override
  Widget build(BuildContext context) {
    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Colors.black,
        extendBody: true,
        body: ListenableBuilder(
          listenable: widget.stats,
          builder: (context, _) => IndexedStack(
            index: _tab,
            children: [
              _HomeTab(
                games: _games,
                stats: widget.stats,
                onOpen: _open,
                onSeeAll: () => setState(() => _tab = 1),
                onProfile: () => setState(() => _tab = 2),
              ),
              _GamesTab(games: _games, stats: widget.stats, onOpen: _open),
              _LibraryTab(games: _games, stats: widget.stats, onOpen: _open),
            ],
          ),
        ),
        bottomNavigationBar: _FloatingTabBar(
          index: _tab,
          onSelect: (i) => setState(() => _tab = i),
          onSearch: _openSearch,
        ),
      ),
    );
  }
}

// ───────────────────────────────── Home ─────────────────────────────────

/// iPhone's bounce, but only at the bottom: pulling down past the top would show the black page above the
/// hero art. Android already stops at the top.
class _NoTopBounce extends BouncingScrollPhysics {
  const _NoTopBounce({super.parent});

  @override
  _NoTopBounce applyTo(ScrollPhysics? ancestor) => _NoTopBounce(parent: buildParent(ancestor));

  @override
  double applyBoundaryConditions(ScrollMetrics position, double value) {
    if (value < position.pixels && position.pixels <= position.minScrollExtent) return value - position.pixels;
    if (value < position.minScrollExtent && position.minScrollExtent < position.pixels) {
      return value - position.minScrollExtent;
    }
    return super.applyBoundaryConditions(position, value);
  }
}

class _HomeTab extends StatelessWidget {
  const _HomeTab({
    required this.games,
    required this.stats,
    required this.onOpen,
    required this.onSeeAll,
    required this.onProfile,
  });

  final List<GameEntry> games;
  final PlayStats stats;
  final ValueChanged<GameEntry> onOpen;
  final VoidCallback onSeeAll;
  final VoidCallback onProfile;

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final recent = _recentlyPlayed(games, stats);
    final fresh = games.where((g) => stats.plays(g.id) == 0).toList();
    final loved = fresh.isNotEmpty ? fresh : games.reversed.take(5).toList();

    return CustomScrollView(
      physics: const _NoTopBounce(),
      slivers: [
        SliverToBoxAdapter(
          child: _FeaturedCarousel(
            games: games.take(8).toList(),
            stats: stats,
            height: math.max(560, mq.size.height * 0.7),
            onPlay: onOpen,
            onProfile: onProfile,
          ),
        ),
        if (recent.isNotEmpty) ...[
          const _SectionHeader('Continue Playing'),
          SliverToBoxAdapter(
            child: SizedBox(
              height: 128,
              child: ListView.separated(
                padding: const EdgeInsets.symmetric(horizontal: 20),
                scrollDirection: Axis.horizontal,
                clipBehavior: Clip.none,
                itemCount: recent.length,
                separatorBuilder: (_, _) => const SizedBox(width: 16),
                itemBuilder: (_, i) => _Pressable(
                  onTap: () => onOpen(recent[i]),
                  child: GameIcon(game: recent[i], size: 116, radius: 28),
                ),
              ),
            ),
          ),
        ],
        _SectionHeader('New Games We Love', onTap: onSeeAll),
        SliverToBoxAdapter(
          child: SizedBox(
            height: 210,
            child: ListView.separated(
              padding: const EdgeInsets.symmetric(horizontal: 20),
              scrollDirection: Axis.horizontal,
              itemCount: loved.length,
              separatorBuilder: (_, _) => const SizedBox(width: 14),
              itemBuilder: (_, i) => SizedBox(
                width: mq.size.width - 40 - (loved.length > 1 ? 24 : 0),
                child: _BannerCard(game: loved[i], onTap: () => onOpen(loved[i])),
              ),
            ),
          ),
        ),
        _SectionHeader('All Games', onTap: onSeeAll),
        SliverPadding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          sliver: SliverList.separated(
            itemCount: games.length,
            separatorBuilder: (_, _) => const Padding(
              padding: EdgeInsets.only(left: 80),
              child: Divider(height: 1, thickness: 0.5, color: Colors.white12),
            ),
            itemBuilder: (_, i) => _GameRow(game: games[i], onTap: () => onOpen(games[i])),
          ),
        ),
        SliverToBoxAdapter(child: SizedBox(height: mq.padding.bottom + 32)),
      ],
    );
  }
}

/// Full-bleed, swipeable hero at the top of Home. Auto-advances every few seconds.
class _FeaturedCarousel extends StatefulWidget {
  const _FeaturedCarousel({
    required this.games,
    required this.stats,
    required this.height,
    required this.onPlay,
    required this.onProfile,
  });

  final List<GameEntry> games;
  final PlayStats stats;
  final double height;
  final ValueChanged<GameEntry> onPlay;
  final VoidCallback onProfile;

  @override
  State<_FeaturedCarousel> createState() => _FeaturedCarouselState();
}

class _FeaturedCarouselState extends State<_FeaturedCarousel> {
  final _controller = PageController();
  Timer? _timer;
  int _page = 0;

  @override
  void initState() {
    super.initState();
    _restartTimer();
  }

  void _restartTimer() {
    _timer?.cancel();
    if (widget.games.length < 2) return;
    _timer = Timer.periodic(const Duration(seconds: 6), (_) {
      if (!_controller.hasClients) return;
      final next = (_page + 1) % widget.games.length;
      _controller.animateToPage(next, duration: const Duration(milliseconds: 700), curve: Curves.easeInOutCubic);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.paddingOf(context).top;
    return SizedBox(
      height: widget.height,
      child: Stack(
        children: [
          Positioned.fill(
            child: NotificationListener<ScrollStartNotification>(
              onNotification: (n) {
                if (n.dragDetails != null) _restartTimer();
                return false;
              },
              child: PageView.builder(
                controller: _controller,
                itemCount: widget.games.length,
                onPageChanged: (i) => setState(() => _page = i),
                itemBuilder: (_, i) {
                  final g = widget.games[i];
                  return _HeroPage(
                    game: g,
                    label: widget.stats.plays(g.id) == 0 ? 'NEW FOR YOU' : 'FOR YOU',
                    onPlay: () => widget.onPlay(g),
                  );
                },
              ),
            ),
          ),
          Positioned(
            top: top + 6,
            left: 20,
            right: 20,
            child: Row(
              children: [
                const Expanded(
                  child: Text('Home',
                      style: TextStyle(
                        color: Colors.white,
                        fontSize: 36,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.5,
                        shadows: [Shadow(color: Colors.black38, blurRadius: 12)],
                      )),
                ),
                _Avatar(onTap: widget.onProfile),
              ],
            ),
          ),
          if (widget.games.length > 1)
            Positioned(
              left: 0,
              right: 0,
              bottom: 16,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < widget.games.length; i++)
                    AnimatedContainer(
                      duration: const Duration(milliseconds: 250),
                      margin: const EdgeInsets.symmetric(horizontal: 4),
                      width: i == _page ? 22 : 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: i == _page ? Colors.white : Colors.white38,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _HeroPage extends StatelessWidget {
  const _HeroPage({required this.game, required this.label, required this.onPlay});

  final GameEntry game;
  final String label;
  final VoidCallback onPlay;

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(builder: (context, c) {
      final iconSize = math.min(c.maxWidth * 0.4, 200.0);
      return Stack(
        fit: StackFit.expand,
        children: [
          _GameArt(game: game, iconSize: iconSize, iconAlignment: const Alignment(0, -0.42)),
          // Fade the art into the black page.
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                stops: [0.0, 0.18, 0.5, 0.82, 1.0],
                colors: [Color(0x66000000), Color(0x00000000), Color(0x00000000), Color(0xCC000000), Colors.black],
              ),
            ),
          ),
          Positioned(
            left: 32,
            right: 32,
            bottom: 52,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(label,
                    style: const TextStyle(
                      color: Colors.white70,
                      fontSize: 15,
                      fontWeight: FontWeight.w600,
                      letterSpacing: 0.6,
                    )),
                const SizedBox(height: 6),
                Text(game.title,
                    textAlign: TextAlign.center,
                    maxLines: 2, // names are never cut off: a long one wraps
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 32,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.4,
                    )),
                const SizedBox(height: 6),
                Text(game.description,
                    textAlign: TextAlign.center,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white70, fontSize: 16, height: 1.3)),
                const SizedBox(height: 24),
                _GlassButton(label: 'Play', width: 230, height: 54, onTap: onPlay),
              ],
            ),
          ),
        ],
      );
    });
  }
}

/// Wide card used in the "New Games We Love" row.
class _BannerCard extends StatelessWidget {
  const _BannerCard({required this.game, required this.onTap});

  final GameEntry game;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return _Pressable(
      onTap: onTap,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(24),
        child: Stack(
          fit: StackFit.expand,
          children: [
            _GameArt(game: game, iconSize: 104, iconAlignment: const Alignment(0.75, -0.35), tilt: 0.08),
            const DecoratedBox(
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topCenter,
                  end: Alignment.bottomCenter,
                  stops: [0.35, 1.0],
                  colors: [Color(0x00000000), Color(0xD9000000)],
                ),
              ),
            ),
            Positioned(
              left: 18,
              right: 18,
              bottom: 16,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(game.title,
                            maxLines: 2, // names are never cut off: a long one wraps
                            style: const TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 2),
                        Text(game.description,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(color: Colors.white70, fontSize: 13.5, height: 1.25)),
                      ],
                    ),
                  ),
                  const SizedBox(width: 12),
                  _GlassButton(label: 'Play', width: 76, height: 34, fontSize: 14, onTap: onTap),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

// ───────────────────────────────── Games ─────────────────────────────────

class _GamesTab extends StatelessWidget {
  const _GamesTab({required this.games, required this.stats, required this.onOpen});

  final List<GameEntry> games;
  final PlayStats stats;
  final ValueChanged<GameEntry> onOpen;

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    return CustomScrollView(
      physics: const _NoTopBounce(),
      slivers: [
        _PageTitle('Games', subtitle: '${games.length} games, all playable offline'),
        SliverPadding(
          padding: EdgeInsets.fromLTRB(20, 4, 20, mq.padding.bottom + 32),
          sliver: SliverGrid.builder(
            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(
              maxCrossAxisExtent: 220,
              mainAxisSpacing: 22,
              crossAxisSpacing: 16,
              // tall enough for the full-size icon and a name on two lines, so every icon is the same size
              childAspectRatio: 0.68,
            ),
            itemCount: games.length,
            itemBuilder: (_, i) {
              final g = games[i];
              return _Pressable(
                onTap: () => onOpen(g),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // The game's icon fills the whole card.
                    Flexible(
                      child: AspectRatio(
                        aspectRatio: 1,
                        child: LayoutBuilder(
                          builder: (_, c) => GameIcon(game: g, size: c.maxWidth, radius: 22),
                        ),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Text(g.title,
                        maxLines: 2, // names are never cut off: a long one wraps
                        style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 2),
                    Text(stats.plays(g.id) == 0 ? 'New' : 'Played ${stats.plays(g.id)}×',
                        style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 13)),
                  ],
                ),
              );
            },
          ),
        ),
      ],
    );
  }
}

// ───────────────────────────────── Library ─────────────────────────────────

class _LibraryTab extends StatelessWidget {
  const _LibraryTab({required this.games, required this.stats, required this.onOpen});

  final List<GameEntry> games;
  final PlayStats stats;
  final ValueChanged<GameEntry> onOpen;

  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    final played = _recentlyPlayed(games, stats);
    final unplayed = games.where((g) => stats.lastPlayed(g.id) == null).toList();
    final totalPlays = games.fold<int>(0, (sum, g) => sum + stats.plays(g.id));

    return CustomScrollView(
      physics: const _NoTopBounce(),
      slivers: [
        const _PageTitle('Library'),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 8),
          sliver: SliverToBoxAdapter(
            child: Row(
              children: [
                Expanded(child: _StatTile(value: '${played.length}/${games.length}', label: 'Games tried')),
                const SizedBox(width: 12),
                Expanded(child: _StatTile(value: '$totalPlays', label: 'Total plays')),
              ],
            ),
          ),
        ),
        if (played.isNotEmpty) ...[
          const _SectionHeader('Recently Played'),
          _rowList(played, (g) => 'Played ${stats.plays(g.id)}× · ${_ago(stats.lastPlayed(g.id)!)}'),
        ],
        if (unplayed.isNotEmpty) ...[
          const _SectionHeader('Not Played Yet'),
          _rowList(unplayed, null),
        ],
        SliverToBoxAdapter(child: SizedBox(height: mq.padding.bottom + 32)),
      ],
    );
  }

  Widget _rowList(List<GameEntry> list, String Function(GameEntry)? subtitle) => SliverPadding(
        padding: const EdgeInsets.symmetric(horizontal: 20),
        sliver: SliverList.separated(
          itemCount: list.length,
          separatorBuilder: (_, _) => const Padding(
            padding: EdgeInsets.only(left: 80),
            child: Divider(height: 1, thickness: 0.5, color: Colors.white12),
          ),
          itemBuilder: (_, i) => _GameRow(
            game: list[i],
            subtitle: subtitle?.call(list[i]),
            onTap: () => onOpen(list[i]),
          ),
        ),
      );
}

class _StatTile extends StatelessWidget {
  const _StatTile({required this.value, required this.label});

  final String value;
  final String label;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
      decoration: BoxDecoration(
        color: const Color(0xFF1C1C1E),
        borderRadius: BorderRadius.circular(18),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(value, style: const TextStyle(color: Colors.white, fontSize: 26, fontWeight: FontWeight.w800)),
          const SizedBox(height: 2),
          Text(label, style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 13)),
        ],
      ),
    );
  }
}

// ───────────────────────────────── Poll ─────────────────────────────────

/// A small, skippable one-question poll. Pops with the chosen option's index, or null for Skip.
class _PollDialog extends StatelessWidget {
  const _PollDialog({required this.poll});

  final HubPoll poll;

  @override
  Widget build(BuildContext context) {
    return Dialog(
      backgroundColor: const Color(0xFF1C1C1E),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
      insetPadding: const EdgeInsets.symmetric(horizontal: 32, vertical: 24),
      child: ConstrainedBox(
        constraints: const BoxConstraints(maxWidth: 380),
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(20, 22, 20, 12),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text('Quick question',
                  style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 13)),
              const SizedBox(height: 6),
              Text(poll.question,
                  style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w700)),
              const SizedBox(height: 18),
              for (var i = 0; i < poll.options.length; i++)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: FilledButton.tonal(
                    style: FilledButton.styleFrom(
                      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: () => Navigator.of(context).pop(i),
                    child: Text(poll.options[i], textAlign: TextAlign.center),
                  ),
                ),
              TextButton(
                onPressed: () => Navigator.of(context).pop(),
                child: Text('Skip', style: TextStyle(color: Colors.white.withValues(alpha: 0.6))),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ───────────────────────────────── Search ─────────────────────────────────

class _SearchPage extends StatefulWidget {
  const _SearchPage({required this.games, required this.onOpen});

  final List<GameEntry> games;
  final ValueChanged<GameEntry> onOpen;

  @override
  State<_SearchPage> createState() => _SearchPageState();
}

class _SearchPageState extends State<_SearchPage> {
  String _query = '';

  @override
  Widget build(BuildContext context) {
    final q = _query.trim().toLowerCase();
    final results = q.isEmpty
        ? widget.games
        : widget.games
            .where((g) => g.title.toLowerCase().contains(q) || g.description.toLowerCase().contains(q))
            .toList();

    return AnnotatedRegion<SystemUiOverlayStyle>(
      value: SystemUiOverlayStyle.light,
      child: Scaffold(
        backgroundColor: Colors.black,
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 8, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: TextField(
                        autofocus: true,
                        onChanged: (v) => setState(() => _query = v),
                        style: const TextStyle(color: Colors.white, fontSize: 17),
                        cursorColor: Colors.white,
                        decoration: InputDecoration(
                          hintText: 'Games',
                          hintStyle: TextStyle(color: Colors.white.withValues(alpha: 0.45)),
                          prefixIcon: Icon(Icons.search_rounded, color: Colors.white.withValues(alpha: 0.6)),
                          filled: true,
                          fillColor: const Color(0xFF1C1C1E),
                          isDense: true,
                          contentPadding: const EdgeInsets.symmetric(vertical: 12),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: BorderSide.none,
                          ),
                        ),
                      ),
                    ),
                    TextButton(
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('Cancel', style: TextStyle(color: Colors.white, fontSize: 16)),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: results.isEmpty
                    ? Center(
                        child: Text('No games match "$_query"',
                            style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 16)),
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.fromLTRB(20, 4, 20, 32),
                        itemCount: results.length,
                        separatorBuilder: (_, _) => const Padding(
                          padding: EdgeInsets.only(left: 80),
                          child: Divider(height: 1, thickness: 0.5, color: Colors.white12),
                        ),
                        itemBuilder: (_, i) => _GameRow(game: results[i], onTap: () => widget.onOpen(results[i])),
                      ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

// ───────────────────────────────── Shared pieces ─────────────────────────────────

/// Generated key art for a game: its colour as a vivid backdrop, a blurred copy of
/// its icon, a starfield, and the icon itself floating on top.
class _GameArt extends StatelessWidget {
  const _GameArt({
    required this.game,
    required this.iconSize,
    this.iconAlignment = Alignment.center,
    this.tilt = -0.05,
  });

  final GameEntry game;
  final double iconSize;
  final Alignment iconAlignment;
  final double tilt;

  @override
  Widget build(BuildContext context) {
    final base = game.color;
    return Stack(
      fit: StackFit.expand,
      children: [
        DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: [_tone(base, 1.25, 1.1), base, _tone(base, 0.45, 1.0)],
            ),
          ),
        ),
        if (game.iconImage != null)
          ImageFiltered(
            imageFilter: ui.ImageFilter.blur(sigmaX: 36, sigmaY: 36, tileMode: TileMode.decal),
            child: Opacity(
              opacity: 0.6,
              child: Transform.scale(
                scale: 1.3,
                child: Image(image: ResizeImage(game.iconImage!, width: 160), fit: BoxFit.cover),
              ),
            ),
          ),
        CustomPaint(painter: _StarfieldPainter(seed: game.id.hashCode, glow: _tone(base, 1.4, 1.2))),
        Align(
          alignment: iconAlignment,
          child: Transform.rotate(
            angle: tilt,
            child: DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(iconSize * 0.24),
                boxShadow: [
                  BoxShadow(color: Colors.black.withValues(alpha: 0.35), blurRadius: 30, offset: const Offset(0, 16)),
                ],
              ),
              child: GameIcon(game: game, size: iconSize, radius: iconSize * 0.24),
            ),
          ),
        ),
      ],
    );
  }
}

class _StarfieldPainter extends CustomPainter {
  _StarfieldPainter({required this.seed, required this.glow});

  final int seed;
  final Color glow;

  @override
  void paint(Canvas canvas, Size size) {
    final r = math.Random(seed);
    // A couple of soft light blooms.
    for (var i = 0; i < 3; i++) {
      final c = Offset(r.nextDouble() * size.width, r.nextDouble() * size.height * 0.7);
      final radius = size.shortestSide * (0.25 + r.nextDouble() * 0.3);
      canvas.drawCircle(
        c,
        radius,
        Paint()
          ..color = glow.withValues(alpha: 0.35)
          ..maskFilter = MaskFilter.blur(BlurStyle.normal, radius * 0.6),
      );
    }
    // Sparkles.
    final dot = Paint();
    final count = (size.width * size.height / 3500).clamp(20, 90).round();
    for (var i = 0; i < count; i++) {
      dot.color = Colors.white.withValues(alpha: 0.2 + r.nextDouble() * 0.6);
      canvas.drawCircle(
        Offset(r.nextDouble() * size.width, r.nextDouble() * size.height * 0.85),
        0.5 + r.nextDouble() * 1.4,
        dot,
      );
    }
  }

  @override
  bool shouldRepaint(_StarfieldPainter old) => old.seed != seed || old.glow != glow;
}

class _GameRow extends StatelessWidget {
  const _GameRow({required this.game, required this.onTap, this.subtitle});

  final GameEntry game;
  final VoidCallback onTap;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      splashColor: Colors.transparent,
      highlightColor: Colors.white10,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12),
        child: Row(
          children: [
            GameIcon(game: game, size: 64, radius: 15),
            const SizedBox(width: 16),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(game.title,
                      maxLines: 2, // names are never cut off: a long one wraps
                      style: const TextStyle(color: Colors.white, fontSize: 17, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 3),
                  Text(subtitle ?? game.description,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 13.5, height: 1.25)),
                ],
              ),
            ),
            const SizedBox(width: 12),
            Material(
              color: Colors.white.withValues(alpha: 0.14),
              shape: const StadiumBorder(),
              child: InkWell(
                onTap: onTap,
                customBorder: const StadiumBorder(),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 20, vertical: 7),
                  child: Text('Play', style: TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.w700)),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SectionHeader extends StatelessWidget {
  const _SectionHeader(this.title, {this.onTap});

  final String title;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final text = Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(title,
            style: const TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800, letterSpacing: -0.3)),
        if (onTap != null) ...[
          const SizedBox(width: 4),
          Icon(Icons.chevron_right_rounded, color: Colors.white.withValues(alpha: 0.5), size: 28),
        ],
      ],
    );
    return SliverPadding(
      padding: const EdgeInsets.fromLTRB(20, 30, 20, 14),
      sliver: SliverToBoxAdapter(
        child: Align(
          alignment: Alignment.centerLeft,
          child: onTap == null ? text : GestureDetector(onTap: onTap, behavior: HitTestBehavior.opaque, child: text),
        ),
      ),
    );
  }
}

class _PageTitle extends StatelessWidget {
  const _PageTitle(this.title, {this.subtitle});

  final String title;
  final String? subtitle;

  @override
  Widget build(BuildContext context) {
    return SliverPadding(
      padding: EdgeInsets.fromLTRB(20, MediaQuery.paddingOf(context).top + 6, 20, 16),
      sliver: SliverToBoxAdapter(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title,
                style: const TextStyle(color: Colors.white, fontSize: 36, fontWeight: FontWeight.w800, letterSpacing: -0.5)),
            if (subtitle != null)
              Text(subtitle!, style: TextStyle(color: Colors.white.withValues(alpha: 0.55), fontSize: 15)),
          ],
        ),
      ),
    );
  }
}

class _Avatar extends StatelessWidget {
  const _Avatar({required this.onTap});

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        width: 44,
        height: 44,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          border: Border.all(color: Colors.white, width: 2),
          gradient: const LinearGradient(colors: [Color(0xFF34D399), Color(0xFF059669)]),
          boxShadow: const [BoxShadow(color: Colors.black38, blurRadius: 10)],
        ),
        child: const Icon(Icons.person_rounded, color: Colors.white, size: 26),
      ),
    );
  }
}

/// Frosted translucent surface.
class _Glass extends StatelessWidget {
  const _Glass({required this.child, required this.borderRadius, this.opacity = 0.14});

  final Widget child;
  final BorderRadius borderRadius;
  final double opacity;

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: borderRadius,
      child: BackdropFilter(
        filter: ui.ImageFilter.blur(sigmaX: 24, sigmaY: 24),
        child: DecoratedBox(
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: opacity),
            borderRadius: borderRadius,
            border: Border.all(color: Colors.white.withValues(alpha: 0.16), width: 0.8),
          ),
          child: child,
        ),
      ),
    );
  }
}

class _GlassButton extends StatelessWidget {
  const _GlassButton({
    required this.label,
    required this.onTap,
    required this.width,
    required this.height,
    this.fontSize = 18,
  });

  final String label;
  final VoidCallback onTap;
  final double width;
  final double height;
  final double fontSize;

  @override
  Widget build(BuildContext context) {
    final radius = BorderRadius.circular(height / 2);
    return SizedBox(
      width: width,
      height: height,
      child: _Glass(
        borderRadius: radius,
        opacity: 0.2,
        child: Material(
          type: MaterialType.transparency,
          child: InkWell(
            onTap: onTap,
            borderRadius: radius,
            child: Center(
              child: Text(label,
                  style: TextStyle(color: Colors.white, fontSize: fontSize, fontWeight: FontWeight.w700)),
            ),
          ),
        ),
      ),
    );
  }
}

/// Shrinks slightly while pressed.
class _Pressable extends StatefulWidget {
  const _Pressable({required this.child, required this.onTap});

  final Widget child;
  final VoidCallback onTap;

  @override
  State<_Pressable> createState() => _PressableState();
}

class _PressableState extends State<_Pressable> {
  bool _down = false;

  void _set(bool v) {
    if (_down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTapDown: (_) => _set(true),
      onTapUp: (_) => _set(false),
      onTapCancel: () => _set(false),
      onTap: widget.onTap,
      child: AnimatedScale(
        scale: _down ? 0.96 : 1,
        duration: const Duration(milliseconds: 120),
        child: widget.child,
      ),
    );
  }
}

class _FloatingTabBar extends StatelessWidget {
  const _FloatingTabBar({required this.index, required this.onSelect, required this.onSearch});

  final int index;
  final ValueChanged<int> onSelect;
  final VoidCallback onSearch;

  static const _items = [
    (Icons.home_rounded, 'Home'),
    (Icons.sports_esports_rounded, 'Games'),
    (Icons.layers_rounded, 'Library'),
  ];

  @override
  Widget build(BuildContext context) {
    const height = 66.0;
    return SafeArea(
      top: false,
      minimum: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
        child: Row(
          children: [
            Expanded(
              child: SizedBox(
                height: height,
                child: _Glass(
                  borderRadius: BorderRadius.circular(height / 2),
                  opacity: 0.12,
                  child: Padding(
                    padding: const EdgeInsets.all(5),
                    child: Row(
                      children: [
                        for (var i = 0; i < _items.length; i++)
                          Expanded(
                            child: _TabItem(
                              icon: _items[i].$1,
                              label: _items[i].$2,
                              selected: i == index,
                              onTap: () => onSelect(i),
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            const SizedBox(width: 12),
            SizedBox.square(
              dimension: height,
              child: _Glass(
                borderRadius: BorderRadius.circular(height / 2),
                opacity: 0.12,
                child: Material(
                  type: MaterialType.transparency,
                  child: InkWell(
                    onTap: onSearch,
                    customBorder: const CircleBorder(),
                    child: const Icon(Icons.search_rounded, color: Colors.white, size: 30),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TabItem extends StatelessWidget {
  const _TabItem({required this.icon, required this.label, required this.selected, required this.onTap});

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? Colors.white : Colors.white.withValues(alpha: 0.6);
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: AnimatedContainer(
        duration: const Duration(milliseconds: 220),
        curve: Curves.easeOut,
        decoration: BoxDecoration(
          color: selected ? Colors.white.withValues(alpha: 0.14) : Colors.transparent,
          borderRadius: BorderRadius.circular(28),
        ),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(icon, color: color, size: 26),
            const SizedBox(height: 2),
            Text(label,
                style: TextStyle(
                  color: color,
                  fontSize: 11.5,
                  fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                )),
          ],
        ),
      ),
    );
  }
}

// ───────────────────────────────── Helpers ─────────────────────────────────

List<GameEntry> _recentlyPlayed(List<GameEntry> games, PlayStats stats) =>
    games.where((g) => stats.lastPlayed(g.id) != null).toList()
      ..sort((a, b) => stats.lastPlayed(b.id)!.compareTo(stats.lastPlayed(a.id)!));

/// Adjusts a colour's lightness and saturation by the given factors.
Color _tone(Color c, double lightness, double saturation) {
  final h = HSLColor.fromColor(c);
  return h
      .withLightness((h.lightness * lightness).clamp(0.0, 0.92))
      .withSaturation((h.saturation * saturation).clamp(0.0, 1.0))
      .toColor();
}

String _ago(DateTime t) {
  final d = DateTime.now().difference(t);
  if (d.inMinutes < 1) return 'just now';
  if (d.inHours < 1) return '${d.inMinutes}m ago';
  if (d.inDays < 1) return '${d.inHours}h ago';
  if (d.inDays < 7) return '${d.inDays}d ago';
  return '${t.day}/${t.month}/${t.year}';
}
