import {
  BASE_SPEED,
  COMBO_WINDOW,
  DEBRIS_FADE,
  DEBRIS_PASS_MARGIN,
  DEBRIS_REACTION_TIME,
  DEBRIS_SAFE_ANGLE,
  DEBRIS_WARMUP,
  FLARE_BURN,
  FLARE_FIRST_AT,
  FLARE_GAP,
  FLARE_WARNING,
  MAX_COMBO,
  MAX_SPEED,
  NEAR_MISS_POINTS,
  NEAR_MISS_WINDOW,
  RING_COUNT,
  RING_MULTIPLIER,
  RING_RADII,
  SHARD_COUNT,
  SHARD_POINTS,
  SHARD_RADIUS,
  SHIFT_SPEED,
  SHIP_RADIUS,
  SPEED_RAMP,
  START_RING,
} from './config';
import { TAU, angleBetween, approach, clamp, distance, polar, signedAngle, wrapAngle, type Vec } from './math';
import { createRng, int, range, type Rng } from './rng';

export interface Ship {
  ring: number;
  radius: number;
  angle: number;
  /** the ring we last hopped off and when, for near misses */
  prevRing: number;
  hopAt: number;
}

export interface Shard {
  id: number;
  ring: number;
  angle: number;
  age: number;
}

export type DebrisStage = 'warming' | 'active' | 'fading';

export interface Debris {
  id: number;
  ring: number;
  angle: number;
  /** radians per second; negative = coming at the ship */
  omega: number;
  size: number;
  stage: DebrisStage;
  timer: number;
  life: number;
  /** signed angle from the ship last step, to spot when it goes past */
  rel: number;
  missed: boolean;
}

export type FlarePhase = 'idle' | 'warning' | 'burning';

export interface Flare {
  phase: FlarePhase;
  timer: number;
  /** highest ring index the flare reaches (inclusive) */
  reach: number;
}

export type GameEvent =
  | { type: 'shift'; dir: -1 | 1 }
  | { type: 'collect'; pos: Vec; points: number; combo: number }
  | { type: 'near-miss'; pos: Vec; points: number }
  | { type: 'flare-warning'; reach: number }
  | { type: 'flare-burn'; reach: number }
  | { type: 'debris-burned'; pos: Vec }
  | { type: 'death'; pos: Vec; cause: 'debris' | 'flare' };

export interface Game {
  time: number;
  score: number;
  combo: number;
  comboTimer: number;
  alive: boolean;
  ship: Ship;
  shards: Shard[];
  debris: Debris[];
  flare: Flare;
  nextFlareAt: number;
  spawnTimer: number;
  nextId: number;
  rng: Rng;
  events: GameEvent[];
}

export function createGame(seed: number): Game {
  const game: Game = {
    time: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    alive: true,
    ship: {
      ring: START_RING,
      radius: RING_RADII[START_RING],
      angle: -Math.PI / 2,
      prevRing: START_RING,
      hopAt: -Infinity,
    },
    shards: [],
    debris: [],
    flare: { phase: 'idle', timer: 0, reach: 1 },
    nextFlareAt: FLARE_FIRST_AT,
    spawnTimer: 2,
    nextId: 1,
    rng: createRng(seed),
    events: [],
  };
  for (let i = 0; i < SHARD_COUNT; i++) game.shards.push(spawnShard(game));
  return game;
}

export function shipSpeed(game: Game): number {
  return Math.min(MAX_SPEED, BASE_SPEED + SPEED_RAMP * game.time);
}

export function shipPos(game: Game): Vec {
  return polar(game.ship.radius, game.ship.angle);
}

export function shardPos(s: Shard): Vec {
  return polar(RING_RADII[s.ring], s.angle);
}

export function debrisPos(d: Debris): Vec {
  return polar(RING_RADII[d.ring], d.angle);
}

export function maxDebris(game: Game): number {
  return Math.min(10, 2 + Math.floor(game.time / 10));
}

/** Innermost rings the flare is scorching or about to; -1 when quiet. */
export function flareReach(game: Game): number {
  return game.flare.phase === 'idle' ? -1 : game.flare.reach;
}

export function drainEvents(game: Game): GameEvent[] {
  const out = game.events;
  game.events = [];
  return out;
}

export function step(game: Game, dt: number, shift: -1 | 0 | 1 = 0): void {
  if (!game.alive) return;
  game.time += dt;

  if (shift !== 0) shiftRing(game, shift);
  moveShip(game, dt);
  updateShards(game, dt);
  updateDebris(game, dt);
  if (!game.alive) return;
  updateFlare(game, dt);
  if (!game.alive) return;
  spawnDebrisIfDue(game, dt);

  if (game.comboTimer > 0) {
    game.comboTimer = Math.max(0, game.comboTimer - dt);
    if (game.comboTimer === 0) game.combo = 0;
  }
}

function shiftRing(game: Game, dir: -1 | 1): void {
  const { ship } = game;
  const next = clamp(ship.ring + dir, 0, RING_COUNT - 1);
  if (next === ship.ring) return;
  ship.prevRing = ship.ring;
  ship.ring = next;
  ship.hopAt = game.time;
  game.events.push({ type: 'shift', dir });
}

function moveShip(game: Game, dt: number): void {
  const { ship } = game;
  ship.radius = approach(ship.radius, RING_RADII[ship.ring], SHIFT_SPEED * dt);
  ship.angle = wrapAngle(ship.angle + (shipSpeed(game) / ship.radius) * dt);
}

function updateShards(game: Game, dt: number): void {
  const pos = shipPos(game);
  for (let i = 0; i < game.shards.length; i++) {
    const shard = game.shards[i];
    shard.age += dt;
    const sp = shardPos(shard);
    if (distance(pos, sp) > SHIP_RADIUS + SHARD_RADIUS + 2) continue;

    game.combo = game.comboTimer > 0 ? Math.min(game.combo + 1, MAX_COMBO) : 1;
    game.comboTimer = COMBO_WINDOW;
    const points = SHARD_POINTS * RING_MULTIPLIER[shard.ring] * game.combo;
    game.score += points;
    game.events.push({ type: 'collect', pos: sp, points, combo: game.combo });
    game.shards[i] = spawnShard(game);
  }
}

function updateDebris(game: Game, dt: number): void {
  const { ship } = game;
  const pos = shipPos(game);
  const survivors: Debris[] = [];

  for (const d of game.debris) {
    d.timer -= dt;

    if (d.stage === 'warming') {
      if (d.timer <= 0) {
        d.stage = 'active';
        d.timer = d.life;
        d.rel = signedAngle(ship.angle, d.angle);
      }
      survivors.push(d);
      continue;
    }

    d.angle = wrapAngle(d.angle + d.omega * dt);

    if (d.stage === 'fading') {
      if (d.timer > 0) survivors.push(d);
      continue;
    }

    if (distance(pos, debrisPos(d)) < SHIP_RADIUS + d.size * 0.8) {
      game.alive = false;
      game.events.push({ type: 'death', pos, cause: 'debris' });
      return;
    }

    // It just went past us on the ring we hopped off a moment ago.
    const rel = signedAngle(ship.angle, d.angle);
    const passed = Math.sign(rel) !== Math.sign(d.rel) && Math.abs(rel) < 0.5;
    d.rel = rel;
    if (
      passed &&
      !d.missed &&
      d.ring === ship.prevRing &&
      d.ring !== ship.ring &&
      game.time - ship.hopAt < NEAR_MISS_WINDOW
    ) {
      d.missed = true;
      game.score += NEAR_MISS_POINTS;
      if (game.combo > 0) game.comboTimer = COMBO_WINDOW;
      game.events.push({ type: 'near-miss', pos: debrisPos(d), points: NEAR_MISS_POINTS });
    }

    if (d.timer <= 0) {
      d.stage = 'fading';
      d.timer = DEBRIS_FADE;
    }
    survivors.push(d);
  }

  game.debris = survivors;
}

function updateFlare(game: Game, dt: number): void {
  const { flare } = game;

  if (flare.phase === 'idle') {
    if (game.time < game.nextFlareAt) return;
    flare.phase = 'warning';
    flare.timer = FLARE_WARNING;
    flare.reach = game.time > 70 && game.rng() < 0.45 ? 2 : 1;
    game.events.push({ type: 'flare-warning', reach: flare.reach });
    return;
  }

  flare.timer -= dt;

  if (flare.phase === 'warning') {
    if (flare.timer > 0) return;
    flare.phase = 'burning';
    flare.timer = FLARE_BURN;
    game.events.push({ type: 'flare-burn', reach: flare.reach });
    game.debris = game.debris.filter((d) => {
      if (d.ring > flare.reach) return true;
      game.events.push({ type: 'debris-burned', pos: debrisPos(d) });
      return false;
    });
  }

  if (flare.phase === 'burning') {
    if (game.ship.radius <= RING_RADII[flare.reach] + SHIP_RADIUS) {
      game.alive = false;
      game.events.push({ type: 'death', pos: shipPos(game), cause: 'flare' });
      return;
    }
    if (flare.timer <= 0) {
      flare.phase = 'idle';
      game.nextFlareAt = game.time + range(game.rng, FLARE_GAP[0], FLARE_GAP[1]);
    }
  }
}

function spawnDebrisIfDue(game: Game, dt: number): void {
  game.spawnTimer -= dt;
  if (game.spawnTimer > 0) return;

  const pressure = Math.max(0.45, 1 - game.time / 120);
  game.spawnTimer = range(game.rng, 1.1, 2.0) * pressure;

  if (game.debris.length >= maxDebris(game)) return;
  const d = spawnDebris(game);
  if (d) game.debris.push(d);
}

export function spawnDebris(game: Game): Debris | null {
  const { rng } = game;
  const blocked = flareReach(game);

  for (let attempt = 0; attempt < 24; attempt++) {
    const ring = int(rng, blocked + 1, RING_COUNT - 1);
    const angle = rng() * TAU;
    if (game.debris.some((o) => o.ring === ring && angleBetween(o.angle, angle) < 0.45)) continue;

    const radius = RING_RADII[ring];
    const size = range(rng, 7, 12);
    // Most debris comes at you head-on; some drifts lazily the same way and
    // you run it down from behind.
    const omega =
      rng() < 0.25
        ? (shipSpeed(game) * range(rng, 0.3, 0.5)) / radius
        : (-range(rng, 80, 130) * (1 + game.time / 200)) / radius;
    if (!isFairSpawn(game, ring, angle, omega, size)) continue;

    return {
      id: game.nextId++,
      ring,
      angle,
      omega,
      size,
      stage: 'warming',
      timer: DEBRIS_WARMUP,
      life: range(rng, 8, 13),
      rel: 0,
      missed: false,
    };
  }
  return null;
}

/**
 * Debris is harmless while it warms up. If the ship were riding this ring,
 * it should either be safely past the rock when it wakes, or get a fair
 * moment to react before they meet.
 */
function isFairSpawn(game: Game, ring: number, angle: number, omega: number, size: number): boolean {
  if (angleBetween(angle, game.ship.angle) < DEBRIS_SAFE_ANGLE) return false;

  const radius = RING_RADII[ring];
  const shipOmega = shipSpeed(game) / radius;
  const gapAtWake = wrapAngle(angle - game.ship.angle) - shipOmega * DEBRIS_WARMUP;
  if (gapAtWake < 0) return -gapAtWake > DEBRIS_PASS_MARGIN;

  const hitArc = (SHIP_RADIUS + size) / radius;
  return (gapAtWake - hitArc) / (shipOmega - omega) >= DEBRIS_REACTION_TIME;
}

export function spawnShard(game: Game): Shard {
  const { rng } = game;
  let ring = 0;
  let angle = 0;
  for (let attempt = 0; attempt < 24; attempt++) {
    ring = int(rng, 0, RING_COUNT - 1);
    angle = rng() * TAU;
    const tooCloseToShip = angleBetween(angle, game.ship.angle) < 1;
    const overlaps = game.shards.some((s) => s.ring === ring && angleBetween(s.angle, angle) < 0.5);
    if (!tooCloseToShip && !overlaps) break;
  }
  return { id: game.nextId++, ring, angle, age: 0 };
}
