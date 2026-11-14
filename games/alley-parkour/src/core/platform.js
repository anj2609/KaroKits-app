/* =====================================================================
   Where the asset platform is, and who we are to it.

   Both values are needed by RemoteAssets (which reads our art) and by
   Telemetry (which reports our sessions), and a mismatch between the two
   is silent: art would resolve under one identity while sessions filed
   themselves under another, and the dashboard would show a game with
   assets but no numbers. One definition, imported twice.
   ===================================================================== */

/* Unset, this falls back to localhost, which is correct for a browser on
   the same machine as the backend. An APK needs the backend machine's
   address on the shared network instead - localhost there means the phone.
   See .env.example. */
export const API_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_ASSET_API_BASE_URL)
  || 'http://localhost:5000/api';

/* Our slug in the platform's games registry. The registry ships empty -
   each game's owner registers their own - so this must match a row created
   with POST /api/games or every request scoped by it comes back empty. */
export const GAME = 'alley-parkour';
