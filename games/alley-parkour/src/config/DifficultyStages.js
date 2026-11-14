/* =====================================================================
   Tiered, data-driven difficulty.

   The brief calls for this to be pure data so the game can be rebalanced
   without touching code. DifficultyManager picks the highest stage whose
   threshold the player has passed - add, remove, or retune rows here and
   nothing else in the codebase needs to change.

   FIELDS
   `scrollSpeed`  terminal descent speed in px/s. The walls have no
                  friction, so this is the only speed in the game and it
                  is what the player reads as pace.
   `jumpSpeedX`   how fast the runner crosses the alley. This MUST rise
                  with scrollSpeed. The player sees 870px of alley below
                  them, so at 1100px/s an obstacle is only 0.79s away -
                  and a crossing at the old fixed 900px/s ate 0.53s of
                  that. Beyond ~1100 the game became literally
                  unsurvivable. Scaling the jump keeps the ramp honest
                  and makes the controls feel sharper as things speed up.
   `obstacleGap`  spacing in px of DEPTH, not seconds, so it stays honest
                  during the sponsored slow-mo.
   `doubleChance` odds of a second obstacle on the opposite wall.

   Thresholds run 5/10/15/20 then every 10, so the early ramp is steady
   and the late game keeps climbing instead of flat-lining.
   ===================================================================== */

export const STAGES = [
  {
    level: 0,
    scrollSpeed: 620,
    jumpSpeedX: 900,
    obstacleGap: 900,
    obstacleJitter: 180,
    doubleChance: 0,
    pickupGap: 1600,
  },
  {
    level: 5,
    scrollSpeed: 700,
    jumpSpeedX: 950,
    obstacleGap: 820,
    obstacleJitter: 165,
    doubleChance: 0.06,
    pickupGap: 1700,
  },
  {
    level: 10,
    scrollSpeed: 790,
    jumpSpeedX: 1000,
    obstacleGap: 750,
    obstacleJitter: 150,
    doubleChance: 0.12,
    pickupGap: 1800,
  },
  {
    level: 15,
    scrollSpeed: 870,
    jumpSpeedX: 1060,
    obstacleGap: 690,
    obstacleJitter: 135,
    doubleChance: 0.18,
    pickupGap: 1900,
  },
  {
    level: 20,
    scrollSpeed: 950,
    jumpSpeedX: 1120,
    obstacleGap: 630,
    obstacleJitter: 120,
    doubleChance: 0.24,
    pickupGap: 2000,
  },
  {
    level: 30,
    scrollSpeed: 1050,
    jumpSpeedX: 1200,
    obstacleGap: 570,
    obstacleJitter: 105,
    doubleChance: 0.30,
    pickupGap: 2100,
  },
  {
    level: 40,
    scrollSpeed: 1150,
    jumpSpeedX: 1280,
    obstacleGap: 520,
    obstacleJitter: 95,
    doubleChance: 0.34,
    pickupGap: 2200,
  },
  {
    level: 50,
    scrollSpeed: 1250,
    jumpSpeedX: 1360,
    obstacleGap: 480,
    obstacleJitter: 85,
    doubleChance: 0.38,
    pickupGap: 2300,
  },
  {
    level: 60,
    scrollSpeed: 1350,
    jumpSpeedX: 1440,
    obstacleGap: 440,
    obstacleJitter: 75,
    doubleChance: 0.42,
    pickupGap: 2400,
  },
];

/** Highest stage the player has reached. */
export function stageForLevel(level) {
  let matched = STAGES[0];
  for (const stage of STAGES) {
    if (level >= stage.level && stage.level >= matched.level) matched = stage;
  }
  return matched;
}
