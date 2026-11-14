/* =====================================================================
   Session and impression reporting to gamebackend.

   Fire-and-forget by construction, exactly like RemoteAssets: every call
   swallows its own errors, and if the session never opens `sessionId`
   stays null and everything downstream becomes a no-op. A backend that is
   down, slow, or rejecting must never be the reason a run fails to start.

   WHAT IS REPORTED
     - a run started / ended                          -> game_sessions
     - a banner entered / left the screen             -> asset_impressions
     - which banner is on screen, every few seconds   -> visibility totals
     - wall-switches, deaths, pickups                 -> asset_interactions

   Interactions used to be left out entirely: interaction_type only accepted
   the match-3 vocabulary (tap / swap / long_press / special_activation) and
   required an asset_id, so sending a wall-jump meant calling it a "tap"
   against an unrelated image - wrong data, not incomplete data. Migration
   011 widened the enum to wall_switch / pickup / death / level_up and made
   asset_id optional, so track() below sends the real verb and no asset.
   ===================================================================== */

import { API_BASE_URL, GAME } from './platform.js';

/* Stamped on every session, alongside the registry slug. Which game a row
   belongs to comes from GAME; this says which BUILD produced it, so a
   metric moving after a release can be traced to one.

   Kept short on purpose: the backend caps game_version at 20 characters,
   and a rejected session takes the whole run's telemetry with it. Keep any
   edit under that. Tracks package.json. */
const GAME_VERSION = 'ap@1.0.0';

const SESSION_TIMEOUT_MS = 4000;

/* The visibility endpoint clamps whatever interval it is given to this
   range before adding it to the running total, so a window outside it is
   recorded inaccurately. Banners are on screen for a few seconds, well
   inside it. */
const VISIBILITY_MIN_MS = 200;
const VISIBILITY_MAX_MS = 60000;

/* At the top difficulty stages a player wall-switches roughly twice a
   second, so one request per interaction would put the network on the hot
   path of the input handler. Queued and sent as a batch instead - the
   endpoint accepts up to 100 per call, kept well under that. */
const MAX_INTERACTION_BATCH = 25;

let sessionId = null;
let interactionQueue = [];

/* assetId -> impression id returned by the server. Written when the start
   response lands, which may be AFTER the banner has already gone. */
const openImpressions = new Map();
/* assetId -> Date.now() when it came on screen, for the visibility total. */
const shownAt = new Map();
/* assetId -> true, for banners whose start request is still in flight.
   Without this a banner that appears and leaves inside one round trip
   would never be closed, and its row would sit with a null duration
   forever. Priyanshu's Unity SDK hits the same race. */
const pendingEnd = new Set();

async function post(path, body) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
    try {
      const res = await fetch(`${API_BASE_URL}${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    return null;   // deliberately silent - telemetry never surfaces to the player
  }
}

/** Opens a session. Safe to call with the backend unreachable. */
export async function startSession() {
  const body = await post('/events/session', {
    /* Attributes this session, and the impressions hanging off it, to us in
       the platform's games registry - otherwise the dashboard cannot tell
       our numbers from any other game's. */
    game: GAME,
    game_version: GAME_VERSION,
    device_info: {
      ua: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
      w: typeof window !== 'undefined' ? window.innerWidth : 0,
      h: typeof window !== 'undefined' ? window.innerHeight : 0,
    },
  });

  sessionId = body?.data?.session?.id || null;
  /* Guards against a prior run's queue surviving a hard reload that skipped
     endSession - those events belong to a session that no longer exists. */
  interactionQueue = [];
  return sessionId;
}

/** Closes any still-open impressions, flushes queued interactions, then
    ends the session. Awaited so the last few events survive a scene
    transition that happens right after - a fire-and-forget flush here
    could lose exactly the death that ended the run. */
export async function endSession() {
  if (!sessionId) return;

  for (const assetId of [...openImpressions.keys()]) endImpression(assetId);
  await flushInteractions();

  const id = sessionId;
  sessionId = null;
  openImpressions.clear();
  pendingEnd.clear();
  shownAt.clear();

  await post('/events/session/end', { session_id: id });
}

/* --- interactions ------------------------------------------------------ */

/** Queues a real player action - wall_switch, pickup, death, level_up.
    No-op without a session. Deliberately no asset_id: none of these acted
    on a sprite, and the schema no longer requires one. */
export function track(interactionType, details = {}) {
  if (!sessionId) return;

  interactionQueue.push({
    type: 'interaction',
    data: {
      session_id: sessionId,
      interaction_type: interactionType,
      occurred_at: new Date().toISOString(),
      details,
    },
  });

  if (interactionQueue.length >= MAX_INTERACTION_BATCH) flushInteractions();
}

async function flushInteractions() {
  if (interactionQueue.length === 0) return;
  const batch = interactionQueue.splice(0, interactionQueue.length);
  await post('/events/batch', { events: batch });
}

/* --- impressions ----------------------------------------------------- */

/** Banner came into view. No-op without a session or an asset id - a
    bundled png is not an asset and has nothing to report against. */
export async function startImpression(assetId, { context = 'game_board', meta = {} } = {}) {
  if (!sessionId || !assetId || openImpressions.has(assetId)) return;

  /* Reserve the slot before awaiting, so a second sighting of the same
     banner cannot open a duplicate while this one is in flight. */
  openImpressions.set(assetId, null);
  shownAt.set(assetId, Date.now());

  const body = await post('/events/impression/start', {
    session_id: sessionId,
    asset_id: assetId,
    /* Board coordinates are required by the match-3 schema and meaningless
       here - the alley has no grid. They become nullable once the event
       tables are de-gridded; nothing in this file changes when they do. */
    board_x: 0,
    board_y: 0,
    started_at: new Date().toISOString(),
    impression_context: context,   // 'banner' once the enum allows it
    meta,
  });

  const id = body?.data?.impression?.id ?? null;

  if (!id) {
    openImpressions.delete(assetId);
    pendingEnd.delete(assetId);
    return;
  }

  /* The banner may already have gone while this was in flight - close it
     now that we finally have an id to close it with. */
  if (pendingEnd.has(assetId)) {
    pendingEnd.delete(assetId);
    openImpressions.delete(assetId);
    post('/events/impression/end', { impression_id: id, ended_at: new Date().toISOString() });
    return;
  }

  openImpressions.set(assetId, id);
}

/** Banner left the screen. */
export function endImpression(assetId) {
  if (!assetId || !openImpressions.has(assetId)) return;

  reportVisible(assetId);

  const id = openImpressions.get(assetId);

  if (id === null) {
    /* Start request has not come back yet. Flag it; the start handler
       closes it as soon as the id arrives. */
    pendingEnd.add(assetId);
    return;
  }

  openImpressions.delete(assetId);
  post('/events/impression/end', { impression_id: id, ended_at: new Date().toISOString() });
}

/* --- visibility heartbeat -------------------------------------------- */

/* Feeds asset_visibility_totals, the table behind the dashboard's "Top
   Assets by Visible Time". Impressions alone do not populate it - the two
   are separate paths on the backend.

   Sent ONCE, when the banner leaves, carrying the time it was actually on
   screen. The endpoint adds whatever interval_ms it is given, so this
   records the true duration rather than an estimate.

   The obvious alternative - a timer posting a fixed interval every few
   seconds - is what a periodic heartbeat normally does, and it is wrong
   for something this short-lived: it credits a whole interval for a
   partial one (a 3.6s banner was being recorded as 5s), and misses the
   asset entirely if it appears and leaves between two ticks. Sampling
   suits a sprite that sits on screen for minutes, not a banner scrolling
   past in three seconds. */
function reportVisible(assetId) {
  if (!sessionId) return;

  const start = shownAt.get(assetId);
  shownAt.delete(assetId);
  if (!start) return;

  const elapsed = Date.now() - start;
  if (elapsed < VISIBILITY_MIN_MS) return;   // below the endpoint's floor

  post('/events/visibility/heartbeat', {
    session_id: sessionId,
    visible_assets: [assetId],
    interval_ms: Math.min(elapsed, VISIBILITY_MAX_MS),
  });
}

export function getSessionId() { return sessionId; }
