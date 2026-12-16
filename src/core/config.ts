// All distances are in world units. The renderer scales the world so the
// outer ring always fits on screen.

export const RING_RADII = [92, 142, 192, 242] as const;
export const RING_COUNT = RING_RADII.length;
/** Closer to the star = riskier = worth more. */
export const RING_MULTIPLIER = [3, 2, 1, 1] as const;
export const START_RING = 2;

export const SHIP_RADIUS = 7;
export const SHARD_RADIUS = 6;
export const SHARD_COUNT = 3;

/** Ship moves at constant linear speed, so inner rings feel faster. */
export const BASE_SPEED = 150;
export const MAX_SPEED = 290;
export const SPEED_RAMP = 1.6; // units/s gained per second survived
export const SHIFT_SPEED = 560; // radial speed while hopping rings

export const COMBO_WINDOW = 3;
export const MAX_COMBO = 8;
export const SHARD_POINTS = 10;

/** Hop off a ring just before a rock gets you and it pays out. */
export const NEAR_MISS_POINTS = 15;
export const NEAR_MISS_WINDOW = 0.45;

export const DEBRIS_WARMUP = 0.9;
export const DEBRIS_FADE = 0.45;
export const DEBRIS_SAFE_ANGLE = 1.25; // never spawn this close to the ship
export const DEBRIS_REACTION_TIME = 0.8;
export const DEBRIS_PASS_MARGIN = 0.35;

export const FLARE_FIRST_AT = 22;
export const FLARE_GAP: readonly [number, number] = [17, 25];
export const FLARE_WARNING = 1.8;
export const FLARE_BURN = 1.3;
