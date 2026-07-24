import 'dart:async';

import 'events_service.dart';

class _AssetAggregateState {
  int activeCount = 0;
}

class _InstanceVisibilityState {
  _InstanceVisibilityState({required this.assetId});

  final String assetId;
  bool isActive = false;
  int? impressionId;
  Future<int?>? pendingStart;
  int boardX = 0;
  int boardY = 0;
}

class AssetVisibilityManager {
  AssetVisibilityManager({Duration interval = const Duration(seconds: 5)})
    : _interval = interval;

  final Duration _interval;
  final Map<String, _AssetAggregateState> _assetStates = {};
  final Map<String, _InstanceVisibilityState> _instanceStates = {};
  Timer? _heartbeatTimer;
  String? _sessionId;
  DateTime? _lastHeartbeatSentAt;

  Future<void> updateSession(String? sessionId) async {
    if (_sessionId == sessionId) return;

    await _endAllActiveImpressions();

    _sessionId = sessionId;
    _stopHeartbeatTimer();
    _lastHeartbeatSentAt = null;
  }

  Future<void> onInstanceVisible({
    required String assetId,
    required String instanceId,
    int boardX = 0,
    int boardY = 0,
  }) async {
    if (_sessionId == null || assetId.isEmpty || instanceId.isEmpty) return;

    final instanceState = _instanceStates.putIfAbsent(
      instanceId,
      () => _InstanceVisibilityState(assetId: assetId),
    );

    instanceState.boardX = boardX;
    instanceState.boardY = boardY;

    if (instanceState.isActive) {
      return;
    }

    instanceState.isActive = true;

    final aggregateState = _assetStates.putIfAbsent(
      assetId,
      () => _AssetAggregateState(),
    );
    aggregateState.activeCount += 1;

    try {
      instanceState.pendingStart = EventsService.startImpression(
        sessionId: _sessionId!,
        assetId: assetId,
        boardX: boardX,
        boardY: boardY,
      );
      instanceState.impressionId = await instanceState.pendingStart;
    } catch (error) {
      // ignore: avoid_print
      print(
        'Failed to start asset impression for $assetId (instance $instanceId): $error',
      );
    } finally {
      instanceState.pendingStart = null;
    }

    _ensureHeartbeatTimer();
  }

  Future<void> onInstanceHidden(String instanceId) async {
    final instanceState = _instanceStates[instanceId];
    if (instanceState == null || !instanceState.isActive) {
      _instanceStates.remove(instanceId);
      return;
    }

    instanceState.isActive = false;

    await _completePendingStart(instanceState);

    if (instanceState.impressionId != null) {
      try {
        await EventsService.endImpression(
          impressionId: instanceState.impressionId!,
          endedAt: DateTime.now(),
        );
      } catch (error) {
        // ignore: avoid_print
        print(
          'Failed to end asset impression for ${instanceState.assetId} (instance $instanceId): $error',
        );
      }
    }

    final aggregateState = _assetStates[instanceState.assetId];
    if (aggregateState != null) {
      aggregateState.activeCount -= 1;
      if (aggregateState.activeCount <= 0) {
        _assetStates.remove(instanceState.assetId);
      }
    }

    _instanceStates.remove(instanceId);

    if (_visibleAssetIds().isEmpty) {
      _lastHeartbeatSentAt = null;
    }
  }

  Future<void> flush() async {
    if (_sessionId == null) return;
    await _sendHeartbeat(force: true);
  }

  Future<void> dispose() async {
    await _endAllActiveImpressions();
    _stopHeartbeatTimer();
    _sessionId = null;
    _lastHeartbeatSentAt = null;
  }

  void _ensureHeartbeatTimer() {
    if (_heartbeatTimer != null) return;

    _heartbeatTimer = Timer.periodic(_interval, (_) => _sendHeartbeat());
  }

  void _stopHeartbeatTimer() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
  }

  Future<void> _sendHeartbeat({bool force = false}) async {
    if (_sessionId == null) return;

    final visibleAssetIds = _visibleAssetIds();
    if (visibleAssetIds.isEmpty) {
      if (force) {
        _lastHeartbeatSentAt = null;
      }
      return;
    }

    final now = DateTime.now();
    final lastSent = _lastHeartbeatSentAt;
    final elapsed = lastSent != null ? now.difference(lastSent) : _interval;

    if (!force && elapsed < const Duration(milliseconds: 500)) {
      return;
    }

    try {
      var intervalMs = elapsed.inMilliseconds;
      intervalMs = intervalMs.clamp(500, 60000);

      await EventsService.sendVisibilityHeartbeat(
        sessionId: _sessionId!,
        assetIds: visibleAssetIds,
        intervalMs: intervalMs.toInt(),
      );
      _lastHeartbeatSentAt = now;
    } catch (error) {
      // Silently handle transient network errors - they're expected during startup
      // The heartbeat will retry automatically on the next timer tick
      // Only log if it's not a connection/network error
      final errorStr = error.toString();
      if (!errorStr.contains('Failed to fetch') &&
          !errorStr.contains('Connection') &&
          !errorStr.contains('Network') &&
          !errorStr.contains('ClientException')) {
        // Only log unexpected errors that aren't network-related
        print('Failed to send visibility heartbeat: $error');
      }
      // For network errors, just return and let the next heartbeat attempt handle it
      // Don't update _lastHeartbeatSentAt so we'll retry sooner
    }
  }

  List<String> _visibleAssetIds() {
    return _assetStates.entries
        .where((entry) => entry.value.activeCount > 0)
        .map((entry) => entry.key)
        .toList();
  }

  Future<void> _completePendingStart(_InstanceVisibilityState state) async {
    if (state.pendingStart != null) {
      try {
        state.impressionId ??= await state.pendingStart!;
      } catch (_) {
        // Ignore errors from pending start
      } finally {
        state.pendingStart = null;
      }
    }
  }

  Future<void> _endAllActiveImpressions() async {
    if (_instanceStates.isEmpty) {
      _assetStates.clear();
      _lastHeartbeatSentAt = null;
      return;
    }

    final instances = Map<String, _InstanceVisibilityState>.from(
      _instanceStates,
    );
    _instanceStates.clear();
    _assetStates.clear();
    _lastHeartbeatSentAt = null;

    for (final entry in instances.entries) {
      final state = entry.value;

      await _completePendingStart(state);

      if (state.impressionId != null) {
        try {
          await EventsService.endImpression(
            impressionId: state.impressionId!,
            endedAt: DateTime.now(),
          );
        } catch (error) {
          // ignore: avoid_print
          print(
            'Failed to end asset impression for ${state.assetId} (instance ${entry.key}): $error',
          );
        }
      }
    }
  }
}
