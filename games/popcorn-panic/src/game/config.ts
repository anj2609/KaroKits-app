// Popcorn Panic tuning numbers, straight from design/game-brief.md. Times in ms unless named _S.

export const COLS = 7;
export const ROWS = 7;
/** Cell size in canvas units (hit area is the whole cell). */
export const CELL = 92;
/** Kernel sprite display size. */
export const KERNEL_SIZE = 80;
/** Pan frame margin around the grid. */
export const PAN_MARGIN = 16;
/** Kernel fall speed (units per second), visual. */
export const FALL_SPEED = 900;

export type KernelColor = 'red' | 'gold' | 'blue' | 'green';
/** Colours from the start of the round. */
export const START_COLORS: readonly KernelColor[] = ['red', 'blue', 'green'];
/** All colours, once gold joins. */
export const ALL_COLORS: readonly KernelColor[] = ['red', 'gold', 'blue', 'green'];
/** Round second at which gold joins. */
export const GOLD_JOINS_S = 20;

// Round timer
export const ROUND_S = 60;
/** Total round length cap, with bucket bonus time. */
export const ROUND_MAX_S = 90;

// Heat: rises 1 / T(t) per second, T(t) = max(HEAT_T_MIN, HEAT_T_START - HEAT_T_SLOPE * t)
export const HEAT_T_START = 9;
export const HEAT_T_SLOPE = 0.075;
export const HEAT_T_MIN = 4.5;
/** Wobble before a kernel at heat 1 auto-pops. */
export const WOBBLE_MS = 120;
/** Heat added to each orthogonal neighbour of a popped group. */
export const BLAST_HEAT = 0.35;
/** Delay before a blasted neighbour that reached heat 1 auto-pops (chain step + 1). */
export const CHAIN_DELAY_MS = 250;

// Visual heat thresholds (drawn by the play scene)
export const HEAT_BAR_FROM = 0.5;
export const HEAT_SHAKE_FROM = 0.8;

// Tap pop burst stagger (visual)
export const BURST_STAGGER_MS = 30;
export const BURST_MAX_MS = 300;

// Scoring
/** Tap pop of n: TAP_K * n * n. */
export const TAP_K = 5;
/** Auto-pop of n (n >= 2): AUTO_K * n; a lone auto-pop scores 0. */
export const AUTO_K = 2;
/** Chain step k >= 2: CHAIN_K * k. */
export const CHAIN_K = 20;

// Bucket
export const BUCKET_CAP = 40;
export const BUCKET_POINTS = 200;
export const BUCKET_TIME_S = 3;

// Collectibles
export type CollectKind = 'coin' | 'star' | 'ticket' | 'drink_can';
export const FLIGHT_MS = 500;
export const COLLECT_POINTS: Record<CollectKind, number> = { coin: 25, star: 50, ticket: 100, drink_can: 150 };
/** Tap pop sizes for 1 and 2 coins. */
export const COIN_ONE_N = 5;
export const COIN_TWO_N = 9;
/** Chain step that gives a star at its end. */
export const STAR_STEP = 2;
/** Chain step (or tap pop size) that gives a drink can. */
export const CAN_STEP = 4;
export const CAN_TAP_N = 12;
/** Drink can: heat rises at this speed factor for this long. */
export const CAN_SLOW_FACTOR = 0.5;
export const CAN_SLOW_MS = 5000;
/** Wave starts (round seconds): each gives a ticket and a "Wave n" banner (2, 3, 4). */
export const WAVES_S: readonly number[] = [15, 30, 45];

/** Logic sub-step: step() advances in chunks no longer than this. */
export const SUBSTEP_MS = 10;

/** Display sizes */
export const COLLECT_SIZE = 96;
export const BUCKET_SIZE = 140;

/** First-play hint length. */
export const HINT_MS = 4000;
