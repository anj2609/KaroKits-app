import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:http_parser/http_parser.dart';
import 'api_service.dart';

class AssetModel {
  final String id;
  final String name;
  final String url;
  final String mimeType;
  final int? width;
  final int? height;
  final int sizeBytes;
  final String category;
  final List<String> tags;
  final DateTime uploadedAt;

  AssetModel({
    required this.id,
    required this.name,
    required this.url,
    required this.mimeType,
    this.width,
    this.height,
    required this.sizeBytes,
    required this.category,
    required this.tags,
    required this.uploadedAt,
  });

  factory AssetModel.fromJson(Map<String, dynamic> json) {
    return AssetModel(
      id: json['id'],
      name: json['name'],
      url: json['url'],
      mimeType: json['mime_type'],
      width: json['width'],
      height: json['height'],
      sizeBytes: json['size_bytes'] is String
          ? int.parse(json['size_bytes'])
          : json['size_bytes'],
      category: json['category'],
      tags: List<String>.from(json['tags'] ?? []),
      uploadedAt: DateTime.parse(json['uploaded_at']),
    );
  }
}

class AssetService {
  static const String baseUrl =
      'http://localhost:5000'; // Updated to match backend URL
  static const String assetsEndpoint = '/api/assets';

  static Future<List<AssetModel>> getAssets({
    bool active = true,
    String? category,
    List<String>? tags,
    int limit = 50,
    int offset = 0,
  }) async {
    try {
      // Build query parameters
      final queryParams = <String, String>{
        'active': active.toString(),
        'limit': limit.toString(),
        'offset': offset.toString(),
      };

      if (category != null) {
        queryParams['category'] = category;
      }

      if (tags != null && tags.isNotEmpty) {
        queryParams['tags'] = tags.join(',');
      }

      final uri = Uri.parse(
        '$baseUrl$assetsEndpoint',
      ).replace(queryParameters: queryParams);

      print('Making request to: $uri');

      final response = await http.get(
        uri,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      );

      print('Response status: ${response.statusCode}');
      print('Response body: ${response.body}');

      if (response.statusCode == 200) {
        final jsonData = json.decode(response.body);

        if (jsonData['success'] == true) {
          final List<dynamic> assetsData = jsonData['data']['assets'];
          print('Found ${assetsData.length} assets');
          return assetsData.map((asset) => AssetModel.fromJson(asset)).toList();
        } else {
          throw Exception('API returned success: false');
        }
      } else {
        throw Exception('Failed to load assets: ${response.statusCode}');
      }
    } catch (e) {
      print('Error fetching assets: $e');
      print('Error type: ${e.runtimeType}');
      return [];
    }
  }

  static Future<AssetModel?> getAssetById(String id) async {
    try {
      final uri = Uri.parse('$baseUrl$assetsEndpoint/$id');
      final response = await http.get(uri);

      if (response.statusCode == 200) {
        final jsonData = json.decode(response.body);

        if (jsonData['success'] == true) {
          return AssetModel.fromJson(jsonData['data']['asset']);
        }
      }

      return null;
    } catch (e) {
      print('Error fetching asset by ID: $e');
      return null;
    }
  }

  /// Get assets filtered by category (candy/fruit)
  static Future<List<AssetModel>> getCandyAssets() async {
    return getAssets(category: 'fruit', active: true);
  }

  /// Get assets from the currently active collection for game
  static Future<List<AssetModel>> getActiveCollectionAssets() async {
    try {
      const String collectionsEndpoint = '/api/collections/active/assets';
      final uri = Uri.parse('$baseUrl$collectionsEndpoint');

      print('🎮 Fetching assets from active collection: $uri');

      final response = await http.get(
        uri,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      );

      print('Response status: ${response.statusCode}');
      print('Response body: ${response.body}');

      if (response.statusCode == 200) {
        final jsonData = json.decode(response.body);

        if (jsonData['success'] == true) {
          final List<dynamic> assetsData = jsonData['data']['assets'];
          final activeCollection = jsonData['data']['activeCollection'];

          print(
            '🎮 Active collection: ${activeCollection?['title'] ?? 'None'}',
          );
          print('🎮 Found ${assetsData.length} assets in active collection');

          return assetsData.map((asset) => AssetModel.fromJson(asset)).toList();
        } else {
          print(
            '⚠️ API returned success: false - ${jsonData['message'] ?? 'No message'}',
          );
          return [];
        }
      } else {
        print(
          '❌ Failed to load active collection assets: ${response.statusCode}',
        );
        return [];
      }
    } catch (e) {
      print('❌ Error fetching active collection assets: $e');
      print('Error type: ${e.runtimeType}');
      return [];
    }
  }

  /// Convert AssetModel to a format suitable for the game
  static String getAssetPath(AssetModel asset) {
    // For network images, return the full URL
    return asset.url;
  }

  /// Delete an asset by ID
  static Future<bool> deleteAsset(String assetId) async {
    try {
      final uri = Uri.parse('$baseUrl$assetsEndpoint/$assetId');

      print('Deleting asset: $uri');

      final response = await http.delete(
        uri,
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
        },
      );

      print('Delete response status: ${response.statusCode}');
      print('Delete response body: ${response.body}');

      if (response.statusCode == 200) {
        final jsonData = json.decode(response.body);

        if (jsonData['success'] == true) {
          print('Asset deleted successfully: ${jsonData['message']}');
          return true;
        } else {
          print('Delete failed: ${jsonData['error']}');
          return false;
        }
      } else {
        print('Delete failed with status: ${response.statusCode}');
        return false;
      }
    } catch (e) {
      print('Error deleting asset: $e');
      return false;
    }
  }

  // Admin methods using the new API service

  /// Get all assets (admin view with inactive assets)
  static Future<List<AssetModel>> getAdminAssets({
    bool? active,
    String? category,
    List<String>? tags,
    int limit = 50,
    int offset = 0,
    String? search,
    String sort = 'uploaded_at',
    String order = 'desc',
  }) async {
    try {
      final queryParams = <String, String>{
        'limit': limit.toString(),
        'offset': offset.toString(),
        'sort': sort,
        'order': order,
      };

      if (active != null) queryParams['active'] = active.toString();
      if (category != null) queryParams['category'] = category;
      if (tags != null && tags.isNotEmpty) queryParams['tags'] = tags.join(',');
      if (search != null && search.isNotEmpty) queryParams['search'] = search;

      final response = await ApiService.get(
        '/admin/assets?${_buildQueryString(queryParams)}',
      );

      if (response['success'] == true && response['data'] != null) {
        final List<dynamic> assetsData = response['data']['assets'];
        return assetsData.map((asset) => AssetModel.fromJson(asset)).toList();
      }

      return [];
    } catch (e) {
      print('Error fetching admin assets: $e');
      return [];
    }
  }

  /// Upload new asset (admin only)
  static Future<AssetModel?> uploadAsset(
    List<int> fileBytes,
    String fileName,
    String name, {
    String? contentType,
  }) async {
    try {
      final file = http.MultipartFile.fromBytes(
        'file',
        fileBytes,
        filename: fileName,
        contentType: contentType != null ? MediaType.parse(contentType) : null,
      );

      final response = await ApiService.postFormData(
        '/admin/assets/upload',
        {'name': name},
        [file],
      );

      if (response['success'] == true && response['data'] != null) {
        return AssetModel.fromJson(response['data']['asset']);
      }

      return null;
    } catch (e) {
      print('Error uploading asset: $e');
      return null;
    }
  }

  /// Update asset metadata (admin only)
  static Future<AssetModel?> updateAsset(
    String assetId,
    Map<String, dynamic> updates,
  ) async {
    try {
      final response = await ApiService.put('/admin/assets/$assetId', updates);

      if (response['success'] == true && response['data'] != null) {
        return AssetModel.fromJson(response['data']['asset']);
      }

      return null;
    } catch (e) {
      print('Error updating asset: $e');
      return null;
    }
  }

  /// Delete asset (admin only - soft or hard delete)
  static Future<bool> deleteAdminAsset(
    String assetId, {
    bool hardDelete = false,
  }) async {
    try {
      final endpoint = '/admin/assets/$assetId?hard_delete=$hardDelete';
      final response = await ApiService.delete(endpoint);

      return response['success'] == true;
    } catch (e) {
      print('Error deleting admin asset: $e');
      return false;
    }
  }

  /// Get asset categories
  static Future<List<Map<String, dynamic>>> getCategories() async {
    try {
      final response = await ApiService.get('/assets/meta/categories');

      if (response['success'] == true && response['data'] != null) {
        return List<Map<String, dynamic>>.from(response['data']['categories']);
      }

      return [];
    } catch (e) {
      print('Error fetching categories: $e');
      return [];
    }
  }

  /// Get asset tags
  static Future<List<Map<String, dynamic>>> getTags() async {
    try {
      final response = await ApiService.get('/assets/meta/tags');

      if (response['success'] == true && response['data'] != null) {
        return List<Map<String, dynamic>>.from(response['data']['tags']);
      }

      return [];
    } catch (e) {
      print('Error fetching tags: $e');
      return [];
    }
  }

  /// Get asset versions
  static Future<List<Map<String, dynamic>>> getAssetVersions(
    String assetId,
  ) async {
    try {
      final response = await ApiService.get('/assets/$assetId/versions');

      if (response['success'] == true && response['data'] != null) {
        return List<Map<String, dynamic>>.from(response['data']['versions']);
      }

      return [];
    } catch (e) {
      print('Error fetching asset versions: $e');
      return [];
    }
  }

  /// Helper method to build query string
  static String _buildQueryString(Map<String, String> params) {
    return params.entries
        .map((e) => '${e.key}=${Uri.encodeComponent(e.value)}')
        .join('&');
  }
}
