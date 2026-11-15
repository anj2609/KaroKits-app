/* Game Hub bridge - injected at the top of every game page by GameServer.
 *
 * Games built for Capacitor talk to the native shell through
 * window.Capacitor.Plugins.App. Inside the hub there is no Capacitor, so this
 * provides that same surface and routes it to Flutter instead:
 *   App.exitApp()                      -> back to the hub (not out of the app)
 *   App.addListener('appStateChange')  <- fired when the hub is paused/resumed
 *   App.addListener('backButton')      <- fired on Android back, if registered
 *
 * Games written for the hub can also use window.GameHub directly:
 *   GameHub.exit()          leave the game
 *   GameHub.askLeave()      ask the player with the hub's own "Leave <game>?" dialog
 *                           (Keep playing resumes the game, Back to hub leaves); used by
 *                           games on Back on their home screen
 *   GameHub.on(event, cb)   'pause' | 'resume' | 'backButton'
 */
(function () {
  'use strict';
  if (window.GameHub) return;

  var listeners = {};
  var active = true;

  function post(msg) {
    try { window.GameHubChannel.postMessage(JSON.stringify(msg)); } catch (e) { /* not in hub */ }
  }

  function on(event, cb) {
    (listeners[event] = listeners[event] || []).push(cb);
    var handle = {
      remove: function () {
        var l = listeners[event] || [];
        var i = l.indexOf(cb);
        if (i >= 0) l.splice(i, 1);
        return Promise.resolve();
      },
    };
    // Capacitor 3+ returns a Promise<handle>; Capacitor 2 returned the handle.
    // Support both call styles.
    var promise = Promise.resolve(handle);
    promise.remove = handle.remove;
    return promise;
  }

  function emit(event, data) {
    (listeners[event] || []).slice().forEach(function (cb) {
      try { cb(data); } catch (e) { console.error('[GameHub] ' + event + ' listener failed', e); }
    });
    if (event === 'appStateChange') {
      active = !!(data && data.isActive);
      emit(active ? 'resume' : 'pause');
    }
  }

  var App = {
    exitApp: function () { post({ type: 'exit' }); return Promise.resolve(); },
    minimizeApp: function () { post({ type: 'exit' }); return Promise.resolve(); },
    addListener: on,
    removeAllListeners: function () { listeners = {}; return Promise.resolve(); },
    getState: function () { return Promise.resolve({ isActive: active }); },
    getInfo: function () {
      return Promise.resolve({ name: 'Game Hub', id: 'game-hub', build: '1', version: '1.0.0' });
    },
    getLaunchUrl: function () { return Promise.resolve(undefined); },
  };

  window.GameHub = {
    exit: App.exitApp,
    askLeave: function () { post({ type: 'askLeave' }); return Promise.resolve(); },
    on: function (event, cb) { return on(event, cb); },
    // Called from Flutter.
    _emit: emit,
    _hasListener: function (event) { return (listeners[event] || []).length > 0; },
  };

  window.Capacitor = window.Capacitor || {};
  window.Capacitor.Plugins = window.Capacitor.Plugins || {};
  window.Capacitor.Plugins.App = window.Capacitor.Plugins.App || App;
  window.Capacitor.isPluginAvailable = window.Capacitor.isPluginAvailable || function (name) {
    return name === 'App';
  };
})();
