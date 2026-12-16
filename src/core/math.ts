export const TAU = Math.PI * 2;

export interface Vec {
  x: number;
  y: number;
}

export function wrapAngle(a: number): number {
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
}

/** Shortest unsigned angular distance between two angles, in [0, PI]. */
export function angleBetween(a: number, b: number): number {
  const d = Math.abs(wrapAngle(a) - wrapAngle(b));
  return d > Math.PI ? TAU - d : d;
}

/** Signed angle you'd turn through to get from `from` to `to`, in (-PI, PI]. */
export function signedAngle(from: number, to: number): number {
  const d = wrapAngle(to - from);
  return d > Math.PI ? d - TAU : d;
}

export function polar(radius: number, angle: number): Vec {
  return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
}

export function distance(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function approach(current: number, target: number, maxStep: number): number {
  if (current < target) return Math.min(current + maxStep, target);
  return Math.max(current - maxStep, target);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
