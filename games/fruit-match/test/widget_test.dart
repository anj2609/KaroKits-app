// This is a basic Flutter widget test for the Candy Game.
//
// To perform an interaction with a widget in your test, use the WidgetTester
// utility in the flutter_test package. For example, you can send tap and scroll
// gestures. You can also use WidgetTester to find child widgets in the widget
// tree, read text, and verify that the values of widget properties are correct.

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flame/game.dart';
import 'package:gamefrontend/game/candy_game.dart';

void main() {
  testWidgets('Candy Game loads correctly', (WidgetTester tester) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(
      MaterialApp(
        debugShowCheckedModeBanner: false,
        home: Scaffold(body: GameWidget(game: CandyGame())),
      ),
    );

    // Wait for the game to load
    await tester.pump();

    // Verify that the GameWidget is present
    expect(find.byType(GameWidget<CandyGame>), findsOneWidget);

    // Verify that the Scaffold is present
    expect(find.byType(Scaffold), findsOneWidget);
  });

  test('CandyGame initialization', () {
    final game = CandyGame();

    // Verify game constants
    expect(CandyGame.gridSize, equals(8));
    expect(CandyGame.tileSize, equals(60.0));

    // Verify candy assets are defined
    expect(game.candyAssets.length, equals(4));
    expect(game.candyAssets, contains('apple.png'));
    expect(game.candyAssets, contains('banana.webp'));
    expect(game.candyAssets, contains('grape.png'));
    expect(game.candyAssets, contains('orange.png'));
  });
}
