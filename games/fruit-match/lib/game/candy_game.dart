import 'dart:async';
import 'dart:math';
import 'dart:typed_data';
import 'dart:ui' as ui;
import 'package:flame/game.dart';
import 'package:flame/components.dart';
import 'package:flame/events.dart';
import 'package:flame/effects.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:http/http.dart' as http;
import 'candy.dart';
import '../adforge/adforge_flame.dart';
import '../services/asset_service.dart';
import '../services/asset_visibility_manager.dart';
import '../services/events_service.dart';
import '../services/ab_testing_service.dart';

class CandyGame extends FlameGame with TapCallbacks {
  static const int gridSize = 8;
  static const double tileSize = 64.0; // Increased for better spacing
  static const double spriteSize =
      54.0; // Actual sprite size (smaller than tileSize for padding)

  // Default fallback assets
  final List<String> defaultCandyAssets = [
    'apple.png',
    'banana.webp',
    'grape.png',
    'orange.png',
  ];

  /// Every sprite AdForge may swap, by the name the game loads it under. Must match adforge/adforge-game.json.
  static const List<String> adSprites = [
    'apple.png', 'banana.webp', 'grape.png', 'orange.png',
    'verticalstripapple.png', 'verticalstripbananna.png', 'verticalstripgrapes.png', 'verticalstriporange.png',
    'applewrap.png', 'wrappedd_banana.png', 'wrapedGrape.png', 'wrapedOrange.png',
    'colorbomb.png', 'backgroundd3.png',
  ];

  // Dynamic assets from backend
  List<AssetModel> uploadedAssets = [];
  List<String> candyAssets = [];

  final Random random = Random();

  int _candyInstanceCounter = 0;

  String _nextCandyInstanceId() => 'candy_${_candyInstanceCounter++}';

  // Grid to track candy positions
  late List<List<Candy?>> grid;

  // Helper function to get striped asset name
  String getStripedAssetName(String originalAsset) {
    // Handle network URLs
    if (originalAsset.startsWith('http')) {
      String assetName = originalAsset.toLowerCase();
      if (assetName.contains('apple')) {
        return 'verticalstripapple.png';
      } else if (assetName.contains('banana')) {
        return 'verticalstripbananna.png';
      } else if (assetName.contains('grape')) {
        return 'verticalstripgrapes.png';
      } else if (assetName.contains('orange')) {
        return 'verticalstriporange.png';
      }
      // For network assets without local striped versions, use default
      return 'verticalstripapple.png';
    }

    // Handle local assets
    switch (originalAsset) {
      case 'apple.png':
        return 'verticalstripapple.png';
      case 'banana.webp':
        return 'verticalstripbananna.png';
      case 'grape.png':
        return 'verticalstripgrapes.png';
      case 'orange.png':
        return 'verticalstriporange.png';
      default:
        return originalAsset; // fallback
    }
  }

  // Helper function to get wrapped asset name
  String getWrappedAssetName(String originalAsset) {
    // Handle network URLs
    if (originalAsset.startsWith('http')) {
      String assetName = originalAsset.toLowerCase();
      if (assetName.contains('apple')) {
        return 'applewrap.png';
      } else if (assetName.contains('banana')) {
        return 'wrappedd_banana.png';
      } else if (assetName.contains('grape')) {
        return 'wrapedGrape.png';
      } else if (assetName.contains('orange')) {
        return 'wrapedOrange.png';
      }
      // For network assets without local wrapped versions, use default
      return 'applewrap.png';
    }

    // Handle local assets
    switch (originalAsset) {
      case 'apple.png':
        return 'applewrap.png';
      case 'banana.webp':
        return 'wrappedd_banana.png';
      case 'grape.png':
        return 'wrapedGrape.png';
      case 'orange.png':
        return 'wrapedOrange.png';
      default:
        return originalAsset; // fallback
    }
  }

  // Track selected candies for swapping
  Candy? selectedCandy;
  bool isSwapping = false;

  // Game state
  int score = 0;
  int moves = 0;

  // Hint system
  Candy? hintCandy1;
  Candy? hintCandy2;

  // Analytics tracking
  GameSession? currentSession;
  List<AssetInteraction> interactions = [];

  // Asset visibility tracking
  final AssetVisibilityManager _visibilityManager = AssetVisibilityManager();

  // AdForge analytics: the board is one endless level ("Level 1"); it ends (quit) when the game is reset or left.
  static const int _level = 1;
  int _levelStartMs = 0;
  bool _levelOpen = false;
  double _exposureClock = 0;
  final Map<String, String> _exposedAds = {}; // candy instanceId -> sprite key, reported on screen

  // Grid positioning
  late double offsetX;
  late double offsetY;

  // Helper function to get screen position from grid coordinates
  // Centers the sprite within the tile by adding half the difference
  Vector2 getScreenPosition(int gridX, int gridY) {
    final baseX = offsetX + gridX * tileSize;
    final baseY = offsetY + gridY * tileSize;
    // Center the smaller sprite within the tile
    final offset = (tileSize - spriteSize) / 2;
    return Vector2(baseX + offset, baseY + offset);
  }

  // Helper function to load sprites from network URLs
  Future<Sprite> loadNetworkSprite(String url) async {
    try {
      // Construct full URL if it's a relative path
      String fullUrl = url;
      if (url.startsWith('/')) {
        fullUrl = 'http://localhost:5000$url';
      }

      print('Loading network sprite from: $fullUrl');

      // Download the image from network
      final response = await http.get(Uri.parse(fullUrl));
      if (response.statusCode == 200) {
        // Convert bytes to ui.Image
        final Uint8List bytes = response.bodyBytes;
        final ui.Codec codec = await ui.instantiateImageCodec(bytes);
        final ui.FrameInfo frameInfo = await codec.getNextFrame();
        final ui.Image image = frameInfo.image;

        // Create sprite from image with explicit source size to avoid JS object issues
        // This ensures the sprite is properly isolated from JavaScript objects
        return Sprite(
          image,
          srcPosition: Vector2.zero(),
          srcSize: Vector2(image.width.toDouble(), image.height.toDouble()),
        );
      } else {
        throw Exception('Failed to load image: ${response.statusCode}');
      }
    } catch (e) {
      print('Error loading network sprite from $url: $e');
      // Fallback to a default local sprite
      return await loadSprite(defaultCandyAssets.first);
    }
  }

  @override
  Future<void> onLoad() async {
    await super.onLoad();

    print('Game size: ${size.x} x ${size.y}'); // Debug

    // Start analytics session
    await startAnalyticsSession();

    // Ads from AdForge go into the image cache first, so every loadSprite() below picks them up
    await AdForgeFlame.apply(images, adSprites);

    // The candy set: the game's own four fruits (AdForge swaps their pictures, not the set)
    await loadAssetsFromBackend();

    // Load and set background image
    final backgroundSprite = await loadSprite('backgroundd3.png');
    final background = SpriteComponent(
      sprite: backgroundSprite,
      size: size,
      priority: -1, // Ensure background renders behind everything else
    );

    add(background);

    // Initialize grid
    grid = List.generate(gridSize, (_) => List.filled(gridSize, null));

    // Calculate offset to center the grid
    final gameWidth = size.x;
    final gameHeight = size.y;
    final gridWidth = gridSize * tileSize;
    final gridHeight = gridSize * tileSize;
    offsetX = (gameWidth - gridWidth) / 2;
    offsetY = (gameHeight - gridHeight) / 2;

    // Ensure candies are never positioned off-screen
    if (offsetX < 0) offsetX = 10; // Add small margin from left edge
    if (offsetY < 0) offsetY = 10; // Add small margin from top edge

    for (int x = 0; x < gridSize; x++) {
      for (int y = 0; y < gridSize; y++) {
        await createCandyAtGrid(x, y);
      }
    }

    AdForgeFlame.screen('game');
    _levelStartMs = DateTime.now().millisecondsSinceEpoch;
    _levelOpen = true;
    AdForgeFlame.track('level_start', {'level': _level});
  }

  void _endLevel(String result) {
    if (!_levelOpen) return;
    _levelOpen = false;
    AdForgeFlame.track('level_end', {
      'level': _level,
      'result': result,
      'score': score,
      'dur_ms': DateTime.now().millisecondsSinceEpoch - _levelStartMs,
      'moves': moves,
    });
  }

  /// One AdForge `matched` event per ad sprite key for the candies cleared together.
  void _reportCleared(Iterable<Candy> cleared) {
    try {
      final counts = <String, int>{};
      for (final candy in cleared) {
        if (AdForgeFlame.hasAd(candy.assetName)) {
          counts[candy.assetName] = (counts[candy.assetName] ?? 0) + 1;
        }
      }
      counts.forEach((key, n) => AdForgeFlame.adEvent(key, 'matched', n));
    } catch (_) {}
  }

  @override
  void update(double dt) {
    super.update(dt);
    _exposureClock += dt;
    if (_exposureClock < 0.2) return;
    _exposureClock = 0;
    _pollAdExposure();
  }

  /// Every ~200 ms: each on-board candy whose sprite shows an ad, with how much of it is inside the game view and
  /// what share of the screen it covers.
  void _pollAdExposure() {
    try {
      final views = ui.PlatformDispatcher.instance.views;
      final view = views.isEmpty ? null : views.first;
      final screenArea = view == null
          ? size.x * size.y
          : (view.physicalSize.width / view.devicePixelRatio) * (view.physicalSize.height / view.devicePixelRatio);
      if (screenArea <= 0) return;
      final viewport = Rect.fromLTWH(0, 0, size.x, size.y);
      final seen = <String>{};
      for (final candy in children.whereType<Candy>()) {
        final key = candy.assetName;
        if (!AdForgeFlame.hasAd(key)) continue;
        final rect = candy.toAbsoluteRect();
        final area = rect.width * rect.height;
        if (area <= 0) continue;
        final visible = rect.intersect(viewport);
        final visibleArea = (visible.width <= 0 || visible.height <= 0) ? 0.0 : visible.width * visible.height;
        if (visibleArea <= 0) continue;
        seen.add(candy.instanceId);
        _exposedAds[candy.instanceId] = key;
        AdForgeFlame.exposure(
          key,
          (visibleArea / area).clamp(0.0, 1.0).toDouble(),
          (visibleArea / screenArea).clamp(0.0, 1.0).toDouble(),
          candy.instanceId,
        );
      }
      _exposedAds.removeWhere((id, key) {
        if (seen.contains(id)) return false;
        AdForgeFlame.exposureEnd(key, id);
        return true;
      });
    } catch (_) {}
  }

  void _endAllExposures() {
    _exposedAds.forEach((id, key) => AdForgeFlame.exposureEnd(key, id));
    _exposedAds.clear();
  }

  Future<void> loadAssetsFromBackend() async {
    // Ad art now comes from AdForge (see adSprites); the earlier Game-Dev "active collection" is no longer mixed in.
    candyAssets = List.from(defaultCandyAssets)..shuffle();
  }

  // ignore: unused_element
  Future<void> _loadAssetsFromGameDevBackend() async {
    try {
      print('🎮 Loading assets from active collection...');
      uploadedAssets = await AssetService.getActiveCollectionAssets();

      // Start with default assets as base
      candyAssets = List.from(defaultCandyAssets);

      if (uploadedAssets.isNotEmpty) {
        // Filter out wrapped/stripped assets (keep only normal fruits)
        final normalBackendAssets = uploadedAssets
            .where(
              (asset) =>
                  !asset.name.toLowerCase().contains('wrapped') &&
                  !asset.name.toLowerCase().contains('strip'),
            )
            .map((asset) => asset.url)
            .toList();

        if (normalBackendAssets.isNotEmpty) {
          // Mix backend assets with default assets for variety
          candyAssets.addAll(normalBackendAssets);
          print(
            '🎮 Mixed assets: ${defaultCandyAssets.length} default + ${normalBackendAssets.length} from active collection = ${candyAssets.length} total',
          );
        } else {
          print(
            '⚠️ No normal assets found in active collection, using ${candyAssets.length} default assets',
          );
        }
      } else {
        print(
          '⚠️ No active collection or no assets in active collection, using ${candyAssets.length} default assets',
        );
      }

      // Shuffle the combined list for random distribution
      candyAssets.shuffle();
      print(
        '✅ Final asset list shuffled with ${candyAssets.length} total assets',
      );
    } catch (e) {
      print('❌ Error loading assets from active collection: $e');
      // Fallback to default assets only
      candyAssets = List.from(defaultCandyAssets);
      print('🔄 Error fallback: using ${candyAssets.length} default assets');
    }
  }

  Future<void> createCandyAtGrid(int x, int y) async {
    // Pick random candy
    String assetPath = candyAssets[random.nextInt(candyAssets.length)];

    try {
      Sprite sprite;

      // Check if this is a network URL or local asset
      if (assetPath.startsWith('http') || assetPath.startsWith('/')) {
        // Load from network
        sprite = await loadNetworkSprite(assetPath);
      } else {
        // Load from local assets
        sprite = await loadSprite(assetPath);
      }

      final position = getScreenPosition(x, y);

      final candy = Candy(
        assetPath,
        position, // Use the helper function for consistency
        Vector2(
          spriteSize,
          spriteSize,
        ), // Use sprite size for actual candy size
        sprite,
        _nextCandyInstanceId(),
        x, // grid x position
        y, // grid y position
        this, // reference to game
      );

      grid[x][y] = candy;
      add(candy);
      unawaited(_handleCandyAdded(candy));
    } catch (e) {
      print('Error loading asset $assetPath: $e'); // Debug
      // Fallback to first default asset if there's an error
      try {
        final fallbackSprite = await loadSprite(defaultCandyAssets.first);
        final position = getScreenPosition(x, y);

        final candy = Candy(
          defaultCandyAssets.first,
          position,
          Vector2(spriteSize, spriteSize),
          fallbackSprite,
          _nextCandyInstanceId(),
          x,
          y,
          this,
        );

        grid[x][y] = candy;
        add(candy);
        unawaited(_handleCandyAdded(candy));
      } catch (fallbackError) {
        print('Error loading fallback asset: $fallbackError');
      }
    }
  }

  void selectCandy(Candy candy) {
    if (isSwapping) return;

    // Clear any active hints when user makes a selection
    clearHint();

    // Record tap interaction
    recordAssetInteraction(
      candy,
      'tap',
      details: {'action': selectedCandy == null ? 'select' : 'swap_attempt'},
    );

    if (selectedCandy == null) {
      // First candy selected
      selectedCandy = candy;
      candy.setSelected(true);
    } else if (selectedCandy == candy) {
      // Same candy clicked - deselect
      selectedCandy!.setSelected(false);
      selectedCandy = null;
    } else {
      // Second candy selected - check if adjacent and swap
      if (areAdjacent(selectedCandy!, candy)) {
        swapCandies(selectedCandy!, candy);
      } else {
        // Not adjacent - select new candy
        selectedCandy!.setSelected(false);
        selectedCandy = candy;
        candy.setSelected(true);
      }
    }
  }

  void activateSpecialCandy(Candy specialCandy) {
    if (isSwapping) return;

    isSwapping = true;
    moves++;

    switch (specialCandy.type) {
      case CandyType.striped:
        _activateStripedCandy(specialCandy);
        break;
      case CandyType.colorBomb:
        // Color bombs are now activated through swapping, not direct tapping
        isSwapping = false; // Reset flag
        break;
      case CandyType.wrapped:
        _activateWrappedCandy(specialCandy);
        break;
      case CandyType.normal:
        break;
    }
  }

  void _activateStripedCandy(Candy stripedCandy) {
    Set<Candy> toRemove = <Candy>{};

    // Clear entire row and column
    for (int i = 0; i < gridSize; i++) {
      // Clear row
      if (grid[i][stripedCandy.gridY] != null) {
        toRemove.add(grid[i][stripedCandy.gridY]!);
        grid[i][stripedCandy.gridY] = null;
      }
      // Clear column
      if (grid[stripedCandy.gridX][i] != null) {
        toRemove.add(grid[stripedCandy.gridX][i]!);
        grid[stripedCandy.gridX][i] = null;
      }
    }

    // Add bonus score for striped candy activation
    score += toRemove.length * 15;
    _reportCleared(toRemove);

    // Remove candies with enhanced animation
    for (Candy candy in toRemove) {
      candy.animateDestruction();
    }

    // Apply gravity after animation
    Future.delayed(const Duration(milliseconds: 500), () {
      applyGravity();
      isSwapping = false;
    });
  }

  void _activateWrappedCandy(Candy wrappedCandy) {
    Set<Candy> toRemove = <Candy>{};

    // Remove 3x3 area around the wrapped candy
    for (int dx = -1; dx <= 1; dx++) {
      for (int dy = -1; dy <= 1; dy++) {
        int newX = wrappedCandy.gridX + dx;
        int newY = wrappedCandy.gridY + dy;

        if (newX >= 0 && newX < gridSize && newY >= 0 && newY < gridSize) {
          if (grid[newX][newY] != null) {
            toRemove.add(grid[newX][newY]!);
            // Immediately clear the grid position to prevent double-removal
            grid[newX][newY] = null;
          }
        }
      }
    }

    // Add bonus score for wrapped candy
    score += toRemove.length * 20;
    _reportCleared(toRemove);

    // Remove candies with enhanced animation
    for (Candy candy in toRemove) {
      candy.animateDestruction();
    }

    // Apply gravity after animation with longer delay for wrapped candy
    Future.delayed(const Duration(milliseconds: 600), () {
      applyGravity();
      isSwapping = false;
    });
  }

  bool areAdjacent(Candy candy1, Candy candy2) {
    final dx = (candy1.gridX - candy2.gridX).abs();
    final dy = (candy1.gridY - candy2.gridY).abs();
    return (dx == 1 && dy == 0) || (dx == 0 && dy == 1);
  }

  void swapCandies(Candy candy1, Candy candy2) {
    if (isSwapping) return;

    isSwapping = true;
    candy1.setSelected(false);
    candy2.setSelected(false);

    selectedCandy = null;
    moves++; // Increment move counter

    // Check if one of the candies is a color bomb
    if (candy1.type == CandyType.colorBomb ||
        candy2.type == CandyType.colorBomb) {
      _handleColorBombSwap(candy1, candy2);
      return;
    }

    // Regular swap logic
    _performRegularSwap(candy1, candy2);
  }

  void _handleColorBombSwap(Candy candy1, Candy candy2) {
    // Determine which is the color bomb and which is the target
    Candy colorBomb;
    Candy targetCandy;

    if (candy1.type == CandyType.colorBomb) {
      colorBomb = candy1;
      targetCandy = candy2;
    } else {
      colorBomb = candy2;
      targetCandy = candy1;
    }

    // Get the target fruit type (original asset name for special candies)
    String targetFruitType = _getOriginalFruitType(targetCandy.assetName);

    // First, animate the swap
    final tempX = candy1.gridX;
    final tempY = candy1.gridY;

    candy1.gridX = candy2.gridX;
    candy1.gridY = candy2.gridY;
    candy2.gridX = tempX;
    candy2.gridY = tempY;

    // Update grid array
    grid[candy1.gridX][candy1.gridY] = candy1;
    grid[candy2.gridX][candy2.gridY] = candy2;

    // Animate the swap
    candy1.animateToPosition(getScreenPosition(candy1.gridX, candy1.gridY));
    candy2.animateToPosition(getScreenPosition(candy2.gridX, candy2.gridY));

    // Wait for swap animation to complete, then explode
    Future.delayed(const Duration(milliseconds: 400), () {
      // Find all candies of the target fruit type
      Set<Candy> toRemove = <Candy>{};

      for (int x = 0; x < gridSize; x++) {
        for (int y = 0; y < gridSize; y++) {
          if (grid[x][y] != null) {
            String candyFruitType = _getOriginalFruitType(
              grid[x][y]!.assetName,
            );
            if (candyFruitType == targetFruitType) {
              toRemove.add(grid[x][y]!);
            }
          }
        }
      }

      // Add the color bomb itself to removal
      toRemove.add(colorBomb);

      // Clear grid positions first
      for (Candy candy in toRemove) {
        if (grid[candy.gridX][candy.gridY] != null) {
          grid[candy.gridX][candy.gridY] = null;
        }
      }

      // Add massive bonus score for color bomb activation
      score += toRemove.length * 30; // Higher score for strategic use
      _reportCleared(toRemove);

      // Remove all matching candies
      for (Candy candy in toRemove) {
        candy.animateDestruction();
      }

      // Apply gravity after explosion animation
      Future.delayed(const Duration(milliseconds: 400), () {
        applyGravity();
        isSwapping = false;
      });
    });
  }

  void _performRegularSwap(Candy candy1, Candy candy2) {
    // Update grid positions
    final tempX = candy1.gridX;
    final tempY = candy1.gridY;

    candy1.gridX = candy2.gridX;
    candy1.gridY = candy2.gridY;
    candy2.gridX = tempX;
    candy2.gridY = tempY;

    // Update grid array
    grid[candy1.gridX][candy1.gridY] = candy1;
    grid[candy2.gridX][candy2.gridY] = candy2;

    // Animate the swap
    candy1.animateToPosition(getScreenPosition(candy1.gridX, candy1.gridY));
    candy2.animateToPosition(getScreenPosition(candy2.gridX, candy2.gridY));

    // Check for matches after animation completes
    Future.delayed(const Duration(milliseconds: 300), () {
      checkAndRemoveMatches();
      isSwapping = false;
    });
  }

  String _getOriginalFruitType(String assetName) {
    // Handle network URLs by extracting filename or checking content
    String assetToCheck = assetName.toLowerCase();

    // Extract filename from URL if it's a network asset
    if (assetToCheck.startsWith('http')) {
      assetToCheck = assetToCheck.split('/').last.toLowerCase();
    }

    // Check for fruit type keywords in the asset name/filename
    if (assetToCheck.contains('apple') &&
        !assetToCheck.contains('strip') &&
        !assetToCheck.contains('wrap')) {
      return assetName; // Return the original asset name for matching
    } else if (assetToCheck.contains('banana') &&
        !assetToCheck.contains('strip') &&
        !assetToCheck.contains('wrap')) {
      return assetName;
    } else if (assetToCheck.contains('grape') &&
        !assetToCheck.contains('strip') &&
        !assetToCheck.contains('wrap')) {
      return assetName;
    } else if (assetToCheck.contains('orange') &&
        !assetToCheck.contains('strip') &&
        !assetToCheck.contains('wrap')) {
      return assetName;
    }

    // Fallback for local assets
    switch (assetName) {
      case 'verticalstripapple.png':
      case 'applewrap.png':
        return 'apple.png';
      case 'verticalstripbananna.png':
      case 'wrappedd_banana.png':
        return 'banana.webp';
      case 'verticalstripgrapes.png':
      case 'wrapedGrape.png':
        return 'grape.png';
      case 'verticalstriporange.png':
      case 'wrapedOrange.png':
        return 'orange.png';
      default:
        return assetName; // Regular fruit or color bomb
    }
  }

  void checkAndRemoveMatches() {
    Set<Candy> matchedCandies = findMatches();

    if (matchedCandies.isNotEmpty) {
      // Check for special candy creation before removing
      _createSpecialCandies(matchedCandies);

      // Calculate score: 10 points per candy + bonus for longer matches
      int matchScore = matchedCandies.length * 10;
      if (matchedCandies.length >= 4) matchScore += 20; // 4-match bonus
      if (matchedCandies.length >= 5) matchScore += 30; // 5+ match bonus

      score += matchScore;

      // Remove matched candies with enhanced animation
      removeMatchedCandies(matchedCandies);
    }
  }

  void _createSpecialCandies(Set<Candy> matchedCandies) {
    // Track positions where special candies will be created
    Set<String> reservedPositions = <String>{};

    // Group matches by lines to detect special patterns
    final horizontalMatches = <int, List<Candy>>{};
    final verticalMatches = <int, List<Candy>>{};

    // Analyze match patterns
    for (final candy in matchedCandies) {
      // Check horizontal matches
      final hMatches = matchedCandies
          .where(
            (c) => c.gridY == candy.gridY && c.assetName == candy.assetName,
          )
          .toList();
      if (hMatches.length >= 3) {
        horizontalMatches[candy.gridY] = hMatches;
      }

      // Check vertical matches
      final vMatches = matchedCandies
          .where(
            (c) => c.gridX == candy.gridX && c.assetName == candy.assetName,
          )
          .toList();
      if (vMatches.length >= 3) {
        verticalMatches[candy.gridX] = vMatches;
      }
    }

    // Create special candies based on match patterns
    for (final matches in horizontalMatches.values) {
      if (matches.length >= 5) {
        final pos = '${matches.first.gridX},${matches.first.gridY}';
        if (!reservedPositions.contains(pos)) {
          reservedPositions.add(pos);
          _createColorBomb(matches.first);
        }
      } else if (matches.length == 4) {
        final pos = '${matches[1].gridX},${matches[1].gridY}';
        if (!reservedPositions.contains(pos)) {
          reservedPositions.add(pos);
          _createStripedCandy(
            matches[1],
            isHorizontal: false,
          ); // Vertical striped
        }
      }
    }

    for (final matches in verticalMatches.values) {
      if (matches.length >= 5) {
        final pos = '${matches.first.gridX},${matches.first.gridY}';
        if (!reservedPositions.contains(pos)) {
          reservedPositions.add(pos);
          _createColorBomb(matches.first);
        }
      } else if (matches.length == 4) {
        final pos = '${matches[1].gridX},${matches[1].gridY}';
        if (!reservedPositions.contains(pos)) {
          reservedPositions.add(pos);
          _createStripedCandy(
            matches[1],
            isHorizontal: true,
          ); // Horizontal striped
        }
      }
    }

    // Check for T and L shapes for wrapped candies
    _checkForWrappedCandyPatterns(matchedCandies, reservedPositions);
  }

  void _createStripedCandy(Candy originalCandy, {required bool isHorizontal}) {
    // Replace the candy with a striped version
    Future.delayed(const Duration(milliseconds: 100), () async {
      // First, remove the original candy completely (check if it still exists)
      if (originalCandy.parent != null) {
        remove(originalCandy);
      }
      grid[originalCandy.gridX][originalCandy.gridY] = null;

      try {
        String assetToUse;
        Sprite sprite;

        // For backend assets (network URLs), use the original asset + visual effects
        // For default assets, use special striped images
        if (originalCandy.assetName.startsWith('http') ||
            originalCandy.assetName.startsWith('/')) {
          // Backend asset - use original image, visual effects will make it special
          assetToUse = originalCandy.assetName;
          sprite = await loadNetworkSprite(assetToUse);
        } else {
          // Default asset - use special striped image
          assetToUse = getStripedAssetName(originalCandy.assetName);
          sprite = await loadSprite(assetToUse);
        }

        final stripedCandy = Candy(
          assetToUse,
          getScreenPosition(originalCandy.gridX, originalCandy.gridY),
          Vector2(spriteSize, spriteSize),
          sprite,
          _nextCandyInstanceId(),
          originalCandy.gridX,
          originalCandy.gridY,
          this,
          type: CandyType.striped,
        );

        grid[originalCandy.gridX][originalCandy.gridY] = stripedCandy;
        add(stripedCandy);
        unawaited(_handleCandyAdded(stripedCandy));
      } catch (e) {
        print('Error creating striped candy: $e');
        // Create a regular candy as fallback
        await createCandyAtGrid(originalCandy.gridX, originalCandy.gridY);
      }
    });
  }

  void _createColorBomb(Candy originalCandy) {
    Future.delayed(const Duration(milliseconds: 100), () async {
      // First, remove the original candy completely (check if it still exists)
      if (originalCandy.parent != null) {
        remove(originalCandy);
      }
      grid[originalCandy.gridX][originalCandy.gridY] = null;

      try {
        String assetToUse;
        Sprite sprite;

        // For backend assets (network URLs), use the original asset + visual effects
        // For default assets, use the dedicated color bomb image
        if (originalCandy.assetName.startsWith('http') ||
            originalCandy.assetName.startsWith('/')) {
          // Backend asset - use original image, visual effects will make it special
          assetToUse = originalCandy.assetName;
          sprite = await loadNetworkSprite(assetToUse);
        } else {
          // Default asset - use dedicated color bomb image
          assetToUse = 'colorbomb.png';
          sprite = await loadSprite(assetToUse);
        }

        final colorBomb = Candy(
          assetToUse,
          getScreenPosition(originalCandy.gridX, originalCandy.gridY),
          Vector2(spriteSize, spriteSize),
          sprite,
          _nextCandyInstanceId(),
          originalCandy.gridX,
          originalCandy.gridY,
          this,
          type: CandyType.colorBomb,
        );

        grid[originalCandy.gridX][originalCandy.gridY] = colorBomb;
        add(colorBomb);
        unawaited(_handleCandyAdded(colorBomb));
      } catch (e) {
        print('Error creating color bomb: $e');
        // Create a regular candy as fallback
        await createCandyAtGrid(originalCandy.gridX, originalCandy.gridY);
      }
    });
  }

  void _checkForWrappedCandyPatterns(
    Set<Candy> matchedCandies,
    Set<String> reservedPositions,
  ) {
    // Look for T and L shaped patterns
    for (final candy in matchedCandies) {
      final pos = '${candy.gridX},${candy.gridY}';
      if (reservedPositions.contains(pos)) {
        continue; // Skip if position already reserved
      }

      final sameTypeCandy = matchedCandies.where(
        (c) => c.assetName == candy.assetName,
      );

      // Check for T-shape: horizontal line intersecting vertical line
      final horizontalLine = sameTypeCandy
          .where(
            (c) => c.gridY == candy.gridY && (c.gridX - candy.gridX).abs() <= 2,
          )
          .length;
      final verticalLine = sameTypeCandy
          .where(
            (c) => c.gridX == candy.gridX && (c.gridY - candy.gridY).abs() <= 2,
          )
          .length;

      if (horizontalLine >= 3 && verticalLine >= 3) {
        reservedPositions.add(pos);
        _createWrappedCandy(candy);
        break;
      }
    }
  }

  void _createWrappedCandy(Candy originalCandy) {
    Future.delayed(const Duration(milliseconds: 100), () async {
      // First, remove the original candy completely (check if it still exists)
      if (originalCandy.parent != null) {
        remove(originalCandy);
      }
      grid[originalCandy.gridX][originalCandy.gridY] = null;

      try {
        String assetToUse;
        Sprite sprite;

        // For backend assets (network URLs), use the original asset + visual effects
        // For default assets, use special wrapped images
        if (originalCandy.assetName.startsWith('http') ||
            originalCandy.assetName.startsWith('/')) {
          // Backend asset - use original image, visual effects will make it special
          assetToUse = originalCandy.assetName;
          sprite = await loadNetworkSprite(assetToUse);
        } else {
          // Default asset - use special wrapped image
          assetToUse = getWrappedAssetName(originalCandy.assetName);
          sprite = await loadSprite(assetToUse);
        }

        final wrappedCandy = Candy(
          assetToUse,
          getScreenPosition(originalCandy.gridX, originalCandy.gridY),
          Vector2(spriteSize, spriteSize),
          sprite,
          _nextCandyInstanceId(),
          originalCandy.gridX,
          originalCandy.gridY,
          this,
          type: CandyType.wrapped,
        );

        grid[originalCandy.gridX][originalCandy.gridY] = wrappedCandy;
        add(wrappedCandy);
        unawaited(_handleCandyAdded(wrappedCandy));
      } catch (e) {
        print('Error creating wrapped candy: $e');
        // Create a regular candy as fallback
        await createCandyAtGrid(originalCandy.gridX, originalCandy.gridY);
      }
    });
  }

  Set<Candy> findMatches() {
    Set<Candy> matches = <Candy>{};

    // Check horizontal matches
    for (int y = 0; y < gridSize; y++) {
      int count = 1;
      String? currentAsset = grid[0][y]?.assetName;

      for (int x = 1; x < gridSize; x++) {
        if (grid[x][y]?.assetName == currentAsset && currentAsset != null) {
          count++;
        } else {
          if (count >= 3) {
            // Add previous candies to matches
            for (int i = x - count; i < x; i++) {
              matches.add(grid[i][y]!);
            }
          }
          count = 1;
          currentAsset = grid[x][y]?.assetName;
        }
      }

      // Check end of row
      if (count >= 3) {
        for (int i = gridSize - count; i < gridSize; i++) {
          matches.add(grid[i][y]!);
        }
      }
    }

    // Check vertical matches
    for (int x = 0; x < gridSize; x++) {
      int count = 1;
      String? currentAsset = grid[x][0]?.assetName;

      for (int y = 1; y < gridSize; y++) {
        if (grid[x][y]?.assetName == currentAsset && currentAsset != null) {
          count++;
        } else {
          if (count >= 3) {
            // Add previous candies to matches
            for (int i = y - count; i < y; i++) {
              matches.add(grid[x][i]!);
            }
          }
          count = 1;
          currentAsset = grid[x][y]?.assetName;
        }
      }

      // Check end of column
      if (count >= 3) {
        for (int i = gridSize - count; i < gridSize; i++) {
          matches.add(grid[x][i]!);
        }
      }
    }

    return matches;
  }

  void removeMatchedCandies(Set<Candy> matchedCandies) {
    _reportCleared(matchedCandies);

    // Clear grid positions first to prevent conflicts
    for (Candy candy in matchedCandies) {
      grid[candy.gridX][candy.gridY] = null;
    }

    // Then animate destruction
    for (Candy candy in matchedCandies) {
      // Use enhanced destruction animation with particles
      candy.animateDestruction();
    }

    // After enhanced animation, wait a bit longer to ensure special candies are created first
    Future.delayed(const Duration(milliseconds: 500), () {
      applyGravity();
    });
  }

  void applyGravity() {
    // Simple gravity - drop candies down to fill empty spaces
    for (int x = 0; x < gridSize; x++) {
      // Collect non-null candies in this column
      List<Candy> candiesInColumn = [];
      for (int y = gridSize - 1; y >= 0; y--) {
        if (grid[x][y] != null) {
          candiesInColumn.add(grid[x][y]!);
          grid[x][y] = null;
        }
      }

      // Place them at the bottom
      for (int i = 0; i < candiesInColumn.length; i++) {
        int newY = gridSize - 1 - i;
        Candy candy = candiesInColumn[i];
        candy.gridY = newY;
        grid[x][newY] = candy;

        // Animate to new position
        candy.animateToPosition(getScreenPosition(x, newY));
      }

      // Fill empty spaces with new candies
      for (int y = 0; y < gridSize - candiesInColumn.length; y++) {
        createNewCandy(x, y);
      }
    }

    // Check for new matches after gravity
    Future.delayed(const Duration(milliseconds: 400), () {
      checkAndRemoveMatches();
    });
  }

  Future<void> createNewCandy(int x, int y) async {
    String assetPath = candyAssets[random.nextInt(candyAssets.length)];

    try {
      Sprite sprite;

      // Check if this is a network URL or local asset
      if (assetPath.startsWith('http') || assetPath.startsWith('/')) {
        // Load from network
        sprite = await loadNetworkSprite(assetPath);
      } else {
        // Load from local assets
        sprite = await loadSprite(assetPath);
      }

      final candy = Candy(
        assetPath,
        Vector2(
          offsetX + x * tileSize,
          -tileSize,
        ), // Start above the grid with proper offset
        Vector2(spriteSize, spriteSize),
        sprite,
        _nextCandyInstanceId(),
        x,
        y,
        this,
      );

      grid[x][y] = candy;
      add(candy);
      unawaited(_handleCandyAdded(candy));

      // Animate falling into position
      candy.animateToPosition(getScreenPosition(x, y));
    } catch (e) {
      print('Error creating new candy with asset $assetPath: $e');
      // Fallback to default asset
      try {
        final fallbackSprite = await loadSprite(defaultCandyAssets.first);

        final candy = Candy(
          defaultCandyAssets.first,
          Vector2(offsetX + x * tileSize, -tileSize),
          Vector2(spriteSize, spriteSize),
          fallbackSprite,
          _nextCandyInstanceId(),
          x,
          y,
          this,
        );

        grid[x][y] = candy;
        add(candy);
        unawaited(_handleCandyAdded(candy));

        candy.animateToPosition(getScreenPosition(x, y));
      } catch (fallbackError) {
        print('Error creating fallback candy: $fallbackError');
      }
    }
  }

  // Hint system - find the best possible move
  void showHint() {
    if (isSwapping) return;

    // Clear previous hint
    clearHint();

    // Find all possible moves and their scores
    List<PossibleMove> possibleMoves = findAllPossibleMoves();

    if (possibleMoves.isEmpty) {
      print('No possible moves found!');
      return;
    }

    // Sort by score (descending) and take the best one
    possibleMoves.sort((a, b) => b.score.compareTo(a.score));
    PossibleMove bestMove = possibleMoves.first;

    // Set hint candies - check if they still exist in grid
    if (grid[bestMove.candy1.gridX][bestMove.candy1.gridY] == bestMove.candy1 &&
        grid[bestMove.candy2.gridX][bestMove.candy2.gridY] == bestMove.candy2) {
      hintCandy1 = bestMove.candy1;
      hintCandy2 = bestMove.candy2;

      // Start hint animation
      _animateHint();
    } else {
      print('Hint candies no longer exist in grid');
    }
  }

  void clearHint() {
    if (hintCandy1 != null) {
      try {
        hintCandy1!.stopHintAnimation();
      } catch (e) {
        // Ignore errors if candy is already removed
        print('Error clearing hint candy 1: $e');
      }
      hintCandy1 = null;
    }
    if (hintCandy2 != null) {
      try {
        hintCandy2!.stopHintAnimation();
      } catch (e) {
        // Ignore errors if candy is already removed
        print('Error clearing hint candy 2: $e');
      }
      hintCandy2 = null;
    }
  }

  void _animateHint() {
    if (hintCandy1 != null && hintCandy2 != null) {
      hintCandy1!.startHintAnimation();
      hintCandy2!.startHintAnimation();
    }
  }

  List<PossibleMove> findAllPossibleMoves() {
    List<PossibleMove> moves = [];

    for (int x = 0; x < gridSize; x++) {
      for (int y = 0; y < gridSize; y++) {
        if (grid[x][y] == null) continue;

        Candy candy = grid[x][y]!;

        // Check adjacent positions
        List<Vector2> directions = [
          Vector2(0, -1), // Up
          Vector2(0, 1), // Down
          Vector2(-1, 0), // Left
          Vector2(1, 0), // Right
        ];

        for (Vector2 dir in directions) {
          int newX = x + dir.x.toInt();
          int newY = y + dir.y.toInt();

          if (newX >= 0 && newX < gridSize && newY >= 0 && newY < gridSize) {
            if (grid[newX][newY] != null) {
              Candy adjacentCandy = grid[newX][newY]!;

              // Simulate the swap and check for matches
              int score = simulateSwap(candy, adjacentCandy);
              if (score > 0) {
                moves.add(PossibleMove(candy, adjacentCandy, score));
              }
            }
          }
        }
      }
    }

    return moves;
  }

  int simulateSwap(Candy candy1, Candy candy2) {
    // Store original positions
    int tempX = candy1.gridX;
    int tempY = candy1.gridY;
    int temp2X = candy2.gridX;
    int temp2Y = candy2.gridY;

    // Update grid positions
    grid[candy1.gridX][candy1.gridY] = candy2;
    grid[candy2.gridX][candy2.gridY] = candy1;

    // Temporarily update candy positions
    candy1.gridX = temp2X;
    candy1.gridY = temp2Y;
    candy2.gridX = tempX;
    candy2.gridY = tempY;

    // Check for matches
    Set<Candy> matches = findMatches();
    int matchScore = matches.length * 10;

    // Restore original positions
    candy1.gridX = tempX;
    candy1.gridY = tempY;
    candy2.gridX = temp2X;
    candy2.gridY = temp2Y;

    grid[candy1.gridX][candy1.gridY] = candy1;
    grid[candy2.gridX][candy2.gridY] = candy2;

    return matchScore;
  }

  // Shuffle functionality
  void shuffleGrid() {
    if (isSwapping) return;

    isSwapping = true;
    clearHint();

    // Collect all candies and their assets
    List<String> assets = [];
    List<Candy> oldCandies = [];

    for (int x = 0; x < gridSize; x++) {
      for (int y = 0; y < gridSize; y++) {
        if (grid[x][y] != null) {
          Candy candy = grid[x][y]!;
          assets.add(candy.assetName);
          oldCandies.add(candy);
          grid[x][y] = null;
        }
      }
    }

    // Remove old candies properly
    for (Candy candy in oldCandies) {
      if (candy.parent != null) {
        remove(candy);
      }
    }

    // Shuffle the assets
    assets.shuffle(random);

    // Redistribute shuffled assets with delay to ensure cleanup
    Future.delayed(const Duration(milliseconds: 100), () {
      int assetIndex = 0;
      for (int x = 0; x < gridSize; x++) {
        for (int y = 0; y < gridSize; y++) {
          if (assetIndex < assets.length) {
            _createCandyAtPosition(x, y, assets[assetIndex]);
            assetIndex++;
          }
        }
      }
    });

    // Re-enable swapping after shuffle animation
    Future.delayed(const Duration(milliseconds: 800), () {
      isSwapping = false;
    });
  }

  Future<void> _createCandyAtPosition(int x, int y, String assetPath) async {
    try {
      Sprite sprite;

      // Check if this is a network URL or local asset
      if (assetPath.startsWith('http') || assetPath.startsWith('/')) {
        // Load from network
        sprite = await loadNetworkSprite(assetPath);
      } else {
        // Load from local assets
        sprite = await loadSprite(assetPath);
      }

      final candy = Candy(
        assetPath,
        Vector2(offsetX + x * tileSize, offsetY + y * tileSize),
        Vector2(spriteSize, spriteSize),
        sprite,
        _nextCandyInstanceId(),
        x,
        y,
        this,
      );

      grid[x][y] = candy;
      add(candy);
      unawaited(_handleCandyAdded(candy));

      // Add a small scale-in animation for shuffled candies
      candy.scale = Vector2.zero();
      candy.add(
        ScaleEffect.to(
          Vector2.all(1.0),
          EffectController(
            duration:
                0.3 + (x + y) * 0.02, // Reduced stagger for faster completion
            curve: Curves.bounceInOut,
          ),
          onComplete: () {
            // Ensure scale is exactly 1.0 after animation
            candy.scale = Vector2.all(1.0);
          },
        ),
      );
    } catch (e) {
      print('Error creating candy at position with asset $assetPath: $e');
      // Fallback to default asset
      try {
        final fallbackSprite = await loadSprite(defaultCandyAssets.first);

        final candy = Candy(
          defaultCandyAssets.first,
          Vector2(offsetX + x * tileSize, offsetY + y * tileSize),
          Vector2(spriteSize, spriteSize),
          fallbackSprite,
          _nextCandyInstanceId(),
          x,
          y,
          this,
        );

        grid[x][y] = candy;
        add(candy);
        unawaited(_handleCandyAdded(candy));

        candy.scale = Vector2.zero();
        candy.add(
          ScaleEffect.to(
            Vector2.all(1.0),
            EffectController(
              duration: 0.3 + (x + y) * 0.02,
              curve: Curves.bounceInOut,
            ),
            onComplete: () {
              candy.scale = Vector2.all(1.0);
            },
          ),
        );
      } catch (fallbackError) {
        print('Error creating fallback candy at position: $fallbackError');
      }
    }
  }

  // A/B Testing Manager
  final ABTestingManager _abTestingManager = ABTestingManager();

  // Active A/B test experiments (experimentId -> variantId)
  final Map<String, String> _activeExperiments = {};

  // Analytics methods

  /// Start analytics session
  Future<void> startAnalyticsSession() async {
    try {
      // Create anonymous session (no user authentication required)
      currentSession = await EventsService.createSession(
        deviceInfo: {
          'platform': 'flutter',
          'version': '1.0.0',
          'screen_size': '${size.x}x${size.y}',
        },
        gameVersion: '1.0.0',
      );

      if (currentSession != null) {
        print('Analytics session started: ${currentSession!.id}');
        await _visibilityManager.updateSession(currentSession!.id);

        // Initialize A/B Testing Manager
        _abTestingManager.initialize(
          sessionId: currentSession!.id,
          userId: null, // Can be set if user authentication is added
        );

        // Load active A/B test experiments
        await _loadABTests();
      }
    } catch (e) {
      print('Failed to start analytics session: $e');
    }
  }

  /// Load and assign A/B test variants
  Future<void> _loadABTests() async {
    // Example: Check for active asset experiments
    // In production, you would fetch active experiments from the backend
    // For now, this is a placeholder that can be extended

    // Example experiment IDs (these would come from backend in production)
    const List<String> activeExperimentIds = [];

    for (final experimentId in activeExperimentIds) {
      try {
        final variant = await _abTestingManager.getVariant(experimentId);
        if (variant != null) {
          final variantId = variant['id'] as String;
          _activeExperiments[experimentId] = variantId;

          // Record impression
          await _abTestingManager.recordImpression(experimentId);

          // Apply variant configuration if needed
          final config = await _abTestingManager.getVariantConfig(experimentId);
          if (config != null) {
            _applyVariantConfig(experimentId, config);
          }
        }
      } catch (e) {
        print('Failed to load A/B test $experimentId: $e');
      }
    }
  }

  /// Apply variant configuration to game
  void _applyVariantConfig(String experimentId, Map<String, dynamic> config) {
    // Example: Apply different asset sets, mechanics, etc.
    // This would be customized based on your experiment needs
    if (config.containsKey('asset_set')) {
      // Could switch asset sets based on variant
      print(
        'A/B Test $experimentId: Applying asset set ${config['asset_set']}',
      );
    }

    if (config.containsKey('game_mechanic')) {
      // Could modify game mechanics based on variant
      print(
        'A/B Test $experimentId: Applying mechanic ${config['game_mechanic']}',
      );
    }
  }

  /// Record A/B test interaction
  Future<void> recordABTestInteraction(
    String experimentId, {
    Map<String, dynamic>? data,
  }) async {
    if (_activeExperiments.containsKey(experimentId)) {
      await _abTestingManager.recordInteraction(experimentId, data: data);
    }
  }

  /// End analytics session
  Future<void> endAnalyticsSession() async {
    try {
      if (currentSession != null) {
        await _visibilityManager.flush();
        await _visibilityManager.updateSession(null);
        // Flush any pending events before ending session
        await EventsService.flushPendingEvents();

        // Clear A/B testing cache
        _abTestingManager.clearCache();
        _activeExperiments.clear();

        // End session
        await EventsService.endSession(currentSession!.id);
        print('Analytics session ended: ${currentSession!.id}');
        currentSession = null;
      }
    } catch (e) {
      print('Failed to end analytics session: $e');
    }
  }

  /// Record asset interaction
  Future<void> recordAssetInteraction(
    Candy candy,
    String interactionType, {
    Map<String, dynamic>? details,
  }) async {
    if (currentSession == null) return;

    try {
      // Only track analytics for uploaded assets (not default assets)
      // Default assets are just filenames like "apple.png", "banana.webp", etc.
      // Uploaded assets have full URLs like "http://localhost:5000/uploads/..." or "/uploads/..."
      if (!candy.assetName.startsWith('/') &&
          !candy.assetName.startsWith('http')) {
        print(
          'Skipping interaction tracking for default asset: ${candy.assetName}',
        );
        return;
      }

      // Get proper asset ID from uploaded assets list
      String? assetId = _getAssetIdFromName(candy.assetName);

      // Skip analytics if we can't find a valid asset ID
      if (assetId == null) {
        print(
          'Skipping interaction tracking - no valid asset ID for ${candy.assetName}',
        );
        return;
      }

      final interaction = await EventsService.recordInteraction(
        sessionId: currentSession!.id,
        assetId: assetId,
        interactionType: interactionType,
        boardX: candy.gridX,
        boardY: candy.gridY,
        details: {
          'candy_type': candy.type.toString(),
          'asset_name': candy.assetName,
          ...?details,
        },
      );

      if (interaction != null) {
        interactions.add(interaction);
        print(
          'Recorded $interactionType interaction for ${candy.assetName} at (${candy.gridX}, ${candy.gridY})',
        );

        // Record A/B test interactions for active experiments
        for (final experimentId in _activeExperiments.keys) {
          await recordABTestInteraction(
            experimentId,
            data: {
              'asset_id': assetId,
              'interaction_type': interactionType,
              'board_x': candy.gridX,
              'board_y': candy.gridY,
            },
          );
        }
      }
    } catch (e) {
      print('Failed to record asset interaction: $e');
    }
  }

  /// Get asset ID from uploaded assets list
  String? _getAssetIdFromName(String assetName) {
    // Find the asset in our uploaded assets list
    for (final asset in uploadedAssets) {
      // Handle both full URLs and relative paths
      if (asset.url == assetName ||
          asset.url.endsWith(assetName) ||
          asset.name == assetName) {
        return asset.id;
      }

      // Also check if the assetName contains the filename from the URL
      final urlParts = asset.url.split('/');
      final fileName = urlParts.last;
      if (assetName.contains(fileName)) {
        return asset.id;
      }
    }
    return null;
  }

  Future<void> _handleCandyAdded(Candy candy) async {
    final assetId = _getAssetIdFromName(candy.assetName);
    if (assetId != null) {
      await _visibilityManager.onInstanceVisible(
        assetId: assetId,
        instanceId: candy.instanceId,
        boardX: candy.gridX,
        boardY: candy.gridY,
      );
    }
  }

  Future<void> handleCandyRemoved(Candy candy) async {
    final adKey = _exposedAds.remove(candy.instanceId);
    if (adKey != null) AdForgeFlame.exposureEnd(adKey, candy.instanceId);
    await _visibilityManager.onInstanceHidden(candy.instanceId);
  }

  /// Batch process events for better performance
  Future<void> batchProcessEvents() async {
    if (currentSession == null || interactions.isEmpty) return;

    try {
      final events = interactions
          .map(
            (interaction) => {
              'type': 'interaction',
              'data': {
                'session_id': currentSession!.id,
                'asset_id': interaction.assetId,
                'interaction_type': interaction.interactionType,
                'board_x': interaction.boardX,
                'board_y': interaction.boardY,
                'occurred_at': interaction.occurredAt.toIso8601String(),
                'details': interaction.details,
              },
            },
          )
          .toList();

      await EventsService.processBatchEvents(events);
      interactions.clear(); // Clear processed interactions
      print('Batch processed ${events.length} events');
    } catch (e) {
      print('Failed to batch process events: $e');
    }
  }

  @override
  void onRemove() {
    // AdForge: the level is left unfinished (reset / leaving the game)
    _endLevel('quit');
    _endAllExposures();

    // End analytics session when game is removed
    unawaited(endAnalyticsSession());
    unawaited(_visibilityManager.dispose());
    super.onRemove();
  }
}

class PossibleMove {
  final Candy candy1;
  final Candy candy2;
  final int score;

  PossibleMove(this.candy1, this.candy2, this.score);
}
