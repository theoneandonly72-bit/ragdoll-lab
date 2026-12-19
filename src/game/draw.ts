import type { ToolDef, ToolId } from './tools';
import type { GlassPane, Grenade, PartKind, Prop, Ragdoll, RagdollPart, Shard } from './types';

const TAU = Math.PI * 2;

// ---------------------------------------------------------------------------
// Color helpers
// ---------------------------------------------------------------------------

const rgbCache = new Map<string, [number, number, number]>();
const mixCache = new Map<string, string>();

function parseHex(hex: string): [number, number, number] {
  const cached = rgbCache.get(hex);
  if (cached) return cached;
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  const rgb: [number, number, number] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  rgbCache.set(hex, rgb);
  return rgb;
}

function normHex(hex: string): string {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return h.toLowerCase();
}

export function mixColor(a: string, b: string, t: number): string {
  const k = Math.max(0, Math.min(1, t));
  const key = normHex(a) + normHex(b) + Math.round(k * 200);
  const cached = mixCache.get(key);
  if (cached) return cached;
  const ca = parseHex(a);
  const cb = parseHex(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * k);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * k);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * k);
  const out = `rgb(${r},${g},${bl})`;
  mixCache.set(key, out);
  return out;
}

function shade(hex: string, amt: number): string {
  return mixColor(hex, amt < 0 ? '#000000' : '#ffffff', Math.abs(amt));
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

// ---------------------------------------------------------------------------
// Ragdoll rendering
// ---------------------------------------------------------------------------

interface Style {
  skin: string;
  skinLight: string;
  skinShade: string;
  hair: string;
  hairLight: string;
  suit: string;
  suitLight: string;
  suitDark: string;
  pants: string;
  pantsLight: string;
  pantsDark: string;
  boots: string;
  bootsLight: string;
  accent: string;
  outline: string;
  outlineSoft: string;
}

const BODY_CHAR = '#17110e';

function makeStyle(rd: Ragdoll): Style {
  const p = rd.palette;
  const c = Math.min(1, rd.char) * 0.82;
  const mix = (hex: string) => (c > 0.005 ? mixColor(hex, BODY_CHAR, c) : hex);
  return {
    skin: mix(p.skin),
    skinLight: mix(shade(p.skin, 0.18)),
    skinShade: mix(p.skinShade),
    hair: mix(p.hair),
    hairLight: mix(shade(p.hair, 0.22)),
    suit: mix(p.suit),
    suitLight: mix(shade(p.suit, 0.17)),
    suitDark: mix(shade(p.suit, -0.26)),
    pants: mix(p.pants),
    pantsLight: mix(shade(p.pants, 0.15)),
    pantsDark: mix(p.pantsDark),
    boots: mix(p.boots),
    bootsLight: mix(shade(p.boots, 0.26)),
    accent: mix(p.accent),
    outline: 'rgba(9,12,17,0.68)',
    outlineSoft: 'rgba(9,12,17,0.42)',
  };
}

function partByName(rd: Ragdoll, name: string): RagdollPart | undefined {
  return rd.parts.find((p) => p.name === name);
}

function hasAttached(rd: Ragdoll, kind: PartKind, side: -1 | 0 | 1): boolean {
  return rd.parts.some((p) => !p.detached && p.kind === kind && p.side === side);
}

function drawSplats(
  ctx: CanvasRenderingContext2D,
  rd: Ragdoll,
  goreOn: boolean,
  clipFn: () => void,
  w: number,
  h: number,
  intensity: number,
  bias: number,
) {
  if (!goreOn || intensity < 0.1) return;
  ctx.save();
  clipFn();
  ctx.clip();
  const n = 2 + Math.floor(intensity * 4);
  for (let i = 0; i < n; i++) {
    const r1 = hash(rd.id * 57 + bias + i * 11 + 1);
    const r2 = hash(rd.id * 23 + bias + i * 17 + 5);
    const r3 = hash(rd.id * 13 + bias + i * 29 + 9);
    const x = (r1 - 0.5) * w * 1.02;
    const y = (r2 - 0.5) * h * 1.02;
    const rad = 1.4 + r3 * w * 0.11;
    ctx.fillStyle = `rgba(106,8,15,${Math.min(0.82, 0.3 + intensity * 0.5)})`;
    ctx.beginPath();
    ctx.ellipse(x, y, rad * 1.15, rad * (0.62 + r3 * 0.5), r1 * 4, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

function drawFrostOverlay(
  ctx: CanvasRenderingContext2D,
  rd: Ragdoll,
  pathFn: () => void,
  w: number,
  h: number,
) {
  if (rd.frozen <= 0.15) return;
  const a = Math.min(0.62, rd.frozen * 0.42);
  ctx.save();
  pathFn();
  ctx.fillStyle = `rgba(158,229,255,${a})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(224,249,255,${Math.min(0.95, a + 0.28)})`;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Small frost glints.
  ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.75, a + 0.15)})`;
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.22, -h * 0.22);
  ctx.lineTo(-w * 0.05, -h * 0.1);
  ctx.moveTo(-w * 0.22, -h * 0.22 + 4);
  ctx.lineTo(-w * 0.1, -h * 0.22 + 4);
  ctx.stroke();
  ctx.restore();
}

function drawStump(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  rotation = 0,
  angle = 0,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = '#7b0b13';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, angle, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#48060b';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  ctx.fillStyle = '#bd2631';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.12, -ry * 0.15, rx * 0.5, ry * 0.45, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,170,150,0.4)';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.22, -ry * 0.28, rx * 0.2, ry * 0.18, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function sideKey(side: -1 | 0 | 1): 'L' | 'R' {
  return side < 0 ? 'L' : 'R';
}

/** Type-specific head gear (police cap, hostile bandana). Drawn under the face. */
function drawSquadHelmet(ctx: CanvasRenderingContext2D) {
  // Lower face mask.
  ctx.fillStyle = '#141d29';
  ctx.strokeStyle = 'rgba(5,8,12,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16.5, 3.5);
  ctx.quadraticCurveTo(0, 7.5, 16.5, 3.5);
  ctx.quadraticCurveTo(16.8, 15, 0, 17.4);
  ctx.quadraticCurveTo(-16.8, 15, -16.5, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(130,165,200,0.16)';
  ctx.lineWidth = 1;
  for (const my of [8.5, 12.5]) {
    ctx.beginPath();
    ctx.moveTo(-9, my);
    ctx.quadraticCurveTo(0, my + 1.8, 9, my);
    ctx.stroke();
  }
  // Ear protection cups and headset boom.
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#1d2836';
    ctx.strokeStyle = 'rgba(5,8,12,0.85)';
    ctx.lineWidth = 1.4;
    rr(ctx, s * 17 - 4.5, -3, 9, 11, 3);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#26364a';
  rr(ctx, 15, -1.5, 9, 4.5, 2);
  ctx.fill();
  // Ballistic helmet shell.
  const shell = ctx.createLinearGradient(0, -22, 0, 2);
  shell.addColorStop(0, '#3c4d63');
  shell.addColorStop(0.55, '#243243');
  shell.addColorStop(1, '#151e29');
  ctx.fillStyle = shell;
  ctx.strokeStyle = 'rgba(5,8,12,0.9)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-19.8, -4.5);
  ctx.quadraticCurveTo(-20.5, -21, 0, -22.8);
  ctx.quadraticCurveTo(20.5, -21, 19.8, -4.5);
  ctx.lineTo(15.5, -5.5);
  ctx.quadraticCurveTo(0, -8.5, -15.5, -5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Helmet rim and side rails.
  ctx.fillStyle = '#0f1722';
  rr(ctx, -16.5, -7.4, 33, 3.6, 1.8);
  ctx.fill();
  ctx.fillStyle = '#182330';
  rr(ctx, -21.5, -9, 5.5, 7, 2);
  ctx.fill();
  rr(ctx, 16, -9, 5.5, 7, 2);
  ctx.fill();
  // Top rail mount and cyan marker.
  ctx.fillStyle = '#131c27';
  rr(ctx, -7, -24, 14, 4.4, 1.8);
  ctx.fill();
  ctx.fillStyle = '#63d8ff';
  rr(ctx, -3.4, -23.2, 6.8, 1.8, 0.8);
  ctx.fill();
  // Highlight arc.
  ctx.strokeStyle = 'rgba(190,220,250,0.24)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(-1, -8, 15.4, Math.PI * 1.12, Math.PI * 1.5);
  ctx.stroke();
}

function drawRogueMask(ctx: CanvasRenderingContext2D) {
  // Torn lower face mask.
  ctx.fillStyle = '#3a241b';
  ctx.strokeStyle = 'rgba(10,6,4,0.85)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-16.8, 4.2);
  ctx.quadraticCurveTo(0, 2.6, 16.8, 4.2);
  ctx.quadraticCurveTo(16.4, 15.5, 0, 17.2);
  ctx.quadraticCurveTo(-16.4, 15.5, -16.8, 4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,170,110,0.18)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-10, 8.5);
  ctx.quadraticCurveTo(0, 10.5, 10, 8.5);
  ctx.moveTo(-6, 12.5);
  ctx.quadraticCurveTo(0, 13.8, 6, 12.5);
  ctx.stroke();
  // Knot tails on the left.
  ctx.strokeStyle = '#3a241b';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-16.5, 6);
  ctx.lineTo(-22.5, 10);
  ctx.moveTo(-16.5, 6.5);
  ctx.lineTo(-21.5, 13.5);
  ctx.stroke();
  // Red headband.
  ctx.fillStyle = '#b83222';
  ctx.strokeStyle = 'rgba(30,8,5,0.8)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-18.2, -9.2);
  ctx.quadraticCurveTo(0, -12.8, 18.2, -9.2);
  ctx.lineTo(18, -4.6);
  ctx.quadraticCurveTo(0, -8.2, -18, -4.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,170,130,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-13, -8.4);
  ctx.quadraticCurveTo(0, -10.8, 13, -8.4);
  ctx.stroke();
  // Band tails on the right.
  ctx.strokeStyle = '#b83222';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(18, -7);
  ctx.lineTo(24, -3);
  ctx.moveTo(18, -7.5);
  ctx.lineTo(23, -11);
  ctx.stroke();
}

function drawHeadGear(ctx: CanvasRenderingContext2D, rd: Ragdoll) {
  if (rd.faction === 'squad') {
    drawSquadHelmet(ctx);
    return;
  }
  if (rd.faction === 'rogue') {
    drawRogueMask(ctx);
    return;
  }
  if (rd.kind === 'revenant') {
    // Stitched metal brace across the brow and one glowing mint eye.
    ctx.strokeStyle = 'rgba(20,40,38,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-13, -11.5);
    ctx.lineTo(-6, -7.5);
    ctx.moveTo(-12, -6);
    ctx.lineTo(-7, -9.5);
    ctx.moveTo(-4, -12.5);
    ctx.lineTo(3, -9.5);
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = '#8ff0c8';
    ctx.shadowBlur = 7;
    ctx.fillStyle = '#b9ffe6';
    ctx.beginPath();
    ctx.arc(7, -3.6, 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#243c3a';
    rr(ctx, -6, -24, 12, 6, 2);
    ctx.fill();
    return;
  }
  if (rd.kind === 'cyborg') {
    // Steel half-plate over one side of the face and a short antenna.
    const pg = ctx.createLinearGradient(0, -16, 0, 4);
    pg.addColorStop(0, '#9fb2c4');
    pg.addColorStop(0.5, '#5b6c7e');
    pg.addColorStop(1, '#2a3442');
    ctx.fillStyle = pg;
    ctx.strokeStyle = 'rgba(8,11,16,0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-19, -10);
    ctx.lineTo(-2, -12.5);
    ctx.lineTo(-2, -1.5);
    ctx.lineTo(-16, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#7fe3ff';
    ctx.beginPath();
    ctx.arc(-9.5, -5.4, 2.3, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#39485a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(8, -17);
    ctx.lineTo(12, -26);
    ctx.stroke();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(12, -27, 2.2, 0, TAU);
    ctx.fill();
    return;
  }
  if (rd.kind === 'police') {
    // Peaked cap crown.
    ctx.fillStyle = '#1d335f';
    ctx.strokeStyle = 'rgba(9,12,17,0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -9.6, 18.8, 11.6, 0, Math.PI, 0);
    ctx.lineTo(18.8, -6.4);
    ctx.lineTo(-18.8, -6.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Cap band.
    ctx.fillStyle = '#101c36';
    rr(ctx, -18.4, -8.8, 36.8, 5.2, 2.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-16, -7.8);
    ctx.lineTo(16, -7.8);
    ctx.stroke();
    // Gold cap badge.
    ctx.fillStyle = '#ffd35e';
    ctx.strokeStyle = 'rgba(60,40,6,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(0, -10.8, 4.2, 4.9, 0, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a5a10';
    ctx.beginPath();
    ctx.arc(0, -10.8, 1.5, 0, TAU);
    ctx.fill();
    // Peak / visor over the brows.
    ctx.fillStyle = '#0c172e';
    ctx.beginPath();
    ctx.ellipse(0, -4.4, 19.4, 4.4, 0, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,190,255,0.3)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, -4.4, 18.2, 3.6, 0, 0.14, Math.PI - 0.14);
    ctx.stroke();
  } else if (rd.kind === 'hostile') {
    // Red bandana across the forehead.
    ctx.fillStyle = '#c9342a';
    ctx.strokeStyle = 'rgba(40,8,6,0.66)';
    ctx.lineWidth = 1.3;
    rr(ctx, -18.4, -12.8, 36.8, 6.4, 2.6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,170,150,0.4)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14.5, -10.6);
    ctx.lineTo(5.5, -10.6);
    ctx.stroke();
    // Knot and tails on the right side.
    ctx.fillStyle = '#c9342a';
    ctx.strokeStyle = 'rgba(40,8,6,0.66)';
    ctx.beginPath();
    ctx.moveTo(16.8, -10.6);
    ctx.quadraticCurveTo(24.2, -14, 27.8, -9.6);
    ctx.quadraticCurveTo(23.4, -8.6, 22.2, -5.8);
    ctx.quadraticCurveTo(19, -7.4, 16.8, -8.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(17, -8.4);
    ctx.quadraticCurveTo(23.4, -6, 23.6, 0.2);
    ctx.quadraticCurveTo(20.2, -3.8, 16.4, -5.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.arc(16.9, -9.2, 2.1, 0, TAU);
    ctx.fill();
  } else if (rd.kind === 'titan') {
    // Heavy steel brow plate with a gold band and rivets.
    const pg = ctx.createLinearGradient(0, -16, 0, -1);
    pg.addColorStop(0, '#8b97a8');
    pg.addColorStop(0.45, '#4e5a6c');
    pg.addColorStop(1, '#232b37');
    ctx.fillStyle = pg;
    ctx.strokeStyle = 'rgba(8,11,16,0.85)';
    ctx.lineWidth = 1.6;
    rr(ctx, -19.5, -14.2, 39, 11.2, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffc24a';
    rr(ctx, -19, -7.2, 38, 2.6, 1.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    rr(ctx, -15.5, -12.4, 22, 1.8, 0.9);
    ctx.fill();
    // Side rivets.
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#cbd5e3';
      ctx.beginPath();
      ctx.arc(s * 14.2, -9.4, 1.7, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(10,14,20,0.6)';
      ctx.beginPath();
      ctx.arc(s * 14.2, -9.4, 0.7, 0, TAU);
      ctx.fill();
    }
    // Gold crest in the middle.
    ctx.fillStyle = '#ffd36e';
    ctx.strokeStyle = 'rgba(60,38,4,0.75)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -15.6);
    ctx.lineTo(4.6, -10.4);
    ctx.lineTo(0, -5.6);
    ctx.lineTo(-4.6, -10.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rd.kind === 'ninja') {
    // Dark face mask over the lower half of the face.
    ctx.fillStyle = '#1d2738';
    ctx.strokeStyle = 'rgba(5,8,14,0.8)';
    ctx.lineWidth = 1.4;
    rr(ctx, -17.2, 2.2, 34.4, 15.4, 7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(95,230,212,0.35)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-10, 5.4);
    ctx.lineTo(10, 5.4);
    ctx.stroke();
    // Teal headband with trailing tails.
    ctx.fillStyle = '#2aa596';
    ctx.strokeStyle = 'rgba(5,30,28,0.7)';
    ctx.lineWidth = 1.2;
    rr(ctx, -18.4, -12.6, 36.8, 6.2, 2.4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5fe6d4';
    ctx.beginPath();
    ctx.moveTo(16.8, -10.2);
    ctx.quadraticCurveTo(25.5, -14.4, 29.4, -8.4);
    ctx.quadraticCurveTo(24.8, -8.8, 22.6, -5.2);
    ctx.quadraticCurveTo(19.4, -7.2, 16.8, -7.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3ec7b7';
    ctx.beginPath();
    ctx.moveTo(17, -8);
    ctx.quadraticCurveTo(23.6, -4.4, 22.2, 2.2);
    ctx.quadraticCurveTo(19.6, -2.8, 16.2, -5.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (rd.kind === 'bomber') {
    // Blast helmet with a rim and a burning fuse on top.
    const hg = ctx.createLinearGradient(0, -22, 0, -4);
    hg.addColorStop(0, '#8a653f');
    hg.addColorStop(0.5, '#5c4228');
    hg.addColorStop(1, '#2f2114');
    ctx.fillStyle = hg;
    ctx.strokeStyle = 'rgba(12,8,5,0.82)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -9.5, 19.4, 12.4, 0, Math.PI, 0);
    ctx.lineTo(19.4, -6.2);
    ctx.lineTo(-19.4, -6.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Rim.
    ctx.fillStyle = '#3a2816';
    rr(ctx, -20.4, -8.4, 40.8, 3.8, 1.8);
    ctx.fill();
    // Orange hazard stripe.
    ctx.fillStyle = '#ff9a3d';
    rr(ctx, -15, -15.4, 30, 2.8, 1.4);
    ctx.fill();
    // Fuse.
    ctx.strokeStyle = '#c9b99a';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(3, -21);
    ctx.quadraticCurveTo(8, -29, 13, -25);
    ctx.stroke();
    const flick = 0.65 + 0.35 * Math.sin(rd.standPhase * 3 + rd.id);
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 8 * flick;
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.arc(13.6, -25.2, 2.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ff8a2a';
    ctx.beginPath();
    ctx.arc(13.8, -25.6, 1.3, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function isRobotFrame(rd: Ragdoll): boolean {
  return rd.kind === 'robot' || rd.kind === 'mech' || rd.kind === 'drone';
}

/** Robot head: metal dome, glowing visor, antenna. Sparks instead of a bloody stump. */
function drawRobotHead(
  ctx: CanvasRenderingContext2D,
  part: RagdollPart,
  rd: Ragdoll,
  goreOn: boolean,
  st: Style,
  time: number,
) {
  const b = part.body;
  const R = 17.5;
  const dead = !rd.alive;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);

  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.arc(1.8, 2.6, R, 0, TAU);
  ctx.fill();

  // Metal dome.
  const g = ctx.createRadialGradient(-5, -7, 2, 0, 0, R * 1.35);
  g.addColorStop(0, st.suitLight);
  g.addColorStop(0.6, st.suit);
  g.addColorStop(1, st.suitDark);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Side ear bolts.
  for (const s of [-1, 1]) {
    ctx.fillStyle = st.skinShade;
    ctx.beginPath();
    ctx.arc(s * (R - 2), 1, 4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = st.outlineSoft;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(s * (R - 2.6), 0.2, 1.2, 0, TAU);
    ctx.fill();
  }

  // Top plate seam.
  ctx.strokeStyle = 'rgba(10,14,20,0.4)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, R - 4, Math.PI * 1.15, Math.PI * 1.85);
  ctx.stroke();

  // Antenna for Rust-Bots and Drones.
  if (rd.kind !== 'mech') {
    ctx.strokeStyle = st.suitDark;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(3, -R + 2);
    ctx.lineTo(8, -R - 9);
    ctx.stroke();
    const blink = dead ? 0.2 : 0.55 + 0.45 * Math.sin(time * 6 + rd.id);
    ctx.fillStyle = dead ? '#5a4a3a' : `rgba(255,120,90,${blink.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(8, -R - 10, 3, 0, TAU);
    ctx.fill();
  }

  // Visor.
  ctx.fillStyle = '#0b1016';
  rr(ctx, -15.5, -8.5, 31, 12.5, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,7,10,0.9)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const eyeCol = dead ? '#4a3c3a' : rd.kind === 'mech' ? '#ff5f45' : rd.kind === 'drone' ? '#ffe27a' : '#7fe3ff';
  if (dead) {
    ctx.strokeStyle = eyeCol;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    for (const ex of [-6.5, 6.5]) {
      ctx.beginPath();
      ctx.moveTo(ex - 2.6, -4.6);
      ctx.lineTo(ex + 2.6, 0.4);
      ctx.moveTo(ex + 2.6, -4.6);
      ctx.lineTo(ex - 2.6, 0.4);
      ctx.stroke();
    }
  } else {
    const pulse = 0.72 + 0.28 * Math.sin(time * 5 + rd.id * 1.3);
    ctx.save();
    ctx.shadowColor = eyeCol;
    ctx.shadowBlur = 9;
    ctx.fillStyle = eyeCol;
    if (rd.kind === 'drone') {
      ctx.beginPath();
      ctx.arc(0, -2.2, 4.4, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#1b1508';
      ctx.beginPath();
      ctx.arc(0, -2.2, 1.7, 0, TAU);
      ctx.fill();
    } else {
      for (const ex of [-6.5, 6.5]) {
        ctx.globalAlpha = pulse;
        rr(ctx, ex - 4.2, -5.4, 8.4, 4.4, 2);
        ctx.fill();
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  // Jaw grille.
  ctx.fillStyle = 'rgba(12,16,22,0.65)';
  rr(ctx, -10, 6.5, 20, 7.5, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,215,235,0.35)';
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(-6 + i * 4, 7.8);
    ctx.lineTo(-6 + i * 4, 12.8);
    ctx.stroke();
  }

  // Damage marks as dark scorch instead of blood.
  if (goreOn && rd.bloodiness > 0.15) {
    ctx.fillStyle = `rgba(14,12,12,${Math.min(0.5, rd.bloodiness * 0.5).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(-6, -10, 7, 3, 0.4, 0, TAU);
    ctx.fill();
  }

  // Sparking neck socket when the head has been taken off.
  if (!rd.constraints.has('neck')) {
    ctx.fillStyle = '#151b22';
    ctx.beginPath();
    ctx.ellipse(0, R - 2, 8, 4, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#ffb04a';
    ctx.lineWidth = 1.6;
    for (const wx of [-4, 0, 4]) {
      ctx.beginPath();
      ctx.moveTo(wx, R - 2);
      ctx.lineTo(wx + (wx === 0 ? 2 : wx * 0.4), R + 4);
      ctx.stroke();
    }
  }

  drawFrostOverlay(
    ctx,
    rd,
    () => {
      ctx.beginPath();
      ctx.arc(0, 0, R + 1.6, 0, TAU);
    },
    R * 2,
    R * 2,
  );
  ctx.restore();
}

function drawRobotTorso(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, st: Style, time: number) {
  const b = part.body;
  const w = 34;
  const h = 58;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  rr(ctx, -w / 2 + 2, -h / 2 + 2.8, w, h, 10);
  ctx.fill();
  // Main shell.
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, st.suitLight);
  g.addColorStop(0.5, st.suit);
  g.addColorStop(1, st.suitDark);
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Chest plate.
  ctx.fillStyle = st.suitLight;
  rr(ctx, -12, -20, 24, 24, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,11,16,0.55)';
  ctx.lineWidth = 1.3;
  ctx.stroke();
  // Core light.
  const hurt = rd.alive && (rd.hurtTimer > 0 || rd.health < rd.maxHealth * 0.35);
  const pulse = 0.65 + 0.35 * Math.sin(time * 5 + rd.id);
  const coreCol = !rd.alive ? '#3d3a3a' : rd.kind === 'mech' ? '#ff5f45' : rd.kind === 'drone' ? '#ffe27a' : '#7fe3ff';
  ctx.save();
  if (rd.alive) {
    ctx.shadowColor = coreCol;
    ctx.shadowBlur = hurt ? 14 * pulse : 8 * pulse;
  }
  ctx.fillStyle = coreCol;
  ctx.beginPath();
  ctx.arc(0, -8, rd.kind === 'mech' ? 6.2 : 4.8, 0, TAU);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(-1.4, -9.4, 1.4, 0, TAU);
  ctx.fill();
  // Rivets.
  ctx.fillStyle = 'rgba(10,14,20,0.6)';
  for (const [rx, ry] of [
    [-13, -25],
    [13, -25],
    [-13, 25],
    [13, 25],
  ] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.arc(rx, ry, 1.5, 0, TAU);
    ctx.fill();
  }
  // Hazard stripe at the waist.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-14, 22, 28, 5);
  ctx.clip();
  ctx.fillStyle = rd.kind === 'mech' ? '#ff7a4a' : '#ffcf5a';
  ctx.fillRect(-14, 22, 28, 5);
  ctx.fillStyle = '#161a20';
  for (let sx = -22; sx < 22; sx += 8) {
    ctx.beginPath();
    ctx.moveTo(sx, 27);
    ctx.lineTo(sx + 4, 27);
    ctx.lineTo(sx + 8, 22);
    ctx.lineTo(sx + 4, 22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  drawFrostOverlay(ctx, rd, () => rr(ctx, -w / 2, -h / 2, w, h, 10), w, h);
  ctx.restore();
}

function drawRobotPelvis(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, st: Style) {
  const b = part.body;
  const w = 32;
  const h = 20;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  rr(ctx, -w / 2 + 1.6, -h / 2 + 2, w, h, 7);
  ctx.fill();
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, st.pantsDark);
  g.addColorStop(0.5, st.pants);
  g.addColorStop(1, st.boots);
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, 7);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(10,14,20,0.6)';
  for (const rx of [-9, 9]) {
    ctx.beginPath();
    ctx.arc(rx, 0, 2, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = st.accent;
  rr(ctx, -3, -h / 2 + 2, 6, 4, 2);
  ctx.fill();
  drawFrostOverlay(ctx, rd, () => rr(ctx, -w / 2, -h / 2, w, h, 7), w, h);
  ctx.restore();
}

function drawRobotLimb(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, st: Style) {
  const b = part.body;
  const kind = part.kind;
  let w = 12.5;
  let h = 36;
  let r = 6.2;
  if (kind === 'lowerArm') {
    w = 11;
    h = 34;
    r = 5.5;
  } else if (kind === 'thigh') {
    w = 15;
    h = 42;
    r = 7;
  } else if (kind === 'shin') {
    w = 13;
    h = 40;
    r = 6.5;
  }
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  rr(ctx, -w / 2 + 1.6, -h / 2 + 2, w, h, r);
  ctx.fill();
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  const upper = kind === 'upperArm' || kind === 'thigh';
  g.addColorStop(0, upper ? st.suitLight : st.skinLight);
  g.addColorStop(0.55, upper ? st.suit : st.skin);
  g.addColorStop(1, upper ? st.suitDark : st.skinShade);
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
  // Joint bands at both ends.
  ctx.fillStyle = 'rgba(12,16,22,0.5)';
  ctx.fillRect(-w / 2 + 1, -h / 2 + 3, w - 2, 3.2);
  ctx.fillRect(-w / 2 + 1, h / 2 - 6.2, w - 2, 3.2);
  // Highlight.
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  rr(ctx, -w / 2 + 2, -h / 2 + 8, 1.8, h - 16, 0.9);
  ctx.fill();
  // Clamp at the end of a lower arm.
  if (kind === 'lowerArm') {
    ctx.fillStyle = st.boots;
    rr(ctx, -w * 0.32, h / 2 - 1, w * 0.64, 6, 2);
    ctx.fill();
  }
  drawFrostOverlay(ctx, rd, () => rr(ctx, -w / 2, -h / 2, w, h, r), w, h);
  ctx.restore();
}

function drawHead(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, goreOn: boolean, st: Style, time: number) {
  if (isRobotFrame(rd)) {
    drawRobotHead(ctx, part, rd, goreOn, st, time);
    return;
  }
  const b = part.body;
  const R = 17.5;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);

  // Drop shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath();
  ctx.arc(1.8, 2.6, R, 0, TAU);
  ctx.fill();

  // Ears.
  ctx.fillStyle = st.skinShade;
  ctx.strokeStyle = st.outlineSoft;
  ctx.lineWidth = 1.3;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(s * (R - 1), 1.8, 3.4, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }

  // Skin base.
  const skinGrad = ctx.createRadialGradient(-5, -7, 2, 0, 0, R * 1.3);
  skinGrad.addColorStop(0, st.skinLight);
  skinGrad.addColorStop(0.62, st.skin);
  skinGrad.addColorStop(1, st.skinShade);
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.arc(0, 0, R, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cheek warmth.
  ctx.fillStyle = 'rgba(196,82,72,0.12)';
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(s * 10.5, 4.2, 3.6, 2.2, 0, 0, TAU);
    ctx.fill();
  }

  // Hair cap with a wavy fringe.
  ctx.beginPath();
  ctx.arc(0, 0, R + 0.4, Math.PI * 1.02, Math.PI * 1.98, false);
  ctx.lineTo(R * 0.86, -3.8);
  ctx.quadraticCurveTo(R * 0.5, -8.6, R * 0.2, -5.4);
  ctx.quadraticCurveTo(-R * 0.1, -9.2, -R * 0.42, -5.6);
  ctx.quadraticCurveTo(-R * 0.74, -3.4, -R * 0.92, -5.4);
  ctx.closePath();
  const hairGrad = ctx.createLinearGradient(-R, -R, R, 0);
  hairGrad.addColorStop(0, st.hairLight);
  hairGrad.addColorStop(1, st.hair);
  ctx.fillStyle = hairGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(-1, -2, R * 0.72, Math.PI * 1.12, Math.PI * 1.44);
  ctx.stroke();

  drawHeadGear(ctx, rd);

  const dead = !rd.alive;
  const angry = rd.kind === 'hostile';
  const hurt = !dead && (rd.hurtTimer > 0 || rd.health < 42 || rd.panic > 0);
  const talking = !dead && !!rd.speech && rd.speech.life > 0;

  if (dead) {
    ctx.strokeStyle = '#2b1a19';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      const ex = s * 6.3;
      const ey = -1.2;
      ctx.beginPath();
      ctx.moveTo(ex - 3.3, ey - 3.3);
      ctx.lineTo(ex + 3.3, ey + 3.3);
      ctx.moveTo(ex + 3.3, ey - 3.3);
      ctx.lineTo(ex - 3.3, ey + 3.3);
      ctx.stroke();
    }
    ctx.strokeStyle = '#4a2722';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-3.2, 8.8);
    ctx.lineTo(3.2, 8.8);
    ctx.stroke();
  } else {
    // Eyes.
    const blink = !hurt && ((time * 0.42 + rd.id * 0.37 + rd.standPhase * 0.05) % 1) > 0.965;
    for (const s of [-1, 1]) {
      const ex = s * 6.3;
      const ey = -1.2;
      if (blink) {
        ctx.strokeStyle = '#3a221c';
        ctx.lineWidth = 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(ex - 3.1, ey + 0.5);
        ctx.quadraticCurveTo(ex, ey + 2.0, ex + 3.1, ey + 0.5);
        ctx.stroke();
        continue;
      }
      ctx.fillStyle = '#fbf6ee';
      ctx.beginPath();
      ctx.ellipse(ex, ey, hurt ? 3.3 : 3.1, hurt ? 4.1 : 3.7, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,35,25,0.4)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      ctx.fillStyle = '#1b1a22';
      ctx.beginPath();
      ctx.arc(ex + s * 0.35, ey + 0.3, 1.65, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(ex - 0.45, ey - 0.55, 0.55, 0, TAU);
      ctx.fill();
    }
    // Brows.
    ctx.strokeStyle = st.hair;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    if (hurt) {
      ctx.beginPath();
      ctx.moveTo(-9.6, -6.6);
      ctx.lineTo(-3.6, -8.0);
      ctx.moveTo(9.6, -6.6);
      ctx.lineTo(3.6, -8.0);
      ctx.stroke();
    } else if (angry) {
      // Angry brows slant down toward the nose.
      ctx.beginPath();
      ctx.moveTo(-9.5, -6.0);
      ctx.lineTo(-3.4, -4.2);
      ctx.moveTo(9.5, -6.0);
      ctx.lineTo(3.4, -4.2);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(-9.3, -6.8);
      ctx.lineTo(-3.9, -6.5);
      ctx.moveTo(9.3, -6.8);
      ctx.lineTo(3.9, -6.5);
      ctx.stroke();
    }
    // Nose.
    ctx.strokeStyle = 'rgba(80,45,30,0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-0.8, 1.2);
    ctx.quadraticCurveTo(0.8, 3.7, 2.1, 1.8);
    ctx.stroke();
    // Mouth. Opens while talking and when scared or hurt.
    if (hurt || talking) {
      const open = hurt ? 1 : 0.5 + 0.5 * Math.abs(Math.sin(time * 15 + rd.id * 1.7));
      ctx.fillStyle = '#44231f';
      ctx.beginPath();
      ctx.ellipse(0, 9, hurt ? 1.9 : 2.3, (hurt ? 2.4 : 2.2) * open + (hurt ? 0 : 0.5), 0, 0, TAU);
      ctx.fill();
      if (talking && !hurt) {
        ctx.fillStyle = 'rgba(255,245,235,0.85)';
        ctx.beginPath();
        ctx.ellipse(0, 8.2, 1.6, 0.7, 0, 0, TAU);
        ctx.fill();
      }
    } else if (angry) {
      ctx.strokeStyle = '#522b24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.6, 9.6);
      ctx.quadraticCurveTo(0, 7.8, 3.6, 9.6);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#522b24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3.2, 8.0);
      ctx.quadraticCurveTo(0, 10.9, 3.2, 8.0);
      ctx.stroke();
    }
  }

  if (goreOn) {
    const intensity = Math.min(1, Math.max(rd.bloodiness, part.detached ? 0.8 : 0));
    drawSplats(
      ctx,
      rd,
      goreOn,
      () => {
        ctx.beginPath();
        ctx.arc(0, 0, R, 0, TAU);
      },
      R * 1.7,
      R * 1.7,
      intensity,
      31,
    );
  }

  if (goreOn && !rd.constraints.has('neck')) {
    // Neck stump at the bottom of a severed head.
    drawStump(ctx, 0, R - 2, 8, 3.5);
  }

  drawFrostOverlay(
    ctx,
    rd,
    () => {
      ctx.beginPath();
      ctx.arc(0, 0, R + 1.6, 0, TAU);
    },
    R * 2,
    R * 2,
  );

  ctx.restore();
}

function drawTorso(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, goreOn: boolean, st: Style, time: number) {
  if (isRobotFrame(rd)) {
    drawRobotTorso(ctx, part, rd, st, time);
    return;
  }
  const b = part.body;
  const w = 34;
  const h = 58;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);

  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  rr(ctx, -w / 2 + 2, -h / 2 + 2.8, w, h, 10);
  ctx.fill();

  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, st.suitLight);
  g.addColorStop(0.5, st.suit);
  g.addColorStop(1, st.suitDark);
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Side shading.
  ctx.save();
  rr(ctx, -w / 2, -h / 2, w, h, 10);
  ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,0.13)';
  ctx.fillRect(9, -h / 2, 9, h);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(-w / 2, -h / 2, 5, h);
  ctx.restore();

  // Jumpsuit collar.
  ctx.strokeStyle = st.suitDark;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-8.5, -24.5);
  ctx.lineTo(0, -13.5);
  ctx.lineTo(8.5, -24.5);
  ctx.stroke();

  // Zipper.
  ctx.strokeStyle = 'rgba(12,14,20,0.36)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -12.5);
  ctx.lineTo(0, 20.5);
  ctx.stroke();
  ctx.fillStyle = 'rgba(222,229,238,0.88)';
  rr(ctx, -1.9, -3.5, 3.8, 5.4, 1.4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // ID badge.
  ctx.fillStyle = 'rgba(240,236,221,0.94)';
  rr(ctx, 4.6, -14, 10, 12.5, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(20,20,26,0.45)';
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.fillStyle = st.accent;
  rr(ctx, 5.4, -13.2, 8.4, 3.2, 1);
  ctx.fill();
  ctx.fillStyle = 'rgba(32,34,42,0.55)';
  ctx.fillRect(5.6, -8.5, 7.8, 1.1);
  ctx.fillRect(5.6, -6.2, 5.4, 1.1);
  ctx.fillRect(5.6, -3.9, 6.8, 1.1);

  // Belt seam at waist.
  ctx.strokeStyle = 'rgba(0,0,0,0.26)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-15.5, 19.5);
  ctx.lineTo(15.5, 19.5);
  ctx.stroke();

  // Chest pocket.
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-13, -12);
  ctx.lineTo(-5, -12);
  ctx.lineTo(-5, -5);
  ctx.stroke();

  if (rd.faction === 'squad') {
    // Plate carrier with pouches, straps and a radio.
    ctx.fillStyle = '#1b2837';
    ctx.strokeStyle = 'rgba(6,10,15,0.85)';
    ctx.lineWidth = 1.6;
    rr(ctx, -15.5, -20, 31, 30, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b3d52';
    rr(ctx, -12.5, -17.5, 25, 11, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,200,235,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, -15.5);
    ctx.lineTo(9, -15.5);
    ctx.stroke();
    // Shoulder straps.
    ctx.fillStyle = '#131d29';
    rr(ctx, -14, -24, 7, 8, 2.5);
    ctx.fill();
    rr(ctx, 7, -24, 7, 8, 2.5);
    ctx.fill();
    // Magazine pouches.
    for (const px of [-10.5, -2.5, 5.5]) {
      ctx.fillStyle = '#243548';
      rr(ctx, px, -2, 6.2, 10, 1.8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,10,15,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Radio and status light.
    ctx.fillStyle = '#0f1722';
    rr(ctx, 9.5, -17, 5, 9, 1.6);
    ctx.fill();
    ctx.fillStyle = '#63d8ff';
    ctx.beginPath();
    ctx.arc(12, -15, 1.2, 0, TAU);
    ctx.fill();
  }

  if (rd.faction === 'rogue') {
    // Torn harness strap across the jumpsuit.
    ctx.strokeStyle = '#2a1c16';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-13, -17);
    ctx.lineTo(11, 4);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,205,150,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-11.5, -17.5);
    ctx.lineTo(12, 3);
    ctx.stroke();
    // Stenciled subject tag.
    ctx.fillStyle = 'rgba(35,18,10,0.55)';
    ctx.font = '800 8px "Barlow Condensed", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('T-07', 2, -9);
  }

  if (rd.kind === 'titan') {
    // Riveted chest armor with a glowing power core.
    const ag = ctx.createLinearGradient(-13, 0, 13, 0);
    ag.addColorStop(0, '#7f8ca0');
    ag.addColorStop(0.45, '#4a5568');
    ag.addColorStop(1, '#222a36');
    ctx.fillStyle = ag;
    ctx.strokeStyle = 'rgba(8,11,16,0.85)';
    ctx.lineWidth = 1.6;
    rr(ctx, -13.5, -21, 27, 29, 7);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-9.5, -17.5);
    ctx.lineTo(9.5, -17.5);
    ctx.stroke();
    ctx.fillStyle = '#ffc24a';
    rr(ctx, -13, 4.2, 26, 2.6, 1.3);
    ctx.fill();
    for (const [rx, ry] of [[-9.5, -16], [9.5, -16], [-9.5, 0], [9.5, 0]] as const) {
      ctx.fillStyle = '#d5deea';
      ctx.beginPath();
      ctx.arc(rx, ry, 1.4, 0, TAU);
      ctx.fill();
    }
    const core = 0.72 + 0.28 * Math.sin(rd.standPhase + rd.id);
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 8 * core;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(0, -7, 5.2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff3c8';
    ctx.beginPath();
    ctx.arc(-0.8, -8, 2.4 * core, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (rd.kind === 'bomber') {
    // Blast vest with strapped orange charge sticks.
    ctx.fillStyle = '#3a2a1e';
    ctx.strokeStyle = 'rgba(10,7,4,0.8)';
    ctx.lineWidth = 1.3;
    rr(ctx, -15.5, -18, 31, 26, 5);
    ctx.fill();
    ctx.stroke();
    for (const bx of [-9.5, -0.5, 8.5]) {
      const sg = ctx.createLinearGradient(bx, -13, bx + 6, -13);
      sg.addColorStop(0, '#ff9a3d');
      sg.addColorStop(0.5, '#ffc56a');
      sg.addColorStop(1, '#c85a1d');
      ctx.fillStyle = sg;
      rr(ctx, bx, -13.5, 6.4, 18, 2.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(45,20,6,0.75)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Blinking arm light.
    const blink = 0.5 + 0.5 * Math.sin(rd.standPhase * 4 + rd.id * 1.3);
    ctx.save();
    ctx.shadowColor = '#ff5a3a';
    ctx.shadowBlur = 7 * blink;
    ctx.fillStyle = '#ff6a4a';
    ctx.beginPath();
    ctx.arc(0, 1.4, 2.4, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  if (rd.kind === 'police') {
    // Dark tie under the collar.
    ctx.fillStyle = '#132445';
    ctx.beginPath();
    ctx.moveTo(-2.8, -18);
    ctx.lineTo(2.8, -18);
    ctx.lineTo(2.4, -5);
    ctx.lineTo(0, -0.4);
    ctx.lineTo(-2.4, -5);
    ctx.closePath();
    ctx.fill();
    // Gold shield badge over the ID card.
    ctx.fillStyle = '#ffd35e';
    ctx.strokeStyle = 'rgba(50,32,6,0.72)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(10, -16.4);
    ctx.lineTo(13.4, -14.2);
    ctx.lineTo(12.2, -9.4);
    ctx.lineTo(10, -7.4);
    ctx.lineTo(7.8, -9.4);
    ctx.lineTo(6.6, -14.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8a5a10';
    ctx.beginPath();
    ctx.arc(10, -12, 1.5, 0, TAU);
    ctx.fill();
  }

  if (goreOn) {
    const intensity = Math.min(1, Math.max(rd.bloodiness, part.detached ? 0.8 : 0));
    drawSplats(
      ctx,
      rd,
      goreOn,
      () => rr(ctx, -w / 2, -h / 2, w, h, 10),
      w,
      h,
      intensity,
      7,
    );
    // Stumps where limbs or head were removed.
    if (!rd.constraints.has('neck')) drawStump(ctx, 0, -h / 2 + 1.6, 8, 3.4);
    for (const s of [-1, 1] as const) {
      if (!hasAttached(rd, 'upperArm', s)) {
        drawStump(ctx, s * 15.2, -21, 4.2, 6, -s * 0.3);
      }
    }
  }

  drawFrostOverlay(
    ctx,
    rd,
    () => rr(ctx, -w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 11),
    w,
    h,
  );
  ctx.restore();
}

function drawPelvis(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, goreOn: boolean, st: Style) {
  if (isRobotFrame(rd)) {
    drawRobotPelvis(ctx, part, rd, st);
    return;
  }
  const b = part.body;
  const w = 32;
  const h = 20;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);

  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  rr(ctx, -w / 2 + 1.8, -h / 2 + 2.4, w, h, 7);
  ctx.fill();

  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, st.pantsLight);
  g.addColorStop(0.55, st.pants);
  g.addColorStop(1, st.pantsDark);
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, 7);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Belt.
  ctx.fillStyle = st.pantsDark;
  rr(ctx, -w / 2, -h / 2, w, 5.6, 2.5);
  ctx.fill();
  ctx.fillStyle = '#d9a640';
  rr(ctx, -3.7, -h / 2 - 0.3, 7.4, 5.8, 1.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Seam.
  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(0, -3);
  ctx.lineTo(0, h / 2 - 2);
  ctx.stroke();

  if (goreOn) {
    for (const s of [-1, 1] as const) {
      if (!hasAttached(rd, 'thigh', s)) {
        drawStump(ctx, s * 9, h / 2 - 2.2, 5.8, 3.1);
      }
    }
  }

  drawFrostOverlay(
    ctx,
    rd,
    () => rr(ctx, -w / 2 - 1, -h / 2 - 1, w + 2, h + 2, 8),
    w,
    h,
  );
  ctx.restore();
}

function limbClip(ctx: CanvasRenderingContext2D, w: number, h: number, r: number) {
  return () => rr(ctx, -w / 2, -h / 2, w, h, r);
}

function drawLimb(ctx: CanvasRenderingContext2D, part: RagdollPart, rd: Ragdoll, goreOn: boolean, st: Style) {
  if (isRobotFrame(rd)) {
    drawRobotLimb(ctx, part, rd, st);
    return;
  }
  const b = part.body;
  const kind = part.kind;
  let w = 12.5;
  let h = 36;
  let r = 6.2;
  if (kind === 'lowerArm') {
    w = 11;
    h = 34;
    r = 5.5;
  } else if (kind === 'thigh') {
    w = 15;
    h = 42;
    r = 7;
  } else if (kind === 'shin') {
    w = 13;
    h = 40;
    r = 6.5;
  }

  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);

  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  rr(ctx, -w / 2 + 1.6, -h / 2 + 2, w, h, r);
  ctx.fill();

  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  if (kind === 'upperArm') {
    g.addColorStop(0, st.suitLight);
    g.addColorStop(0.55, st.suit);
    g.addColorStop(1, st.suitDark);
  } else if (kind === 'lowerArm') {
    g.addColorStop(0, st.skinLight);
    g.addColorStop(0.55, st.skin);
    g.addColorStop(1, st.skinShade);
  } else {
    g.addColorStop(0, st.pantsLight);
    g.addColorStop(0.55, st.pants);
    g.addColorStop(1, st.pantsDark);
  }
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();
  ctx.strokeStyle = st.outline;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  if (kind === 'upperArm') {
    // Sleeve cuff.
    ctx.save();
    rr(ctx, -w / 2, -h / 2, w, h, r);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(-w / 2, 10, w, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(-w / 2, 10, w, 1.2);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.13)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, -12);
    ctx.lineTo(-2.2, 6);
    ctx.stroke();
  } else if (kind === 'lowerArm') {
    // Thumb and finger lines.
    ctx.fillStyle = st.skinShade;
    ctx.beginPath();
    ctx.arc(-w / 2 + 0.4, 5.4, 2.7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,40,28,0.4)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, 11.5);
    ctx.lineTo(-2.2, 15.2);
    ctx.moveTo(1.1, 11.8);
    ctx.lineTo(1.1, 15.6);
    ctx.stroke();
  } else if (kind === 'thigh') {
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.8, -14);
    ctx.lineTo(-2.8, 13);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 1, 14.5);
    ctx.lineTo(w / 2 - 1, 14.5);
    ctx.stroke();
  } else if (kind === 'shin') {
    // Boot.
    ctx.save();
    rr(ctx, -w / 2, -h / 2, w, h, r);
    ctx.clip();
    const bg = ctx.createLinearGradient(0, 5, 0, 20);
    bg.addColorStop(0, st.bootsLight);
    bg.addColorStop(0.35, st.boots);
    bg.addColorStop(1, shade(st.boots, -0.3));
    ctx.fillStyle = bg;
    ctx.fillRect(-w / 2, 5, w, 16);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-w / 2, 4.2, w, 2.2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(-w / 2, 16.5, w, 1.4);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2.2, -14);
    ctx.lineTo(-2.2, 1);
    ctx.stroke();
  }

  if (goreOn) {
    const intensity = Math.min(1, Math.max(rd.bloodiness, part.detached ? 0.82 : 0));
    drawSplats(ctx, rd, goreOn, limbClip(ctx, w, h, r), w, h, intensity, 3 + part.side * 5);
  }

  // Cut stumps where the part no longer connects to its parent.
  if (goreOn) {
    const key = sideKey(part.side);
    let stump = false;
    if (kind === 'upperArm') stump = !rd.constraints.has('shoulder' + key);
    else if (kind === 'lowerArm') stump = !rd.constraints.has('elbow' + key);
    else if (kind === 'thigh') stump = !rd.constraints.has('hip' + key);
    else if (kind === 'shin') stump = !rd.constraints.has('knee' + key);
    if (stump) drawStump(ctx, 0, -h / 2 + 1.8, w / 2 - 1, 2.9);
  }

  drawFrostOverlay(ctx, rd, limbClip(ctx, w + 1.8, h + 1.8, r + 1), w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------
// X-ray overlay
// ---------------------------------------------------------------------------

const XRAY_GLASS = 'rgba(8, 30, 48, 0.74)';
const XRAY_EDGE = 'rgba(126, 238, 255, 0.95)';
const XRAY_BONE = '#eefcff';
const XRAY_BONE_GLOW = 'rgba(150, 232, 255, 0.85)';

/** Mix an organ color toward hot red as its body part takes damage. */
function organColor(base: string, damage: number, phase: number, time: number): string {
  if (damage <= 0.55) return base;
  const k = clampNum((damage - 0.55) / 0.45, 0, 1) * (0.55 + 0.25 * Math.sin(time * 9 + phase));
  return mixColor(base, '#ff3b30', clampNum(k, 0, 1));
}

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function xrayShell(ctx: CanvasRenderingContext2D, path: () => void, damage: number) {
  ctx.save();
  path();
  ctx.fillStyle = XRAY_GLASS;
  ctx.fill();
  ctx.shadowColor = 'rgba(80, 190, 235, 0.55)';
  ctx.shadowBlur = 10;
  ctx.strokeStyle = XRAY_EDGE;
  ctx.lineWidth = 1.7;
  ctx.stroke();
  ctx.restore();
  if (damage > 0.55) {
    ctx.save();
    path();
    ctx.clip();
    ctx.fillStyle = `rgba(255, 70, 60, ${(0.08 + 0.14 * damage).toFixed(3)})`;
    ctx.fillRect(-70, -70, 140, 140);
    ctx.restore();
  }
}

/** Glowing X-ray overlay: skeleton, organs and scan glow. Draw in world space over the subject. */
export function drawRagdollXray(ctx: CanvasRenderingContext2D, rd: Ragdoll, time: number, alpha: number) {
  if (alpha <= 0.01) return;
  const attached = rd.parts.filter((p) => !p.detached);
  if (!attached.length) return;
  const pulse = 0.5 + 0.5 * Math.sin(time * 5 + rd.id);
  const overall = clampNum(1 - rd.health / Math.max(1, rd.maxHealth), 0, 1);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of attached) {
    const b = p.body.bounds;
    if (b.min.x < minX) minX = b.min.x;
    if (b.max.x > maxX) maxX = b.max.x;
    if (b.min.y < minY) minY = b.min.y;
    if (b.max.y > maxY) maxY = b.max.y;
  }
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const rad = Math.max(90, Math.hypot(maxX - minX, maxY - minY) * 0.62);

  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft backlight so the scan reads clearly over the scene.
  const glow = ctx.createRadialGradient(cx, cy, 8, cx, cy, rad);
  glow.addColorStop(0, `rgba(90, 205, 255, ${(0.2 + 0.05 * pulse).toFixed(3)})`);
  glow.addColorStop(0.6, 'rgba(50, 140, 220, 0.09)');
  glow.addColorStop(1, 'rgba(30, 90, 160, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, TAU);
  ctx.fill();

  const dmgOf = (p: RagdollPart) => clampNum(1 - p.hp / Math.max(1, p.maxHp), 0, 1);
  const withPart = (kind: PartKind, side: -1 | 0 | 1, draw: (dmg: number) => void) => {
    const p = attached.find((q) => q.kind === kind && q.side === side);
    if (!p) return;
    ctx.save();
    ctx.translate(p.body.position.x, p.body.position.y);
    ctx.rotate(p.body.angle);
    if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
    draw(dmgOf(p));
    ctx.restore();
  };
  const hotSpot = (radius: number, amount: number) => {
    if (amount <= 0.5) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    g.addColorStop(0, `rgba(255, 84, 60, ${(0.32 * amount * (0.7 + 0.3 * pulse)).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255, 60, 40, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  // ---- Limbs: hollow shell with glowing bones ----
  const drawLimbXray = (kind: 'upperArm' | 'lowerArm' | 'thigh' | 'shin', side: -1 | 0 | 1) => {
    withPart(kind, side, (dmg) => {
      let w = 12.5;
      let h = 36;
      let r = 7;
      if (kind === 'lowerArm') {
        w = 11;
        h = 34;
        r = 6;
      } else if (kind === 'thigh') {
        w = 15;
        h = 42;
        r = 8;
      } else if (kind === 'shin') {
        w = 13;
        h = 40;
        r = 7;
      }
      xrayShell(ctx, () => rr(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, r + 2), dmg);
      ctx.save();
      ctx.strokeStyle = XRAY_BONE;
      ctx.fillStyle = XRAY_BONE;
      ctx.lineCap = 'round';
      ctx.shadowColor = XRAY_BONE_GLOW;
      ctx.shadowBlur = 5;
      if (kind === 'upperArm' || kind === 'thigh') {
        const bw = kind === 'thigh' ? 3.4 : 2.6;
        ctx.lineWidth = bw;
        ctx.beginPath();
        ctx.moveTo(0, -h / 2 + 7);
        ctx.lineTo(0, h / 2 - 7);
        ctx.stroke();
        for (const sy of [-h / 2 + 6, h / 2 - 6]) {
          ctx.beginPath();
          ctx.ellipse(0, sy, bw * 1.85, bw * 1.25, 0, 0, TAU);
          ctx.fill();
        }
      } else if (kind === 'lowerArm') {
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-1.9, -h / 2 + 7);
        ctx.lineTo(-1.9, h / 2 - 7);
        ctx.moveTo(1.9, -h / 2 + 8);
        ctx.lineTo(1.9, h / 2 - 7);
        ctx.stroke();
        for (const sx of [-1.9, 1.9]) {
          ctx.beginPath();
          ctx.arc(sx, -h / 2 + 7, 2.3, 0, TAU);
          ctx.arc(sx, h / 2 - 7, 2.6, 0, TAU);
          ctx.fill();
        }
      } else {
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-1.2, -h / 2 + 7);
        ctx.lineTo(-1.2, h / 2 - 8);
        ctx.stroke();
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(3.2, -h / 2 + 9);
        ctx.lineTo(3.2, h / 2 - 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-1.2, -h / 2 + 7, 2.8, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
      hotSpot(h * 0.55, dmg);
    });
  };

  for (const side of [-1, 1] as const) {
    drawLimbXray('thigh', side);
    drawLimbXray('shin', side);
  }

  // ---- Pelvis: hip bones and intestines ----
  withPart('pelvis', 0, (dmg) => {
    const w = 32;
    const h = 20;
    const od = Math.max(dmg, overall * 0.8);
    xrayShell(ctx, () => rr(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 9), dmg);
    ctx.save();
    ctx.strokeStyle = organColor('#ff9d7a', od, 1.7, time);
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255, 150, 110, 0.6)';
    ctx.shadowBlur = 5;
    for (let row = 0; row < 2; row++) {
      const y = -3.4 + row * 5.4;
      ctx.beginPath();
      ctx.moveTo(-9.5, y);
      ctx.bezierCurveTo(-6, y - 3.6, -3.4, y + 3.6, 0, y);
      ctx.bezierCurveTo(3.4, y - 3.6, 6, y + 3.6, 9.5, y);
      ctx.stroke();
    }
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = XRAY_BONE;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.shadowColor = XRAY_BONE_GLOW;
    ctx.shadowBlur = 4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 2.6, -7.4);
      ctx.quadraticCurveTo(s * 11.5, -10.4, s * 13.6, -2.8);
      ctx.quadraticCurveTo(s * 13.2, 2.6, s * 8.4, 3.4);
      ctx.quadraticCurveTo(s * 10.4, -1.2, s * 6.4, -3.4);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, -8.4);
    ctx.lineTo(0, 2);
    ctx.stroke();
    ctx.restore();
    hotSpot(24, dmg);
  });

  // ---- Torso: ribcage, spine, lungs, heart, liver and stomach ----
  withPart('torso', 0, (dmg) => {
    const w = 34;
    const h = 58;
    const od = Math.max(dmg, overall * 0.85);
    xrayShell(ctx, () => rr(ctx, -w / 2 - 2, -h / 2 - 2, w + 4, h + 4, 12), dmg);
    // Lungs.
    ctx.save();
    ctx.fillStyle = organColor('#6fa8ff', od, 1.1, time);
    ctx.shadowColor = 'rgba(110, 170, 255, 0.7)';
    ctx.shadowBlur = 8;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 7.8, -8.5, 5.6, 11.2, s * -0.1, 0, TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(20, 50, 120, 0.45)';
    ctx.lineWidth = 1;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 2.6, -17);
      ctx.quadraticCurveTo(s * 9.2, -12, s * 6.4, -1);
      ctx.stroke();
    }
    ctx.restore();
    // Liver and stomach.
    ctx.save();
    ctx.fillStyle = organColor('#ffb15e', od, 2.3, time);
    ctx.beginPath();
    ctx.ellipse(8.4, 9.2, 7, 5.2, -0.35, 0, TAU);
    ctx.fill();
    ctx.fillStyle = organColor('#ffe07a', od, 3.1, time);
    ctx.beginPath();
    ctx.ellipse(-6.4, 7.6, 5.2, 4, 0.3, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Ribcage.
    ctx.save();
    ctx.strokeStyle = XRAY_BONE;
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.shadowColor = XRAY_BONE_GLOW;
    ctx.shadowBlur = 4;
    ctx.beginPath();
    ctx.moveTo(-2, -23);
    ctx.quadraticCurveTo(-9, -25.5, -15, -21);
    ctx.moveTo(2, -23);
    ctx.quadraticCurveTo(9, -25.5, 15, -21);
    ctx.moveTo(0, -22);
    ctx.lineTo(0, 24);
    ctx.stroke();
    for (let i = 0; i < 5; i++) {
      const y = -17 + i * 7.2;
      const span = 14.6 - Math.abs(i - 1.6) * 0.9;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(-span * 0.8, y - 3.2, -span, y + 3.4);
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(span * 0.8, y - 3.2, span, y + 3.4);
      ctx.stroke();
    }
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 5; i++) {
      const y = -16 + i * 7.2;
      ctx.beginPath();
      ctx.moveTo(-2.2, y + 1.2);
      ctx.lineTo(2.2, y + 1.2);
      ctx.stroke();
    }
    ctx.restore();
    // Heart.
    ctx.save();
    const hs = 1 + 0.09 * Math.sin(time * 6 + rd.id) + overall * 0.14 * Math.sin(time * 14);
    ctx.translate(-1.2, -3.2);
    ctx.scale(hs, hs);
    ctx.fillStyle = organColor('#ff5560', od, 0.2, time);
    ctx.shadowColor = 'rgba(255, 80, 90, 0.9)';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    ctx.moveTo(0, 5.6);
    ctx.bezierCurveTo(-7.2, 0.4, -5.2, -5.2, -1.6, -4.2);
    ctx.bezierCurveTo(-0.6, -4, 0, -3.2, 0, -2.4);
    ctx.bezierCurveTo(0, -3.2, 0.6, -4, 1.6, -4.2);
    ctx.bezierCurveTo(5.2, -5.2, 7.2, 0.4, 0, 5.6);
    ctx.fill();
    ctx.restore();
    hotSpot(34, dmg);
  });

  // ---- Arms ----
  for (const side of [-1, 1] as const) {
    drawLimbXray('upperArm', side);
    drawLimbXray('lowerArm', side);
  }

  // ---- Head: skull and brain ----
  withPart('head', 0, (dmg) => {
    xrayShell(
      ctx,
      () => {
        ctx.beginPath();
        ctx.arc(0, 0, 20, 0, TAU);
      },
      dmg,
    );
    ctx.save();
    ctx.strokeStyle = XRAY_BONE;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.shadowColor = XRAY_BONE_GLOW;
    ctx.shadowBlur = 6;
    ctx.beginPath();
    ctx.arc(0, -2, 12.6, Math.PI * 1.04, Math.PI * 1.96);
    ctx.lineTo(10.8, 5.2);
    ctx.quadraticCurveTo(8.4, 12.4, 3.4, 13.2);
    ctx.lineTo(-3.4, 13.2);
    ctx.quadraticCurveTo(-8.4, 12.4, -10.8, 5.2);
    ctx.closePath();
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(4, 18, 30, 0.88)';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 5.2, 1.2, 3.1, 3.6, s * 0.12, 0, TAU);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(238, 252, 255, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6.2, 10.2);
    ctx.lineTo(6.2, 10.2);
    ctx.stroke();
    ctx.restore();
    // Brain.
    const brainCol = organColor('#ff9ad8', Math.max(dmg, overall * 0.9), 0.6, time);
    ctx.save();
    ctx.shadowColor = 'rgba(255, 130, 210, 0.75)';
    ctx.shadowBlur = 8;
    ctx.fillStyle = brainCol;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(s * 4.6, -5.2, 5.3, 6, s * -0.22, 0, TAU);
      ctx.fill();
    }
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(110, 30, 80, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 4.9, -9.5);
      ctx.quadraticCurveTo(s * 2.2, -6.5, s * 5.2, -4.2);
      ctx.quadraticCurveTo(s * 2.2, -1.8, s * 4.6, -0.6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, -0.4);
    ctx.stroke();
    ctx.restore();
    // Brain stem.
    ctx.save();
    ctx.strokeStyle = XRAY_BONE;
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 4.6);
    ctx.lineTo(0, 15.5);
    ctx.stroke();
    ctx.restore();
    if (dmg > 0.5 || overall > 0.7) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(0, -3, 0, 0, -3, 17);
      g.addColorStop(0, `rgba(255, 70, 60, ${(0.25 + 0.2 * pulse).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 70, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -3, 17, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  });

  // Moving scan band across the whole subject.
  ctx.save();
  ctx.beginPath();
  ctx.rect(minX - 8, minY - 8, maxX - minX + 16, maxY - minY + 16);
  ctx.clip();
  const sy = minY - 20 + ((time * 0.45 + rd.id * 0.13) % 1) * (maxY - minY + 70);
  const band = ctx.createLinearGradient(0, sy - 26, 0, sy + 26);
  band.addColorStop(0, 'rgba(120, 230, 255, 0)');
  band.addColorStop(0.5, 'rgba(140, 240, 255, 0.13)');
  band.addColorStop(1, 'rgba(120, 230, 255, 0)');
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = band;
  ctx.fillRect(minX - 8, sy - 26, maxX - minX + 16, 52);
  ctx.restore();

  ctx.restore();
}

export function drawRagdoll(ctx: CanvasRenderingContext2D, rd: Ragdoll, goreOn: boolean, time: number) {
  const st = makeStyle(rd);
  const order: Array<[PartKind, -1 | 0 | 1]> = [
    ['thigh', -1],
    ['shin', -1],
    ['thigh', 1],
    ['shin', 1],
    ['pelvis', 0],
    ['torso', 0],
    ['upperArm', -1],
    ['lowerArm', -1],
    ['upperArm', 1],
    ['lowerArm', 1],
    ['head', 0],
  ];
  for (const [kind, side] of order) {
    const name = kind + (side === 0 ? '' : sideKey(side));
    const part = partByName(rd, name);
    if (!part) continue;
    switch (kind) {
      case 'head':
        drawHead(ctx, part, rd, goreOn, st, time);
        break;
      case 'torso':
        drawTorso(ctx, part, rd, goreOn, st, time);
        break;
      case 'pelvis':
        drawPelvis(ctx, part, rd, goreOn, st);
        break;
      default:
        drawLimb(ctx, part, rd, goreOn, st);
        break;
    }
  }
  drawRaidGear(ctx, rd, time);
}

/** Raid gear drawn on top of the ragdoll: squad visor, armor, rifle and rogue pipe. */
function drawRaidGear(ctx: CanvasRenderingContext2D, rd: Ragdoll, time: number) {
  if (!rd.faction) return;
  const torso = partByName(rd, 'torso');
  const head = partByName(rd, 'head');
  if (rd.faction === 'squad') {
    // Reflective visor across the face.
    if (head && !head.detached) {
      const b = head.body;
      ctx.save();
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
      ctx.fillStyle = '#0c121b';
      rr(ctx, -17.5, -7.6, 35, 11.5, 4.5);
      ctx.fill();
      const vg = ctx.createLinearGradient(-16, -7, 16, 3);
      vg.addColorStop(0, '#102636');
      vg.addColorStop(0.45, '#2c86b8');
      vg.addColorStop(0.62, '#9fe8ff');
      vg.addColorStop(1, '#173d56');
      ctx.fillStyle = vg;
      rr(ctx, -15.5, -5.8, 31, 8.2, 3.4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,235,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-11, -2.6);
      ctx.lineTo(2, -2.6);
      ctx.stroke();
      ctx.fillStyle = '#2b3d52';
      rr(ctx, 15, -6, 4.5, 8, 1.5);
      ctx.fill();
      ctx.restore();
    }
    // Knee pads.
    for (const name of ['shinL', 'shinR']) {
      const p = partByName(rd, name);
      if (!p || p.detached) continue;
      ctx.save();
      ctx.translate(p.body.position.x, p.body.position.y);
      ctx.rotate(p.body.angle);
      if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
      ctx.fillStyle = '#131d29';
      ctx.strokeStyle = 'rgba(6,10,15,0.85)';
      ctx.lineWidth = 1.3;
      rr(ctx, -8.5, -21, 17, 12, 4.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(120,165,205,0.2)';
      rr(ctx, -6, -19.5, 12, 2.4, 1.2);
      ctx.fill();
      ctx.restore();
    }
    // Tactical gloves.
    for (const name of ['lowerArmL', 'lowerArmR']) {
      const p = partByName(rd, name);
      if (!p || p.detached) continue;
      ctx.save();
      ctx.translate(p.body.position.x, p.body.position.y);
      ctx.rotate(p.body.angle);
      if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
      ctx.fillStyle = '#111a25';
      rr(ctx, -7, 7, 14, 11, 3.5);
      ctx.fill();
      ctx.restore();
    }
    // Rifle aimed toward the nearest rogue.
    if (torso && !torso.detached) {
      const tb = torso.body;
      const aim = rd.aimAngle ?? (rd.walkDir < 0 ? Math.PI : 0);
      ctx.save();
      ctx.translate(tb.position.x, tb.position.y);
      ctx.rotate(aim);
      if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
      ctx.fillStyle = '#1a222d';
      ctx.strokeStyle = 'rgba(5,8,12,0.9)';
      ctx.lineWidth = 1.2;
      // Stock.
      rr(ctx, -20, -5.5, 14, 9, 2.5);
      ctx.fill();
      ctx.stroke();
      // Receiver and handguard.
      const gun = ctx.createLinearGradient(0, -7, 0, 7);
      gun.addColorStop(0, '#3a4759');
      gun.addColorStop(0.5, '#222c39');
      gun.addColorStop(1, '#131921');
      ctx.fillStyle = gun;
      rr(ctx, -9, -6.5, 44, 10, 2.5);
      ctx.fill();
      ctx.stroke();
      // Barrel and muzzle.
      ctx.fillStyle = '#151c25';
      rr(ctx, 34, -3.2, 22, 4.2, 1.6);
      ctx.fill();
      ctx.fillStyle = '#0d1219';
      rr(ctx, 52, -4.4, 7, 6.6, 1.6);
      ctx.fill();
      // Magazine.
      ctx.fillStyle = '#1b2532';
      rr(ctx, 6, 2.4, 7, 14, 2);
      ctx.fill();
      ctx.stroke();
      // Foregrip.
      ctx.fillStyle = '#141c27';
      rr(ctx, 24, 3, 6, 9, 2);
      ctx.fill();
      // Top rail, optic and unit stripe.
      ctx.fillStyle = '#0d141d';
      rr(ctx, 0, -9.4, 16, 3.6, 1.4);
      ctx.fill();
      ctx.fillStyle = '#63d8ff';
      rr(ctx, 5, -10.6, 5, 1.8, 0.8);
      ctx.fill();
      ctx.fillStyle = 'rgba(99,216,255,0.7)';
      rr(ctx, 15, -2.4, 9, 2, 1);
      ctx.fill();
      ctx.restore();
    }
  } else {
    // Rogue melee weapon: a steel pipe in the right hand.
    const arm = partByName(rd, 'lowerArmR') ?? partByName(rd, 'lowerArmL');
    if (arm && !arm.detached) {
      ctx.save();
      ctx.translate(arm.body.position.x, arm.body.position.y);
      ctx.rotate(arm.body.angle);
      if (rd.scale !== 1) ctx.scale(rd.scale, rd.scale);
      // Grip wrap.
      ctx.fillStyle = '#3a2519';
      ctx.strokeStyle = 'rgba(8,6,5,0.85)';
      ctx.lineWidth = 1.3;
      rr(ctx, -4.5, 8, 9, 16, 2.5);
      ctx.fill();
      ctx.stroke();
      // Pipe shaft.
      const pipe = ctx.createLinearGradient(-5, 0, 5, 0);
      pipe.addColorStop(0, '#58636f');
      pipe.addColorStop(0.45, '#d9e2ea');
      pipe.addColorStop(1, '#6e7a87');
      ctx.fillStyle = pipe;
      rr(ctx, -3.8, 20, 7.6, 42, 2.5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(12,16,22,0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Coupling ring and pipe seam.
      ctx.fillStyle = '#8b98a7';
      rr(ctx, -5, 42, 10, 5, 1.6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,20,12,0.7)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-5, 56);
      ctx.lineTo(5, 56);
      ctx.stroke();
      // Swing glow while striking.
      const heat = 0.5 + 0.5 * Math.sin(time * 14 + rd.id);
      if (rd.attackCooldown > 1.0) {
        ctx.strokeStyle = `rgba(255,150,80,${(0.25 + 0.25 * heat).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 26);
        ctx.lineTo(0, 58);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export function drawCrate(ctx: CanvasRenderingContext2D, prop: Prop) {
  const b = prop.body;
  const s = 62;
  const dmg = 1 - prop.hp / prop.maxHp;
  const c = prop.char;
  const light = mixColor('#9b6a3d', BODY_CHAR, c * 0.8);
  const mid = mixColor('#7d512c', BODY_CHAR, c * 0.8);
  const dark = mixColor('#58371c', BODY_CHAR, c * 0.8);
  const rim = mixColor('#b98a55', BODY_CHAR, c * 0.8);

  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, -s / 2 + 2.4, -s / 2 + 3.6, s, s, 5);
  ctx.fill();

  const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  g.addColorStop(0, light);
  g.addColorStop(0.5, mid);
  g.addColorStop(1, dark);
  ctx.fillStyle = g;
  rr(ctx, -s / 2, -s / 2, s, s, 5);
  ctx.fill();

  // Planks.
  ctx.save();
  rr(ctx, -s / 2, -s / 2, s, s, 5);
  ctx.clip();
  ctx.strokeStyle = 'rgba(40,22,10,0.38)';
  ctx.lineWidth = 1.5;
  for (const x of [-s / 6, s / 6]) {
    ctx.beginPath();
    ctx.moveTo(x, -s / 2);
    ctx.lineTo(x, s / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,180,0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, -s / 2);
    ctx.lineTo(x + 2, s / 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(40,22,10,0.38)';
    ctx.lineWidth = 1.5;
  }
  // Wood grain streaks.
  ctx.strokeStyle = 'rgba(45,26,12,0.2)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    const gy = -s / 2 + 10 + i * 11;
    const gx = -s / 2 + 5 + hash(prop.seed + i) * 14;
    ctx.beginPath();
    ctx.moveTo(gx, gy);
    ctx.quadraticCurveTo(gx + 12, gy - 2 + hash(prop.seed + i * 3) * 4, gx + 26, gy);
    ctx.stroke();
  }
  ctx.restore();

  // Frame & diagonal brace.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 6;
  ctx.strokeRect(-s / 2 + 4.5, -s / 2 + 4.5, s - 9, s - 9);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-s / 2 + 7.4, -s / 2 + 7.4, s - 14.8, s - 14.8);
  ctx.strokeStyle = dark;
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(-s / 2 + 9, -s / 2 + 9);
  ctx.lineTo(s / 2 - 9, s / 2 - 9);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(230,195,145,0.28)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-s / 2 + 10, -s / 2 + 11);
  ctx.lineTo(s / 2 - 11, s / 2 - 10);
  ctx.stroke();

  // Outer border.
  ctx.strokeStyle = 'rgba(26,14,7,0.8)';
  ctx.lineWidth = 2;
  rr(ctx, -s / 2, -s / 2, s, s, 5);
  ctx.stroke();

  // Nails.
  for (const [nx, ny] of [
    [-s / 2 + 9, -s / 2 + 9],
    [s / 2 - 9, -s / 2 + 9],
    [-s / 2 + 9, s / 2 - 9],
    [s / 2 - 9, s / 2 - 9],
  ]) {
    ctx.fillStyle = 'rgba(25,18,14,0.8)';
    ctx.beginPath();
    ctx.arc(nx, ny, 2, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(230,220,200,0.32)';
    ctx.beginPath();
    ctx.arc(nx - 0.6, ny - 0.6, 0.8, 0, TAU);
    ctx.fill();
  }

  // Stencil.
  ctx.save();
  ctx.translate(0, 0);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(32,20,12,0.42)';
  ctx.font = '700 12px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('LAB·07', 0, 0.5);
  ctx.restore();

  // Cracks as damage builds.
  const cracks = Math.floor(dmg * 5);
  if (cracks > 0) {
    ctx.strokeStyle = 'rgba(18,10,6,0.72)';
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i < cracks; i++) {
      const side = Math.floor(hash(prop.seed + i * 7.1) * 4);
      let cx = side === 0 ? -s / 2 : side === 1 ? s / 2 : (hash(prop.seed + i) - 0.5) * s;
      let cy = side === 2 ? -s / 2 : side === 3 ? s / 2 : (hash(prop.seed + i + 4) - 0.5) * s;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      let ang = Math.atan2(-cy, -cx) + (hash(prop.seed + i * 2.3) - 0.5) * 0.9;
      for (let j = 0; j < 3; j++) {
        const len = 7 + hash(prop.seed + i * 3 + j) * 8;
        cx += Math.cos(ang) * len;
        cy += Math.sin(ang) * len;
        ctx.lineTo(cx, cy);
        ang += (hash(prop.seed + i * 5 + j) - 0.5) * 1.4;
      }
      ctx.stroke();
    }
  }

  if (c > 0.15) {
    // Glowing burn edge.
    ctx.strokeStyle = `rgba(255,120,40,${0.12 + c * 0.18})`;
    ctx.lineWidth = 2.2;
    rr(ctx, -s / 2 + 1, -s / 2 + 1, s - 2, s - 2, 5);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBarrel(ctx: CanvasRenderingContext2D, prop: Prop) {
  const b = prop.body;
  const w = 46;
  const h = 64;
  const r = 10;
  const dmg = 1 - prop.hp / prop.maxHp;
  const c = prop.char;

  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, -w / 2 + 2.4, -h / 2 + 3.6, w, h, r);
  ctx.fill();

  const bodyColor = (hex: string) => mixColor(hex, BODY_CHAR, c * 0.78);
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, bodyColor('#741c17'));
  g.addColorStop(0.32, bodyColor('#d24a35'));
  g.addColorStop(0.58, bodyColor('#b5382a'));
  g.addColorStop(1, bodyColor('#641712'));
  ctx.fillStyle = g;
  rr(ctx, -w / 2, -h / 2, w, h, r);
  ctx.fill();

  ctx.save();
  rr(ctx, -w / 2, -h / 2, w, h, r);
  ctx.clip();

  // Top & bottom metal rims.
  const rim = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  rim.addColorStop(0, '#2f3540');
  rim.addColorStop(0.35, '#7c8798');
  rim.addColorStop(0.7, '#434c5a');
  rim.addColorStop(1, '#222831');
  ctx.fillStyle = rim;
  ctx.fillRect(-w / 2, -h / 2, w, 8);
  ctx.fillRect(-w / 2, h / 2 - 8, w, 8);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-w / 2, -h / 2 + 7, w, 1.5);
  ctx.fillRect(-w / 2, h / 2 - 9.5, w, 1.5);

  // Hazard band.
  ctx.save();
  ctx.beginPath();
  ctx.rect(-w / 2, -9, w, 18);
  ctx.clip();
  ctx.fillStyle = mixColor('#d9a32c', BODY_CHAR, c * 0.7);
  ctx.fillRect(-w / 2, -9, w, 18);
  ctx.fillStyle = 'rgba(16,18,22,0.86)';
  for (let sx = -w / 2 - 18; sx < w / 2 + 18; sx += 16) {
    ctx.beginPath();
    ctx.moveTo(sx, 9);
    ctx.lineTo(sx + 8, 9);
    ctx.lineTo(sx + 26, -9);
    ctx.lineTo(sx + 18, -9);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(-w / 2, -9, w, 2);
  ctx.fillRect(-w / 2, 7, w, 2);

  // Highlights and ribs.
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  rr(ctx, -w / 2 + 7, -h / 2 + 12, 5, h - 24, 2.5);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.fillRect(-w / 2, -17, w, 2);
  ctx.fillRect(-w / 2, 15, w, 2);

  // Dent marks from damage.
  const dents = Math.floor(dmg * 4);
  for (let i = 0; i < dents; i++) {
    const dx = (hash(prop.seed + i * 4.3) - 0.5) * (w - 18);
    const dy = (hash(prop.seed + i * 7.7) - 0.5) * (h - 28);
    ctx.fillStyle = 'rgba(20,14,12,0.5)';
    ctx.beginPath();
    ctx.ellipse(dx, dy, 4.5, 3, 0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,170,140,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(dx, dy, 5.5, 3.4, 5.6);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(20,8,7,0.85)';
  ctx.lineWidth = 2.2;
  rr(ctx, -w / 2, -h / 2, w, h, r);
  ctx.stroke();

  // Warning glyph.
  ctx.fillStyle = 'rgba(20,14,12,0.68)';
  ctx.beginPath();
  ctx.moveTo(0, -6.5);
  ctx.lineTo(6, 4.5);
  ctx.lineTo(-6, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,214,120,0.9)';
  ctx.font = '800 10px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 0, 1.3);
  ctx.restore();
}

export function drawGlassPane(ctx: CanvasRenderingContext2D, glass: GlassPane) {
  const { x, y, w, h } = glass;
  const left = x - w / 2;
  const top = y - h / 2;
  const dmg = 1 - glass.hp / glass.maxHp;

  ctx.save();

  // Brackets.
  ctx.fillStyle = '#2a3544';
  rr(ctx, left - 7, top - 5, w + 14, 9, 3);
  ctx.fill();
  rr(ctx, left - 8, top + h - 4, w + 16, 9, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(180,205,235,0.22)';
  ctx.fillRect(left - 5, top - 4.2, w + 10, 1.5);
  ctx.fillRect(left - 6, top + h - 3.2, w + 12, 1.5);
  ctx.fillStyle = '#111822';
  for (const bx of [left - 4, left + w + 4]) {
    ctx.beginPath();
    ctx.arc(bx, top - 0.5, 1.6, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(bx, top + h + 0.5, 1.6, 0, TAU);
    ctx.fill();
  }

  // Glass sheet.
  const g = ctx.createLinearGradient(left, top, left + w, top + h);
  g.addColorStop(0, 'rgba(170,232,250,0.3)');
  g.addColorStop(0.45, 'rgba(215,246,255,0.44)');
  g.addColorStop(1, 'rgba(110,192,222,0.24)');
  ctx.fillStyle = g;
  rr(ctx, left, top, w, h, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(195,242,255,0.68)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Reflections.
  ctx.save();
  rr(ctx, left, top, w, h, 3);
  ctx.clip();
  ctx.fillStyle = 'rgba(240,253,255,0.26)';
  for (const [off, width] of [
    [0.22, 0.08],
    [0.46, 0.035],
    [0.74, 0.06],
  ]) {
    ctx.beginPath();
    ctx.moveTo(left + w * off, top);
    ctx.lineTo(left + w * off + w * width + 6, top);
    ctx.lineTo(left + w * off - w * 0.5 + w * width, top + h);
    ctx.lineTo(left + w * off - w * 0.5, top + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Cracks.
  if (dmg > 0.08) {
    ctx.save();
    rr(ctx, left, top, w, h, 3);
    ctx.clip();
    const cracks = 2 + Math.floor(dmg * 5);
    for (let i = 0; i < cracks; i++) {
      let cx = x + (hash(glass.seed + i * 3.7) - 0.5) * w * 0.5;
      let cy = top + 14 + hash(glass.seed + i * 5.1) * (h - 28);
      ctx.strokeStyle = `rgba(235,252,255,${0.4 + dmg * 0.4})`;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      let ang = (hash(glass.seed + i * 2.9) - 0.5) * 2.2 + (i % 2 === 0 ? 0.7 : 2.4);
      for (let j = 0; j < 3; j++) {
        const len = 9 + hash(glass.seed + i * 7 + j) * 12;
        cx += Math.cos(ang) * len;
        cy += Math.sin(ang) * len;
        ctx.lineTo(cx, cy);
        ang += (hash(glass.seed + i * 11 + j) - 0.5) * 1.5;
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

export function drawGrenade(ctx: CanvasRenderingContext2D, grenade: Grenade, time: number) {
  const b = grenade.body;
  const blinkRate = grenade.fuse < 0.6 ? 18 : 7;
  const blink = Math.sin(time * blinkRate) > 0;
  const hot = grenade.fuse < 0.6;
  const mini = !!grenade.mini;
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  if (mini) ctx.scale(0.62, 0.62);

  if (grenade.mine) {
    const arm = grenade.arm ?? 0;
    const armed = arm <= 0;
    const triggered = grenade.fuse < 500;
    const blinkRate = triggered ? 28 : armed ? 10 : 5;
    const blink = Math.sin(time * blinkRate + grenade.seed) > 0;
    // Ground shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(2, 4, 14, 7, 0, 0, TAU);
    ctx.fill();
    // Armed pulse ring.
    if (armed) {
      ctx.save();
      ctx.strokeStyle = `rgba(255,100,70,${(0.22 + 0.16 * Math.sin(time * 6 + grenade.seed)).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 5]);
      ctx.lineDashOffset = -time * 16;
      ctx.beginPath();
      ctx.arc(0, 0, 19, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    // Base disc.
    const dg = ctx.createRadialGradient(-4, -4, 1, 0, 0, 14);
    dg.addColorStop(0, '#7a8798');
    dg.addColorStop(0.55, '#3c4655');
    dg.addColorStop(1, '#151b24');
    ctx.fillStyle = dg;
    ctx.strokeStyle = 'rgba(6,9,13,0.9)';
    ctx.lineWidth = 1.8;
    rr(ctx, -13, -11, 26, 22, 8);
    ctx.fill();
    ctx.stroke();
    // Hazard chevrons on the rim.
    ctx.fillStyle = '#e6ac2f';
    for (const hx of [-9.5, -3.2, 3.2, 9.5]) ctx.fillRect(hx - 1.1, 7.6, 2.2, 3);
    ctx.fillStyle = 'rgba(10,12,16,0.7)';
    for (const hx of [-7, -4.4, -0.6, 2, 5.6, 8.2]) ctx.fillRect(hx, 7.6, 1, 3);
    // Top plate and screws.
    ctx.fillStyle = '#2a3340';
    rr(ctx, -8.5, -8, 17, 14, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,182,208,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (const [sx, sy] of [[-5.8, -5.2], [5.8, -5.2], [-5.8, 2.4], [5.8, 2.4]] as const) {
      ctx.fillStyle = '#9fb0c4';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.25, 0, TAU);
      ctx.fill();
    }
    // Tri-prong trigger pins.
    ctx.strokeStyle = '#b8c4d4';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    for (const a of [-2.2, 0.2, 1.9]) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 11);
      ctx.lineTo(Math.cos(a) * 17.5, Math.sin(a) * 15);
      ctx.stroke();
    }
    // Blinking LED.
    if (blink) {
      ctx.save();
      ctx.shadowColor = triggered ? '#ff4a2e' : '#ff513c';
      ctx.shadowBlur = 13;
      ctx.fillStyle = triggered ? '#ff5a3c' : '#ff6d55';
      ctx.beginPath();
      ctx.arc(0, -0.8, 3.1, 0, TAU);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = armed ? '#6b2820' : '#33404e';
      ctx.beginPath();
      ctx.arc(0, -0.8, 3.1, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(-0.9, -1.8, 0.9, 0, TAU);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.arc(2, 3, 11, 0, TAU);
  ctx.fill();

  const emp = !!grenade.emp;
  const g = ctx.createRadialGradient(-4, -4, 1, 0, 0, 12);
  g.addColorStop(0, emp ? '#fff2b0' : mini ? '#f0ad62' : '#7d8f66');
  g.addColorStop(0.6, emp ? '#c9a23a' : mini ? '#a35f2c' : '#495a3f');
  g.addColorStop(1, emp ? '#4a3a12' : mini ? '#5c3317' : '#2a3526');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, TAU);
  ctx.fill();
  if (emp) {
    // Copper coil wrapped around the pulse charge.
    ctx.strokeStyle = 'rgba(86,62,14,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-10, -4.5);
    ctx.lineTo(10, -4.5);
    ctx.moveTo(-10, 5);
    ctx.lineTo(10, 5);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(8,12,8,0.8)';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Segment lines.
  ctx.strokeStyle = 'rgba(15,22,13,0.5)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.lineTo(10, -2);
  ctx.moveTo(-10, 3.5);
  ctx.lineTo(10, 3.5);
  ctx.stroke();

  // Cap and pin.
  ctx.fillStyle = '#8b95a2';
  rr(ctx, -5, -15, 10, 6, 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(10,14,20,0.7)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(8, -12, 4.5, 0, TAU);
  ctx.stroke();

  // Blinking LED and fuse ring.
  ctx.strokeStyle = 'rgba(10,14,12,0.45)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 14.5, -Math.PI / 2, -Math.PI / 2 + TAU * (grenade.fuse / grenade.fuseMax));
  ctx.stroke();
  if (blink) {
    ctx.save();
    ctx.shadowColor = hot ? '#ff5a3c' : '#ffb347';
    ctx.shadowBlur = 12;
    ctx.fillStyle = hot ? '#ff6a4a' : '#ffc35a';
    ctx.beginPath();
    ctx.arc(0, 0.8, 2.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  } else {
    ctx.fillStyle = '#5a2c25';
    ctx.beginPath();
    ctx.arc(0, 0.8, 2.6, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

export function drawShard(ctx: CanvasRenderingContext2D, shard: Shard) {
  const b = shard.body;
  const lifeK = Math.min(1, shard.life / Math.min(1, shard.maxLife));
  ctx.save();
  ctx.translate(b.position.x, b.position.y);
  ctx.rotate(b.angle);
  ctx.globalAlpha = Math.min(1, lifeK * 1.4);
  ctx.fillStyle = 'rgba(155,225,245,0.62)';
  ctx.beginPath();
  ctx.moveTo(-shard.size, shard.size * 0.6);
  ctx.lineTo(shard.size, -shard.size * 0.2);
  ctx.lineTo(-shard.size * 0.2, -shard.size);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(230,250,255,0.8)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// The lab's weapon arm (aims from the bottom center of the arena)
// ---------------------------------------------------------------------------

export const ARM_PIVOT = { x: 900, y: 852 };
export const ARM_BASE = { x: 900, y: 900 };

export const ARM_LENGTHS: Record<ToolId, number> = {
  grab: 46,
  spawn: 46,
  clone: 52,
  heal: 46,
  erase: 46,
  revolver: 52,
  smg: 54,
  shotgun: 58,
  sniper: 82,
  minigun: 64,
  railgun: 82,
  rocket: 62,
  tesla: 60,
  flame: 58,
  freeze: 58,
  cluster: 56,
  mine: 48,
  meteor: 58,
  sword: 46,
  hammer: 46,
  punch: 46,
  grenade: 46,
  vortex: 46,
  godfists: 52,
  golden: 54,
  singularity: 50,
  plasma: 58,
  launcher: 56,
  ripper: 50,
  sawblade: 52,
  sonic: 56,
  cryobomb: 48,
  acid: 56,
  emp: 52,
  repulsor: 50,
  skylance: 66,
  sentry: 50,
  boomerang: 50,
  swarm: 58,
};

export interface ArmState {
  aimAngle: number;
  recoil: number; // 0..1
  muzzleFlash: number; // seconds remaining
  muzzleGlow: number; // 0..1
  active: boolean;
  /** Minigun spin-up, 0..1. */
  spin: number;
  /** Railgun charge, 0..1. */
  charge: number;
}

function emissionColor(tool: ToolDef): string {
  switch (tool.id) {
    case 'heal':
      return '#6ff0b0';
    case 'erase':
      return '#ff7c6b';
    case 'freeze':
      return '#7fe6ff';
    case 'flame':
      return '#ffa03a';
    case 'railgun':
      return '#7fd8ff';
    case 'rocket':
      return '#ff9a4a';
    case 'tesla':
      return '#9fdcff';
    case 'minigun':
      return '#ffcf6a';
    case 'vortex':
      return '#b993ff';
    case 'cluster':
      return '#ffc06b';
    case 'punch':
      return '#ffcf8a';
    case 'spawn':
      return '#ffcf7a';
    case 'clone':
      return '#7ff0d4';
    case 'mine':
      return '#ff7058';
    case 'meteor':
      return '#ffb347';
    case 'godfists':
      return '#ffe08a';
    case 'golden':
      return '#ffd54a';
    case 'singularity':
      return '#c09bff';
    case 'plasma':
      return '#b48cff';
    case 'launcher':
      return '#ffb04a';
    case 'ripper':
      return '#ff8a6a';
    case 'sawblade':
      return '#d8e6f2';
    case 'sonic':
      return '#9fd8ff';
    case 'cryobomb':
      return '#9fe8ff';
    case 'acid':
      return '#9be65a';
    case 'emp':
      return '#ffe27a';
    case 'skylance':
      return '#ffd36a';
    case 'sentry':
      return '#7ff0d4';
    case 'boomerang':
      return '#ffb347';
    case 'swarm':
      return '#ff8a5c';
    case 'repulsor':
      return '#ff9fc0';
    default:
      return '#f5b04c';
  }
}

function hazardPlate(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, step = 12) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#d9a227';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#12161c';
  for (let sx = x - h; sx < x + w + h; sx += step) {
    ctx.beginPath();
    ctx.moveTo(sx, y + h);
    ctx.lineTo(sx + step / 2, y + h);
    ctx.lineTo(sx + step / 2 + h, y);
    ctx.lineTo(sx + h, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawMuzzleFlash(ctx: CanvasRenderingContext2D, x: number, color: string, strength: number, time: number) {
  if (strength <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const r = 30 * strength;
  const gg = ctx.createRadialGradient(x, 0, 0, x, 0, r);
  gg.addColorStop(0, `rgba(255,252,235,${0.95 * strength})`);
  gg.addColorStop(0.4, `rgba(255,205,105,${0.7 * strength})`);
  gg.addColorStop(1, 'rgba(255,130,40,0)');
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.arc(x, 0, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,236,180,${0.9 * strength})`;
  ctx.lineCap = 'round';
  const spikes = 5;
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * TAU + Math.sin(time * 60) * 0.3;
    const len = (i % 2 === 0 ? 26 : 16) * strength;
    ctx.lineWidth = i % 2 === 0 ? 3.2 : 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * 3, Math.sin(a) * 3);
    ctx.lineTo(x + Math.cos(a) * len, Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.restore();
  void color;
}

function drawToolHead(
  ctx: CanvasRenderingContext2D,
  tool: ToolDef,
  state: ArmState,
  time: number,
) {
  const id = tool.id;
  const accent = emissionColor(tool);

  // Shared mount.
  const mg = ctx.createLinearGradient(0, -12, 0, 12);
  mg.addColorStop(0, '#4d5d72');
  mg.addColorStop(0.45, '#2b3747');
  mg.addColorStop(1, '#141b25');
  ctx.fillStyle = mg;
  rr(ctx, 3, -11, 25, 22, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,12,18,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = 'rgba(242,163,58,0.9)';
  rr(ctx, 8, -9.5, 4.5, 19, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  rr(ctx, 14, -8, 11, 3, 1.5);
  ctx.fill();
  rr(ctx, 14, 5, 11, 3, 1.5);
  ctx.fill();

  let flashX = 46;
  let flashColor = 'rgb(255,190,90)';
  let flashStrength = 0;

  if (id === 'revolver') {
    flashX = 52;
    flashColor = 'rgb(255,190,90)';
    // Cylinder.
    const cg = ctx.createRadialGradient(28, -4, 1, 29, 0, 11);
    cg.addColorStop(0, '#6f7f95');
    cg.addColorStop(0.6, '#3a4759');
    cg.addColorStop(1, '#1a222d');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(29, 0, 9.5, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(7,10,15,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#131a23';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      ctx.beginPath();
      ctx.arc(29 + Math.cos(a) * 5.2, Math.sin(a) * 5.2, 1.5, 0, TAU);
      ctx.fill();
    }
    // Barrel.
    const bg = ctx.createLinearGradient(0, -6, 0, 6);
    bg.addColorStop(0, '#7e8ea4');
    bg.addColorStop(0.4, '#3f4d60');
    bg.addColorStop(1, '#131a23');
    ctx.fillStyle = bg;
    rr(ctx, 33, -5.5, 19, 11, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#121922';
    rr(ctx, 49, -6.5, 3.5, 13, 1.5);
    ctx.fill();
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 46.5, -8.6, 3.4, 3, 1);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(35, -3.6, 13, 1.4);
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'smg') {
    flashX = 54;
    flashColor = 'rgb(255,200,110)';
    const bg = ctx.createLinearGradient(0, -9, 0, 9);
    bg.addColorStop(0, '#5f6f85');
    bg.addColorStop(0.45, '#2f3b4c');
    bg.addColorStop(1, '#141b25');
    ctx.fillStyle = bg;
    rr(ctx, 21, -8.5, 27, 17, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Barrel shroud.
    ctx.fillStyle = '#1b232e';
    rr(ctx, 46, -3.6, 8, 7.2, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    for (let i = 0; i < 3; i++) ctx.fillRect(27 + i * 4.5, -5.2, 2.4, 2);
    // Magazine.
    ctx.save();
    ctx.translate(33, 7.5);
    ctx.rotate(0.18);
    ctx.fillStyle = '#26303d';
    rr(ctx, -4, 0, 8.5, 17, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
    // Sight.
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 43, -10.6, 3, 3.2, 1);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'shotgun') {
    flashX = 58;
    flashColor = 'rgb(255,180,80)';
    const bg = ctx.createLinearGradient(0, -8, 0, 8);
    bg.addColorStop(0, '#6f8096');
    bg.addColorStop(0.45, '#344152');
    bg.addColorStop(1, '#131a23');
    ctx.fillStyle = bg;
    rr(ctx, 21, -9.5, 19, 19, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Twin barrels.
    for (const by of [-5, 1]) {
      const bgr = ctx.createLinearGradient(0, by, 0, by + 5);
      bgr.addColorStop(0, '#8192a8');
      bgr.addColorStop(1, '#1a222d');
      ctx.fillStyle = bgr;
      rr(ctx, 37, by, 21, 5.6, 2.4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,9,14,0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    // Wooden fore-end.
    ctx.fillStyle = '#8b5a2f';
    rr(ctx, 38, 7.5, 14, 4.6, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30,16,8,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'sniper') {
    flashX = 82;
    flashColor = 'rgb(150,225,255)';
    const bg = ctx.createLinearGradient(0, -8, 0, 8);
    bg.addColorStop(0, '#5c6c82');
    bg.addColorStop(0.45, '#2b3747');
    bg.addColorStop(1, '#121922');
    ctx.fillStyle = bg;
    rr(ctx, 20, -6.5, 28, 13, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Long barrel.
    const br = ctx.createLinearGradient(0, -3, 0, 3);
    br.addColorStop(0, '#8fa0b7');
    br.addColorStop(0.5, '#3d4b5e');
    br.addColorStop(1, '#111820');
    ctx.fillStyle = br;
    rr(ctx, 46, -2.6, 34, 5.2, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Muzzle brake.
    ctx.fillStyle = '#1b2430';
    rr(ctx, 78, -4.6, 5, 9.2, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.stroke();
    // Scope.
    ctx.fillStyle = '#161e28';
    rr(ctx, 20, -15.5, 27, 7, 3.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(110,135,165,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#77d8ff';
    ctx.beginPath();
    ctx.arc(46, -12, 2.3, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 31, -8.5, 3, 3, 1);
    ctx.fill();
    // Faint laser glint.
    ctx.fillStyle = 'rgba(120,220,255,0.75)';
    ctx.beginPath();
    ctx.arc(82, 0, 1.6, 0, TAU);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'minigun') {
    flashX = 64;
    flashColor = 'rgb(255,205,110)';
    // Ammo drum under the housing.
    const dg = ctx.createLinearGradient(0, 4, 0, 20);
    dg.addColorStop(0, '#3c4a5d');
    dg.addColorStop(0.5, '#25303f');
    dg.addColorStop(1, '#121922');
    ctx.fillStyle = dg;
    rr(ctx, 23, 5, 19, 15, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(242,163,58,0.8)';
    rr(ctx, 26, 8, 13, 2.2, 1);
    ctx.fill();
    // Housing.
    const hg = ctx.createLinearGradient(0, -11, 0, 11);
    hg.addColorStop(0, '#66788f');
    hg.addColorStop(0.45, '#2f3b4c');
    hg.addColorStop(1, '#121922');
    ctx.fillStyle = hg;
    rr(ctx, 20, -11, 23, 22, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Cooling vents.
    ctx.fillStyle = 'rgba(8,12,18,0.6)';
    for (let i = 0; i < 3; i++) ctx.fillRect(24 + i * 4.4, -8, 2.2, 5);
    // Spinning barrel cluster.
    const spinA = state.spin * 26 + time * 0.5;
    const barrels: Array<{ y: number; depth: number }> = [];
    for (let i = 0; i < 6; i++) {
      const a = spinA + (i / 6) * TAU;
      barrels.push({ y: Math.sin(a) * 5.6, depth: Math.cos(a) });
    }
    barrels.sort((a, b) => a.depth - b.depth);
    for (const b of barrels) {
      const light = 0.45 + 0.5 * Math.max(0, b.depth);
      const grad = ctx.createLinearGradient(0, b.y - 2, 0, b.y + 2);
      grad.addColorStop(0, `rgba(${Math.round(120 * light + 60)},${Math.round(140 * light + 62)},${Math.round(166 * light + 70)},1)`);
      grad.addColorStop(0.5, `rgba(${Math.round(52 * light + 18)},${Math.round(64 * light + 22)},${Math.round(82 * light + 28)},1)`);
      grad.addColorStop(1, 'rgba(10,14,20,1)');
      ctx.fillStyle = grad;
      rr(ctx, 41, b.y - 2.2, 22, 4.4, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,9,14,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // Rotating front clamp.
    ctx.fillStyle = '#1a232f';
    rr(ctx, 56, -7.5, 4.2, 15, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Spin glow at the muzzle.
    if (state.spin > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(64, 0, 0, 64, 0, 8 + state.spin * 12);
      sg.addColorStop(0, `rgba(255,236,190,${0.5 * state.spin})`);
      sg.addColorStop(0.45, `rgba(255,180,80,${0.32 * state.spin})`);
      sg.addColorStop(1, 'rgba(255,130,40,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(64, 0, 8 + state.spin * 12, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 34, -13.2, 3.4, 3.4, 1);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'railgun') {
    flashX = 82;
    flashColor = 'rgb(140,225,255)';
    // Capacitor housing.
    const hg = ctx.createLinearGradient(0, -11, 0, 11);
    hg.addColorStop(0, '#63768e');
    hg.addColorStop(0.45, '#2c394a');
    hg.addColorStop(1, '#111821');
    ctx.fillStyle = hg;
    rr(ctx, 19, -11.5, 26, 23, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)'; 
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Capacitor cells that light up while charging.
    const lv = 0.28 + state.charge * 0.72;
    for (let i = 0; i < 3; i++) {
      const cx = 24 + i * 5.6;
      ctx.fillStyle = `rgba(110,214,255,${(0.25 + state.charge * 0.75).toFixed(3)})`;
      rr(ctx, cx, -7.5, 3.2, 15, 1.6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillRect(cx + 0.8, -6, 1, 12 * lv);
    }
    // Twin accelerator rails.
    for (const s of [-1, 1]) {
      const rg = ctx.createLinearGradient(0, s * 7, 0, s * 2.4);
      rg.addColorStop(0, '#8ea1b9');
      rg.addColorStop(0.45, '#3b4a5e');
      rg.addColorStop(1, '#131b25');
      ctx.fillStyle = rg;
      rr(ctx, 42, s === -1 ? -8.4 : 2.8, 38, 5.6, 2.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,9,14,0.85)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    // Glowing gap between the rails.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = `rgba(120,220,255,${(0.16 + state.charge * 0.55).toFixed(3)})`;
    rr(ctx, 43, -2.8, 37, 5.6, 2.8);
    ctx.fill();
    // Coil rings.
    for (const rx of [50, 58, 66, 74]) {
      ctx.fillStyle = '#222d3b';
      rr(ctx, rx, -9.4, 3.6, 18.8, 1.6);
      ctx.fill();
      ctx.fillStyle = `rgba(140,226,255,${(0.35 + state.charge * 0.6).toFixed(3)})`;
      rr(ctx, rx + 1, -8, 1.4, 16, 0.7);
      ctx.fill();
    }
    ctx.restore();
    // Muzzle prongs.
    ctx.strokeStyle = '#5d7189';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(79, -5.6);
    ctx.lineTo(83, -6.6);
    ctx.moveTo(79, 5.6);
    ctx.lineTo(83, 6.6);
    ctx.stroke();
    // Charge glow.
    if (state.charge > 0.01 || state.muzzleGlow > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gr = 6 + state.charge * 20;
      const cg = ctx.createRadialGradient(78, 0, 0, 78, 0, gr);
      cg.addColorStop(0, `rgba(240,252,255,${0.85 * Math.max(state.charge, state.muzzleGlow * 0.8)})`);
      cg.addColorStop(0.4, `rgba(120,220,255,${0.55 * Math.max(state.charge, state.muzzleGlow * 0.8)})`);
      cg.addColorStop(1, 'rgba(60,150,255,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(78, 0, gr, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 32, -13.6, 3.4, 3.4, 1);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'rocket') {
    flashX = 62;
    flashColor = 'rgb(255,170,80)';
    // Back blast glow.
    const heat = 0.3 + 0.18 * Math.sin(time * 11) + state.muzzleFlash * 4;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bglow = ctx.createRadialGradient(14, 0, 0, 14, 0, 17);
    bglow.addColorStop(0, `rgba(255,196,110,${Math.min(0.85, heat * 0.6)})`);
    bglow.addColorStop(0.5, `rgba(255,120,40,${Math.min(0.5, heat * 0.3)})`);
    bglow.addColorStop(1, 'rgba(255,90,20,0)');
    ctx.fillStyle = bglow;
    ctx.beginPath();
    ctx.arc(14, 0, 17, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Launch tube.
    const tg = ctx.createLinearGradient(0, -11, 0, 11);
    tg.addColorStop(0, '#6b7d95');
    tg.addColorStop(0.42, '#334052');
    tg.addColorStop(1, '#111821');
    ctx.fillStyle = tg;
    rr(ctx, 17, -10, 42, 20, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.88)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Flared rear vent.
    ctx.fillStyle = '#1a232f';
    ctx.beginPath();
    ctx.moveTo(19, -9);
    ctx.lineTo(12, -12.5);
    ctx.lineTo(12, 12.5);
    ctx.lineTo(19, 9);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)'; 
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Front rim.
    ctx.fillStyle = '#222d3a';
    rr(ctx, 55, -11, 5.5, 22, 2.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Warhead tip in the tube.
    ctx.fillStyle = '#d6492f';
    ctx.beginPath();
    ctx.moveTo(52, -4.6);
    ctx.lineTo(63, 0);
    ctx.lineTo(52, 4.6);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,10,6,0.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,235,210,0.5)';
    rr(ctx, 53.5, -1.6, 5, 1.4, 0.7);
    ctx.fill();
    // Hazard stripe and sight.
    ctx.fillStyle = '#e0a92f';
    ctx.save();
    ctx.beginPath();
    ctx.rect(28, -10, 12, 20);
    ctx.clip();
    for (let i = -3; i < 5; i++) {
      ctx.beginPath();
      ctx.moveTo(26 + i * 5, 10);
      ctx.lineTo(29 + i * 5, 10);
      ctx.lineTo(35 + i * 5, -10);
      ctx.lineTo(32 + i * 5, -10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = '#1a232f';
    rr(ctx, 34, -15, 15, 4.5, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.8)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#ffb65e';
    ctx.beginPath();
    ctx.arc(48, -12.8, 1.8, 0, TAU);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'tesla') {
    flashX = 58;
    flashColor = 'rgb(150,222,255)';
    // Coil housing.
    const hg = ctx.createLinearGradient(0, -10, 0, 10);
    hg.addColorStop(0, '#657791');
    hg.addColorStop(0.45, '#2e3b4d');
    hg.addColorStop(1, '#111822');
    ctx.fillStyle = hg;
    rr(ctx, 20, -10, 24, 20, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Copper coil windings.
    for (let i = 0; i < 3; i++) {
      const cx = 27 + i * 4.6;
      const cg = ctx.createLinearGradient(0, -8, 0, 8);
      cg.addColorStop(0, '#e3a565');
      cg.addColorStop(0.5, '#a5653a');
      cg.addColorStop(1, '#5b321c');
      ctx.fillStyle = cg;
      rr(ctx, cx, -8.4, 3.2, 16.8, 1.5);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,230,190,0.35)';
      ctx.fillRect(cx + 0.7, -7, 0.9, 14);
    }
    // Prongs.
    ctx.strokeStyle = '#6d8199';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(42, -6);
    ctx.quadraticCurveTo(51, -6, 57, -8.2);
    ctx.moveTo(42, 6);
    ctx.quadraticCurveTo(51, 6, 57, 8.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,225,255,0.35)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 33, -12.5, 3.2, 3, 1);
    ctx.fill();
    // Plasma orb and mini arcs.
    const glow = Math.max(state.muzzleGlow, state.active ? 0.55 + 0.2 * Math.sin(time * 23) : 0.18 + 0.06 * Math.sin(time * 5));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const og = ctx.createRadialGradient(58, 0, 0, 58, 0, 6 + glow * 14);
    og.addColorStop(0, `rgba(244,252,255,${0.9 * glow})`);
    og.addColorStop(0.35, `rgba(130,215,255,${0.7 * glow})`);
    og.addColorStop(1, 'rgba(70,130,255,0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(58, 0, 6 + glow * 14, 0, TAU);
    ctx.fill();
    // Flickering arcs between the prongs.
    ctx.strokeStyle = `rgba(190,236,255,${(0.45 + glow * 0.45).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    for (let k = 0; k < 2; k++) {
      const ph = time * 33 + k * 2.3;
      ctx.beginPath();
      ctx.moveTo(57, -8.2);
      for (let j = 1; j <= 3; j++) {
        ctx.lineTo(57 + j * 2 + Math.sin(ph + j * 1.7) * 1.4, -8.2 + (j / 3) * 16.4 + Math.cos(ph * 1.3 + j) * 2.2);
      }
      ctx.lineTo(57, 8.2);
      ctx.stroke();
    }
    ctx.restore();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.4);
  } else if (id === 'flame') {
    flashX = 58;
    flashColor = 'rgb(255,150,50)';
    // Fuel tank.
    const tg = ctx.createLinearGradient(0, 6, 0, 19);
    tg.addColorStop(0, '#c34a35');
    tg.addColorStop(0.55, '#8e2a20');
    tg.addColorStop(1, '#4e1510');
    ctx.fillStyle = tg;
    rr(ctx, 7, 6, 25, 12, 5.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#2a323d';
    ctx.fillRect(12, 6, 3, 12);
    ctx.fillRect(24, 6, 3, 12);
    // Lance.
    const lg = ctx.createLinearGradient(0, -5, 0, 5);
    lg.addColorStop(0, '#7c8da4');
    lg.addColorStop(0.5, '#364456');
    lg.addColorStop(1, '#131a23');
    ctx.fillStyle = lg;
    rr(ctx, 25, -4.2, 25, 8.4, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Flared nozzle.
    ctx.fillStyle = '#242e3b';
    ctx.beginPath();
    ctx.moveTo(49, -4.5);
    ctx.lineTo(58, -6.5);
    ctx.lineTo(58, 6.5);
    ctx.lineTo(49, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(242,163,58,0.85)';
    ctx.fillRect(34, -5.8, 3, 11.6);
    // Pilot light.
    const fk = 0.55 + 0.25 * Math.sin(time * 19) + state.muzzleGlow * 0.6;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const pg = ctx.createRadialGradient(59, 0, 0, 59, 0, 12 * fk);
    pg.addColorStop(0, 'rgba(255,244,200,0.95)');
    pg.addColorStop(0.4, 'rgba(255,170,60,0.7)');
    pg.addColorStop(1, 'rgba(255,110,30,0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(59, 0, 12 * fk, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.55);
  } else if (id === 'freeze') {
    flashX = 58;
    flashColor = 'rgb(120,220,255)';
    const lg = ctx.createLinearGradient(0, -6, 0, 6);
    lg.addColorStop(0, '#6f8199');
    lg.addColorStop(0.5, '#303d4f');
    lg.addColorStop(1, '#121922');
    ctx.fillStyle = lg;
    rr(ctx, 23, -6.5, 20, 13, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Fins.
    ctx.fillStyle = '#222c39';
    for (const fx of [31, 36, 41]) {
      rr(ctx, fx, -9, 2.6, 18, 1);
      ctx.fill();
    }
    // Cryo tube.
    const cg = ctx.createLinearGradient(0, -6, 0, 6);
    cg.addColorStop(0, '#d6f7ff');
    cg.addColorStop(0.5, '#69d5f5');
    cg.addColorStop(1, '#2478a0');
    ctx.fillStyle = cg;
    rr(ctx, 43, -5.2, 11, 10.4, 4.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,20,30,0.8)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    rr(ctx, 45.5, -3.4, 6, 2.2, 1.1);
    ctx.fill();
    // Muzzle ring.
    ctx.fillStyle = '#26313f';
    rr(ctx, 53, -5.6, 5, 11.2, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,220,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Cold glow.
    const glow = 0.25 + state.muzzleGlow * 0.7 + 0.05 * Math.sin(time * 5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gg = ctx.createRadialGradient(58, 0, 0, 58, 0, 16);
    gg.addColorStop(0, `rgba(190,244,255,${0.7 * glow})`);
    gg.addColorStop(1, 'rgba(80,190,255,0)');
    ctx.fillStyle = gg;
    ctx.beginPath();
    ctx.arc(58, 0, 16, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'cluster') {
    flashX = 58;
    flashColor = 'rgb(255,190,100)';
    // Drum magazine.
    const dg = ctx.createLinearGradient(0, 4, 0, 22);
    dg.addColorStop(0, '#c08c3e');
    dg.addColorStop(0.5, '#7d5823');
    dg.addColorStop(1, '#3c2a12');
    ctx.fillStyle = dg;
    rr(ctx, 18, 5, 26, 17, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Drum chambers.
    ctx.fillStyle = '#22180c';
    for (let i = 0; i < 3; i++) {
      rr(ctx, 22 + i * 6.6, 8.5, 4.4, 4.4, 1.2);
      ctx.fill();
    }
    // Wide launcher tube.
    const tg = ctx.createLinearGradient(0, -12, 0, 10);
    tg.addColorStop(0, '#8a9aae');
    tg.addColorStop(0.45, '#3d4b5e');
    tg.addColorStop(1, '#141b24');
    ctx.fillStyle = tg;
    rr(ctx, 20, -11, 34, 21, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.88)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Flared muzzle bell.
    ctx.fillStyle = '#1b2532';
    ctx.beginPath();
    ctx.moveTo(53, -10);
    ctx.lineTo(60, -14);
    ctx.lineTo(60, 13);
    ctx.lineTo(53, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Hazard band.
    ctx.fillStyle = '#e0a92f';
    ctx.fillRect(31, -11, 5.5, 21);
    ctx.fillStyle = 'rgba(12,12,12,0.7)';
    ctx.fillRect(34.2, -11, 1.6, 21);
    // Cluster mark: three orange dots.
    ctx.fillStyle = '#ffc06b';
    for (const [px, py] of [[43, -5.4], [48, 0.4], [43, 5.6]] as const) {
      ctx.beginPath();
      ctx.arc(px, py, 1.9, 0, TAU);
      ctx.fill();
    }
    // Sight.
    ctx.fillStyle = '#1a232f';
    rr(ctx, 30, -16, 16, 4.6, 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.8)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    // Glow inside the bell.
    const cg = 0.25 + state.muzzleGlow * 0.7 + 0.05 * Math.sin(time * 5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cgl = ctx.createRadialGradient(58, 0, 0, 58, 0, 16);
    cgl.addColorStop(0, `rgba(255,230,170,${0.75 * cg})`);
    cgl.addColorStop(1, 'rgba(255,140,40,0)');
    ctx.fillStyle = cgl;
    ctx.beginPath();
    ctx.arc(58, 0, 16, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.5);
  } else if (id === 'clone') {
    flashX = 52;
    flashColor = 'rgb(120,245,215)';
    // Vat housing with glowing clone fluid.
    const hg = ctx.createLinearGradient(0, -11, 0, 11);
    hg.addColorStop(0, '#667b8e');
    hg.addColorStop(0.45, '#2e3d4b');
    hg.addColorStop(1, '#111a22');
    ctx.fillStyle = hg;
    rr(ctx, 20, -11, 22, 22, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Viewing window with bubbling green-teal fluid.
    const fluid = ctx.createLinearGradient(0, -8, 0, 8);
    fluid.addColorStop(0, '#d8fff6');
    fluid.addColorStop(0.45, '#58e2c5');
    fluid.addColorStop(1, '#1a7a72');
    ctx.fillStyle = fluid;
    rr(ctx, 24, -7.4, 9.5, 14.8, 4.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,24,26,0.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    for (let i = 0; i < 3; i++) {
      const by = -4 + ((time * 14 + i * 4.6) % 9.5);
      ctx.beginPath();
      ctx.arc(27 + i * 1.9, by, 0.9 + (i % 2) * 0.5, 0, TAU);
      ctx.fill();
    }
    // Twin emitters.
    for (const s of [-1, 1]) {
      const ng = ctx.createLinearGradient(0, s * 3, 0, s * 8);
      ng.addColorStop(0, '#90a2b7');
      ng.addColorStop(1, '#1a232e');
      ctx.fillStyle = ng;
      rr(ctx, 41, s === -1 ? -8.2 : 3.4, 12, 4.8, 2.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,9,14,0.85)'; 
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 33, -13.2, 3.2, 3, 1);
    ctx.fill();
    // Energy glow between the emitters.
    const glow = 0.3 + 0.55 * state.muzzleGlow + 0.08 * Math.sin(time * 6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cg = ctx.createRadialGradient(52, 0, 0, 52, 0, 15);
    cg.addColorStop(0, `rgba(220,255,246,${0.8 * glow})`);
    cg.addColorStop(0.4, `rgba(100,235,205,${0.6 * glow})`);
    cg.addColorStop(1, 'rgba(40,160,150,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(52, 0, 15, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.4);
  } else if (id === 'mine') {
    flashX = 48;
    flashColor = 'rgb(255,120,80)';
    // Squat drum launcher.
    const dg = ctx.createLinearGradient(0, -11, 0, 11);
    dg.addColorStop(0, '#78899e');
    dg.addColorStop(0.45, '#364354');
    dg.addColorStop(1, '#131a23');
    ctx.fillStyle = dg;
    rr(ctx, 18, -10, 26, 20, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.88)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Hazard strip.
    ctx.fillStyle = '#e0a92f';
    rr(ctx, 25, -10, 7, 20, 1);
    ctx.fill();
    ctx.fillStyle = 'rgba(12,12,12,0.75)';
    for (let i = 0; i < 3; i++) ctx.fillRect(26.2, -9 + i * 7 + 3, 4.6, 1.8);
    // Circular mine bay at the mouth.
    ctx.fillStyle = '#131b24';
    ctx.beginPath();
    ctx.arc(45, 0, 10, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#9fb0c4';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    // Mini mine ready to drop.
    ctx.fillStyle = '#3c4655';
    ctx.beginPath();
    ctx.arc(45, 0, 5.8, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,13,0.9)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    const ready = 0.55 + 0.45 * Math.sin(time * 7);
    ctx.save();
    ctx.shadowColor = '#ff513c';
    ctx.shadowBlur = 8 * ready;
    ctx.fillStyle = '#ff6d55';
    ctx.beginPath();
    ctx.arc(45, 0, 2.3, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Side grip.
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 21, -13, 3.2, 3.2, 1);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'meteor') {
    flashX = 58;
    flashColor = 'rgb(255,180,90)';
    // Uplink housing.
    const hg = ctx.createLinearGradient(0, -10, 0, 10);
    hg.addColorStop(0, '#70839a');
    hg.addColorStop(0.45, '#303e50');
    hg.addColorStop(1, '#111923');
    ctx.fillStyle = hg;
    rr(ctx, 19, -10.5, 27, 21, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.88)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Gold uplink bands.
    ctx.fillStyle = '#f2a33a';
    rr(ctx, 25, -10.5, 3.2, 21, 1.2);
    ctx.fill();
    rr(ctx, 36, -10.5, 3.2, 21, 1.2);
    ctx.fill();
    // Firing tube with a targeting dish above.
    const tg = ctx.createLinearGradient(0, -5, 0, 5);
    tg.addColorStop(0, '#8b9db4');
    tg.addColorStop(0.5, '#3b4a5d');
    tg.addColorStop(1, '#121a24');
    ctx.fillStyle = tg;
    rr(ctx, 42, -5.4, 14, 10.8, 3.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Dish above the housing.
    ctx.fillStyle = '#24303e';
    ctx.beginPath();
    ctx.ellipse(32, -14.4, 11, 4.2, -0.12, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.strokeStyle = '#7f93aa';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(32, -10.5);
    ctx.lineTo(32, -14.2);
    ctx.stroke();
    ctx.fillStyle = '#ffb65e';
    ctx.beginPath();
    ctx.arc(38, -14.8, 1.6, 0, TAU);
    ctx.fill();
    // Targeting lens glow.
    const glow = 0.3 + 0.6 * state.muzzleGlow + 0.07 * Math.sin(time * 5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cg = ctx.createRadialGradient(57, 0, 0, 57, 0, 15);
    cg.addColorStop(0, `rgba(255,240,205,${0.85 * glow})`);
    cg.addColorStop(0.45, `rgba(255,170,70,${0.55 * glow})`);
    cg.addColorStop(1, 'rgba(255,100,30,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(57, 0, 15, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.35);
  } else if (id === 'golden') {
    flashX = 60;
    flashColor = 'rgb(255,224,130)';
    // Gold-plated hand cannon.
    const gold = ctx.createLinearGradient(0, -10, 0, 10);
    gold.addColorStop(0, '#fff2b0');
    gold.addColorStop(0.35, '#f2c14a');
    gold.addColorStop(0.7, '#b27a1c');
    gold.addColorStop(1, '#5c3a08');
    ctx.fillStyle = gold;
    rr(ctx, 18, -9, 30, 18, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,24,4,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Long barrel.
    ctx.fillStyle = gold;
    rr(ctx, 42, -3.6, 22, 7.2, 2.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,24,4,0.9)';
    ctx.stroke();
    // Bright jewel cylinder.
    ctx.fillStyle = '#3a2406';
    ctx.beginPath();
    ctx.arc(31, 0, 7.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffe890';
    ctx.beginPath();
    ctx.arc(31, 0, 4.6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fffbe8';
    ctx.beginPath();
    ctx.arc(29.6, -1.6, 1.7, 0, TAU);
    ctx.fill();
    // Sight and engraving.
    ctx.fillStyle = '#fff0a8';
    rr(ctx, 20, -13, 9, 3.6, 1.6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(70,42,8,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(22, 4.4);
    ctx.lineTo(41, 4.4);
    ctx.stroke();
    const glow = 0.45 + 0.35 * state.muzzleGlow + 0.08 * Math.sin(time * 5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cg = ctx.createRadialGradient(56, 0, 0, 56, 0, 19);
    cg.addColorStop(0, `rgba(255,248,210,${0.8 * glow})`);
    cg.addColorStop(0.45, `rgba(255,205,90,${0.5 * glow})`);
    cg.addColorStop(1, 'rgba(255,160,40,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(56, 0, 19, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.35);
  } else if (id === 'godfists') {
    flashX = 54;
    flashColor = 'rgb(255,232,150)';
    // Colossal golden gauntlet.
    const gaunt = ctx.createLinearGradient(0, -22, 0, 22);
    gaunt.addColorStop(0, '#fff4bc');
    gaunt.addColorStop(0.35, '#ffd35e');
    gaunt.addColorStop(0.7, '#c98a22');
    gaunt.addColorStop(1, '#6e430b');
    ctx.fillStyle = gaunt;
    rr(ctx, 14, -19, 34, 38, 11);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,24,4,0.92)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Knuckle plates.
    for (let i = 0; i < 4; i++) {
      const ky = -16 + i * 9.6;
      ctx.fillStyle = gaunt;
      rr(ctx, 42, ky, 15, 8.4, 3.4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,24,4,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      rr(ctx, 45, ky + 1.3, 8.5, 1.8, 0.9);
      ctx.fill();
    }
    // Ruby power gem on the back of the fist.
    const gem = 0.65 + 0.35 * Math.sin(time * 6);
    ctx.save();
    ctx.shadowColor = '#ffb347';
    ctx.shadowBlur = 10 * gem;
    ctx.fillStyle = '#ff7a3a';
    ctx.beginPath();
    ctx.arc(29, 0, 6.4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff0b8';
    ctx.beginPath();
    ctx.arc(27.6, -1.6, 2.6 * gem, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#fff8d8';
    rr(ctx, 20, -22, 4, 44, 2);
    ctx.fill();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.45);
  } else if (id === 'singularity') {
    flashX = 56;
    flashColor = 'rgb(196,160,255)';
    // Violet gravity projector.
    const sg = ctx.createLinearGradient(0, -12, 0, 12);
    sg.addColorStop(0, '#8d7ab8');
    sg.addColorStop(0.45, '#463766');
    sg.addColorStop(1, '#1a132b');
    ctx.fillStyle = sg;
    rr(ctx, 16, -12, 28, 24, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,5,16,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Tuning rings.
    ctx.strokeStyle = '#c9b0ff';
    ctx.lineWidth = 2.2;
    for (const rx of [26, 34]) {
      ctx.beginPath();
      ctx.ellipse(rx, 0, 3.2, 13, 0, 0, TAU);
      ctx.stroke();
    }
    // Floating dark orb at the mouth.
    const pulse = 0.72 + 0.28 * Math.sin(time * 5.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const og = ctx.createRadialGradient(50, 0, 2, 50, 0, 20);
    og.addColorStop(0, `rgba(205,180,255,${0.85 * pulse})`);
    og.addColorStop(0.5, `rgba(130,95,245,${0.5 * pulse})`);
    og.addColorStop(1, 'rgba(60,30,140,0)');
    ctx.fillStyle = og;
    ctx.beginPath();
    ctx.arc(50, 0, 20, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#090514';
    ctx.beginPath();
    ctx.arc(50, 0, 8.6 * pulse, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(225,205,255,0.95)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#d9c2ff';
    rr(ctx, 21, -16, 3.4, 32, 1.6);
    ctx.fill();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.35);
  } else if (id === 'plasma') {
    flashX = 60;
    flashColor = 'rgb(190,150,255)';
    const pg = ctx.createLinearGradient(0, -11, 0, 11);
    pg.addColorStop(0, '#9d8ad0');
    pg.addColorStop(0.5, '#4c3f7a');
    pg.addColorStop(1, '#1c1633');
    ctx.fillStyle = pg;
    rr(ctx, 16, -11, 30, 22, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,5,16,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#b993ff';
    for (const cx of [24, 32, 40]) {
      ctx.beginPath();
      ctx.ellipse(cx, 0, 2, 9, 0, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#d9c6ff';
    rr(ctx, 44, -4.5, 12, 9, 3.5);
    ctx.fill();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.4);
  } else if (id === 'launcher') {
    flashX = 58;
    flashColor = 'rgb(255,176,74)';
    const lg = ctx.createLinearGradient(0, -13, 0, 13);
    lg.addColorStop(0, '#7f8fa4');
    lg.addColorStop(0.5, '#3a4759');
    lg.addColorStop(1, '#151c25');
    ctx.fillStyle = lg;
    rr(ctx, 14, -13, 36, 26, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.9)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.fillStyle = '#131a23';
    ctx.beginPath();
    ctx.arc(32, 0, 11, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#5f7089';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.fillStyle = '#ffb04a';
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + time * 1.5;
      ctx.beginPath();
      ctx.arc(32 + Math.cos(a) * 6, Math.sin(a) * 6, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#26313f';
    rr(ctx, 44, -7, 14, 14, 4);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'ripper' || id === 'sawblade') {
    flashX = 54;
    flashColor = 'rgb(230,238,246)';
    ctx.fillStyle = '#2a3442';
    rr(ctx, 14, -8, 24, 16, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    const spin = id === 'sawblade' ? state.recoil * 22 + time * 3 : time * (state.active ? 34 : 8);
    ctx.save();
    ctx.translate(46, 0);
    ctx.rotate(spin);
    const R = id === 'sawblade' ? 15 : 13;
    ctx.fillStyle = '#b9c7d6';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      const rr2 = i % 2 === 0 ? R : R * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
      else ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,12,18,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#3b495c';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.36, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffb04a';
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.14, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'sonic') {
    flashX = 58;
    flashColor = 'rgb(159,216,255)';
    const sg = ctx.createLinearGradient(0, -14, 0, 14);
    sg.addColorStop(0, '#9fb6cc');
    sg.addColorStop(0.5, '#46586e');
    sg.addColorStop(1, '#151d27');
    ctx.fillStyle = sg;
    rr(ctx, 14, -14, 32, 28, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.9)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.strokeStyle = '#9fd8ff';
    ctx.lineWidth = 2.2;
    for (const rx of [44, 50]) {
      ctx.beginPath();
      ctx.ellipse(rx, 0, 3, 11, 0, 0, TAU);
      ctx.stroke();
    }
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.muzzleGlow * 0.35);
  } else if (id === 'cryobomb') {
    flashX = 48;
    flashColor = 'rgb(159,232,255)';
    const cg = ctx.createLinearGradient(0, -10, 0, 10);
    cg.addColorStop(0, '#bfe9ff');
    cg.addColorStop(0.5, '#4e7f9f');
    cg.addColorStop(1, '#1b3045');
    ctx.fillStyle = cg;
    rr(ctx, 16, -12, 26, 24, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,10,16,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#e6f8ff';
    ctx.beginPath();
    ctx.arc(30, 0, 6.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7fd8ff';
    ctx.beginPath();
    ctx.arc(30, 0, 3, 0, TAU);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'acid') {
    flashX = 58;
    flashColor = 'rgb(155,230,90)';
    const ag = ctx.createLinearGradient(0, -11, 0, 11);
    ag.addColorStop(0, '#b9e88a');
    ag.addColorStop(0.5, '#4d7a35');
    ag.addColorStop(1, '#1a2b12');
    ctx.fillStyle = ag;
    rr(ctx, 16, -11, 30, 22, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,10,6,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#8ee04a';
    rr(ctx, 20, -6, 22, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#1c2c12';
    ctx.beginPath();
    ctx.arc(46, 0, 4.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#c8ff8a';
    ctx.beginPath();
    ctx.arc(45, -1.2, 1.8, 0, TAU);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  } else if (id === 'emp') {
    flashX = 54;
    flashColor = 'rgb(255,226,122)';
    // Pulse charge launcher: stubby tube with a glowing coil.
    const eg = ctx.createLinearGradient(0, -12, 0, 12);
    eg.addColorStop(0, '#b8c8d8');
    eg.addColorStop(0.5, '#4a5a70');
    eg.addColorStop(1, '#1a222e');
    ctx.fillStyle = eg;
    rr(ctx, 18, -13, 30, 26, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,10,16,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = 2.2;
    for (const rx of [28, 34, 40]) {
      ctx.beginPath();
      ctx.moveTo(rx, -13);
      ctx.lineTo(rx, 13);
      ctx.stroke();
    }
    ctx.fillStyle = '#1a222e';
    rr(ctx, 46, -8, 8, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#fff2b0';
    ctx.beginPath();
    ctx.arc(50, 0, 3, 0, TAU);
    ctx.fill();
    flashStrength = Math.max(state.muzzleFlash / 0.07, state.active ? 0.35 : 0);
  } else if (id === 'repulsor') {
    flashX = 52;
    flashColor = 'rgb(255,159,192)';
    // Repulsion projector: wide dish with emitter rings.
    const rg = ctx.createLinearGradient(0, -14, 0, 14);
    rg.addColorStop(0, '#ffc4d8');
    rg.addColorStop(0.5, '#8a4a66');
    rg.addColorStop(1, '#301622');
    ctx.fillStyle = rg;
    rr(ctx, 18, -14, 26, 28, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,4,8,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = '#ff9fc0';
    ctx.lineWidth = 2.4;
    for (const rx of [45, 52]) {
      ctx.beginPath();
      ctx.ellipse(rx, 0, 3.4, 14, 0, 0, TAU);
      ctx.stroke();
    }
    const pulse = 0.6 + 0.4 * Math.sin(time * 7);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(50, 0, 1, 50, 0, 20);
    glow.addColorStop(0, `rgba(255,200,220,${(state.active ? 0.85 : 0.4) * pulse})`);
    glow.addColorStop(0.5, 'rgba(255,130,170,0.35)');
    glow.addColorStop(1, 'rgba(255,100,150,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(50, 0, 20, 0, TAU);
    ctx.fill();
    ctx.restore();
    flashStrength = state.muzzleFlash / 0.07;
  } else {
    // Generic manipulator for the utility & melee tools.
    flashX = 46;
    flashColor = 'rgb(245,176,76)';
    const lg = ctx.createLinearGradient(0, -6, 0, 6);
    lg.addColorStop(0, '#73849a');
    lg.addColorStop(0.5, '#344254');
    lg.addColorStop(1, '#131a23');
    ctx.fillStyle = lg;
    rr(ctx, 25, -5, 16, 10, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,9,14,0.85)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Claw prongs.
    ctx.strokeStyle = '#55677d';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    const open = 6 + (state.active ? 1.5 : 0) + Math.sin(time * 3) * 0.6;
    ctx.beginPath();
    ctx.moveTo(40, -4);
    ctx.quadraticCurveTo(47, -open, 48, -open - 2);
    ctx.moveTo(40, 4);
    ctx.quadraticCurveTo(47, open, 48, open + 2);
    ctx.stroke();
    // Emitter.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const eg = ctx.createRadialGradient(45, 0, 0, 45, 0, 15);
    eg.addColorStop(0, 'rgba(255,255,255,0.85)');
    eg.addColorStop(0.35, accent);
    eg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = state.active ? 0.8 : 0.38 + Math.sin(time * 4) * 0.08;
    ctx.fillStyle = eg;
    ctx.beginPath();
    ctx.arc(45, 0, 15, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(45, 0, 3, 0, TAU);
    ctx.fill();
    flashStrength = state.muzzleFlash / 0.07;
  }

  if (flashStrength > 0.01) {
    drawMuzzleFlash(ctx, flashX, flashColor, Math.min(1.2, flashStrength), time);
  }
}

export function drawArm(ctx: CanvasRenderingContext2D, tool: ToolDef, state: ArmState, time: number) {
  ctx.save();

  // Floor shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath();
  ctx.ellipse(900, 904, 78, 11, 0, 0, TAU);
  ctx.fill();

  // Base pedestal.
  const bg = ctx.createLinearGradient(0, 876, 0, 904);
  bg.addColorStop(0, '#3e4c5f');
  bg.addColorStop(0.4, '#25303f');
  bg.addColorStop(1, '#10161f');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(858, 902);
  ctx.lineTo(874, 880);
  ctx.lineTo(926, 880);
  ctx.lineTo(942, 902);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,12,18,0.85)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(170,198,230,0.2)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(877, 881.5);
  ctx.lineTo(923, 881.5);
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.rect(880, 887, 40, 8);
  ctx.clip();
  hazardPlate(ctx, 880, 887, 40, 8, 10);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(880, 887, 40, 8);

  // Column.
  const cg = ctx.createLinearGradient(882, 0, 918, 0);
  cg.addColorStop(0, '#1a222d');
  cg.addColorStop(0.38, '#46566b');
  cg.addColorStop(0.62, '#2c3849');
  cg.addColorStop(1, '#131a23');
  ctx.fillStyle = cg;
  rr(ctx, 883, 858, 34, 25, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8,12,18,0.85)';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.fillStyle = 'rgba(9,13,19,0.8)';
  for (const bx of [888, 912]) {
    for (const by of [866, 876]) {
      ctx.beginPath();
      ctx.arc(bx, by, 2, 0, TAU);
      ctx.fill();
    }
  }

  // Rotating tool head.
  ctx.save();
  ctx.translate(ARM_PIVOT.x, ARM_PIVOT.y);
  ctx.rotate(state.aimAngle);
  ctx.translate(-state.recoil * 6, 0);
  drawToolHead(ctx, tool, state, time);
  ctx.restore();

  // Pivot hub.
  ctx.fillStyle = '#111822';
  ctx.beginPath();
  ctx.arc(ARM_PIVOT.x, ARM_PIVOT.y, 15.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = '#4a5a6f';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#f2a33a';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(ARM_PIVOT.x, ARM_PIVOT.y, 11.2, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();
  ctx.fillStyle = '#26313f';
  ctx.beginPath();
  ctx.arc(ARM_PIVOT.x, ARM_PIVOT.y, 6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = 'rgba(190,210,235,0.55)';
  ctx.beginPath();
  ctx.arc(ARM_PIVOT.x - 1.4, ARM_PIVOT.y - 1.4, 1.8, 0, TAU);
  ctx.fill();

  ctx.restore();
}
