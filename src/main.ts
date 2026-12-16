import { Sfx } from './audio';
import { createGame, drainEvents, step, type Game, type GameEvent } from './core/game';
import { Input } from './input';
import { palette } from './render/palette';
import { Renderer, type Screen } from './render/renderer';
import { load, save } from './storage';

const STEP = 1 / 120;
const RETRY_LOCKOUT_MS = 700;

const canvas = document.querySelector<HTMLCanvasElement>('#game');
if (!canvas) throw new Error('missing #game canvas');

const renderer = new Renderer(canvas);
const sfx = new Sfx(load('muted') === '1');
const input = new Input(canvas, () => sfx.unlock());

let best = Number(load('best')) || 0;
let game: Game = createGame(randomSeed());
let screen: Screen = { kind: 'title' };
let endedAt = 0;
let accumulator = 0;
let shifts: (1 | -1)[] = [];

function randomSeed(): number {
  return (Math.random() * 2 ** 32) >>> 0;
}

function launch(): void {
  game = createGame(randomSeed());
  renderer.resetTrail();
  renderer.fx.clear();
  accumulator = 0;
  shifts = [];
  screen = { kind: 'playing' };
  sfx.launch();
}

function handleInput(now: number): void {
  for (const { action, pointer } of input.drain()) {
    if (action === 'mute') {
      save('muted', sfx.toggleMute() ? '1' : '0');
      continue;
    }

    switch (screen.kind) {
      case 'title':
        if (action === 'confirm' || pointer) launch();
        break;
      case 'over':
        if ((action === 'confirm' || pointer) && now - endedAt > RETRY_LOCKOUT_MS) launch();
        break;
      case 'paused':
        if (action === 'pause' || action === 'confirm' || pointer) screen = { kind: 'playing' };
        break;
      case 'playing':
        if (action === 'pause') screen = { kind: 'paused' };
        else if (action === 'raise') shifts.push(1);
        else if (action === 'lower') shifts.push(-1);
        break;
    }
  }
}

function react(e: GameEvent, now: number): void {
  const { fx } = renderer;
  switch (e.type) {
    case 'shift':
      sfx.shift(e.dir);
      break;
    case 'collect':
      fx.burst(e.pos.x, e.pos.y, palette.shard, 12 + e.combo * 2, 120);
      fx.float(e.pos.x, e.pos.y, `+${e.points}`, palette.shard);
      sfx.collect(e.combo);
      break;
    case 'near-miss':
      fx.float(e.pos.x, e.pos.y, `close! +${e.points}`, palette.accent);
      fx.burst(e.pos.x, e.pos.y, palette.accent, 8, 90, 1.5);
      sfx.nearMiss();
      break;
    case 'flare-warning':
      sfx.flareWarning();
      break;
    case 'flare-burn':
      fx.kick(10);
      sfx.flareBurn();
      break;
    case 'debris-burned':
      fx.burst(e.pos.x, e.pos.y, palette.flare, 12, 140);
      sfx.crumble();
      break;
    case 'death': {
      fx.burst(e.pos.x, e.pos.y, palette.ship, 36, 220, 2.5);
      fx.burst(e.pos.x, e.pos.y, e.cause === 'flare' ? palette.flare : palette.debrisEdge, 24, 160);
      fx.kick(18);
      sfx.death();

      const newBest = game.score > best;
      if (newBest) {
        best = game.score;
        save('best', String(best));
      }
      screen = { kind: 'over', score: game.score, best, newBest, cause: e.cause };
      endedAt = now;
      break;
    }
  }
}

function pauseIfPlaying(): void {
  if (screen.kind === 'playing') screen = { kind: 'paused' };
}
window.addEventListener('blur', pauseIfPlaying);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseIfPlaying();
});

let last = performance.now();

function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;

  handleInput(now);

  if (screen.kind === 'playing') {
    accumulator += dt;
    while (accumulator >= STEP && game.alive) {
      step(game, STEP, shifts.shift() ?? 0);
      accumulator -= STEP;
    }
    for (const e of drainEvents(game)) react(e, now);
  } else if (screen.kind === 'title') {
    // let the ship idle along behind the title text
    game.ship.angle += dt * 0.55;
    for (const s of game.shards) s.age += dt;
  }

  renderer.draw(game, screen, { best, muted: sfx.muted }, dt);
  requestAnimationFrame(frame);
}

requestAnimationFrame((t) => {
  last = t;
  frame(t);
});
