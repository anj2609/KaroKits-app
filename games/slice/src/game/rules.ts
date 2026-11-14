// Lantern Slash rules: plain TypeScript, no Phaser, so Vitest runs them in Node.
// Design source: design/game-brief.md "Rules and numbers" (story 001: toss, cut, miss).
// Coordinates: game units, y grows downward; W = 720, H = 1152..1584.
import type { Config } from './config';

/** Everything that can be tossed. Story 001 spawns lanterns; 002 adds firecrackers, 003 the koi. */
export type ObjectKind = 'lantern' | 'firecracker' | 'koi';

/** The four lantern types; sprite keys are `lantern_<type>`, `lantern_<type>_left|_right`. */
export type LanternType = 'red' | 'teal' | 'gold' | 'violet';
export const LANTERN_TYPES: readonly LanternType[] = ['red', 'teal', 'gold', 'violet'];

/** Seeded random in [0, 1): gameplay never calls Math.random (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A uniformly random lantern type. */
export function pickLanternType(rng: () => number): LanternType {
  return LANTERN_TYPES[Math.min(LANTERN_TYPES.length - 1, Math.floor(rng() * LANTERN_TYPES.length))];
}

// ---- Cut test ---------------------------------------------------------------------------------

/** Squared distance from point (cx, cy) to the segment (ax, ay)-(bx, by). */
export function segmentPointDist2(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy;
  let t = len2 > 0 ? ((cx - ax) * dx + (cy - ay) * dy) / len2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const px = ax + dx * t - cx, py = ay + dy * t - cy;
  return px * px + py * py;
}

/** Sample speed in px/s between two pointer samples; dt is floored so a zero-dt sample is finite. */
export function sampleSpeed(ax: number, ay: number, bx: number, by: number, dtMs: number, floorMs: number): number {
  return Math.hypot(bx - ax, by - ay) / (Math.max(dtMs, floorMs) / 1000);
}

/** True when the segment passes within `radiusFrac` x slot of the object's centre. Slot-based, never alpha. */
export function segmentHits(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, slot: number, radiusFrac: number): boolean {
  const r = radiusFrac * slot;
  return segmentPointDist2(ax, ay, bx, by, cx, cy) <= r * r;
}

/** The brief's cut rule: the segment crosses the hit circle AND the sample is fast enough. */
export function isCut(speed: number, minSpeed: number, ax: number, ay: number, bx: number, by: number,
  cx: number, cy: number, slot: number, radiusFrac: number): boolean {
  return speed >= minSpeed && segmentHits(ax, ay, bx, by, cx, cy, slot, radiusFrac);
}

// ---- Toss physics -----------------------------------------------------------------------------

/** A toss: spawn point, horizontal speed and upward launch speed (px/s, up positive). */
export interface Toss { x0: number; y0: number; vx: number; vy0: number }

/** Upward launch speed v0 and gravity g (px/s^2): the time to fall back to the spawn height. */
export function flightTime(vy0: number, g: number): number { return (2 * vy0) / g; }

/** Height of the apex above the spawn point: v0^2 / 2g. */
export function riseHeight(vy0: number, g: number): number { return (vy0 * vy0) / (2 * g); }

/** The apex's y (game units, from the top) for a toss from y0. */
export function apexY(y0: number, vy0: number, g: number): number { return y0 - riseHeight(vy0, g); }

/** y at time t after the toss (y down). */
export function tossY(y0: number, vy0: number, g: number, t: number): number { return y0 - vy0 * t + 0.5 * g * t * t; }

/** Vertical velocity at time t (y down: negative rising, positive falling). */
export function tossVy(vy0: number, g: number, t: number): number { return -vy0 + g * t; }

/** x where the object comes back down to its spawn height. */
export function landingX(x0: number, vx: number, vy0: number, g: number): number { return x0 + vx * flightTime(vy0, g); }

/** The spawn y: just below the screen, y = H + slot/2. */
export function spawnY(h: number, slot: number): number { return h + slot / 2; }

/** Gravity in px/s^2 for a screen of height h. */
export function gravity(cfg: Pick<Config, 'gravityH'>, h: number): number { return cfg.gravityH * h; }

/**
 * Rolls a toss into `out` (no allocation): x in spawn range, launch speed in range, drift re-rolled
 * until the landing x stays within landing_x_min_w..landing_x_max_w (falls back to no drift,
 * always valid because the spawn range sits inside the landing range).
 */
export function rollToss(rng: () => number, cfg: Config, w: number, h: number, slot: number, out: Toss): Toss {
  const g = gravity(cfg, h);
  out.x0 = (cfg.spawnXMinW + rng() * (cfg.spawnXMaxW - cfg.spawnXMinW)) * w;
  out.y0 = spawnY(h, slot);
  out.vy0 = (cfg.launchSpeedMinH + rng() * (cfg.launchSpeedMaxH - cfg.launchSpeedMinH)) * h;
  const lo = cfg.landingXMinW * w, hi = cfg.landingXMaxW * w, dmax = cfg.driftMaxW * w;
  out.vx = 0;
  for (let i = 0; i < cfg.driftRerolls; i++) {
    const vx = (rng() * 2 - 1) * dmax;
    const lx = landingX(out.x0, vx, out.vy0, g);
    if (lx >= lo && lx <= hi) { out.vx = vx; break; }
  }
  return out;
}

// ---- Miss rule --------------------------------------------------------------------------------

/** Only lanterns cost a life when they fall uncut (koi, firecrackers and halves never do). */
export function costsLife(kind: ObjectKind): boolean { return kind === 'lantern'; }

/** True when an object has fallen out of play: past its apex (vy > 0) and below y = H + slot/2. */
export function isGone(vy: number, y: number, h: number, slot: number): boolean {
  return vy > 0 && y > spawnY(h, slot);
}

/** The miss rule: an uncut lantern that has fallen out of play costs a life. */
export function isMissed(kind: ObjectKind, cut: boolean, vy: number, y: number, h: number, slot: number): boolean {
  return !cut && costsLife(kind) && isGone(vy, y, h, slot);
}

// ---- Volleys (brief "Volleys"; combined into paceAt below, story 004) ---------------------------

/** Ramp r = min(t / ramp_seconds, 1). */
export function rampR(t: number, rampSeconds: number): number { return Math.min(Math.max(t / rampSeconds, 0), 1); }

/** Gap between volleys = lerp(gap_start_s, gap_min_s, r). */
export function volleyGap(r: number, cfg: Pick<Config, 'gapStartS' | 'gapMinS'>): number {
  return cfg.gapStartS + (cfg.gapMinS - cfg.gapStartS) * r;
}

/** Volley size = 1 + floor(r x (volley_max - 1)). */
export function volleySize(r: number, cfg: Pick<Config, 'volleyMax'>): number {
  return 1 + Math.floor(r * (cfg.volleyMax - 1));
}

// ---- Firecrackers (story 002; brief "Rules and numbers": Firecracker chance) --------------------

/** The kinds pickKind chooses between; a lantern may then become the koi (rollKoi, story 003). */
export type SpawnKind = 'lantern' | 'firecracker';

type FirecrackerCfg = Pick<Config, 'firecrackerStartS' | 'firecrackerPStart' | 'firecrackerPCap' | 'rampSeconds'>;

/**
 * Chance that an object is a firecracker at round time t (s): 0 before firecracker_start_s, then
 * lerp(p_start, p_cap, min((t - start) / (ramp_seconds - start), 1)).
 */
export function firecrackerChance(t: number, cfg: FirecrackerCfg): number {
  if (t < cfg.firecrackerStartS) return 0;
  const span = cfg.rampSeconds - cfg.firecrackerStartS;
  const k = span > 0 ? Math.min((t - cfg.firecrackerStartS) / span, 1) : 1;
  return cfg.firecrackerPStart + (cfg.firecrackerPCap - cfg.firecrackerPStart) * k;
}

/**
 * The kind of the volley's object number `indexInVolley` (0-based). The first object of a volley
 * is always a lantern, and a volley holds at most firecracker_per_volley_max firecrackers; only
 * when a firecracker is possible does it draw from rng (one draw).
 */
export function pickKind(rng: () => number, t: number, indexInVolley: number, crackersSoFar: number,
  cfg: FirecrackerCfg & Pick<Config, 'firecrackerPerVolleyMax'>): SpawnKind {
  if (indexInVolley <= 0 || crackersSoFar >= cfg.firecrackerPerVolleyMax) return 'lantern';
  const p = firecrackerChance(t, cfg);
  if (p <= 0) return 'lantern';
  return rng() < p ? 'firecracker' : 'lantern';
}

/** The hit-radius fraction of a kind: firecrackers use their own (tighter) radius. */
export function hitRadiusFracFor(kind: ObjectKind, cfg: Pick<Config, 'hitRadiusFrac' | 'firecrackerHitRadiusFrac'>): number {
  return kind === 'firecracker' ? cfg.firecrackerHitRadiusFrac : cfg.hitRadiusFrac;
}

/** The slot (display and hit size) of a kind. */
export function slotFor(kind: ObjectKind, cfg: Pick<Config, 'lanternSlot' | 'firecrackerSlot' | 'koiSlot'>): number {
  return kind === 'firecracker' ? cfg.firecrackerSlot : kind === 'koi' ? cfg.koiSlot : cfg.lanternSlot;
}

/** Half rotation (degrees) at age a: computed from age, never accumulated, so a pooled half starts at 0. */
export function halfAngle(spinDps: number, age: number): number { return spinDps * age; }

// ---- Pace (story 004; brief "Rules and numbers": Volleys, Firecracker chance) --------------------

/** The pace at round time t: the gap before the next volley (s), the volley's size, and each
 *  object's firecracker chance. */
export interface Pace { gap: number; size: number; crackerP: number }

type PaceCfg = Pick<Config, 'rampSeconds' | 'gapStartS' | 'gapMinS' | 'volleyMax'> & FirecrackerCfg;

/**
 * The brief's ramp as one pure function: r = min(t / ramp_seconds, 1); gap = lerp(gap_start_s,
 * gap_min_s, r); size = 1 + floor(r x (volley_max - 1)); crackerP = firecrackerChance(t).
 * Writes into `out` when given (no allocation in update()).
 */
export function paceAt(t: number, cfg: PaceCfg, out: Pace = { gap: 0, size: 0, crackerP: 0 }): Pace {
  const r = rampR(t, cfg.rampSeconds);
  out.gap = volleyGap(r, cfg);
  out.size = volleySize(r, cfg);
  out.crackerP = firecrackerChance(t, cfg);
  return out;
}

/**
 * The frame's dt in seconds, clamped to max_frame_ms: a long frame (a stall, or the first frame
 * after the hub wakes the loop) can never advance the round clock by more than one short step, so
 * t counts only time the round was actually running.
 */
export function frameDt(deltaMs: number, cfg: Pick<Config, 'maxFrameMs'>): number {
  return Math.min(Math.max(deltaMs, 0), cfg.maxFrameMs) / 1000;
}

// ---- Koi (story 003; brief "Rules and numbers": Koi) -------------------------------------------

type KoiCfg = Pick<Config, 'koiChance' | 'koiStartS' | 'koiMinGapS'>;

/** True when a koi may spawn at t: from koi_start_s, and at least koi_min_gap_s after the last
 *  koi (`lastKoiT` < 0 means none yet this round). */
export function koiAllowed(t: number, lastKoiT: number, cfg: KoiCfg): boolean {
  if (t < cfg.koiStartS) return false;
  return lastKoiT < 0 || t - lastKoiT >= cfg.koiMinGapS;
}

/** Whether a non-firecracker object becomes the koi: koi_chance, only while koiAllowed (draws
 *  from rng only then, so a seed's early rounds stay the same). */
export function rollKoi(rng: () => number, t: number, lastKoiT: number, cfg: KoiCfg): boolean {
  return koiAllowed(t, lastKoiT, cfg) && rng() < cfg.koiChance;
}

/** Points for cutting a kind (firecrackers pay nothing: they end the run). */
export function cutScore(kind: ObjectKind, cfg: Pick<Config, 'scoreLantern' | 'scoreKoi'>): number {
  return kind === 'koi' ? cfg.scoreKoi : kind === 'lantern' ? cfg.scoreLantern : 0;
}

// ---- Stroke and combo (story 003; brief "Rules and numbers": Stroke, Combo) ----------------------

/** Combo bonus for n cuts in one stroke: combo_bonus_step x (n-2)(n-1)/2 when n >= combo_min, else 0
 *  (n=3: 2, 4: 6, 5: 12, 6: 20 at step 2). */
export function comboBonus(n: number, cfg: Pick<Config, 'comboBonusStep' | 'comboMin'>): number {
  if (n < cfg.comboMin || n < 2) return 0;
  return (cfg.comboBonusStep * (n - 2) * (n - 1)) / 2;
}

/**
 * The stroke state machine. Phases and transitions (anything else leaves the stroke unchanged):
 *
 * | From   | Event                                         | To     | Effect                       |
 * |--------|-----------------------------------------------|--------|------------------------------|
 * | idle   | begin (pointer down) or fast sample           | active | n = 0, cracker = false       |
 * | active | fast sample (speed >= min_cut_speed)          | active | lastFastMs = now             |
 * | active | cut (lantern/koi)                             | active | n += 1                       |
 * | active | cut (firecracker)                             | active | cracker = true               |
 * | active | idle: now - lastFastMs > stroke_idle_ms       | idle   | pay comboBonus(n), 0 if cracker |
 * | active | end (pointer up, pause, run over)             | idle   | pay comboBonus(n), 0 if cracker |
 */
export type StrokePhase = 'idle' | 'active';

/** One stroke's data (reused for the whole round, never reallocated). */
export interface Stroke { phase: StrokePhase; n: number; cracker: boolean; lastFastMs: number }

/** A fresh, idle stroke. */
export function newStroke(): Stroke { return { phase: 'idle', n: 0, cracker: false, lastFastMs: 0 }; }

/** idle -> active (also restarts an active stroke's count; callers end it first). */
export function strokeBegin(s: Stroke, nowMs: number): void {
  s.phase = 'active'; s.n = 0; s.cracker = false; s.lastFastMs = nowMs;
}

/** A fast sample: starts a stroke when idle, and keeps an active one alive. */
export function strokeFast(s: Stroke, nowMs: number): void {
  if (s.phase === 'idle') strokeBegin(s, nowMs);
  s.lastFastMs = nowMs;
}

/** A cut in the active stroke: lanterns and koi count toward n; a firecracker voids the bonus. */
export function strokeCut(s: Stroke, kind: ObjectKind): void {
  if (s.phase !== 'active') return;
  if (kind === 'firecracker') s.cracker = true; else s.n++;
}

/** True when the active stroke has stayed under min_cut_speed for longer than stroke_idle_ms. */
export function strokeIdle(s: Stroke, nowMs: number, cfg: Pick<Config, 'strokeIdleMs'>): boolean {
  return s.phase === 'active' && nowMs - s.lastFastMs > cfg.strokeIdleMs;
}

/** active -> idle: returns the bonus to pay (0 when the stroke cut a firecracker, or was idle). */
export function strokeEnd(s: Stroke, cfg: Pick<Config, 'comboBonusStep' | 'comboMin'>): number {
  if (s.phase !== 'active') return 0;
  const bonus = s.cracker ? 0 : comboBonus(s.n, cfg);
  s.phase = 'idle'; s.n = 0; s.cracker = false;
  return bonus;
}
