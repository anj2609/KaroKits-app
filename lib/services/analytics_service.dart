import 'api_service.dart';

class DashboardOverview {
  final Map<String, dynamic> overview;
  final List<Map<String, dynamic>> topAssets;
  final List<Map<String, dynamic>> activityTimeline;

  DashboardOverview({
    required this.overview,
    required this.topAssets,
    required this.activityTimeline,
  });

  factory DashboardOverview.fromJson(Map<String, dynamic> json) {
    return DashboardOverview(
      overview: json['overview'] ?? {},
      topAssets: List<Map<String, dynamic>>.from(json['top_assets'] ?? []),
      activityTimeline: List<Map<String, dynamic>>.from(
        json['activity_timeline'] ?? [],
      ),
    );
  }
}

class AssetSummary {
  final List<Map<String, dynamic>> assets;
  final Map<String, dynamic> pagination;
  final Map<String, dynamic> filters;

  AssetSummary({
    required this.assets,
    required this.pagination,
    required this.filters,
  });

  factory AssetSummary.fromJson(Map<String, dynamic> json) {
    return AssetSummary(
      assets: List<Map<String, dynamic>>.from(json['assets'] ?? []),
      pagination: json['pagination'] ?? {},
      filters: json['filters'] ?? {},
    );
  }
}

class AssetTimeSeries {
  final Map<String, dynamic> asset;
  final List<Map<String, dynamic>> timeseries;
  final String granularity;
  final Map<String, dynamic> period;

  AssetTimeSeries({
    required this.asset,
    required this.timeseries,
    required this.granularity,
    required this.period,
  });

  factory AssetTimeSeries.fromJson(Map<String, dynamic> json) {
    return AssetTimeSeries(
      asset: json['asset'] ?? {},
      timeseries: List<Map<String, dynamic>>.from(json['timeseries'] ?? []),
      granularity: json['granularity'] ?? 'day',
      period: json['period'] ?? {},
    );
  }
}

class TopAssets {
  final List<Map<String, dynamic>> assets;
  final Map<String, dynamic> filters;

  TopAssets({required this.assets, required this.filters});

  factory TopAssets.fromJson(Map<String, dynamic> json) {
    return TopAssets(
      assets: List<Map<String, dynamic>>.from(json['assets'] ?? []),
      filters: json['filters'] ?? {},
    );
  }
}

class InteractionBreakdown {
  final List<Map<String, dynamic>> breakdown;
  final List<Map<String, dynamic>> hourlyBreakdown;
  final Map<String, dynamic> filters;

  InteractionBreakdown({
    required this.breakdown,
    required this.hourlyBreakdown,
    required this.filters,
  });

  factory InteractionBreakdown.fromJson(Map<String, dynamic> json) {
    return InteractionBreakdown(
      breakdown: List<Map<String, dynamic>>.from(json['breakdown'] ?? []),
      hourlyBreakdown: List<Map<String, dynamic>>.from(
        json['hourly_breakdown'] ?? [],
      ),
      filters: json['filters'] ?? {},
    );
  }
}

class SessionStats {
  final Map<String, dynamic> sessionStats;
  final List<Map<String, dynamic>> hourlyActivity;
  final Map<String, dynamic> engagement;
  final Map<String, dynamic> filters;

  SessionStats({
    required this.sessionStats,
    required this.hourlyActivity,
    required this.engagement,
    required this.filters,
  });

  factory SessionStats.fromJson(Map<String, dynamic> json) {
    return SessionStats(
      sessionStats: json['session_stats'] ?? {},
      hourlyActivity: List<Map<String, dynamic>>.from(
        json['hourly_activity'] ?? [],
      ),
      engagement: json['engagement'] ?? {},
      filters: json['filters'] ?? {},
    );
  }
}

class AnalyticsService {
  // Get dashboard overview
  static Future<DashboardOverview?> getDashboardOverview() async {
    try {
      final response = await ApiService.get('/analytics/dashboard/overview');

      if (response['success'] == true && response['data'] != null) {
        return DashboardOverview.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get dashboard overview error: $e');
      return null;
    }
  }

  // Get asset performance summary
  static Future<AssetSummary?> getAssetSummary({
    String? from,
    String? to,
    List<String>? assetIds,
    String granularity = 'day',
    int limit = 100,
    int offset = 0,
  }) async {
    try {
      final queryParams = <String, String>{
        'granularity': granularity,
        'limit': limit.toString(),
        'offset': offset.toString(),
      };

      if (from != null) queryParams['from'] = from;
      if (to != null) queryParams['to'] = to;
      if (assetIds != null && assetIds.isNotEmpty) {
        queryParams['asset_ids'] = assetIds.join(',');
      }

      final queryString = queryParams.entries
          .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
          .join('&');

      final endpoint =
          '/analytics/assets/summary${queryString.isNotEmpty ? '?$queryString' : ''}';
      final response = await ApiService.get(endpoint);

      if (response['success'] == true && response['data'] != null) {
        return AssetSummary.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get asset summary error: $e');
      return null;
    }
  }

  // Get asset time series data
  static Future<AssetTimeSeries?> getAssetTimeSeries({
    required String assetId,
    required String from,
    required String to,
    String granularity = 'day',
  }) async {
    try {
      final queryParams = <String, String>{
        'from': from,
        'to': to,
        'granularity': granularity,
      };

      final queryString = queryParams.entries
          .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
          .join('&');

      final endpoint = '/analytics/assets/$assetId/timeseries?$queryString';
      final response = await ApiService.get(endpoint);

      if (response['success'] == true && response['data'] != null) {
        return AssetTimeSeries.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get asset time series error: $e');
      return null;
    }
  }

  // Get top performing assets
  static Future<TopAssets?> getTopAssets({
    String metric = 'impressions',
    String period = '7d',
    int limit = 10,
    String? category,
  }) async {
    try {
      final queryParams = <String, String>{
        'metric': metric,
        'period': period,
        'limit': limit.toString(),
      };

      if (category != null) queryParams['category'] = category;

      final queryString = queryParams.entries
          .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
          .join('&');

      final endpoint = '/analytics/top-assets?$queryString';
      final response = await ApiService.get(endpoint);

      if (response['success'] == true && response['data'] != null) {
        return TopAssets.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get top assets error: $e');
      return null;
    }
  }

  // Get interaction breakdown
  static Future<InteractionBreakdown?> getInteractionBreakdown({
    String? from,
    String? to,
    String? assetId,
  }) async {
    try {
      final queryParams = <String, String>{};

      if (from != null) queryParams['from'] = from;
      if (to != null) queryParams['to'] = to;
      if (assetId != null) queryParams['asset_id'] = assetId;

      final queryString = queryParams.entries
          .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
          .join('&');

      final endpoint =
          '/analytics/interactions/breakdown${queryString.isNotEmpty ? '?$queryString' : ''}';
      final response = await ApiService.get(endpoint);

      if (response['success'] == true && response['data'] != null) {
        return InteractionBreakdown.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get interaction breakdown error: $e');
      return null;
    }
  }

  // Get session statistics
  static Future<SessionStats?> getSessionStats({
    String? from,
    String? to,
  }) async {
    try {
      final queryParams = <String, String>{};

      if (from != null) queryParams['from'] = from;
      if (to != null) queryParams['to'] = to;

      final queryString = queryParams.entries
          .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
          .join('&');

      final endpoint =
          '/analytics/sessions/stats${queryString.isNotEmpty ? '?$queryString' : ''}';
      final response = await ApiService.get(endpoint);

      if (response['success'] == true && response['data'] != null) {
        return SessionStats.fromJson(response['data']);
      }

      return null;
    } catch (e) {
      print('Get session stats error: $e');
      return null;
    }
  }

  // Export analytics data
  static Future<String?> exportAnalytics({
    String? from,
    String? to,
    String format = 'json',
  }) async {
    try {
      final queryParams = <String, String>{
        'format': format,
      };

      if (from != null) queryParams['from'] = from;
      if (to != null) queryParams['to'] = to;

      final queryString = queryParams.entries
          .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
          .join('&');

      final endpoint =
          '/analytics/export${queryString.isNotEmpty ? '?$queryString' : ''}';
      final response = await ApiService.get(endpoint);

      if (response['success'] == true) {
        // Return as JSON string for now (can be extended for CSV)
        return response.toString();
      }

      return null;
    } catch (e) {
      print('Export analytics error: $e');
      return null;
    }
  }
}
