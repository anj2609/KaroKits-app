import '../services/api_service.dart';
import 'dart:convert';

class ABTestingService {
  static const String baseEndpoint = '/abtesting';

  // Get variant assignment for a user/session
  static Future<Map<String, dynamic>?> assignVariant({
    required String experimentId,
    String? userId,
    String? sessionId,
  }) async {
    try {
      final response = await ApiService.post(
        '$baseEndpoint/experiments/$experimentId/assign',
        {
          if (userId != null) 'user_id': userId,
          if (sessionId != null) 'session_id': sessionId,
        },
      );

      if (response['success'] == true && response['data'] != null) {
        return response['data'];
      }
      return null;
    } catch (e) {
      print('AB Testing - Failed to assign variant: $e');
      return null;
    }
  }

  // Record A/B test result
  static Future<bool> recordResult({
    required String experimentId,
    required String variantId,
    required String metricName,
    double? metricValue,
    String? eventType,
    Map<String, dynamic>? eventData,
    String? userId,
    String? sessionId,
  }) async {
    try {
      final response = await ApiService.post(
        '$baseEndpoint/results',
        {
          'experiment_id': experimentId,
          'variant_id': variantId,
          'metric_name': metricName,
          if (metricValue != null) 'metric_value': metricValue,
          if (eventType != null) 'event_type': eventType,
          if (eventData != null) 'event_data': eventData,
          if (userId != null) 'user_id': userId,
          if (sessionId != null) 'session_id': sessionId,
        },
      );

      return response['success'] == true;
    } catch (e) {
      print('AB Testing - Failed to record result: $e');
      return false;
    }
  }

  // Record impression for A/B test
  static Future<bool> recordImpression({
    required String experimentId,
    required String variantId,
    required String sessionId,
    String? userId,
  }) async {
    return await recordResult(
      experimentId: experimentId,
      variantId: variantId,
      metricName: 'impression',
      metricValue: 1.0,
      eventType: 'impression',
      sessionId: sessionId,
      userId: userId,
    );
  }

  // Record interaction for A/B test
  static Future<bool> recordInteraction({
    required String experimentId,
    required String variantId,
    required String sessionId,
    String? userId,
    Map<String, dynamic>? interactionData,
  }) async {
    return await recordResult(
      experimentId: experimentId,
      variantId: variantId,
      metricName: 'interaction',
      metricValue: 1.0,
      eventType: 'interaction',
      eventData: interactionData,
      sessionId: sessionId,
      userId: userId,
    );
  }
}

// A/B Testing Manager - manages experiments and variant assignments
class ABTestingManager {
  static final ABTestingManager _instance = ABTestingManager._internal();
  factory ABTestingManager() => _instance;
  ABTestingManager._internal();

  // Cache for variant assignments (experimentId -> variantId)
  final Map<String, String> _variantCache = {};
  final Map<String, Map<String, dynamic>> _variantConfigCache = {};
  String? _currentSessionId;
  String? _currentUserId;

  // Initialize with session/user ID
  void initialize({String? sessionId, String? userId}) {
    _currentSessionId = sessionId;
    _currentUserId = userId;
  }

  // Get variant for an experiment (with caching)
  Future<Map<String, dynamic>?> getVariant(String experimentId) async {
    // Check cache first
    if (_variantCache.containsKey(experimentId) &&
        _variantConfigCache.containsKey(experimentId)) {
      return _variantConfigCache[experimentId];
    }

    // Fetch from API
    final assignment = await ABTestingService.assignVariant(
      experimentId: experimentId,
      userId: _currentUserId,
      sessionId: _currentSessionId,
    );

    if (assignment != null && assignment['variant'] != null) {
      final variant = assignment['variant'] as Map<String, dynamic>;
      final variantId = variant['id'] as String;
      
      // Cache the assignment
      _variantCache[experimentId] = variantId;
      _variantConfigCache[experimentId] = variant;
      
      return variant;
    }

    return null;
  }

  // Get variant configuration for an experiment
  Future<Map<String, dynamic>?> getVariantConfig(String experimentId) async {
    final variant = await getVariant(experimentId);
    if (variant != null && variant['variant_config'] != null) {
      // Parse JSON string if it's a string
      final config = variant['variant_config'];
      if (config is String) {
        return json.decode(config) as Map<String, dynamic>;
      }
      return config as Map<String, dynamic>?;
    }
    return null;
  }

  // Record impression
  Future<void> recordImpression(String experimentId) async {
    final variantId = _variantCache[experimentId];
    if (variantId != null) {
      await ABTestingService.recordImpression(
        experimentId: experimentId,
        variantId: variantId,
        sessionId: _currentSessionId ?? '',
        userId: _currentUserId,
      );
    }
  }

  // Record interaction
  Future<void> recordInteraction(
    String experimentId, {
    Map<String, dynamic>? data,
  }) async {
    final variantId = _variantCache[experimentId];
    if (variantId != null) {
      await ABTestingService.recordInteraction(
        experimentId: experimentId,
        variantId: variantId,
        sessionId: _currentSessionId ?? '',
        userId: _currentUserId,
        interactionData: data,
      );
    }
  }

  // Clear cache (useful for new sessions)
  void clearCache() {
    _variantCache.clear();
    _variantConfigCache.clear();
  }
}

