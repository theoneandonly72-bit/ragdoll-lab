import type * as Matter from 'matter-js';

export const TAU = Math.PI * 2;

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function rand(lo = 0, hi = 1): number {
  return lo + Math.random() * (hi - lo);
}

/** Closest point on segment a-b to point p. */
export function closestOnSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const abx = bx - ax;
  const aby = by - ay;
  const len2 = abx * abx + aby * aby;
  const t = len2 > 0 ? clamp(((px - ax) * abx + (py - ay) * aby) / len2, 0, 1) : 0;
  return { x: ax + abx * t, y: ay + aby * t, t };
}

/** Ray (unit direction) vs segment AB. Returns ray parameter t, or null. */
export function raySegment(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number | null {
  const ex = bx - ax;
  const ey = by - ay;
  const denom = dx * ey - dy * ex;
  if (Math.abs(denom) < 1e-9) return null;
  const qx = ax - ox;
  const qy = ay - oy;
  const t = (qx * ey - qy * ex) / denom;
  const u = (qx * dy - qy * dx) / denom;
  if (t >= 0 && u >= -0.0001 && u <= 1.0001) return t;
  return null;
}

function rayCircle(ox: number, oy: number, dx: number, dy: number, cx: number, cy: number, r: number): number | null {
  const mx = ox - cx;
  const my = oy - cy;
  const b = mx * dx + my * dy;
  const c = mx * mx + my * my - r * r;
  if (c > 0 && b > 0) return null;
  const disc = b * b - c;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t1 = -b - sq;
  const t2 = -b + sq;
  if (t1 >= 0) return t1;
  if (t2 >= 0) return t2; // origin is inside the circle
  return null;
}

/** Distance along a ray to a body's surface (entry point), or null. */
export function rayBody(
  ox: number,
  oy: number,
  dx: number,
  dy: number,
  body: Matter.Body,
): number | null {
  if (body.circleRadius) {
    return rayCircle(ox, oy, dx, dy, body.position.x, body.position.y, body.circleRadius);
  }
  const verts = body.vertices;
  let best: number | null = null;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    const t = raySegment(ox, oy, dx, dy, a.x, a.y, b.x, b.y);
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}
