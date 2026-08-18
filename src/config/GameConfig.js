/* =====================================================================
   ALLEY PARKOUR - core world constants.

   The runner DESCENDS: gravity works with the player, not against them.
   The world therefore scrolls UPWARD (things below rush up past you),
   and the runner is parked in the UPPER third of the screen so most of
   the viewport shows what is coming at them from below.
   ===================================================================== */

/* ---------------------------------------------------------------------
   RESOLUTION

   Width is FIXED at 720 and height FLEXES to the device.

   That split is deliberate. Width is the gameplay-critical axis - it sets
   the wall positions and therefore how far a wall-jump travels - so it
   has to be identical everywhere or the game is a different game on every
   handset. Height is not critical, so letting it flex means the canvas
   matches the phone's real aspect ratio and there are no black bars.

   Phones vary far more than people expect: 16:9 older handsets, 19.5:9
   iPhones, 20:9 and 21:9 Androids. A single fixed 720x1280 would
   letterbox heavily on all the tall ones.

   Clamped at both ends so a tablet or a folded foldable cannot produce an
   absurd viewport. Computed once at load: a browser window resized after
   boot keeps its original layout until reload, which is fine for a game
   that ships locked to portrait.
   --------------------------------------------------------------------- */
export const W = 720;

const ASPECT_MIN = 16 / 9;      // 1.778 - oldest phones we support
const ASPECT_MAX = 21 / 9;      // 2.333 - tallest

/** The viewport's live height:width ratio, unclamped. */
export function currentAspect() {
  if (typeof window === 'undefined' || !window.innerWidth) return ASPECT_MIN;
  return window.innerHeight / window.innerWidth;
}

/* The aspect this session's layout was built for. main.js compares the
   live value against it and reloads if the viewport changes SHAPE, so a
   stale canvas can't sit letterboxed inside a differently-shaped window. */
export const designAspect = currentAspect();

export const H = Math.round(
  W * Math.min(Math.max(designAspect, ASPECT_MIN), ASPECT_MAX),
);

export const WALL = {
  thickness: 96,          // px of solid wall on each side
  get leftInner() { return this.thickness; },
  get rightInner() { return W - this.thickness; },
};

/* The runner sits a FIXED DISTANCE ABOVE THE BOTTOM edge, not at a
   percentage of height. That difference matters for fairness: the gap
   between the runner and the bottom of the screen is the player's
   warning time, so pinning it to a percentage would hand taller phones a
   longer look at incoming obstacles. Anchoring to the bottom keeps the
   reaction window identical on every device, and the extra height on
   tall phones simply shows more of the alley already fallen past. */
const REACTION_DISTANCE = 870;  // px of alley visible below the runner

export const RUNNER = {
  anchorY: Math.max(H - REACTION_DISTANCE, H * 0.22),
  scale: 2.6,
  bodyW: 56,              // collision box, matched to the visible character
  bodyH: 104,

  /* Measured opaque bounds inside the 96x64 frame, not guessed - the
     character sits at x[37..56] with 39px of empty padding on its
     wall side. Positioning by frame centre therefore left a visible gap
     between the character's back and the wall. These two numbers are
     what pin it flush instead.

     Re-measure if the art is ever swapped: the pack is not centred and
     other packs will not share these offsets. */
  artFrameW: 96,
  artCenterX: 47,         // centre of the character within the frame
  artEdgeX: 57,           // its wall-side edge, exclusive

  /* No wall friction: gravity applies whether clinging or airborne, so
     there is ONE descent model and the walls never slow you down. Speed
     is therefore set entirely by the difficulty stage's terminal cap. */
  fallGravity: 2100,      // px/s^2, always on
  startSpeedFactor: 0.45, // fraction of terminal to begin a run at
  /* Purely horizontal: the push-off never alters vertical speed, so a
     tap steers without costing descent momentum. */
  jumpSpeedX: 900,        // px/s horizontal launch toward the other wall

  /* Per-animation display scale, keyed by texture. The character is being
     migrated one animation at a time from tiny 96x64 pixel-art frames to
     much higher-resolution non-pixel art, and the two need very different
     scale factors to land on the SAME on-screen size (~52x158).

     Do not "fix" this by shrinking new art down to 96x64 before loading -
     that was tried and is exactly what caused the new character to look
     blurred and pixelated at once: a 61px-tall texture stretched to 2.6x
     has nowhere near enough source detail, and upscaling a tiny source
     never looks clean no matter the filter mode. A large source scaled
     DOWN a little, instead, is what actually looks crisp - so each new
     animation should be loaded near its native resolution and given its
     own (smaller) entry here rather than being pre-shrunk.

     Falls back to `scale` for any key not listed, i.e. every animation
     still on the original pixel-art pack. */
  animScale: {
    /* Pushed well above the value that reproduces `wallReach` exactly
       (~0.72 for this asset) because the new character is meant to read
       as noticeably bigger, and `wallReach` is tuned to the OLD pack's
       narrower silhouette - it stays fixed here rather than being
       recalculated per texture. The tradeoff: at this scale the new
       character's back sits a handful of px off the wall face instead of
       flush, since it is being scaled up around an anchor sized for a
       thinner character. Revisit once every animation is replaced and
       the anchor itself can be re-derived for the new design instead of
       inherited from the old one. */
    wall_slide: 0.93,

    /* Same cell geometry and scale as wall_slide (reused exactly, not
       just similar) - this animation never touches a wall, so there is
       no anchor/wallReach concern here at all, only keeping the
       character's size consistent through the jump -> fall -> land
       sequence the player sees as one continuous motion. */
    fall: 0.93,

    /* Lower than wall_slide/fall on purpose - at 0.93 (the value that
       exactly reproduces wallReach for this frame cell) the rotating
       turn-to-camera poses read as visually bulkier than the profile
       frames either side of them, so the whole 5-frame animation is
       scaled down together instead. That means frame 1 (still at the
       wall) no longer lands exactly on the wallReach anchor - a small,
       deliberate tradeoff, and much less noticeable here than it would
       be on a held pose like wall_slide, since this one only plays for a
       fraction of a second mid-leap. */
    wall_jump: 0.72,

    /* This one has the widest size range of any animation - the frame
       cell (480x310) was sized around the tallest, widest pose (standing,
       mid kick), and by the last few frames the character is lying flat,
       barely a fifth that height. None of it is resized (same reasoning
       as wall_stick/wall_jump: resizing a collapse sequence to a common
       height would grotesquely distort the flat poses), so the visual
       "shrinking" as the character falls is entirely the pose changing,
       not the art being scaled down.

       Scale is picked first (to size the standing pose sensibly against
       the rest of the character), and the cell geometry is THEN solved
       around it - unlike wall_jump, this reproduces wallReach exactly
       (26px) for frame 1, where the collision that triggers this actually
       happens (death only fires while CLINGING). No anchor compromise
       needed here. */
    death: 0.5,
  },

  /* --- derived: how long a wall-to-wall switch actually takes ---

     The spawner needs these. Two obstacles on OPPOSITE walls are only
     dodgeable if the vertical gap between them exceeds the depth the
     world travels while the runner is mid-crossing. Hardcoding a gap
     that "looks about right" produces patterns that are physically
     impossible to survive, so the spawner derives its minimum from
     these instead. */
  get wallReach() { return (this.artEdgeX - this.artCenterX) * this.scale; },
  get crossDistance() {
    return (WALL.rightInner - this.wallReach) - (WALL.leftInner + this.wallReach);
  },
  /* Takes the jump speed as an argument rather than reading the constant,
     because it now varies per difficulty stage. */
  crossSecondsAt(jumpSpeedX) { return this.crossDistance / jumpSpeedX; },
};

/* Score is depth descended. One "level" per this many px of depth.

   A level must be comfortably longer than the obstacle spacing, or the
   banners that mark it arrive more often than the hazards themselves.
   At 250 a level runs ~4.8s and fits ~3 obstacles at stage 0, and the
   sponsored beat lands every ~19s rather than every 8. */
export const SCORING = {
  pxPerPoint: 12,
  pointsPerLevel: 250,
};

export const OBSTACLE = {
  /* Collision box - deliberately a little smaller than the drawn art, so
     a clipped corner of a pipe does not read as an unfair death. */
  bodyW: 118,
  bodyH: 126,

  /* Rendered footprint. Artwork is scaled to this, so the source PNGs can
     be any resolution - but the ASPECT must match or they distort. The
     obstacle art is 181x192 (0.943), hence this ratio.

     Sized against the runner, who is 146px tall on screen. At 106 tall
     these read as scenery rather than hazards; at 170 they dwarfed him
     and the alley felt cramped. 138 sits just under his height, which
     reads as a real obstacle without overwhelming the character. */
  drawW: 130,
  drawH: 138,

  /* Tuned so ~13px of art tucks behind the wall face - without that
     overlap the obstacles float in the alley instead of looking bolted on. */
  protrusion: 104,
};

/* =====================================================================
   Backdrop parallax.

   The city is ONE large static vista, drawn once and never repeated. An
   earlier version tiled it vertically so it would scroll with the world,
   which was wrong twice over: a skyline repeating up the screen reads as
   a stack of cities rather than as distance, and something that far away
   should barely move at all while you descend.

   So there is no vertical movement. The only parallax is a slight
   horizontal slide keyed to which wall the runner is on, nearer bands
   sliding further. The runner only moves sideways by tapping, so the
   game's single input is what drives the whole effect.

   The source is 576x324 (16:9), same native size as the old pixel pack.
   It is NOT stretched to fill the screen height any more - the new art
   is smooth-shaded rather than pixel art, and a ~4-5x stretch (this
   canvas runs far taller than 324px) blurred it badly. Every layer stays
   near its native size instead.

   The buildings layers share ONE bottom baseline instead of being
   stacked at staggered top positions - that earlier approach left each
   layer's own flat solid ground-fill colour showing as an ugly plain
   band above the next layer, since offsetting from the top just moves
   where that solid fill sits rather than revealing anything behind it.

   Anchoring every buildings layer to the same bottom edge and scaling
   the nearer ones larger is how real layered skylines work: they all
   sit on the same "ground", the nearer layer is bigger and drawn on
   top, and the farther layer still comes through in the gaps between
   its buildings and above its roofline - true silhouette negative
   space, not a staggered offset trick.

   The sky behind all of them is generated in code (see
   art/SkyBackdrop.js), not loaded - a flat gradient has no fine detail
   to blur regardless of scale, which sidesteps the whole
   source-resolution problem the loaded layers have to work around. It's
   wired up directly in AlleyScroller rather than through BACKDROP.layers
   below, since it needs no shiftX/scale tuning of its own.
   ===================================================================== */
export const SRC_BACKDROP = { w: 576, h: 324 };

export const BACKDROP = {
  layers: [
    /* Buildings layers all share the bottom edge as their anchor - see
       the comment above. Scale increases toward the nearest layer, not
       for realism so much as so each nearer layer is drawn bigger and on
       top, the way foreground always reads as closer. */
    { key: 'city_2', shiftX: 6, y: H, originY: 1, scale: 1.5 },   // farthest
    { key: 'city_3', shiftX: 13, y: H, originY: 1, scale: 1.8 },
    { key: 'city_4', shiftX: 22, y: H, originY: 1, scale: 2.1 },
    { key: 'city_5', shiftX: 34, y: H, originY: 1, scale: 2.5 },  // nearest
  ],

  /* How fast the bands ease toward the runner's side. Instant tracking
     reads as the background snapping on every tap; easing makes it feel
     like distance. */
  shiftLerp: 3.5,
};

/* =====================================================================
   LEVEL BANNERS - the cloth strung across the alley.

   Everything an artist needs to target lives here. The art is stretched
   to these exact sizes, so authoring at a different aspect ratio will
   distort it.

   The artwork spans the full 528px alley and carries its own ropes, so
   the game draws no hardware of its own.

   The level number on the regular banner is drawn by the GAME, never
   baked in - so that artwork needs clear space in the middle. The
   sponsored banner is the opposite: fully finished art, nothing drawn
   over it.
   ===================================================================== */
export const BANNER = {
  regular: {
    h: 132,
    drawText: true,     // artwork is blank; the game writes "LEVEL N"

    /* +12, not 0. The cloth sags: measured across the text zone its
       centre sits at y=155 of the 264px artwork, 23px below the image's
       own midpoint. Centring the text on the IMAGE therefore floats it
       above the cloth it is supposed to sit on. This centres it on the
       CLOTH instead. Re-measure if the banner art changes. */
    titleY: 12,
    titleSize: 52,
    /* Dark brown, picked to match the cloth's own outline. The cloth is
       cream, so the white used elsewhere in the UI would be invisible
       here - text colour has to follow the artwork. */
    titleColor: '#4a3728',
  },

  sponsored: {
    h: 210,
    /* Fully self-contained artwork - level number AND sponsor name are
       part of the image, so the game writes nothing over it. Swapping
       sponsor therefore means swapping this PNG, not editing a string. */
    drawText: false,
  },

  /** Full alley span - the artwork reaches wall to wall. */
  get clothW() { return WALL.rightInner - WALL.leftInner; },
};

/* =====================================================================
   HUD bar - score and coins, across the top.

   Generated rather than loaded (see art/HudBar.js). The kit's panel art
   was a 31x64 nine-slice source being stretched nearly 10x wide, which
   is why it looked soft. Drawing it at exactly the size it is displayed
   means no resampling at all.

   `topMargin` clears notches and status bars on tall phones.
   ===================================================================== */
export const HUD = {
  barW: 620,
  barH: 96,
  radius: 28,
  topMargin: 34,
  get barY() { return this.topMargin + this.barH / 2; },
};

export const PICKUP = {
  size: 64,
  magnetRadius: 320,
  magnetPullSpeed: 900,
  magnetDurationMs: 6000,
};
