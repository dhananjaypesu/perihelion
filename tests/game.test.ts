import { describe, expect, it } from 'vitest';
import {
  COMBO_WINDOW,
  DEBRIS_REACTION_TIME,
  DEBRIS_SAFE_ANGLE,
  DEBRIS_WARMUP,
  FLARE_BURN,
  FLARE_WARNING,
  NEAR_MISS_POINTS,
  RING_COUNT,
  RING_RADII,
  SHARD_COUNT,
  START_RING,
} from '../src/core/config';
import {
  createGame,
  drainEvents,
  maxDebris,
  spawnDebris,
  step,
  type Debris,
  type Game,
} from '../src/core/game';
import { angleBetween } from '../src/core/math';

const DT = 1 / 120;

/** A game with nothing going on, so a test can set up exactly what it needs. */
function quietGame(seed = 1): Game {
  const game = createGame(seed);
  game.shards = [];
  game.spawnTimer = Infinity;
  game.nextFlareAt = Infinity;
  return game;
}

function run(game: Game, seconds: number, shift: -1 | 0 | 1 = 0): void {
  const steps = Math.round(seconds / DT);
  for (let i = 0; i < steps; i++) step(game, DT, i === 0 ? shift : 0);
}

function rock(game: Game, overrides: Partial<Debris>): Debris {
  return {
    id: game.nextId++,
    ring: game.ship.ring,
    angle: game.ship.angle,
    omega: -0.5,
    size: 8,
    stage: 'active',
    timer: 10,
    life: 10,
    rel: 0,
    missed: false,
    ...overrides,
  };
}

describe('setup', () => {
  it('starts alive on the start ring with shards out', () => {
    const game = createGame(3);
    expect(game.alive).toBe(true);
    expect(game.ship.ring).toBe(START_RING);
    expect(game.ship.radius).toBe(RING_RADII[START_RING]);
    expect(game.shards).toHaveLength(SHARD_COUNT);
  });

  it('never drops a shard right on top of the ship', () => {
    for (let seed = 0; seed < 200; seed++) {
      const game = createGame(seed);
      for (const s of game.shards) {
        expect(angleBetween(s.angle, game.ship.angle)).toBeGreaterThanOrEqual(1);
      }
    }
  });
});

describe('ship', () => {
  it('keeps orbiting forward', () => {
    const game = quietGame();
    const before = game.ship.angle;
    step(game, DT);
    expect(game.ship.angle).toBeGreaterThan(before);
  });

  it('hops between rings and settles on the new one', () => {
    const game = quietGame();
    step(game, DT, -1);
    expect(game.ship.ring).toBe(START_RING - 1);
    expect(drainEvents(game)).toContainEqual({ type: 'shift', dir: -1 });
    run(game, 0.5);
    expect(game.ship.radius).toBe(RING_RADII[START_RING - 1]);
  });

  it("can't hop past the innermost or outermost ring", () => {
    const game = quietGame();
    for (let i = 0; i < 6; i++) step(game, DT, 1);
    expect(game.ship.ring).toBe(RING_COUNT - 1);
    for (let i = 0; i < 8; i++) step(game, DT, -1);
    expect(game.ship.ring).toBe(0);
  });
});

describe('shards', () => {
  it('pay more on the inner rings', () => {
    const outer = quietGame();
    outer.shards = [{ id: 99, ring: START_RING, angle: outer.ship.angle, age: 0 }];
    step(outer, DT);
    expect(outer.score).toBe(10);

    const inner = quietGame();
    inner.ship.ring = 0;
    inner.ship.radius = RING_RADII[0];
    inner.shards = [{ id: 99, ring: 0, angle: inner.ship.angle, age: 0 }];
    step(inner, DT);
    expect(inner.score).toBe(30);
  });

  it('chain into a combo, which runs out', () => {
    const game = quietGame();
    game.shards = [{ id: 1, ring: START_RING, angle: game.ship.angle, age: 0 }];
    step(game, DT);
    game.shards = [{ id: 2, ring: START_RING, angle: game.ship.angle, age: 0 }];
    step(game, DT);
    expect(game.combo).toBe(2);
    expect(game.score).toBe(10 + 20);

    game.shards = [];
    run(game, COMBO_WINDOW + 0.1);
    expect(game.combo).toBe(0);
  });

  it('respawn somewhere after being collected', () => {
    const game = quietGame();
    game.shards = [{ id: 1, ring: START_RING, angle: game.ship.angle, age: 0 }];
    step(game, DT);
    expect(game.shards).toHaveLength(1);
    expect(game.shards[0].id).not.toBe(1);
  });
});

describe('debris', () => {
  it('ends the run on contact', () => {
    const game = quietGame();
    game.debris = [rock(game, {})];
    step(game, DT);
    expect(game.alive).toBe(false);
    expect(drainEvents(game).at(-1)).toMatchObject({ type: 'death', cause: 'debris' });
  });

  it('is harmless while it warms up', () => {
    const game = quietGame();
    game.debris = [rock(game, { stage: 'warming', timer: DEBRIS_WARMUP })];
    step(game, DT);
    expect(game.alive).toBe(true);
  });

  it('pays out a near miss when you hop off at the last moment', () => {
    const game = quietGame();
    game.ship.angle = 0;
    game.debris = [rock(game, { angle: 0.2, rel: 0.2, omega: -100 / RING_RADII[START_RING] })];
    run(game, 0.4, 1);
    expect(game.alive).toBe(true);
    expect(game.score).toBe(NEAR_MISS_POINTS);
    expect(drainEvents(game).map((e) => e.type)).toContain('near-miss');
  });

  it("doesn't count rocks that pass long after you hopped", () => {
    const game = quietGame();
    step(game, DT, 1);
    run(game, 1);
    game.debris = [rock(game, { ring: START_RING, angle: game.ship.angle + 0.1, rel: 0.1 })];
    run(game, 0.5);
    expect(game.score).toBe(0);
  });

  it('always spawns somewhere you can react to', () => {
    for (let seed = 0; seed < 300; seed++) {
      const game = quietGame(seed);
      game.time = (seed * 7) % 120;
      game.ship.angle = (seed * 1.37) % (Math.PI * 2);
      const d = spawnDebris(game);
      if (!d) continue;

      expect(angleBetween(d.angle, game.ship.angle)).toBeGreaterThanOrEqual(DEBRIS_SAFE_ANGLE);

      // park the ship on that ring and do nothing: it should survive at
      // least the warm-up plus a fair reaction window
      game.debris = [d];
      game.ship.ring = d.ring;
      game.ship.radius = RING_RADII[d.ring];
      run(game, DEBRIS_WARMUP + DEBRIS_REACTION_TIME - 0.15);
      expect(game.alive, `seed ${seed}`).toBe(true);
    }
  });
});

describe('flares', () => {
  function flareGame(ring: number): Game {
    const game = quietGame();
    game.ship.ring = ring;
    game.ship.radius = RING_RADII[ring];
    game.nextFlareAt = 0;
    return game;
  }

  it('warns before it burns', () => {
    const game = flareGame(START_RING);
    step(game, DT);
    expect(game.flare.phase).toBe('warning');
    expect(drainEvents(game).map((e) => e.type)).toContain('flare-warning');
    run(game, FLARE_WARNING - 0.05);
    expect(game.flare.phase).toBe('warning');
    run(game, 0.1);
    expect(game.flare.phase).toBe('burning');
  });

  it('cooks anything on the inner rings', () => {
    const game = flareGame(0);
    run(game, FLARE_WARNING + 0.1);
    expect(game.alive).toBe(false);
  });

  it('spares a ship out of reach and goes quiet again', () => {
    const game = flareGame(START_RING);
    run(game, FLARE_WARNING + FLARE_BURN + 0.1);
    expect(game.alive).toBe(true);
    expect(game.flare.phase).toBe('idle');
    expect(game.nextFlareAt).toBeGreaterThan(game.time);
  });

  it('burns away debris in its reach but not beyond', () => {
    const game = flareGame(START_RING);
    game.debris = [
      rock(game, { ring: 1, angle: game.ship.angle + 2, stage: 'warming', timer: 99 }),
      rock(game, { ring: 3, angle: game.ship.angle + 2, stage: 'warming', timer: 99 }),
    ];
    run(game, FLARE_WARNING + 0.05);
    expect(game.debris.map((d) => d.ring)).toEqual([3]);
  });
});

describe('whole runs', () => {
  it('replays identically from the same seed', () => {
    const play = () => {
      const game = createGame(2024);
      for (let i = 0; i < 120 * 40 && game.alive; i++) {
        const shift = i % 97 === 0 ? 1 : i % 89 === 0 ? -1 : 0;
        step(game, DT, shift);
      }
      return { time: game.time, score: game.score, debris: game.debris.length, alive: game.alive };
    };
    expect(play()).toEqual(play());
  });

  it('keeps its invariants under random input', () => {
    for (let seed = 0; seed < 40; seed++) {
      const game = createGame(seed);
      let x = seed + 1;
      for (let i = 0; i < 120 * 90 && game.alive; i++) {
        x = (x * 1103515245 + 12345) & 0x7fffffff;
        const r = x % 100;
        step(game, DT, r < 2 ? 1 : r < 4 ? -1 : 0);

        expect(game.ship.ring).toBeGreaterThanOrEqual(0);
        expect(game.ship.ring).toBeLessThan(RING_COUNT);
        expect(Number.isFinite(game.ship.angle)).toBe(true);
        expect(game.debris.length).toBeLessThanOrEqual(maxDebris(game));
      }
      expect(Number.isInteger(game.score)).toBe(true);
      drainEvents(game);
    }
  });
});
