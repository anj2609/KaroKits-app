import 'dart:convert';
import 'package:http/http.dart' as http;

class ApiService {
  static const String baseUrl = 'http://localhost:5000/api';
  static String? _authToken;

  // Set authentication token
  static void setAuthToken(String token) {
    _authToken = token;
  }

  // Get authentication token
  static String? get authToken => _authToken;

  // Clear authentication token
  static void clearAuthToken() {
    _authToken = null;
  }

  // Get headers with auth token
  static Map<String, String> get _headers => {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    if (_authToken != null) 'Authorization': 'Bearer $_authToken',
  };

  // Make GET request
  static Future<Map<String, dynamic>> get(String endpoint) async {
    try {
      final uri = Uri.parse('$baseUrl$endpoint');
      final response = await http.get(uri, headers: _headers);

      print('GET $uri - Status: ${response.statusCode}');

      if (response.statusCode == 200) {
        return json.decode(response.body);
      } else if (response.statusCode == 401) {
        clearAuthToken();
        throw Exception('Unauthorized - Please login again');
      } else {
        throw Exception('HTTP ${response.statusCode}: ${response.body}');
      }
    } catch (e) {
      print('GET Error: $e');
      rethrow;
    }
  }

  // Make POST request
  static Future<Map<String, dynamic>> post(
    String endpoint,
    Map<String, dynamic>? data,
  ) async {
    try {
      final uri = Uri.parse('$baseUrl$endpoint');
      final response = await http.post(
        uri,
        headers: _headers,
        body: data != null ? json.encode(data) : null,
      );

      print('POST $uri - Status: ${response.statusCode}');

      if (response.statusCode >= 200 && response.statusCode < 300) {
        return json.decode(response.body);
      } else if (response.statusCode == 401) {
        clearAuthToken();
        throw Exception('Unauthorized - Please login again');
      } else {
        throw Exception('HTTP ${response.statusCode}: ${response.body}');
      }
    } catch (e) {
      print('POST Error: $e');
      rethrow;
    }
  }

  // Make PUT request
  static Future<Map<String, dynamic>> put(
    String endpoint,
    Map<String, dynamic>? data,
  ) async {
    try {
      final uri = Uri.parse('$baseUrl$endpoint');
      final response = await http.put(
        uri,
        headers: _headers,
        body: data != null ? json.encode(data) : null,
      );

      print('PUT $uri - Status: ${response.statusCode}');

      if (response.statusCode >= 200 && response.statusCode < 300) {
        return json.decode(response.body);
      } else if (response.statusCode == 401) {
        clearAuthToken();
        throw Exception('Unauthorized - Please login again');
      } else {
        throw Exception('HTTP ${response.statusCode}: ${response.body}');
      }
    } catch (e) {
      print('PUT Error: $e');
      rethrow;
    }
  }

  // Make DELETE request
  static Future<Map<String, dynamic>> delete(String endpoint) async {
    try {
      final uri = Uri.parse('$baseUrl$endpoint');
      final response = await http.delete(uri, headers: _headers);

      print('DELETE $uri - Status: ${response.statusCode}');

      if (response.statusCode >= 200 && response.statusCode < 300) {
        return json.decode(response.body);
      } else if (response.statusCode == 401) {
        clearAuthToken();
        throw Exception('Unauthorized - Please login again');
      } else {
        throw Exception('HTTP ${response.statusCode}: ${response.body}');
      }
    } catch (e) {
      print('DELETE Error: $e');
      rethrow;
    }
  }

  // Make POST request with FormData for file uploads
  static Future<Map<String, dynamic>> postFormData(
    String endpoint,
    Map<String, String> fields,
    List<http.MultipartFile> files,
  ) async {
    try {
      final uri = Uri.parse('$baseUrl$endpoint');
      final request = http.MultipartRequest('POST', uri);

      // Add headers
      request.headers.addAll(_headers);
      request.headers.remove('Content-Type'); // Let multipart handle this

      // Add fields
      request.fields.addAll(fields);

      // Add files
      request.files.addAll(files);

      print('POST FormData $uri');

      final streamedResponse = await request.send();
      final response = await http.Response.fromStream(streamedResponse);

      if (response.statusCode >= 200 && response.statusCode < 300) {
        return json.decode(response.body);
      } else if (response.statusCode == 401) {
        clearAuthToken();
        throw Exception('Unauthorized - Please login again');
      } else {
        throw Exception('HTTP ${response.statusCode}: ${response.body}');
      }
    } catch (e) {
      print('POST FormData Error: $e');
      rethrow;
    }
  }
}
