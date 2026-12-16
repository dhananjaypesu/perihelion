# Perihelion

A small orbital arcade game that runs in the browser. You're a ship circling a star on four rings. Hop between them to grab shards and stay out of the way of debris. Every so often the star flares up and scorches the inner rings, which is a problem, because the inner rings are where the points are.

**Play it:** https://dhananjaypesu.github.io/perihelion/

## How to play

|                     | Keyboard   | Touch           |
| ------------------- | ---------- | --------------- |
| Raise orbit (out)   | ↑ or W     | tap right side  |
| Lower orbit (in)    | ↓ or S     | tap left side   |
| Pause               | P or Esc   |                 |
| Mute                | M          |                 |

- A shard is worth 10, times the ring multiplier (×3 on the innermost ring, ×2 on the next one), times your chain.
- Grab shards within 3 seconds of each other to build a chain, up to ×8.
- Hop off a ring right before a rock reaches you for a near miss. It's worth 15 and keeps your chain going.
- New debris shows up as a faint outline first and can't hurt you until it turns solid.
- When the star starts pulsing red, get outside the dashed line. You have a bit under two seconds.

The ship moves at the same speed on every ring, so the inner rings go round a lot faster. That's most of the difficulty.

## Running it locally

Needs Node 20 or newer.

```bash
npm install
npm run dev
```

Other scripts:

- `npm test` runs the unit tests (Vitest)
- `npm run lint` runs ESLint
- `npm run build` type-checks and builds into `dist/`

## How it's put together

No engine and no runtime dependencies. It's plain TypeScript, Canvas 2D and the Web Audio API.

```
src/
  core/      game rules: pure, deterministic, no DOM
  render/    canvas drawing, particles, screen shake
  audio.ts   sound effects, synthesized on the fly
  input.ts   keyboard and touch
  main.ts    fixed-timestep loop that ties it all together
tests/       specs for the core
```

Everything in `src/core` is kept away from the DOM and steps at a fixed 120 Hz with a seeded RNG, which makes it easy to test. The specs set up exact situations (a rock on a collision course, a flare about to go off) and check what happens. One of them plays a few dozen long runs with random input to make sure the state never ends up somewhere it shouldn't.

Debris spawning has a fairness check, so a rock never appears where it would hit you before you've had a chance to react, even if you happen to be sitting on its ring.

## Deploying

`.github/workflows/deploy.yml` builds the game and publishes it to GitHub Pages on every push to `main`. There's one bit of setup: in the repo, go to **Settings → Pages** and set the source to **GitHub Actions**.

## Ideas

- gamepad support
- online leaderboard
- daily seed, so everyone gets the same run that day
- a colorblind-friendly flare warning

## License

[MIT](LICENSE)
