// Typed accessor for data/config.json (brief: "## Tuning knobs"). The file keeps snake_case keys,
// each knob an object { value, min, max, step }; code reads camelCase numbers (the .value).
import raw from '../../data/config.json';

/** One tuning knob as stored in data/config.json. */
export interface Knob { value: number; min: number; max: number; step: number }

/** Every gameplay knob the rules read, as plain numbers (each knob's `.value`). */
export interface RulesConfig {
  spawnIntervalStart: number;
  spawnIntervalSlope: number;
  spawnIntervalMin: number;
  riseSpeedStart: number;
  riseSpeedSlope: number;
  riseSpeedMax: number;
  riseSpeedJitter: number;
  balloonHitRadius: number;
  balloonDrawSize: number;
  ringRadius: number;
  ringWidth: number;
  spawnMarginX: number;
  swayAmplitude: number;
  swayFrequency: number;
  goldenChance: number;
  goldenMinGap: number;
  goldenPitySpawns: number;
  goldenMinElapsed: number;
  goldenSpeedMult: number;
  scoreNormal: number;
  scoreGolden: number;
  missesMax: number;
  ringColorCount: number;
  firstSpawnDelay: number;
  tutorialSpeed: number;
  tutorialHoverY: number;
  maxStepDt: number;
}

/** The whole config: the rules' knobs plus the default run seed. */
export interface GameConfig extends RulesConfig { seed: number }

const camel = (s: string) => s.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

/**
 * Converts a raw config object (snake_case keys, `{ value, ... }` knobs) to a GameConfig.
 * Throws if a knob the rules need is missing, so a bad edit fails at start, not mid-run.
 */
export function readConfig(src: Record<string, unknown>): GameConfig {
  const out: Record<string, number> = {};
  for (const [key, v] of Object.entries(src)) {
    if (typeof v === 'number') out[camel(key)] = v;
    else if (v && typeof (v as Knob).value === 'number') out[camel(key)] = (v as Knob).value;
  }
  for (const k of REQUIRED) if (typeof out[k] !== 'number') throw new Error(`config: missing ${k}`);
  return out as unknown as GameConfig;
}

const REQUIRED: (keyof GameConfig)[] = [
  'seed', 'spawnIntervalStart', 'spawnIntervalSlope', 'spawnIntervalMin', 'riseSpeedStart',
  'riseSpeedSlope', 'riseSpeedMax', 'riseSpeedJitter', 'balloonHitRadius', 'balloonDrawSize',
  'ringRadius', 'ringWidth', 'spawnMarginX', 'swayAmplitude', 'swayFrequency', 'goldenChance',
  'goldenMinGap', 'goldenPitySpawns', 'goldenMinElapsed', 'goldenSpeedMult', 'scoreNormal',
  'scoreGolden', 'missesMax', 'ringColorCount', 'firstSpawnDelay', 'tutorialSpeed',
  'tutorialHoverY', 'maxStepDt',
];

/** The game's config, read once from data/config.json. Treat as read-only. */
export const CONFIG: Readonly<GameConfig> = Object.freeze(readConfig(raw as Record<string, unknown>));
