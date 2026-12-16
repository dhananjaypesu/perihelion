// Purely cosmetic stuff that lives outside the simulation.

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

export class Effects {
  particles: Particle[] = [];
  floaters: Floater[] = [];
  shake = 0;

  burst(x: number, y: number, color: string, count: number, speed: number, size = 2): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.65);
      const life = 0.35 + Math.random() * 0.5;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life,
        maxLife: life,
        size: size * (0.6 + Math.random() * 0.8),
        color,
      });
    }
  }

  float(x: number, y: number, text: string, color: string): void {
    this.floaters.push({ x, y, text, color, life: 0.9 });
  }

  kick(amount: number): void {
    this.shake = Math.max(this.shake, amount);
  }

  update(dt: number): void {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.2 * dt;
      p.vy *= 1 - 2.2 * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= 28 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);

    this.shake = Math.max(0, this.shake - dt * 40);
  }

  clear(): void {
    this.particles = [];
    this.floaters = [];
    this.shake = 0;
  }
}
