// Drive-In Convoy tuning, straight from the brief.

export const CELL = 104;          // lot cell, units
export const CAR_SIZE = 96;       // sprite drawn inside the cell
export const SLOT_SIZE = 96;      // exit-road slot
export const SLOT_GAP = 8;
export const QUEUE_SLOTS = 6;
export const LEVEL_COUNT = 15;
export const SESSION_SECONDS = 60; // = data/config.json session_seconds

export const BUMP_MS = 180;
export const CAR_SPEED = 900;     // units per second, ease-in
export const ROAD_SLIDE_MS = 300; // from leaving the lot to the road slot
export const DROP_FLY_MS = 600;   // popcorn / coin fly to the HUD after this

export const POINTS_PER_CAR = 10;    // x convoy size, for each car
export const POPCORN_BONUS = 20;     // convoy of 2+
export const COIN_BONUS = 50;        // convoy of 3+
export const TIME_BONUS_PER_SEC = 5;
export const STAR2_SECONDS = 15;
export const STAR3_SECONDS = 30;
export const SHAKE_CONVOY = 4;       // screen shake on convoys of this size or more

export const MAX_FILL = 0.65;
export const MAX_CARS = 36;
export const SAME_COLOUR_CHANCE = 0.75;
export const NEIGHBOUR_CELL_CHANCE = 0.95;   // generator: pick a cell beside a placed car
export const NEIGHBOUR_FACING_CHANCE = 0.95; // generator: prefer a facing a neighbour already has

/** Solver: a quick player taps once every this many ms. */
export const SOLVER_TAP_MS = 1000;
export const SOLVER_NODE_BUDGET = 40000;
export const GEN_ATTEMPTS = 80;

export const COLOR_NAMES = ['red', 'blue', 'yellow', 'green', 'purple'] as const;
