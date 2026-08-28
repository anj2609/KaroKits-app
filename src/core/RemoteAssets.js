/* =====================================================================
   Remote asset resolution for the ad layer.

   Mirrors the pattern SponsorConfig.js already describes: "a future
   remote-config integration serves asset URLs rather than text." This
   is that integration - it asks gamebackend for whichever banner /
   power-up art is currently marked active, and hands PreloadScene a
   texture-key -> URL map to load instead of the bundled PNGs.

   Fails soft, always. A dev with no backend running, a flaky network,
   or an asset nobody has uploaded yet must all fall back to the local
   files silently - this must never be the reason the game fails to
   boot. `resolve()` therefore never rejects; any failure just means
   fewer (or zero) overrides, and the caller is left to load its local
   defaults for whatever wasn't resolved.
   ===================================================================== */

const API_BASE_URL =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_ASSET_API_BASE_URL)
  || 'http://localhost:5000/api';

/* Our slug in the platform's games registry. Scoping by game is what lets
   the category below be a plain word: before the registry existed every
   game shared one namespace, so this asked for category 'alley_banner' -
   a globally unique string standing in for the game scoping that was
   missing. Register with POST /api/games if the backend does not know it. */
const GAME = 'alley-parkour';

/* Narrows to this game's banners, so a request does not pull back its
   pickups or UI art too. Which SLOT a given banner fills is read off its
   tags - see the table below. */
const CATEGORY = 'banner';

/* Texture key -> tag that identifies it. Whichever active asset in
   CATEGORY carries this tag wins (newest first, per the API's default
   ordering) - matches how the dashboard already tags/categorizes
   uploads for the candy game.

   Banners only for now - the power-up icon is not dashboard-managed. */
const SLOTS = {
  ui_banner_level: 'banner_level',
  ui_banner_sponsor: 'banner_sponsor',
};

const FETCH_TIMEOUT_MS = 3000;
const VERIFY_TIMEOUT_MS = 3000;

async function fetchWithTimeout(url, ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    /* no-store, not the default: this list IS the live config, so a cached
       copy means a dashboard change never reaches the player - and that
       failure is invisible, since resolving nothing just falls back to the
       bundled art. Precautionary rather than a fix for an observed bug: the
       endpoint sends an ETag but no Cache-Control, which leaves it in the
       heuristic-caching case where client behaviour is undefined. */
    return await fetch(url, { signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

/* Decode a candidate before handing it to Phaser.

   PreloadScene picks EITHER the remote url OR the bundled png - it cannot
   queue both - so a url that resolves but then 404s or is not a valid image
   leaves that slot with no texture at all, and Phaser draws __MISSING.
   The local art covers "no instruction"; this covers "the instruction was
   broken", which is the case a stale database row produces.

   Per-asset on purpose: one bad upload drops one slot back to its bundled
   art rather than discarding every override. The browser caches the decode,
   so Phaser's later load of the same url is served from cache. */
function verifyImage(url, ms) {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined') return resolve(true);   // non-browser: skip
    const img = new Image();
    const done = (ok) => {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), ms);
    img.onload = () => done(true);
    img.onerror = () => done(false);
    img.src = url;
  });
}

/* Populated by boot() before the Phaser game is constructed. PreloadScene
   reads this synchronously in its own preload(), so resolution has to be
   finished before `new Phaser.Game(...)` ever runs - see main.js. */
export const remoteAssets = {};

/* Texture key -> the asset's id on the platform, for the slots that
   resolved. Impressions are reported against an asset id, and a bundled
   png has none - so a key missing here is exactly the case where there is
   nothing to report. See Telemetry.js. */
export const remoteAssetIds = {};

/** Resolves to { [textureKey]: url }, containing only the slots that
    actually matched an active, tagged asset. Never throws. */
export async function resolveRemoteAssets() {
  try {
    const url = `${API_BASE_URL}/assets`
      + `?game=${encodeURIComponent(GAME)}`
      + `&category=${encodeURIComponent(CATEGORY)}`
      + `&active=true&limit=50`;
    const res = await fetchWithTimeout(url, FETCH_TIMEOUT_MS);
    if (!res.ok) return {};

    const body = await res.json();
    const assets = body?.data?.assets;
    if (!Array.isArray(assets)) return {};

    const candidates = [];
    for (const [textureKey, slotTag] of Object.entries(SLOTS)) {
      const match = assets.find((a) => Array.isArray(a.tags) && a.tags.includes(slotTag));
      if (match?.url) candidates.push([textureKey, match.url, match.id]);
    }

    /* Verified in parallel so the checks cost one round trip, not one each. */
    const checks = await Promise.all(
      candidates.map(([, url]) => verifyImage(url, VERIFY_TIMEOUT_MS)),
    );

    const resolved = {};
    candidates.forEach(([textureKey, url, id], i) => {
      if (checks[i]) {
        resolved[textureKey] = url;
        /* Only recorded for art that passed verification - a slot falling
           back to its bundled png must not report impressions against an
           asset the player never actually saw. */
        if (id) remoteAssetIds[textureKey] = id;
      } else {
        console.warn(`[RemoteAssets] ${textureKey}: unusable image, keeping local art -`, url);
      }
    });
    return resolved;
  } catch (err) {
    /* Network failure, timeout, backend down, malformed response - all
       the same outcome: no overrides, local PNGs load as before. */
    console.warn('[RemoteAssets] falling back to local art:', err?.message || err);
    return {};
  }
}

/** Fetches overrides and mutates `remoteAssets` in place so PreloadScene's
    later synchronous read sees them. Await this before constructing the
    Phaser.Game instance. */
export async function boot() {
  const resolved = await resolveRemoteAssets();
  Object.assign(remoteAssets, resolved);
}

/** Whether a sponsor banner is currently active in the dashboard. This IS
    the sponsorship on/off switch - there is no separate toggle. Upload +
    activate a banner_sponsor asset to turn sponsored milestones on;
    deactivate/delete it to turn them back off. Read only after boot()
    has resolved (see main.js) - false beforehand, same as "no sponsor". */
export function isSponsorActive() {
  return Boolean(remoteAssets.ui_banner_sponsor);
}
