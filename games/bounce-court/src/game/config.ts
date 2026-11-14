// Bounce Court tuning: a typed accessor over data/config.json (design/game-brief.md, "Rules and
// numbers"). The file is snake_case, each knob { value, min, max, step }; code reads camelCase.
// Rules never import the default config themselves: they take a Config, so tests inject overrides.
//
// Units: px (canvas, W = 720, y down), seconds, px/s, px/s^2, degrees (angle_min only).
//   gravity            ball gravity, px/s^2
//   ball_r             ball radius (sprite drawn at 2 * ball_r)
//   swipe_min          dead zone: shorter swipes do nothing, px
//   speed_min/max      launch speed clamp, px/s; speed_per_px: px/s gained per px of swipe
//   angle_min          launch angle clamp from horizontal, degrees ([angle_min, 180 - angle_min])
//   rim_half/rim_pt_r  rim points at hx +- rim_half, each a circle of radius rim_pt_r
//   board_gap/above/below  backboard segment at hx + s(rim_half + board_gap), ry - above .. ry + below
//   net_depth/net_drag net sensor depth below the rim, velocity factor per step inside it
//   *_bounce/friction  restitution of normal velocity / factor on tangential velocity at contact
//   dt                 fixed physics step (1/120 s); max_steps_per_frame caps catch-up steps
//   floor_margin       floor_y = H - floor_margin; hud_bottom + hud_gap: top limit of the backboard
//   rest_speed/rest_time, shot_timeout  miss rules; reset_delay  basket -> next placement, s
//   over_delay         miss -> game-over screen, s; vibrate_*  vibration ms per outcome
//   pts_*/combo_*/combo_step/mult_max  scoring (see scoreBasket)
//   ramp_shots, dx_*, h_*, hoop_x_near/far, ball_x_margin, breather_every  placement ramp
//   slide_*            sliding hoop: from, ramp, chance, amplitude px, period s, edge and ball clearance px
//   clear              solver: apex height above the rim for the seed arc, px
//   reroll_max         placement rerolls before a breather spot
//   solver_angle_step/solver_speed_step  solver grid, degrees / px/s

import raw from '../../data/config.json';

/** One tuning value as stored in data/config.json. */
export interface Knob {
  value: number;
  min: number;
  max: number;
  step: number;
}

/** Every knob key in data/config.json (snake_case). Order is irrelevant. */
export const CONFIG_KEYS = [
  'gravity', 'ball_r', 'swipe_min', 'speed_min', 'speed_max', 'speed_per_px', 'angle_min',
  'rim_half', 'rim_pt_r', 'board_gap', 'board_above', 'board_below', 'net_depth', 'net_drag',
  'rim_bounce', 'board_bounce', 'floor_bounce', 'friction', 'dt', 'max_steps_per_frame',
  'floor_margin', 'hud_bottom', 'hud_gap', 'rest_speed', 'rest_time', 'shot_timeout',
  'reset_delay', 'over_delay', 'vibrate_basket', 'vibrate_swish', 'vibrate_miss',
  'pts_basket', 'pts_swish', 'combo_basket', 'combo_swish', 'combo_step', 'mult_max',
  'ramp_shots', 'hoop_x_near', 'hoop_x_far', 'ball_x_margin',
  'dx_lo0', 'dx_lo1', 'dx_hi0', 'dx_hi1', 'h_lo0', 'h_lo1', 'h_hi0', 'h_hi1',
  'breather_every', 'slide_from', 'slide_ramp', 'slide_p0', 'slide_p1', 'slide_a0', 'slide_a1',
  'slide_period0', 'slide_period1', 'slide_edge', 'slide_clear', 'clear', 'reroll_max',
  'solver_angle_step', 'solver_speed_step',
] as const;

/** A snake_case key as camelCase, at the type level. */
type Camel<S extends string> = S extends `${infer A}_${infer B}` ? `${A}${Capitalize<Camel<B>>}` : S;

/** The snake_case keys of data/config.json. */
export type ConfigKey = (typeof CONFIG_KEYS)[number];

/** The game's tuning, camelCase, values only. */
export type Config = { readonly [K in ConfigKey as Camel<K>]: number };

/** `ball_r` -> `ballR`, `dx_lo0` -> `dxLo0`. */
export function camelKey(k: string): string {
  return k.replace(/_([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
}

function isKnob(v: unknown): v is Knob {
  return typeof v === 'object' && v !== null && typeof (v as Knob).value === 'number';
}

/**
 * Builds a Config from a config.json-shaped source (default: data/config.json), then applies
 * `overrides` (camelCase). Throws if a knob in CONFIG_KEYS is missing from the source.
 */
export function makeConfig(
  overrides: Partial<Config> = {},
  source: Record<string, unknown> = raw as Record<string, unknown>,
): Config {
  const out: Record<string, number> = {};
  for (const k of CONFIG_KEYS) {
    const knob = source[k];
    if (!isKnob(knob)) throw new Error(`data/config.json: missing knob "${k}"`);
    out[camelKey(k)] = knob.value;
  }
  for (const [k, v] of Object.entries(overrides)) if (typeof v === 'number') out[k] = v;
  return out as unknown as Config;
}

/** The knob record (value, min, max, step) for a key, for a tweak panel. */
export function knob(key: ConfigKey, source: Record<string, unknown> = raw as Record<string, unknown>): Knob {
  const v = source[key];
  if (!isKnob(v)) throw new Error(`data/config.json: missing knob "${key}"`);
  return v;
}

/** The shipped tuning (data/config.json, no overrides). Scenes use this; rules take a Config. */
export const config: Config = makeConfig();
