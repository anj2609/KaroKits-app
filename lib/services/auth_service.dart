import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import 'api_service.dart';

class User {
  final String id;
  final String email;
  final String role;
  final DateTime? lastLogin;
  final DateTime createdAt;

  User({
    required this.id,
    required this.email,
    required this.role,
    this.lastLogin,
    required this.createdAt,
  });

  factory User.fromJson(Map<String, dynamic> json) {
    return User(
      id: json['id'],
      email: json['email'],
      role: json['role'],
      lastLogin: json['last_login'] != null
          ? DateTime.parse(json['last_login'])
          : null,
      createdAt: DateTime.parse(json['created_at']),
    );
  }

  Map<String, dynamic> toJson() {
    return {
      'id': id,
      'email': email,
      'role': role,
      'last_login': lastLogin?.toIso8601String(),
      'created_at': createdAt.toIso8601String(),
    };
  }
}

class AuthResponse {
  final bool success;
  final User? user;
  final String? token;
  final String? message;
  final String? error;

  AuthResponse({
    required this.success,
    this.user,
    this.token,
    this.message,
    this.error,
  });

  factory AuthResponse.fromJson(Map<String, dynamic> json) {
    return AuthResponse(
      success: json['success'] ?? false,
      user: json['data'] != null && json['data']['user'] != null
          ? User.fromJson(json['data']['user'])
          : null,
      token: json['data']?['token'],
      message: json['message'],
      error: json['error'],
    );
  }
}

class AuthService {
  static const String _tokenKey = 'auth_token';
  static const String _userKey = 'user_data';

  // Login user
  static Future<AuthResponse> login(String email, String password) async {
    try {
      final response = await ApiService.post('/auth/login', {
        'email': email,
        'password': password,
      });

      final authResponse = AuthResponse.fromJson(response);

      if (authResponse.success && authResponse.token != null) {
        // Store token and user data
        await _storeAuthData(authResponse.token!, authResponse.user!);
        ApiService.setAuthToken(authResponse.token!);
      }

      return authResponse;
    } catch (e) {
      return AuthResponse(success: false, error: 'Login failed: $e');
    }
  }

  // Register user
  static Future<AuthResponse> register(
    String email,
    String password, {
    String role = 'player',
  }) async {
    try {
      final response = await ApiService.post('/auth/register', {
        'email': email,
        'password': password,
        'role': role,
      });

      final authResponse = AuthResponse.fromJson(response);

      if (authResponse.success && authResponse.token != null) {
        // Store token and user data
        await _storeAuthData(authResponse.token!, authResponse.user!);
        ApiService.setAuthToken(authResponse.token!);
      }

      return authResponse;
    } catch (e) {
      return AuthResponse(success: false, error: 'Registration failed: $e');
    }
  }

  // Get current user profile
  static Future<User?> getProfile() async {
    try {
      final response = await ApiService.get('/auth/profile');

      if (response['success'] == true && response['data'] != null) {
        return User.fromJson(response['data']['user']);
      }

      return null;
    } catch (e) {
      print('Get profile error: $e');
      return null;
    }
  }

  // Update user profile
  static Future<AuthResponse> updateProfile(Map<String, dynamic> meta) async {
    try {
      final response = await ApiService.put('/auth/profile', {'meta': meta});

      return AuthResponse.fromJson(response);
    } catch (e) {
      return AuthResponse(success: false, error: 'Profile update failed: $e');
    }
  }

  // Change password
  static Future<AuthResponse> changePassword(
    String currentPassword,
    String newPassword,
  ) async {
    try {
      final response = await ApiService.post('/auth/change-password', {
        'currentPassword': currentPassword,
        'newPassword': newPassword,
      });

      return AuthResponse.fromJson(response);
    } catch (e) {
      return AuthResponse(success: false, error: 'Password change failed: $e');
    }
  }

  // Refresh token
  static Future<AuthResponse> refreshToken() async {
    try {
      final response = await ApiService.post('/auth/refresh', null);

      final authResponse = AuthResponse.fromJson(response);

      if (authResponse.success && authResponse.token != null) {
        ApiService.setAuthToken(authResponse.token!);
        // Update stored token
        final prefs = await SharedPreferences.getInstance();
        await prefs.setString(_tokenKey, authResponse.token!);
      }

      return authResponse;
    } catch (e) {
      return AuthResponse(success: false, error: 'Token refresh failed: $e');
    }
  }

  // Check if user is authenticated
  static Future<bool> isAuthenticated() async {
    final token = await _getStoredToken();
    if (token != null) {
      ApiService.setAuthToken(token);
      return true;
    }
    return false;
  }

  // Get stored user data
  static Future<User?> getStoredUser() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final userJson = prefs.getString(_userKey);

      if (userJson != null) {
        final userData = json.decode(userJson);
        return User.fromJson(userData);
      }

      return null;
    } catch (e) {
      print('Get stored user error: $e');
      return null;
    }
  }

  // Logout (clear stored data)
  static Future<void> logout() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);

      ApiService.clearAuthToken();
    } catch (e) {
      print('Logout error: $e');
    }
  }

  // Store authentication data
  static Future<void> _storeAuthData(String token, User user) async {
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, token);
      await prefs.setString(_userKey, json.encode(user.toJson()));
    } catch (e) {
      print('Store auth data error: $e');
    }
  }

  // Get stored token
  static Future<String?> _getStoredToken() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      return prefs.getString(_tokenKey);
    } catch (e) {
      print('Get stored token error: $e');
      return null;
    }
  }
}
