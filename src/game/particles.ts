export type ParticleKind =
  | 'blood'
  | 'chunk'
  | 'mist'
  | 'spark'
  | 'smoke'
  | 'dust'
  | 'fire'
  | 'ember'
  | 'ice'
  | 'heal'
  | 'glass'
  | 'wood'
  | 'shell'
  | 'ring'
  | 'flash'
  | 'oil'
  | 'acid';

export interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
  drag: number;
  rot: number;
  vr: number;
  color: string;
  bounce: boolean;
}

export class ParticleSystem {
  list: Particle[] = [];
  /** Maximum live particles. Lowered for the Low graphics setting. */
  cap = 1150;
  /**
   * Dead particles wait here to be filled in again. Effect bursts create and
   * drop hundreds of particles in a few frames, and handing the same objects
   * back keeps that churn off the garbage collector.
   */
  private free: Particle[] = [];

  add(p: Partial<Particle> & { kind: ParticleKind; x: number; y: number }): Particle {
    const maxLife = p.maxLife ?? p.life ?? 0.6;
    const particle = this.free.pop() ?? ({} as Particle);
    particle.kind = p.kind;
    particle.x = p.x;
    particle.y = p.y;
    particle.vx = p.vx ?? 0;
    particle.vy = p.vy ?? 0;
    particle.life = p.life ?? maxLife;
    particle.maxLife = maxLife;
    particle.size = p.size ?? 4;
    particle.gravity = p.gravity ?? 0;
    particle.drag = p.drag ?? 0;
    particle.rot = p.rot ?? Math.random() * Math.PI * 2;
    particle.vr = p.vr ?? 0;
    particle.color = p.color ?? '#ffffff';
    particle.bounce = p.bounce ?? false;
    this.list.push(particle);
    if (this.list.length > this.cap) {
      // Oldest first, and the dropped objects go straight back to the pool.
      const over = this.list.length - this.cap;
      for (let i = 0; i < over; i++) this.free.push(this.list[i]);
      this.list.splice(0, over);
    }
    return particle;
  }

  /** Drops the particle at an index in constant time, then recycles it. */
  removeAt(index: number) {
    const list = this.list;
    const last = list.length - 1;
    const dead = list[index];
    if (index !== last) list[index] = list[last];
    list.pop();
    this.free.push(dead);
  }

  remove(particle: Particle) {
    const i = this.list.indexOf(particle);
    if (i >= 0) this.removeAt(i);
  }

  removeBlood() {
    const gone = { blood: 1, chunk: 1, mist: 1, oil: 1, acid: 1 } as Record<string, 1 | undefined>;
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (gone[this.list[i].kind]) this.removeAt(i);
    }
  }

  clear() {
    for (const p of this.list) this.free.push(p);
    this.list.length = 0;
  }
}

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.beginPath();
  ctx.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2);
  ctx.fill();
}

/** Cached muzzle/explosion flash sprite: one drawImage instead of a radial gradient per particle. */
let flashSprite: HTMLCanvasElement | null = null;
function getFlashSprite(): HTMLCanvasElement {
  if (flashSprite) return flashSprite;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,240,0.95)');
  grad.addColorStop(0.35, 'rgba(255,205,110,0.6)');
  grad.addColorStop(1, 'rgba(255,140,40,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  flashSprite = c;
  return c;
}

/**
 * Draws all particles in world space. Split into normal and additive passes.
 * Past a few hundred live particles the per-drop gloss and stretched shape are
 * skipped: at that density the detail is not visible, but the path cost is.
 */
export function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[], lod = list.length > 520) {
  // Pass 1: normal blending.
  for (const p of list) {
    const k = 1 - p.life / p.maxLife;
    const alpha = Math.max(0, Math.min(1, 1 - k));
    switch (p.kind) {
      case 'blood': {
        if (lod) {
          ctx.fillStyle = p.color;
          circle(ctx, p.x, p.y, p.size * 1.1);
          break;
        }
        const speed = Math.hypot(p.vx, p.vy);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * (1.15 + Math.min(1.2, speed / 900)), p.size * 0.82, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,120,120,0.22)';
        ctx.beginPath();
        ctx.ellipse(-p.size * 0.25, -p.size * 0.22, p.size * 0.35, p.size * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'oil': {
        if (lod) {
          ctx.fillStyle = p.color;
          circle(ctx, p.x, p.y, p.size * 1.05);
          break;
        }
        const speed = Math.hypot(p.vx, p.vy);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * (1.1 + Math.min(1.1, speed / 950)), p.size * 0.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(190,170,120,0.22)';
        ctx.beginPath();
        ctx.ellipse(-p.size * 0.25, -p.size * 0.22, p.size * 0.32, p.size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'acid': {
        if (lod) {
          ctx.fillStyle = p.color;
          circle(ctx, p.x, p.y, p.size * 1.15);
          break;
        }
        const speed = Math.hypot(p.vx, p.vy);
        const ang = Math.atan2(p.vy, p.vx);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.globalAlpha = Math.min(1, alpha * 1.5);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * (1.2 + Math.min(1.0, speed / 1000)), p.size * 0.85, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(230,255,170,0.5)';
        ctx.beginPath();
        ctx.arc(-p.size * 0.25, -p.size * 0.2, p.size * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.globalAlpha = 1;
        break;
      }
      case 'chunk': {
        if (lod) {
          ctx.fillStyle = p.color;
          circle(ctx, p.x, p.y, p.size * 0.9);
          break;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size, -p.size * 0.45);
        ctx.lineTo(p.size * 0.2, -p.size * 0.9);
        ctx.lineTo(p.size, -p.size * 0.1);
        ctx.lineTo(p.size * 0.55, p.size * 0.8);
        ctx.lineTo(-p.size * 0.55, p.size * 0.7);
        ctx.lineTo(-p.size * 0.95, p.size * 0.2);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255,130,120,0.25)';
        ctx.beginPath();
        ctx.ellipse(-p.size * 0.25, -p.size * 0.25, p.size * 0.35, p.size * 0.2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'mist': {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = alpha * 0.3;
        circle(ctx, p.x, p.y, p.size * (1 + k * 1.6));
        ctx.globalAlpha = 1;
        break;
      }
      case 'smoke': {
        const r = p.size * (1 + k * 2.1);
        ctx.globalAlpha = alpha * alpha * 0.42;
        ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, r);
        ctx.globalAlpha = 1;
        break;
      }
      case 'dust': {
        ctx.globalAlpha = alpha * 0.5;
        ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, p.size * (1 + k * 0.9));
        ctx.globalAlpha = 1;
        break;
      }
      case 'glass': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, alpha * 1.6);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size, p.size * 0.7);
        ctx.lineTo(p.size * 0.8, 0);
        ctx.lineTo(-p.size * 0.3, -p.size);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(240,253,255,0.7)';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
        ctx.globalAlpha = 1;
        break;
      }
      case 'wood': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, alpha * 2);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.35, p.size * 2, p.size * 0.7);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(-p.size, p.size * 0.08, p.size * 2, p.size * 0.2);
        ctx.restore();
        ctx.globalAlpha = 1;
        break;
      }
      case 'shell': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = Math.min(1, alpha * 3);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size, -p.size * 0.36, p.size * 2, p.size * 0.72);
        ctx.fillStyle = 'rgba(255,250,220,0.6)';
        ctx.fillRect(-p.size * 0.7, -p.size * 0.26, p.size * 1.1, p.size * 0.22);
        ctx.restore();
        ctx.globalAlpha = 1;
        break;
      }
      default:
        break;
    }
  }

  // Pass 2: additive glow.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const p of list) {
    const k = 1 - p.life / p.maxLife;
    const alpha = Math.max(0, Math.min(1, 1 - k));
    switch (p.kind) {
      case 'fire': {
        let color = '#8f2718';
        let a = (1 - Math.pow(k, 2.4)) * 0.9;
        if (k < 0.2) color = '#fff6cc';
        else if (k < 0.42) color = '#ffd05a';
        else if (k < 0.68) color = '#ff8b2e';
        else if (k < 0.88) color = '#ef4a1f';
        const r = p.size * (1 - k * 0.55) * (0.72 + 0.28 * Math.sin(Math.min(1, k * 1.4) * Math.PI));
        ctx.globalAlpha = a;
        ctx.fillStyle = color;
        circle(ctx, p.x, p.y, r);
        break;
      }
      case 'ember': {
        ctx.globalAlpha = alpha * (0.6 + 0.4 * Math.sin(p.life * 30 + p.rot));
        ctx.fillStyle = p.color;
        circle(ctx, p.x, p.y, p.size * (0.4 + alpha * 0.6));
        break;
      }
      case 'spark': {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(0.7, p.size * alpha);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.028, p.y - p.vy * 0.028);
        ctx.stroke();
        break;
      }
      case 'ice': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha * 0.9;
        ctx.fillStyle = p.color;
        const s = p.size * (0.5 + alpha * 0.5);
        ctx.beginPath();
        ctx.moveTo(0, -s);
        ctx.lineTo(s * 0.62, 0);
        ctx.lineTo(0, s);
        ctx.lineTo(-s * 0.62, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        break;
      }
      case 'heal': {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = alpha * 0.95;
        ctx.fillStyle = p.color;
        const s = p.size * (0.7 + 0.3 * alpha);
        ctx.fillRect(-s, -s * 0.32, s * 2, s * 0.64);
        ctx.fillRect(-s * 0.32, -s, s * 0.64, s * 2);
        ctx.restore();
        break;
      }
      case 'ring': {
        const ease = 1 - Math.pow(1 - k, 3);
        ctx.globalAlpha = Math.pow(1 - k, 1.35);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.5 + 6 * (1 - k);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * ease, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
      case 'flash': {
        const r = p.size * (0.7 + k * 0.9);
        ctx.globalAlpha = alpha;
        ctx.drawImage(getFlashSprite(), p.x - r, p.y - r, r * 2, r * 2);
        break;
      }
      default:
        break;
    }
  }
  ctx.restore();
}
