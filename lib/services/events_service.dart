import 'dart:async';
import 'api_service.dart';

class GameSession {
  final String id;
  final DateTime startedAt;
  final DateTime? endedAt;
  final int? durationMs;
  final String? userId;
  final Map<String, dynamic> deviceInfo;
  final String? gameVersion;

  GameSession({
    required this.id,
    required this.startedAt,
    this.endedAt,
    this.durationMs,
    this.userId,
    this.deviceInfo = const {},
    this.gameVersion,
  });

  factory GameSession.fromJson(Map<String, dynamic> json) {
    return GameSession(
      id: json['id'],
      startedAt: DateTime.parse(json['started_at']),
      endedAt: json['ended_at'] != null
          ? DateTime.parse(json['ended_at'])
          : null,
      durationMs: json['session_duration_ms'],
      userId: json['user_id'],
      deviceInfo: json['device_info'] ?? {},
      gameVersion: json['game_version'],
    );
  }
}

class AssetInteraction {
  final int id;
  final String sessionId;
  final String assetId;
  final String interactionType;
  final DateTime occurredAt;
  final int boardX;
  final int boardY;
  final Map<String, dynamic> details;

  AssetInteraction({
    required this.id,
    required this.sessionId,
    required this.assetId,
    required this.interactionType,
    required this.occurredAt,
    required this.boardX,
    required this.boardY,
    this.details = const {},
  });

  factory AssetInteraction.fromJson(Map<String, dynamic> json) {
    try {
      return AssetInteraction(
        id: json['id'] is String ? int.parse(json['id']) : (json['id'] ?? 0),
        sessionId: json['session_id']?.toString() ?? '',
        assetId: json['asset_id']?.toString() ?? '',
        interactionType: json['interaction_type']?.toString() ?? '',
        occurredAt: json['occurred_at'] != null
            ? DateTime.parse(json['occurred_at'].toString())
            : DateTime.now(),
        boardX: json['board_x'] ?? 0,
        boardY: json['board_y'] ?? 0,
        details: json['details'] ?? {},
      );
    } catch (e) {
      print('Error parsing AssetInteraction: $e');
      print('JSON data: $json');
      rethrow;
    }
  }
}

class SessionSummary {
  final GameSession session;
  final Map<String, dynamic> impressionStats;
  final Map<String, dynamic> interactionStats;
  final List<Map<String, dynamic>> topAssets;

  SessionSummary({
    required this.session,
    required this.impressionStats,
    required this.interactionStats,
    required this.topAssets,
  });

  factory SessionSummary.fromJson(Map<String, dynamic> json) {
    return SessionSummary(
      session: GameSession.fromJson(json['session']),
      impressionStats: json['stats']['impressions'] ?? {},
      interactionStats: json['stats']['interactions'] ?? {},
      topAssets: List<Map<String, dynamic>>.from(
        json['stats']['top_assets'] ?? [],
      ),
    );
  }
}

class EventBatchResult {
  final int processed;
  final int failed;
  final List<Map<String, dynamic>> errors;
  final String processingMode;

  EventBatchResult({
    required this.processed,
    required this.failed,
    required this.errors,
    required this.processingMode,
  });

  factory EventBatchResult.fromJson(Map<String, dynamic> json) {
    return EventBatchResult(
      processed: json['processed'] ?? 0,
      failed: json['failed'] ?? 0,
      errors: List<Map<String, dynamic>>.from(json['errors'] ?? []),
      processingMode: json['processing_mode'] ?? 'unknown',
    );
  }
}

class EventsService {
  static Future<GameSession?> createSession({
    String? userId,
    Map<String, dynamic> deviceInfo = const {},
    String? gameVersion,
  }) async {
    try {
      final response = await ApiService.post('/events/session', {
        if (userId != null) 'user_id': userId,
        'device_info': deviceInfo,
        if (gameVersion != null) 'game_version': gameVersion,
      });

      if (response['success'] == true && response['data'] != null) {
        return GameSession(
          id: response['data']['session']['id'],
          startedAt: DateTime.parse(response['data']['session']['started_at']),
        );
      }

      return null;
    } catch (e) {
      print('Create session error: $e');
      return null;
    }
  }

  static Future<GameSession?> endSession(String sessionId) async {
    try {
      final response = await ApiService.post('/events/session/end', {
        'session_id': sessionId,
      });

      if (response['success'] == true && response['data'] != null) {
        return GameSession.fromJson(response['data']['session']);
      }

      return null;
    } catch (e) {
      print('End session error: $e');
      return null;
    }
  }

  static Future<AssetInteraction?> recordInteraction({
    required String sessionId,
    required String assetId,
    required String interactionType,
    required int boardX,
    required int boardY,
    DateTime? occurredAt,
    Map<String, dynamic> details = const {},
  }) async {
    try {
      final response = await ApiService.post('/events/interaction', {
        'session_id': sessionId,
        'asset_id': assetId,
        'interaction_type': interactionType,
        'board_x': boardX,
        'board_y': boardY,
        'occurred_at': (occurredAt ?? DateTime.now()).toIso8601String(),
        'details': details,
      });

      if (response['success'] == true && response['data'] != null) {
        return AssetInteraction.fromJson(response['data']['interaction']);
      }

      return null;
    } catch (e) {
      print('Record interaction error: $e');
      return null;
    }
  }

  static Future<SessionSummary?> getSessionSummary(String sessionId) async {
    try {
      final response = await ApiService.get(
        '/events/session/$sessionId/summary',
      );

      if (response['success'] == true && response['data'] != null) {
        return SessionSummary.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get session summary error: $e');
      return null;
    }
  }

  static Future<EventBatchResult?> processBatchEvents(
    List<Map<String, dynamic>> events,
  ) async {
    try {
      final response = await ApiService.post('/events/batch', {
        'events': events,
      });

      if (response['data'] != null) {
        return EventBatchResult.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Process batch events error: $e');
      return null;
    }
  }

  static Future<int?> startImpression({
    required String sessionId,
    required String assetId,
    int boardX = 0,
    int boardY = 0,
    DateTime? startedAt,
  }) async {
    try {
      final response = await ApiService.post('/events/impression/start', {
        'session_id': sessionId,
        'asset_id': assetId,
        'board_x': boardX,
        'board_y': boardY,
        'started_at': (startedAt ?? DateTime.now()).toIso8601String(),
      });

      if (response['success'] == true) {
        final impression = response['data']?['impression'];
        if (impression is Map<String, dynamic>) {
          final id = impression['id'];
          if (id is int) {
            return id;
          }
          if (id is String) {
            return int.tryParse(id);
          }
        }
      }

      return null;
    } catch (e) {
      print('Failed to start impression: $e');
      return null;
    }
  }

  static Future<void> endImpression({
    required int impressionId,
    DateTime? endedAt,
  }) async {
    try {
      await ApiService.post('/events/impression/end', {
        'impression_id': impressionId,
        'ended_at': (endedAt ?? DateTime.now()).toIso8601String(),
      });
    } catch (e) {
      print('Failed to end impression: $e');
    }
  }

  static Future<void> sendVisibilityHeartbeat({
    required String sessionId,
    required List<String> assetIds,
    required int intervalMs,
  }) async {
    if (assetIds.isEmpty) return;

    try {
      await ApiService.post('/events/visibility/heartbeat', {
        'session_id': sessionId,
        'visible_assets': assetIds,
        'interval_ms': intervalMs,
      });
    } catch (e) {
      // Silently handle transient network errors - they're expected during startup
      // Only log non-network errors
      final errorStr = e.toString();
      if (!errorStr.contains('Failed to fetch') &&
          !errorStr.contains('Connection') &&
          !errorStr.contains('Network') &&
          !errorStr.contains('ClientException')) {
        // Only log unexpected errors that aren't network-related
        print('Failed to send visibility heartbeat: $e');
      }
      // Re-throw so calling code can decide what to do
      rethrow;
    }
  }

  static Future<void> flushPendingEvents() async {
    // No pending events once impression tracking is removed.
  }
}
