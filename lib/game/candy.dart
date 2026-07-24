import 'dart:async';
import 'dart:math';

import 'package:flame/components.dart';
import 'package:flame/events.dart';
import 'package:flame/effects.dart';
import 'package:flame/particles.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'candy_game.dart';

enum CandyType { normal, striped, colorBomb, wrapped }

class Candy extends SpriteComponent with TapCallbacks {
  final String assetName;
  final String instanceId;
  int gridX;
  int gridY;
  final CandyGame game;
  CandyType type;

  late RectangleComponent _selectionBorder;
  late Effect? _hintEffect;
  bool _removalNotified = false;

  Candy(
    this.assetName,
    Vector2 position,
    Vector2 size,
    Sprite sprite,
    this.instanceId,
    this.gridX,
    this.gridY,
    this.game, {
    this.type = CandyType.normal,
  }) : super(sprite: sprite, position: position, size: size);

  @override
  Future<void> onLoad() async {
    await super.onLoad();

    // Create selection border (initially invisible)
    _selectionBorder = RectangleComponent(
      size: size,
      paint: Paint()
        ..color =
            const Color(0xFFFFD700) // Rich gold
        ..style = PaintingStyle.stroke
        ..strokeWidth = 4,
    );
    _selectionBorder.opacity = 0;
    add(_selectionBorder);

    // Initialize hint effect as null
    _hintEffect = null;

    // Add special effects based on candy type
    _addSpecialEffects();

    // Add entrance animation
    scale = Vector2.zero();
    add(
      ScaleEffect.to(
        Vector2.all(1.0),
        EffectController(duration: 0.3, curve: Curves.bounceOut),
      ),
    );
  }

  void _addSpecialEffects() {
    switch (type) {
      case CandyType.striped:
        _addStripedEffect();
        break;
      case CandyType.colorBomb:
        _addColorBombEffect();
        break;
      case CandyType.wrapped:
        _addWrappedEffect();
        break;
      case CandyType.normal:
        break;
    }
  }

  void _addStripedEffect() {
    // For backend assets (network URLs), add visual effects since we don't have special images
    if (assetName.startsWith('http') || assetName.startsWith('/')) {
      _addStripedVisualEffect();
    }
    // For default assets, the striped image speaks for itself
  }

  void _addColorBombEffect() {
    // For backend assets (network URLs), add visual effects since we don't have special images
    if (assetName.startsWith('http') || assetName.startsWith('/')) {
      _addColorBombVisualEffect();
    }
    // For default assets, the color bomb image speaks for itself
  }

  void _addWrappedEffect() {
    // For backend assets (network URLs), add visual effects since we don't have special images
    if (assetName.startsWith('http') || assetName.startsWith('/')) {
      _addWrappedVisualEffect();
    }
    // For default assets, the wrapped image speaks for itself
  }

  void _addStripedVisualEffect() {
    // Add glowing aura behind the candy
    final glowAura = CircleComponent(
      radius: size.x * 0.6,
      position: size / 2,
      anchor: Anchor.center,
      paint: Paint()
        ..color = const Color(0xFF00E676)
            .withOpacity(0.4) // Bright green glow
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 15),
    );
    add(glowAura);

    // Add pulsing animation to aura
    glowAura.add(
      ScaleEffect.by(
        Vector2.all(1.3),
        EffectController(duration: 0.8, infinite: true, alternate: true),
      ),
    );

    // Add continuous sparkle particles
    _addContinuousSparkles(const Color(0xFF00E676));

    // Add subtle candy scale pulse
    add(
      ScaleEffect.by(
        Vector2.all(1.08),
        EffectController(
          duration: 1.2,
          infinite: true,
          alternate: true,
          curve: Curves.easeInOut,
        ),
      ),
    );
  }

  void _addColorBombVisualEffect() {
    // Add large pulsing rainbow aura
    final rainbowAura = CircleComponent(
      radius: size.x * 0.7,
      position: size / 2,
      anchor: Anchor.center,
      paint: Paint()
        ..color = const Color(0xFFFFD700)
            .withOpacity(0.5) // Gold glow
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 20),
    );
    add(rainbowAura);

    // Strong pulsing animation
    rainbowAura.add(
      ScaleEffect.by(
        Vector2.all(1.5),
        EffectController(duration: 0.6, infinite: true, alternate: true),
      ),
    );

    // Add rainbow sparkle particles
    _addContinuousSparkles(const Color(0xFFFFD700), count: 3, radius: 35);
    _addContinuousSparkles(const Color(0xFFFF4081), count: 2, radius: 30);
    _addContinuousSparkles(const Color(0xFF8B5CF6), count: 2, radius: 25);

    // Add rotation effect for the candy itself
    add(
      RotateEffect.by(2 * pi, EffectController(duration: 4.0, infinite: true)),
    );

    // Scale pulse
    add(
      ScaleEffect.by(
        Vector2.all(1.12),
        EffectController(
          duration: 1.0,
          infinite: true,
          alternate: true,
          curve: Curves.easeInOut,
        ),
      ),
    );
  }

  void _addWrappedVisualEffect() {
    // Add outer purple glowing aura
    final outerAura = CircleComponent(
      radius: size.x * 0.65,
      position: size / 2,
      anchor: Anchor.center,
      paint: Paint()
        ..color = const Color(0xFF8B5CF6)
            .withOpacity(0.4) // Purple glow
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 18),
    );
    add(outerAura);

    // Add inner gold glowing aura
    final innerAura = CircleComponent(
      radius: size.x * 0.45,
      position: size / 2,
      anchor: Anchor.center,
      paint: Paint()
        ..color = const Color(0xFFFFD700)
            .withOpacity(0.5) // Gold inner
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12),
    );
    add(innerAura);

    // Add pulsing animation to outer aura
    outerAura.add(
      ScaleEffect.by(
        Vector2.all(1.4),
        EffectController(duration: 1.0, infinite: true, alternate: true),
      ),
    );

    // Add pulsing animation to inner aura with offset
    innerAura.add(
      ScaleEffect.by(
        Vector2.all(1.3),
        EffectController(
          duration: 1.0,
          infinite: true,
          alternate: true,
          startDelay: 0.5, // Offset for wave effect
        ),
      ),
    );

    // Add sparkle particles (mix of purple and gold)
    _addContinuousSparkles(const Color(0xFF8B5CF6), count: 2, radius: 30);
    _addContinuousSparkles(const Color(0xFFFFD700), count: 2, radius: 25);

    // Add pulse effect to the candy itself
    add(
      ScaleEffect.by(
        Vector2.all(1.1),
        EffectController(
          duration: 1.2,
          infinite: true,
          alternate: true,
          curve: Curves.easeInOut,
        ),
      ),
    );
  }

  void _addContinuousSparkles(
    Color color, {
    int count = 2,
    double radius = 28,
  }) {
    // Add sparkle particles that continuously emit
    for (int i = 0; i < count; i++) {
      Future.delayed(Duration(milliseconds: i * 300), () {
        if (parent == null) return; // Check if candy still exists

        // Create orbiting sparkle effect
        final angle = (i / count) * 2 * pi;
        final sparkleX = cos(angle) * radius;
        final sparkleY = sin(angle) * radius;

        final sparkle = CircleComponent(
          radius: 3,
          position: size / 2 + Vector2(sparkleX, sparkleY),
          anchor: Anchor.center,
          paint: Paint()..color = color.withOpacity(0.8),
        );

        add(sparkle);

        // Fade out sparkle
        sparkle.add(
          OpacityEffect.fadeOut(
            EffectController(duration: 0.6),
            onComplete: () => sparkle.removeFromParent(),
          ),
        );

        // Move sparkle outward
        sparkle.add(
          MoveEffect.by(
            Vector2(sparkleX * 0.3, sparkleY * 0.3),
            EffectController(duration: 0.6),
          ),
        );

        // Recursively add more sparkles
        if (parent != null) {
          Future.delayed(const Duration(milliseconds: 800), () {
            _addContinuousSparkles(color, count: 1, radius: radius);
          });
        }
      });
    }
  }

  @override
  bool onTapDown(TapDownEvent event) {
    // Color bombs need to be swapped, not tapped directly
    if (type == CandyType.colorBomb) {
      game.selectCandy(this); // Select for swapping
    } else if (type != CandyType.normal) {
      game.activateSpecialCandy(this); // Other specials activate directly
    } else {
      game.selectCandy(this);
    }
    return true;
  }

  void setSelected(bool selected) {
    _selectionBorder.opacity = selected ? 1.0 : 0.0;
  }

  void animateToPosition(Vector2 targetPosition) {
    // Enhanced smooth animation with easing
    add(
      MoveToEffect(
        targetPosition,
        EffectController(duration: 0.4, curve: Curves.easeInOut),
      ),
    );
  }

  void animateDestruction() {
    // Choose animation based on candy type
    switch (type) {
      case CandyType.colorBomb:
        _animateColorBombExplosion();
        break;
      case CandyType.wrapped:
        _animateWrappedExpansion();
        break;
      case CandyType.striped:
        _animateStripedDisintegration();
        break;
      case CandyType.normal:
        _animateNormalDestruction();
        break;
    }
  }

  void _animateNormalDestruction() {
    // Original simple destruction animation
    _createParticleExplosion();

    // Scale down and fade out simultaneously
    add(
      ScaleEffect.to(
        Vector2.zero(),
        EffectController(duration: 0.3, curve: Curves.easeIn),
      ),
    );

    add(
      OpacityEffect.fadeOut(
        EffectController(duration: 0.3),
        onComplete: () {
          _removeFromGame();
        },
      ),
    );
  }

  void _animateColorBombExplosion() {
    // Create massive rainbow explosion
    _createColorBombExplosion();

    // Dramatic scale-up then disappear
    add(
      ScaleEffect.to(
        Vector2.all(2.0), // Scale up first
        EffectController(duration: 0.2, curve: Curves.easeOut),
        onComplete: () {
          add(
            ScaleEffect.to(
              Vector2.zero(),
              EffectController(duration: 0.3, curve: Curves.easeIn),
            ),
          );
        },
      ),
    );

    add(
      OpacityEffect.fadeOut(
        EffectController(duration: 0.5),
        onComplete: () {
          _removeFromGame();
        },
      ),
    );
  }

  void _animateWrappedExpansion() {
    // Create expanding shockwave effect
    _createWrappedShockwave();

    // Pulsing scale effect before disappearing
    add(
      ScaleEffect.to(
        Vector2.all(1.3),
        EffectController(duration: 0.15, curve: Curves.easeOut),
        onComplete: () {
          add(
            ScaleEffect.to(
              Vector2.all(0.8),
              EffectController(duration: 0.15, curve: Curves.easeIn),
              onComplete: () {
                add(
                  ScaleEffect.to(
                    Vector2.zero(),
                    EffectController(duration: 0.2, curve: Curves.easeIn),
                  ),
                );
              },
            ),
          );
        },
      ),
    );

    add(
      OpacityEffect.fadeOut(
        EffectController(duration: 0.5),
        onComplete: () {
          _removeFromGame();
        },
      ),
    );
  }

  void _animateStripedDisintegration() {
    // Create directional particle stream
    _createStripedParticleStream();

    // Stretch and fade effect
    add(
      ScaleEffect.to(
        Vector2(0.2, 2.0), // Stretch vertically, compress horizontally
        EffectController(duration: 0.2, curve: Curves.easeOut),
        onComplete: () {
          add(
            ScaleEffect.to(
              Vector2.zero(),
              EffectController(duration: 0.2, curve: Curves.easeIn),
            ),
          );
        },
      ),
    );

    add(
      OpacityEffect.fadeOut(
        EffectController(duration: 0.4),
        onComplete: () {
          _removeFromGame();
        },
      ),
    );
  }

  void _removeFromGame() {
    _notifyRemoval();
    // Only remove if still in the game and grid
    if (parent != null) {
      game.remove(this);
    }
    // Only clear grid position if this candy is still there
    if (game.grid[gridX][gridY] == this) {
      game.grid[gridX][gridY] = null;
    }
  }

  @override
  void onRemove() {
    _notifyRemoval();
    super.onRemove();
  }

  void _notifyRemoval() {
    if (_removalNotified) return;
    _removalNotified = true;
    unawaited(game.handleCandyRemoved(this));
  }

  void _createParticleExplosion() {
    final particleSystem = ParticleSystemComponent(
      particle: Particle.generate(
        count: 15,
        lifespan: 0.8,
        generator: (i) {
          final random = Random();
          final velocity = Vector2(
            random.nextDouble() * 200 - 100,
            random.nextDouble() * 200 - 100,
          );

          return MovingParticle(
            to: velocity,
            child: CircleParticle(
              radius: random.nextDouble() * 3 + 1,
              paint: Paint()..color = _getParticleColor(),
            ),
          );
        },
      ),
    );

    particleSystem.position = position + size / 2;
    game.add(particleSystem);
  }

  void _createColorBombExplosion() {
    final particleSystem = ParticleSystemComponent(
      particle: Particle.generate(
        count: 50, // More particles for dramatic effect
        lifespan: 1.2,
        generator: (i) {
          final random = Random();
          final angle = (i / 50) * 2 * pi; // Spread evenly in circle
          final velocity = Vector2(
            cos(angle) * (random.nextDouble() * 300 + 100),
            sin(angle) * (random.nextDouble() * 300 + 100),
          );

          // Premium rainbow colors for color bomb
          final colors = [
            const Color(0xFFFF1744), // Vibrant red
            const Color(0xFFFF9100), // Rich orange
            const Color(0xFFFFD700), // Gold
            const Color(0xFF00E676), // Bright green
            const Color(0xFF2979FF), // Electric blue
            const Color(0xFF8B5CF6), // Vibrant purple
            const Color(0xFFFF4081), // Hot pink
            const Color(0xFF00BCD4), // Cyan
          ];

          return MovingParticle(
            to: velocity,
            child: CircleParticle(
              radius: random.nextDouble() * 5 + 2,
              paint: Paint()..color = colors[i % colors.length],
            ),
          );
        },
      ),
    );

    particleSystem.position = position + size / 2;
    game.add(particleSystem);
  }

  void _createWrappedShockwave() {
    // Create expanding ring effect
    final shockwaveSystem = ParticleSystemComponent(
      particle: Particle.generate(
        count: 30,
        lifespan: 0.8,
        generator: (i) {
          final random = Random();
          final angle = (i / 30) * 2 * pi;
          final distance = 80.0 + random.nextDouble() * 40;

          final targetPos = Vector2(
            cos(angle) * distance,
            sin(angle) * distance,
          );

          return MovingParticle(
            to: targetPos,
            child: CircleParticle(
              radius: random.nextDouble() * 4 + 2,
              paint: Paint()..color = _getParticleColor().withOpacity(0.8),
            ),
          );
        },
      ),
    );

    shockwaveSystem.position = position + size / 2;
    game.add(shockwaveSystem);
  }

  void _createStripedParticleStream() {
    final particleSystem = ParticleSystemComponent(
      particle: Particle.generate(
        count: 25,
        lifespan: 1.0,
        generator: (i) {
          final random = Random();

          // Create directional streams (horizontal and vertical)
          Vector2 velocity;
          if (i < 12) {
            // Horizontal stream
            velocity = Vector2(
              (random.nextBool() ? 1 : -1) * (random.nextDouble() * 200 + 150),
              random.nextDouble() * 50 - 25,
            );
          } else {
            // Vertical stream
            velocity = Vector2(
              random.nextDouble() * 50 - 25,
              (random.nextBool() ? 1 : -1) * (random.nextDouble() * 200 + 150),
            );
          }

          return MovingParticle(
            to: velocity,
            child: CircleParticle(
              radius: random.nextDouble() * 4 + 1,
              paint: Paint()..color = _getParticleColor(),
            ),
          );
        },
      ),
    );

    particleSystem.position = position + size / 2;
    game.add(particleSystem);
  }

  Color _getParticleColor() {
    // Handle network URLs by checking the asset name or URL
    String assetToCheck = assetName.toLowerCase();

    // Extract filename from URL if it's a network asset
    if (assetToCheck.startsWith('http')) {
      assetToCheck = assetToCheck.split('/').last.toLowerCase();
    }

    // Check for color keywords in the asset name/filename with premium vibrant colors
    if (assetToCheck.contains('apple') || assetToCheck.contains('red')) {
      return const Color(0xFFFF1744); // Vibrant red
    } else if (assetToCheck.contains('banana') ||
        assetToCheck.contains('yellow')) {
      return const Color(0xFFFFD700); // Rich gold
    } else if (assetToCheck.contains('grape') ||
        assetToCheck.contains('purple')) {
      return const Color(0xFF8B5CF6); // Vibrant purple
    } else if (assetToCheck.contains('orange')) {
      return const Color(0xFFFF9100); // Rich orange
    } else if (assetToCheck.contains('colorbomb') ||
        assetToCheck.contains('bomb')) {
      return const Color(0xFFFFD700); // Gold for color bomb
    } else {
      // Fallback logic based on original asset names with premium colors
      switch (assetToCheck) {
        case 'apple.png':
        case 'verticalstripapple.png':
        case 'applewrap.png':
          return const Color(0xFFFF1744); // Vibrant red
        case 'banana.webp':
        case 'verticalstripbananna.png':
        case 'wrappedd_banana.png':
          return const Color(0xFFFFD700); // Rich gold
        case 'grape.png':
        case 'verticalstripgrapes.png':
        case 'wrapedgrape.png':
          return const Color(0xFF8B5CF6); // Vibrant purple
        case 'orange.png':
        case 'verticalstriporange.png':
        case 'wrapedorange.png':
          return const Color(0xFFFF9100); // Rich orange
        case 'colorbomb.png':
          return const Color(0xFFFFD700); // Gold
        default:
          return const Color(0xFFFFD700); // Default gold
      }
    }
  }

  // Hint animation methods
  void startHintAnimation() {
    // Stop any existing hint animation
    stopHintAnimation();

    // Create single bounce effect - scale up then down
    _hintEffect = ScaleEffect.to(
      Vector2.all(1.3), // Scale up to 130%
      EffectController(duration: 0.3, curve: Curves.elasticOut),
      onComplete: () {
        // Scale back down after bounce up
        add(
          ScaleEffect.to(
            Vector2.all(1.0), // Back to normal size
            EffectController(duration: 0.3, curve: Curves.elasticOut),
          ),
        );
      },
    );

    add(_hintEffect!);
  }

  void stopHintAnimation() {
    if (_hintEffect != null && _hintEffect!.parent != null) {
      remove(_hintEffect!);
    }
    _hintEffect = null;

    // Reset scale
    scale = Vector2.all(1.0);
  }
}
