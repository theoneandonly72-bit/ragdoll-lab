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

  add(p: Partial<Particle> & { kind: ParticleKind; x: number; y: number }): Particle {
    const maxLife = p.maxLife ?? p.life ?? 0.6;
    const particle: Particle = {
      kind: p.kind,
      x: p.x,
      y: p.y,
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      life: p.life ?? maxLife,
      maxLife,
      size: p.size ?? 4,
      gravity: p.gravity ?? 0,
      drag: p.drag ?? 0,
      rot: p.rot ?? Math.random() * Math.PI * 2,
      vr: p.vr ?? 0,
      color: p.color ?? '#ffffff',
      bounce: p.bounce ?? false,
    };
    this.list.push(particle);
    if (this.list.length > this.cap) this.list.splice(0, this.list.length - this.cap);
    return particle;
  }

  remove(particle: Particle) {
    const i = this.list.indexOf(particle);
    if (i >= 0) this.list.splice(i, 1);
  }

  removeBlood() {
    this.list = this.list.filter(
      (p) => p.kind !== 'blood' && p.kind !== 'chunk' && p.kind !== 'mist' && p.kind !== 'oil' && p.kind !== 'acid',
    );
  }

  clear() {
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

/** Draws all particles in world space. Split into normal and additive passes. */
export function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[]) {
  // Pass 1: normal blending.
  for (const p of list) {
    const k = 1 - p.life / p.maxLife;
    const alpha = Math.max(0, Math.min(1, 1 - k));
    switch (p.kind) {
      case 'blood': {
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
