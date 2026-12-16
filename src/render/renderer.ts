import {
  COMBO_WINDOW,
  DEBRIS_FADE,
  DEBRIS_WARMUP,
  FLARE_BURN,
  FLARE_WARNING,
  RING_MULTIPLIER,
  RING_RADII,
  SHARD_RADIUS,
} from '../core/config';
import { debrisPos, shardPos, shipPos, type Debris, type Game } from '../core/game';
import type { Vec } from '../core/math';
import { createRng } from '../core/rng';
import { Effects } from './effects';
import { font, palette } from './palette';

export type Screen =
  | { kind: 'title' }
  | { kind: 'playing' }
  | { kind: 'paused' }
  | { kind: 'over'; score: number; best: number; newBest: boolean; cause: 'debris' | 'flare' };

export interface Hud {
  best: number;
  muted: boolean;
}

interface Star {
  angle: number;
  dist: number;
  size: number;
  depth: number;
  phase: number;
}

const OUTER = RING_RADII[RING_RADII.length - 1];
const SUN_RADIUS = 34;
const TRAIL_LENGTH = 22;

export class Renderer {
  readonly fx = new Effects();

  private readonly ctx: CanvasRenderingContext2D;
  private width = 0;
  private height = 0;
  private dpr = 1;
  private scale = 1;
  private clock = 0;
  private stars: Star[] = [];
  private trail: Vec[] = [];
  private shapes = new Map<number, number[]>();
  private readonly touch = window.matchMedia('(pointer: coarse)').matches;

  constructor(private readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas not supported');
    this.ctx = ctx;

    const rng = createRng(1337);
    for (let i = 0; i < 180; i++) {
      this.stars.push({
        angle: rng() * Math.PI * 2,
        dist: Math.sqrt(rng()),
        size: rng() < 0.08 ? 1.6 : 0.5 + rng() * 0.8,
        depth: 0.3 + rng() * 0.7,
        phase: rng() * Math.PI * 2,
      });
    }

    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize(): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = this.canvas.clientWidth;
    this.height = this.canvas.clientHeight;
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    // leave room for the HUD above and below the outer ring
    const fit = Math.min(this.width, this.height - 80);
    this.scale = Math.max(0.5, fit / ((OUTER + 30) * 2));
  }

  resetTrail(): void {
    this.trail = [];
  }

  draw(game: Game, screen: Screen, hud: Hud, dt: number): void {
    const { ctx } = this;
    this.clock += dt;
    if (screen.kind !== 'paused') this.fx.update(dt);

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.drawBackground();

    const shake = this.fx.shake;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;

    ctx.save();
    ctx.translate(this.width / 2 + sx, this.height / 2 + sy);
    ctx.scale(this.scale, this.scale);

    this.drawFlare(game);
    this.drawSun(game);
    this.drawRings(game, screen);
    for (const s of game.shards) this.drawShard(s.ring, s.angle, s.age);
    for (const d of game.debris) this.drawDebris(d);
    if (game.alive) this.drawShip(game, screen.kind === 'paused');
    this.drawParticles();

    ctx.restore();

    if (screen.kind !== 'title') this.drawHud(game, hud);
    this.drawOverlay(screen, hud);
  }

  // --- world -------------------------------------------------------------

  private drawBackground(): void {
    const { ctx, width: w, height: h } = this;
    ctx.fillStyle = palette.space;
    ctx.fillRect(0, 0, w, h);

    const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.6);
    glow.addColorStop(0, palette.spaceGlow);
    glow.addColorStop(1, 'rgba(5, 6, 13, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const reach = Math.hypot(w, h) / 2;
    for (const s of this.stars) {
      const a = s.angle + this.clock * 0.006 * s.depth;
      const x = w / 2 + Math.cos(a) * s.dist * reach;
      const y = h / 2 + Math.sin(a) * s.dist * reach;
      const twinkle = 0.55 + 0.45 * Math.sin(this.clock * (0.8 + s.depth) + s.phase);
      ctx.globalAlpha = 0.25 + 0.6 * twinkle * s.depth;
      ctx.fillStyle = '#dfe4ff';
      ctx.fillRect(x, y, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  private drawSun(game: Game): void {
    const { ctx } = this;
    const warning = game.flare.phase === 'warning';
    const pulseRate = warning ? 14 : 2;
    const pulse = 1 + Math.sin(this.clock * pulseRate) * (warning ? 0.08 : 0.03);

    const halo = ctx.createRadialGradient(0, 0, SUN_RADIUS * 0.6, 0, 0, SUN_RADIUS * 2.8 * pulse);
    halo.addColorStop(0, warning ? 'rgba(255, 110, 60, 0.55)' : 'rgba(255, 179, 71, 0.42)');
    halo.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, SUN_RADIUS * 2.8 * pulse, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(-6, -8, 2, 0, 0, SUN_RADIUS * pulse);
    body.addColorStop(0, palette.starCore);
    body.addColorStop(0.55, palette.star);
    body.addColorStop(1, warning ? '#ff6a3d' : '#f28c28');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(0, 0, SUN_RADIUS * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawFlare(game: Game): void {
    const { ctx } = this;
    const { flare } = game;
    if (flare.phase === 'idle') return;
    const edge = RING_RADII[flare.reach] + 16;

    if (flare.phase === 'warning') {
      const progress = 1 - flare.timer / FLARE_WARNING;
      const blink = 0.5 + 0.5 * Math.sin(this.clock * (10 + progress * 18));
      ctx.fillStyle = `rgba(255, 90, 54, ${0.05 + 0.12 * blink * (0.4 + progress)})`;
      ctx.beginPath();
      ctx.arc(0, 0, edge, 0, Math.PI * 2);
      ctx.fill();

      ctx.setLineDash([6, 8]);
      ctx.lineDashOffset = -this.clock * 40;
      ctx.strokeStyle = `rgba(255, 120, 80, ${0.35 + 0.5 * blink})`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      return;
    }

    const t = flare.timer / FLARE_BURN;
    const flicker = 0.85 + Math.random() * 0.15;
    const g = ctx.createRadialGradient(0, 0, SUN_RADIUS, 0, 0, edge + 10);
    g.addColorStop(0, `rgba(255, 240, 200, ${0.9 * t * flicker})`);
    g.addColorStop(0.6, `rgba(255, 120, 50, ${0.7 * t * flicker})`);
    g.addColorStop(1, 'rgba(255, 70, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, edge + 10, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawRings(game: Game, screen: Screen): void {
    const { ctx } = this;
    ctx.lineWidth = 1.5;
    RING_RADII.forEach((r, i) => {
      const active = screen.kind !== 'title' && game.alive && game.ship.ring === i;
      ctx.strokeStyle = active ? palette.ringActive : palette.ring;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      const mult = RING_MULTIPLIER[i];
      if (mult > 1) {
        ctx.fillStyle = palette.textDim;
        ctx.font = font(9);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`×${mult}`, -r, 0);
      }
    });
  }

  private drawShard(ring: number, angle: number, age: number): void {
    const { ctx } = this;
    const p = shardPos({ id: 0, ring, angle, age });
    const grow = Math.min(1, age * 5);
    const bob = 1 + Math.sin(age * 5) * 0.12;
    const s = SHARD_RADIUS * grow * bob;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(age * 1.8);
    ctx.shadowColor = palette.shard;
    ctx.shadowBlur = 14;
    ctx.fillStyle = palette.shard;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.3);
    ctx.lineTo(s, 0);
    ctx.lineTo(0, s * 1.3);
    ctx.lineTo(-s, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private debrisShape(d: Debris): number[] {
    let shape = this.shapes.get(d.id);
    if (!shape) {
      const rng = createRng(d.id * 7919);
      const verts = 7 + Math.floor(rng() * 3);
      shape = Array.from({ length: verts }, () => 0.72 + rng() * 0.42);
      this.shapes.set(d.id, shape);
      if (this.shapes.size > 200) this.shapes.delete(this.shapes.keys().next().value!);
    }
    return shape;
  }

  private drawDebris(d: Debris): void {
    const { ctx } = this;
    const p = debrisPos(d);
    const shape = this.debrisShape(d);

    let alpha = 1;
    if (d.stage === 'warming') {
      const progress = 1 - d.timer / DEBRIS_WARMUP;
      // telegraph: a contracting ring so you know where it'll appear
      ctx.strokeStyle = `rgba(196, 199, 230, ${0.25 + progress * 0.5})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, d.size * (2.6 - progress * 1.6), 0, Math.PI * 2);
      ctx.stroke();
      alpha = 0.15 + progress * 0.25;
    } else if (d.stage === 'fading') {
      alpha = Math.max(0, d.timer / DEBRIS_FADE);
    }

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(p.x, p.y);
    ctx.rotate(this.clock * (d.omega > 0 ? 1.2 : -1.6) + d.id);
    ctx.fillStyle = palette.debris;
    ctx.strokeStyle = palette.debrisEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    shape.forEach((k, i) => {
      const a = (i / shape.length) * Math.PI * 2;
      const x = Math.cos(a) * d.size * k;
      const y = Math.sin(a) * d.size * k;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawShip(game: Game, frozen: boolean): void {
    const { ctx } = this;
    const p = shipPos(game);

    if (!frozen) {
      this.trail.push(p);
      if (this.trail.length > TRAIL_LENGTH) this.trail.shift();
    }
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1];
      const b = this.trail[i];
      ctx.strokeStyle = `rgba(200, 210, 255, ${(i / this.trail.length) * 0.45})`;
      ctx.lineWidth = (i / this.trail.length) * 3;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(game.ship.angle + Math.PI / 2);
    ctx.shadowColor = '#9fb2ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = palette.ship;
    ctx.beginPath();
    ctx.moveTo(11, 0);
    ctx.lineTo(-7, 7);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawParticles(): void {
    const { ctx } = this;
    for (const p of this.fx.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const f of this.fx.floaters) {
      ctx.globalAlpha = Math.min(1, f.life * 2);
      ctx.fillStyle = f.color;
      ctx.font = font(11, 700);
      ctx.fillText(f.text, f.x, f.y - 14);
    }
    ctx.globalAlpha = 1;
  }

  // --- screen space ------------------------------------------------------

  private drawHud(game: Game, hud: Hud): void {
    const { ctx, width: w } = this;
    const pad = 20;

    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillStyle = palette.text;
    ctx.font = font(26, 700);
    ctx.fillText(String(game.score), pad, pad);

    if (game.combo > 1 && game.alive) {
      ctx.font = font(12, 600);
      ctx.fillStyle = palette.accent;
      ctx.fillText(`×${game.combo} chain`, pad, pad + 34);
      ctx.fillStyle = 'rgba(255, 210, 122, 0.25)';
      ctx.fillRect(pad, pad + 52, 80, 2);
      ctx.fillStyle = palette.accent;
      ctx.fillRect(pad, pad + 52, 80 * (game.comboTimer / COMBO_WINDOW), 2);
    }

    ctx.textAlign = 'right';
    ctx.font = font(12);
    ctx.fillStyle = palette.textDim;
    ctx.fillText(`best ${hud.best}`, w - pad, pad + 4);
    if (hud.muted) ctx.fillText('muted', w - pad, pad + 22);
  }

  private drawOverlay(screen: Screen, hud: Hud): void {
    if (screen.kind === 'playing') return;
    const { ctx, width: w, height: h, touch } = this;
    const k = Math.min(1, w / 560);
    const cx = w / 2;
    const cy = h / 2;

    ctx.fillStyle = 'rgba(5, 6, 13, 0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const line = (text: string, y: number, size: number, color: string, weight = 500) => {
      ctx.font = font(size * k, weight);
      ctx.fillStyle = color;
      ctx.fillText(text, cx, y);
    };
    const prompt = (text: string, y: number) => {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(this.clock * 3.2);
      line(text, y, 14, palette.accent, 700);
      ctx.globalAlpha = 1;
    };

    if (screen.kind === 'title') {
      // frame the sun: title above it, instructions below
      const gap = SUN_RADIUS * this.scale + 18;
      ctx.save();
      ctx.font = font(44 * k, 800);
      ctx.letterSpacing = `${10 * k}px`;
      ctx.fillStyle = palette.text;
      ctx.fillText('PERIHELION', cx + 5 * k, cy - gap - 52 * k);
      ctx.restore();
      line('hop orbits · grab shards · outrun the flares', cy - gap - 10 * k, 13, palette.textDim);

      if (touch) {
        line('tap the right side to raise your orbit', cy + gap + 14 * k, 13, palette.text);
        line('tap the left side to lower it', cy + gap + 36 * k, 13, palette.text);
      } else {
        line('↑ / W  raise orbit      ↓ / S  lower orbit', cy + gap + 14 * k, 13, palette.text);
        line('p pause · m mute', cy + gap + 36 * k, 11, palette.textDim);
      }
      prompt(touch ? 'tap to launch' : 'press space to launch', cy + gap + 84 * k);
      if (hud.best > 0) line(`best ${hud.best}`, cy + gap + 116 * k, 12, palette.textDim);
      return;
    }

    if (screen.kind === 'paused') {
      line('PAUSED', cy - 10 * k, 30, palette.text, 800);
      line(touch ? 'tap to resume' : 'p / esc to resume', cy + 26 * k, 13, palette.textDim);
      return;
    }

    const headline = screen.cause === 'flare' ? 'SCORCHED' : 'HULL BREACH';
    line(headline, cy - 64 * k, 30, palette.flare, 800);
    line(String(screen.score), cy - 10 * k, 48, palette.text, 800);
    line(
      screen.newBest ? 'new best!' : `best ${screen.best}`,
      cy + 32 * k,
      13,
      screen.newBest ? palette.accent : palette.textDim,
      600,
    );
    prompt(touch ? 'tap to fly again' : 'press space to fly again', cy + 88 * k);
  }
}
