// Typed accessor over data/config.json (house format: snake_case keys, each tuning value
// `{ value, min, max, step }`). The file is the wire format; the game reads camelCase fields
// from `Config`. Values are clamped to their declared [min, max], so a bad edit cannot break play.
// Design source: design/game-brief.md "Rules and numbers".
import raw from '../../data/config.json';

/** One tuning value as stored in data/config.json. */
export interface Tunable { value: number; min: number; max: number; step: number }

/** Every gameplay value Lantern Slash reads. Lengths: `_h` = fraction of H, `_w` = fraction of W. */
export interface Config {
  seed: number;
  lanternSlot: number;
  hitRadiusFrac: number;
  minCutSpeed: number;
  sampleDtFloorMs: number;
  strokeIdleMs: number;
  scoreLantern: number;
  gravityH: number;
  launchSpeedMinH: number;
  launchSpeedMaxH: number;
  spawnXMinW: number;
  spawnXMaxW: number;
  driftMaxW: number;
  landingXMinW: number;
  landingXMaxW: number;
  driftRerolls: number;
  firstVolleyDelayS: number;
  rampSeconds: number;
  gapStartS: number;
  gapMinS: number;
  volleyMax: number;
  volleyStaggerS: number;
  maxObjects: number;
  lives: number;
  livesEndDelayS: number;
  halfSplitSpeedW: number;
  halfSpinDps: number;
  halfFadeS: number;
  firecrackerSlot: number;
  firecrackerHitRadiusFrac: number;
  firecrackerStartS: number;
  firecrackerPStart: number;
  firecrackerPCap: number;
  firecrackerPerVolleyMax: number;
  firecrackerEndDelayS: number;
  koiSlot: number;
  scoreKoi: number;
  koiChance: number;
  koiStartS: number;
  koiMinGapS: number;
  comboMin: number;
  comboBonusStep: number;
  maxFrameMs: number;
  lanternPool: number;
  halfPool: number;
  // Story 005 presentation and sound (design/audio/sfx-spec.md, art bible §4)
  trailSamples: number;
  trailLifeMs: number;
  trailWidthTip: number;
  trailWidthTail: number;
  trailComboMul: number;
  slashMs: number;
  particlesMax: number;
  hazardPulseHz: number;
  koiPulseHz: number; koiPulseAmp: number;
  /** Identity glow (behind the sprite) display size, x slot. */
  ringGlowScale: number;
  /** Identity rim (in front of the sprite) display size, x slot. */
  ringRimScale: number;
  sfxSliceMinGapMs: number;
  sfxMissMinGapMs: number;
  comboSfxDelayMs: number;
  fuseTickMs: number;
  buzzSliceMs: number;
  buzzComboMs: number;
  buzzMissMs: number;
  // Story 006 first-play tutorial (brief MVP feature 6)
  tutorialGravityMul: number;
  tutorialPeakH: number;
  tutorialRetossS: number;
}

type RawConfig = Record<string, unknown>;

/** Reads one tunable, clamped to its range; `fallback` when the key is missing or malformed. */
export function tunable(src: RawConfig, key: string, fallback: number): number {
  const t = src[key] as Partial<Tunable> | undefined;
  if (!t || typeof t.value !== 'number' || !Number.isFinite(t.value)) return fallback;
  const lo = typeof t.min === 'number' ? t.min : -Infinity;
  const hi = typeof t.max === 'number' ? t.max : Infinity;
  return Math.min(hi, Math.max(lo, t.value));
}

/** Maps the snake_case file to `Config`. Defaults are the brief's values. */
export function readConfig(src: RawConfig = raw as RawConfig): Config {
  const n = (key: string, fallback: number) => tunable(src, key, fallback);
  return {
    seed: typeof src.seed === 'number' ? src.seed : 1,
    lanternSlot: n('lantern_slot', 150),
    hitRadiusFrac: n('hit_radius_frac', 0.45),
    minCutSpeed: n('min_cut_speed', 900),
    sampleDtFloorMs: n('sample_dt_floor_ms', 4),
    strokeIdleMs: n('stroke_idle_ms', 120),
    scoreLantern: n('score_lantern', 1),
    gravityH: n('gravity_h', 1.6),
    launchSpeedMinH: n('launch_speed_min_h', 1.01),
    launchSpeedMaxH: n('launch_speed_max_h', 1.5),
    spawnXMinW: n('spawn_x_min_w', 0.15),
    spawnXMaxW: n('spawn_x_max_w', 0.85),
    driftMaxW: n('drift_max_w', 0.25),
    landingXMinW: n('landing_x_min_w', 0.12),
    landingXMaxW: n('landing_x_max_w', 0.88),
    driftRerolls: n('drift_rerolls', 8),
    firstVolleyDelayS: n('first_volley_delay_s', 0.6),
    rampSeconds: n('ramp_seconds', 80),
    gapStartS: n('gap_start_s', 1.6),
    gapMinS: n('gap_min_s', 0.7),
    volleyMax: n('volley_max', 6),
    volleyStaggerS: n('volley_stagger_s', 0.12),
    maxObjects: n('max_objects', 10),
    lives: n('lives', 3),
    livesEndDelayS: n('lives_end_delay_s', 0.4),
    halfSplitSpeedW: n('half_split_speed_w', 0.3),
    halfSpinDps: n('half_spin_dps', 220),
    halfFadeS: n('half_fade_s', 0.7),
    firecrackerSlot: n('firecracker_slot', 150),
    firecrackerHitRadiusFrac: n('firecracker_hit_radius_frac', 0.4),
    firecrackerStartS: n('firecracker_start_s', 30),
    firecrackerPStart: n('firecracker_p_start', 0.06),
    firecrackerPCap: n('firecracker_p_cap', 0.22),
    firecrackerPerVolleyMax: n('firecracker_per_volley_max', 2),
    firecrackerEndDelayS: n('firecracker_end_delay_s', 0.8),
    koiSlot: n('koi_slot', 170),
    scoreKoi: n('score_koi', 10),
    koiChance: n('koi_chance', 0.03),
    koiStartS: n('koi_start_s', 20),
    koiMinGapS: n('koi_min_gap_s', 15),
    comboMin: n('combo_min', 3),
    comboBonusStep: n('combo_bonus_step', 2),
    maxFrameMs: n('max_frame_ms', 100),
    lanternPool: n('lantern_pool', 12),
    halfPool: n('half_pool', 24),
    trailSamples: n('trail_samples', 10),
    trailLifeMs: n('trail_life_ms', 160),
    trailWidthTip: n('trail_width_tip', 18),
    trailWidthTail: n('trail_width_tail', 2),
    trailComboMul: n('trail_combo_mul', 1.5),
    slashMs: n('slash_ms', 150),
    particlesMax: n('particles_max', 120),
    hazardPulseHz: n('hazard_pulse_hz', 2.5),
    koiPulseHz: n('koi_pulse_hz', 0.8),
    koiPulseAmp: n('koi_pulse_amp', 0.05),
    ringGlowScale: n('ring_glow_scale', 1.6),
    ringRimScale: n('ring_rim_scale', 1.3),
    sfxSliceMinGapMs: n('sfx_slice_min_gap_ms', 40),
    sfxMissMinGapMs: n('sfx_miss_min_gap_ms', 150),
    comboSfxDelayMs: n('combo_sfx_delay_ms', 30),
    fuseTickMs: n('fuse_tick_ms', 90),
    buzzSliceMs: n('buzz_slice_ms', 12),
    buzzComboMs: n('buzz_combo_ms', 20),
    buzzMissMs: n('buzz_miss_ms', 40),
    tutorialGravityMul: n('tutorial_gravity_mul', 0.15),
    tutorialPeakH: n('tutorial_peak_h', 0.55),
    tutorialRetossS: n('tutorial_retoss_s', 0.4),
  };
}

/** The game's config, read once. */
export const config: Config = readConfig();
