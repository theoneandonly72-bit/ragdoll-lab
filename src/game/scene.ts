/** Painted, static lab backdrops. Rendered once at the quality resolution for crisp zooming. */

import { MAPS } from './maps';
import type { MapId, MapPlatform } from './maps';

export const WORLD_W = 1800;
export const WORLD_H = 1000;
export const FLOOR_Y = 900;

/** Inner faces of the lab chamber: left pillar, right pillar, ceiling, floor. */
export const CHAMBER = { left: 44, right: 1756, top: 22, bottom: FLOOR_Y } as const;

interface DeckPalette {
  bracket: string;
  boltGlow: string;
  upper: string;
  mid: string;
  lower: string;
  lip: string;
  cap: string;
  under: string;
}

const DECK_STEEL: DeckPalette = {
  bracket: 'rgba(150,170,195,0.16)',
  boltGlow: '#1c2532',
  upper: '#374555',
  mid: '#25303e',
  lower: '#131a23',
  lip: '#9ab0c7',
  cap: '#2c3948',
  under: 'rgba(130,160,190,0.12)',
};

const DECK_REACTOR: DeckPalette = {
  bracket: 'rgba(120,205,190,0.18)',
  boltGlow: '#16303a',
  upper: '#2c4b52',
  mid: '#1b3038',
  lower: '#0b171c',
  lip: '#8fe0d2',
  cap: '#23414a',
  under: 'rgba(110,220,200,0.16)',
};

const DECK_FOUNDRY: DeckPalette = {
  bracket: 'rgba(235,170,105,0.18)',
  boltGlow: '#2a1b13',
  upper: '#554136',
  mid: '#352720',
  lower: '#19110e',
  lip: '#ffb168',
  cap: '#43332a',
  under: 'rgba(255,155,80,0.18)',
};

const DECK_CRYO: DeckPalette = {
  bracket: 'rgba(130,205,255,0.2)',
  boltGlow: '#14283a',
  upper: '#3b5670',
  mid: '#263c53',
  lower: '#111f30',
  lip: '#a9e2ff',
  cap: '#2d4660',
  under: 'rgba(130,210,255,0.2)',
};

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

function hazardBand(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  step = 24,
  alpha = 1,
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha = alpha;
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

function bolt(ctx: CanvasRenderingContext2D, x: number, y: number, r = 2.4) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8,11,16,0.75)';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - 0.7, y - 0.7, r * 0.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(190,205,222,0.35)';
  ctx.fill();
}

function drawPlatform(ctx: CanvasRenderingContext2D, def: MapPlatform, deck: DeckPalette = DECK_STEEL) {
  const { left, right, top, thick } = def;
  const w = right - left;
  // Drop shadow on wall.
  const shadow = ctx.createLinearGradient(0, top + thick, 0, top + thick + 46);
  shadow.addColorStop(0, 'rgba(0,0,0,0.35)');
  shadow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(left - 14, top + thick, w + 28, 46);

  // Brackets under the deck.
  ctx.fillStyle = deck.lower;
  for (const bx of [left + 22, right - 22]) {
    const dir = bx < (left + right) / 2 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(bx, top + thick);
    ctx.lineTo(bx + dir * 64, top + thick);
    ctx.lineTo(bx, top + thick + 58);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = deck.bracket;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(bx - dir * 9, top + thick + 12, 4, 0, Math.PI * 2);
    ctx.fillStyle = deck.boltGlow;
    ctx.fill();
  }

  // Deck body.
  const body = ctx.createLinearGradient(0, top, 0, top + thick);
  body.addColorStop(0, deck.upper);
  body.addColorStop(0.25, deck.mid);
  body.addColorStop(1, deck.lower);
  ctx.fillStyle = body;
  rr(ctx, left, top, w, thick, 4);
  ctx.fill();

  // Top lip highlight.
  ctx.fillStyle = deck.lip;
  ctx.fillRect(left + 2, top, w - 4, 2.5);

  // Hazard tape strip.
  ctx.save();
  rr(ctx, left + 8, top + 4.5, w - 16, 9, 2);
  ctx.clip();
  hazardBand(ctx, left + 8, top + 4.5, w - 16, 9, 18, 0.92);
  ctx.restore();
  // Darken the tape a touch so it recedes into the scene.
  ctx.fillStyle = 'rgba(8,11,16,0.18)';
  ctx.fillRect(left + 8, top + 4.5, w - 16, 9);

  // Rivets & grille slats.
  for (let x = left + 18; x < right - 10; x += 34) {
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(x, top + 18, 16, 2.5);
    bolt(ctx, x + 26, top + thick - 5, 1.8);
  }

  // End caps.
  ctx.fillStyle = deck.cap;
  rr(ctx, left - 4, top - 1, 9, thick + 2, 3);
  ctx.fill();
  rr(ctx, right - 5, top - 1, 9, thick + 2, 3);
  ctx.fill();

  // Soft edge light along the underside.
  ctx.strokeStyle = deck.under;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(left + 6, top + thick - 0.5);
  ctx.lineTo(right - 6, top + thick - 0.5);
  ctx.stroke();
}

function drawLamp(ctx: CanvasRenderingContext2D, x: number, y: number, cool = false) {
  const coneA = cool ? 'rgba(170,245,230,0.16)' : 'rgba(255,230,170,0.16)';
  const coneB = cool ? 'rgba(150,235,220,0.06)' : 'rgba(255,225,160,0.06)';
  const coneC = cool ? 'rgba(150,235,220,0)' : 'rgba(255,225,160,0)';
  const glow = cool ? 'rgba(130,240,215,0.9)' : 'rgba(255,223,150,0.9)';
  const tube = cool ? '#d9fff6' : '#ffedc4';
  const core = cool ? '#f4fffb' : '#fff8e6';
  // Light cone.
  const cone = ctx.createLinearGradient(0, y + 20, 0, y + 400);
  cone.addColorStop(0, coneA);
  cone.addColorStop(0.5, coneB);
  cone.addColorStop(1, coneC);
  ctx.fillStyle = cone;
  ctx.beginPath();
  ctx.moveTo(x - 40, y + 20);
  ctx.lineTo(x + 40, y + 20);
  ctx.lineTo(x + 190, y + 400);
  ctx.lineTo(x - 190, y + 400);
  ctx.closePath();
  ctx.fill();

  // Hanging wires.
  ctx.strokeStyle = '#0a0e14';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 30, 0);
  ctx.lineTo(x - 30, y);
  ctx.moveTo(x + 30, 0);
  ctx.lineTo(x + 30, y);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(160,180,205,0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - 31.5, 0);
  ctx.lineTo(x - 31.5, y);
  ctx.moveTo(x + 28.5, 0);
  ctx.lineTo(x + 28.5, y);
  ctx.stroke();

  // Housing.
  ctx.fillStyle = '#0d131b';
  rr(ctx, x - 56, y, 112, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#2a3646';
  rr(ctx, x - 52, y + 1, 104, 8, 4);
  ctx.fill();
  // Glowing tube.
  ctx.save();
  ctx.shadowColor = glow;
  ctx.shadowBlur = 26;
  ctx.fillStyle = tube;
  rr(ctx, x - 44, y + 13, 88, 7, 3.5);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = core;
  rr(ctx, x - 36, y + 14.5, 72, 3, 1.5);
  ctx.fill();
}

function drawWallTexture(ctx: CanvasRenderingContext2D) {
  // Deterministic speckle so the wall does not look flat.
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 900; i++) {
    const x = rnd() * WORLD_W;
    const y = rnd() * FLOOR_Y;
    const a = 0.015 + rnd() * 0.035;
    ctx.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 1.4})`;
    ctx.fillRect(x, y, 1 + rnd() * 2.4, 1 + rnd() * 2);
  }
  // Drips and stains.
  for (let i = 0; i < 14; i++) {
    const x = 70 + rnd() * 1660;
    const y = 240 + rnd() * 400;
    const h = 40 + rnd() * 150;
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(0,0,0,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 3 + rnd() * 5, h);
  }
}

function drawObservationWindow(ctx: CanvasRenderingContext2D) {
  const x = 78;
  const y = 112;
  const w = 330;
  const h = 176;

  // Outer frame.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  rr(ctx, x - 2, y + 8, w + 18, h + 24, 12);
  ctx.fill();

  const frame = ctx.createLinearGradient(0, y, 0, y + h);
  frame.addColorStop(0, '#303d4e');
  frame.addColorStop(1, '#18212d');
  ctx.fillStyle = frame;
  rr(ctx, x - 12, y - 12, w + 24, h + 24, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,185,215,0.22)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Glass interior.
  ctx.save();
  rr(ctx, x, y, w, h, 5);
  ctx.clip();
  const inside = ctx.createLinearGradient(x, y, x + w, y + h);
  inside.addColorStop(0, '#0e1a25');
  inside.addColorStop(0.55, '#183242');
  inside.addColorStop(1, '#0c1721');
  ctx.fillStyle = inside;
  ctx.fillRect(x, y, w, h);

  // Distant lab lights inside the room.
  for (let i = 0; i < 3; i++) {
    const lx = x + 50 + i * 96;
    const g = ctx.createRadialGradient(lx, y + 36, 2, lx, y + 36, 60);
    g.addColorStop(0, 'rgba(140,225,255,0.24)');
    g.addColorStop(1, 'rgba(140,225,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(lx - 60, y, 120, 120);
    ctx.fillStyle = 'rgba(190,235,255,0.5)';
    rr(ctx, lx - 15, y + 30, 30, 4, 2);
    ctx.fill();
  }

  // Silhouettes of two watching scientists.
  const figure = (fx: number, fy: number, scale: number, lean: number) => {
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(lean);
    ctx.fillStyle = 'rgba(5,11,18,0.88)';
    ctx.beginPath();
    ctx.ellipse(0, 78 * scale, 38 * scale, 42 * scale, 0, Math.PI, 0);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 18 * scale, 17 * scale, 0, Math.PI * 2);
    ctx.fill();
    // Lab coat highlight.
    ctx.strokeStyle = 'rgba(150,200,225,0.16)';
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(-12 * scale, 46 * scale);
    ctx.lineTo(-6 * scale, 100 * scale);
    ctx.stroke();
    ctx.restore();
  };
  figure(x + 108, y + 128, 1.0, 0.06);
  figure(x + 206, y + 132, 0.92, -0.04);
  // Clipboard held by the second figure.
  ctx.save();
  ctx.translate(x + 238, y + 150);
  ctx.rotate(-0.18);
  ctx.fillStyle = 'rgba(210,220,230,0.4)';
  rr(ctx, -10, -13, 20, 26, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(20,30,40,0.5)';
  for (let i = 0; i < 3; i++) ctx.fillRect(-6, -6 + i * 5, 12, 1.5);
  ctx.restore();

  // Blinds across the top.
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = 'rgba(11,17,24,0.55)';
    ctx.fillRect(x, y + 2 + i * 9, w, 4.5);
    ctx.fillStyle = 'rgba(180,215,240,0.07)';
    ctx.fillRect(x, y + 6.5 + i * 9, w, 1);
  }

  // Glass reflections.
  ctx.fillStyle = 'rgba(190,230,255,0.07)';
  ctx.beginPath();
  ctx.moveTo(x + 40, y);
  ctx.lineTo(x + 96, y);
  ctx.lineTo(x + 22, y + h);
  ctx.lineTo(x - 34, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 132, y);
  ctx.lineTo(x + 152, y);
  ctx.lineTo(x + 78, y + h);
  ctx.lineTo(x + 58, y + h);
  ctx.closePath();
  ctx.fill();

  // Center mullion.
  ctx.fillStyle = '#18222e';
  ctx.fillRect(x + w / 2 - 4, y, 8, h);
  ctx.fillStyle = 'rgba(160,190,220,0.15)';
  ctx.fillRect(x + w / 2 - 4, y, 1.5, h);
  ctx.restore();

  // Rivets on the frame.
  for (let bx = x - 2; bx <= x + w + 2; bx += 42) {
    bolt(ctx, bx, y - 5, 2.3);
    bolt(ctx, bx, y + h + 5, 2.3);
  }

  // Plate below window.
  ctx.fillStyle = 'rgba(8,12,18,0.65)';
  rr(ctx, x + 68, y + h + 20, 194, 22, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(170,195,220,0.56)';
  ctx.font = '600 11px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OBSERVATION · LEVEL 2', x + 165, y + h + 31.5);
}

function drawInfoBoard(ctx: CanvasRenderingContext2D) {
  const x = 1168;
  const y = 124;
  const w = 196;
  const h = 132;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, x - 5 + 4, y - 5 + 7, w + 10, h + 10, 6);
  ctx.fill();
  ctx.fillStyle = '#3a2c21';
  rr(ctx, x - 5, y - 5, w + 10, h + 10, 6);
  ctx.fill();
  ctx.fillStyle = '#1b2a35';
  rr(ctx, x, y, w, h, 3);
  ctx.fill();

  // "TEST LOG" header.
  ctx.fillStyle = 'rgba(220,235,250,0.75)';
  ctx.font = '700 13px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText('TEST LOG — SUBJECTS', x + 12, y + 9);

  // Pinned papers.
  ctx.save();
  ctx.translate(x + 16, y + 32);
  ctx.rotate(-0.03);
  ctx.fillStyle = '#cfd4cf';
  rr(ctx, 0, 0, 70, 82, 2);
  ctx.fill();
  // Tiny ragdoll sketch.
  ctx.strokeStyle = '#3a4550';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(35, 22, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(35, 31);
  ctx.lineTo(35, 51);
  ctx.moveTo(35, 36);
  ctx.lineTo(20, 45);
  ctx.moveTo(35, 36);
  ctx.lineTo(50, 42);
  ctx.moveTo(35, 51);
  ctx.lineTo(24, 68);
  ctx.moveTo(35, 51);
  ctx.lineTo(47, 67);
  ctx.stroke();
  ctx.fillStyle = '#c23a32';
  ctx.beginPath();
  ctx.arc(34, 68, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5b6672';
  ctx.font = '600 7px "Inter Variable", sans-serif';
  ctx.fillText('SUBJECT 07', 10, 74);
  ctx.restore();

  ctx.save();
  ctx.translate(x + 102, y + 30);
  ctx.rotate(0.035);
  ctx.fillStyle = '#d8d6c8';
  rr(ctx, 0, 0, 78, 56, 2);
  ctx.fill();
  // Bar chart.
  const bars = [16, 26, 20, 34, 28, 40];
  ctx.fillStyle = '#c5663c';
  bars.forEach((b, i) => ctx.fillRect(9 + i * 10, 46 - b, 6, b));
  ctx.fillStyle = '#444e58';
  ctx.fillRect(7, 47, 62, 2);
  ctx.restore();

  ctx.save();
  ctx.translate(x + 108, y + 94);
  ctx.rotate(-0.02);
  ctx.fillStyle = '#e2c45c';
  rr(ctx, 0, 0, 66, 26, 2);
  ctx.fill();
  ctx.fillStyle = '#3a3420';
  ctx.font = '700 8px "Inter Variable", sans-serif';
  ctx.fillText('DO NOT LET THEM', 5, 7);
  ctx.fillText('TOUCH THE ARM', 5, 16);
  ctx.restore();

  // Pins.
  for (const [px, py] of [
    [x + 40, y + 38],
    [x + 138, y + 36],
    [x + 140, y + 100],
  ]) {
    ctx.fillStyle = '#d64b3f';
    ctx.beginPath();
    ctx.arc(px, py, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(px - 0.8, py - 0.9, 1, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawControlPanel(ctx: CanvasRenderingContext2D) {
  const x = 1582;
  const y = 128;
  const w = 138;
  const h = 168;

  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  rr(ctx, x + 4, y + 7, w, h, 8);
  ctx.fill();
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#2c3746');
  g.addColorStop(1, '#171f2a');
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,185,215,0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Little header plate.
  ctx.fillStyle = 'rgba(8,12,18,0.6)';
  rr(ctx, x + 12, y + 12, w - 24, 20, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(240,170,80,0.9)';
  ctx.font = '700 10px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CONTAINMENT POWER', x + w / 2, y + 22.5);

  // Indicator lights.
  const lights: Array<[string, string]> = [
    ['#66e08a', '#f3c64d'],
    ['#66e08a', '#f3c64d'],
    ['#e8594c', '#f3c64d'],
  ];
  lights.forEach(([c], i) => {
    const lx = x + 30 + i * 38;
    const ly = y + 52;
    ctx.beginPath();
    ctx.arc(lx, ly, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0f15';
    ctx.fill();
    const on = (i + Math.floor(Date.now() / 5000)) % 3 !== 2;
    ctx.save();
    ctx.shadowColor = c;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(lx - 14, ly + 16, 28, 2.5);
  });

  // Dial gauge.
  const gx = x + 42;
  const gy = y + 114;
  ctx.beginPath();
  ctx.arc(gx, gy, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#0c1219';
  ctx.fill();
  ctx.strokeStyle = '#5d6e82';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = '#e6b04a';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + 12, gy - 11);
  ctx.stroke();
  ctx.fillStyle = '#cbd7e5';
  ctx.beginPath();
  ctx.arc(gx, gy, 3, 0, Math.PI * 2);
  ctx.fill();

  // Vent slats.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = 'rgba(6,9,14,0.7)';
    rr(ctx, x + 78, y + 94 + i * 8, 44, 3.5, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,180,210,0.1)';
    ctx.fillRect(x + 78, y + 95 + i * 8, 44, 1);
  }

  hazardBand(ctx, x + 8, y + h - 18, w - 16, 8, 14, 0.7);
  for (const [bx, by] of [
    [x + 10, y + 10],
    [x + w - 10, y + 10],
    [x + 10, y + h - 26],
    [x + w - 10, y + h - 26],
  ]) {
    bolt(ctx, bx, by, 2);
  }
}

function drawDoor(ctx: CanvasRenderingContext2D) {
  const fx = 792;
  const fy = 540;
  const fw = 216;
  const fh = 360;

  // Big shadow behind the frame.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  rr(ctx, fx - 10, fy + 8, fw + 20, fh + 20, 14);
  ctx.fill();

  // Frame.
  const frame = ctx.createLinearGradient(fx, 0, fx + fw, 0);
  frame.addColorStop(0, '#2b3746');
  frame.addColorStop(0.5, '#3a4859');
  frame.addColorStop(1, '#222d3a');
  ctx.fillStyle = frame;
  rr(ctx, fx, fy, fw, fh + 16, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(165,190,220,0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Recessed door leaves.
  const door = ctx.createLinearGradient(0, fy + 20, 0, FLOOR_Y);
  door.addColorStop(0, '#1d2734');
  door.addColorStop(0.55, '#243140');
  door.addColorStop(1, '#141c26');
  ctx.fillStyle = door;
  rr(ctx, fx + 16, fy + 22, fw - 32, fh - 22, 4);
  ctx.fill();

  // Ribbed panels.
  for (let i = 0; i < 4; i++) {
    const ry = fy + 42 + i * 66;
    ctx.fillStyle = 'rgba(8,12,18,0.5)';
    rr(ctx, fx + 30, ry, 62, 44, 4);
    ctx.fill();
    rr(ctx, fx + 124, ry, 62, 44, 4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,180,210,0.11)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fx + 30, ry + 0.5);
    ctx.lineTo(fx + 92, ry + 0.5);
    ctx.moveTo(fx + 124, ry + 0.5);
    ctx.lineTo(fx + 186, ry + 0.5);
    ctx.stroke();
  }

  // Center seam.
  ctx.fillStyle = '#0a0e14';
  ctx.fillRect(fx + fw / 2 - 2, fy + 22, 4, fh - 22);
  ctx.fillStyle = 'rgba(180,205,230,0.14)';
  ctx.fillRect(fx + fw / 2 - 4, fy + 22, 1.5, fh - 22);

  // Hazard strip at bottom.
  ctx.save();
  ctx.beginPath();
  ctx.rect(fx + 16, fy + fh - 46, fw - 32, 24);
  ctx.clip();
  hazardBand(ctx, fx + 16, fy + fh - 46, fw - 32, 24, 22, 0.72);
  ctx.restore();
  ctx.fillStyle = 'rgba(8,11,16,0.24)';
  ctx.fillRect(fx + 16, fy + fh - 46, fw - 32, 24);

  // Stenciled numbers on door.
  ctx.fillStyle = 'rgba(225,235,245,0.16)';
  ctx.font = '800 54px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('0', fx + 61, fy + 190);
  ctx.fillText('7', fx + 155, fy + 190);

  // Warning lamp above door.
  ctx.save();
  ctx.shadowColor = 'rgba(239,84,64,0.9)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = '#ef5440';
  rr(ctx, fx + fw / 2 - 22, fy - 2, 44, 10, 5);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#ffd0c4';
  rr(ctx, fx + fw / 2 - 14, fy + 1, 28, 3, 1.5);
  ctx.fill();

  // Bolts around frame.
  for (let by = fy + 24; by < fy + fh; by += 44) {
    bolt(ctx, fx + 8, by, 2.3);
    bolt(ctx, fx + fw - 8, by, 2.3);
  }
  for (let bx = fx + 26; bx < fx + fw - 10; bx += 40) {
    bolt(ctx, bx, fy + fh + 6, 2.3);
  }
}

const DECK_ASSEMBLY: DeckPalette = {
  bracket: 'rgba(120,190,255,0.18)',
  boltGlow: '#122639',
  upper: '#2f4f6b',
  mid: '#213a52',
  lower: '#0f1e2d',
  lip: '#8fd2ff',
  cap: '#26435d',
  under: 'rgba(110,190,255,0.18)',
};

const DECK_SUMP: DeckPalette = {
  bracket: 'rgba(150,210,110,0.18)',
  boltGlow: '#1a2713',
  upper: '#3c4d2f',
  mid: '#2a3822',
  lower: '#131b0e',
  lip: '#a9e26f',
  cap: '#334427',
  under: 'rgba(150,220,100,0.18)',
};

const DECK_MORGUE: DeckPalette = {
  bracket: 'rgba(190,230,215,0.18)',
  boltGlow: '#1c2a28',
  upper: '#3e5350',
  mid: '#2c3e3c',
  lower: '#15201f',
  lip: '#c5efe0',
  cap: '#344947',
  under: 'rgba(180,230,215,0.16)',
};

const DECK_ORBIT: DeckPalette = {
  bracket: 'rgba(150,175,255,0.2)',
  boltGlow: '#131a33',
  upper: '#2d3960',
  mid: '#1f2948',
  lower: '#0d1328',
  lip: '#aebcff',
  cap: '#263256',
  under: 'rgba(150,175,255,0.2)',
};

const DECK_CONTAINMENT: DeckPalette = {
  bracket: 'rgba(255,140,170,0.18)',
  boltGlow: '#2b1220',
  upper: '#5a3348',
  mid: '#3f2233',
  lower: '#1f0f1a',
  lip: '#ff86a6',
  cap: '#4c2a3e',
  under: 'rgba(255,120,160,0.18)',
};

function drawFloor(ctx: CanvasRenderingContext2D) {
  const g = ctx.createLinearGradient(0, FLOOR_Y, 0, WORLD_H);
  g.addColorStop(0, '#28323f');
  g.addColorStop(0.22, '#1b222c');
  g.addColorStop(1, '#0c1016');
  ctx.fillStyle = g;
  ctx.fillRect(0, FLOOR_Y, WORLD_W, WORLD_H - FLOOR_Y);

  // Top steel edge.
  ctx.fillStyle = '#47576a';
  ctx.fillRect(0, FLOOR_Y, WORLD_W, 3);
  ctx.fillStyle = 'rgba(210,228,245,0.28)';
  ctx.fillRect(0, FLOOR_Y, WORLD_W, 1);

  // Floor perspective lines radiating from a vanishing point.
  ctx.save();
  ctx.strokeStyle = 'rgba(170,195,225,0.055)';
  ctx.lineWidth = 1.5;
  for (let i = -2; i <= 20; i++) {
    const xTop = i * 100 - 100;
    const xBottom = 900 + (xTop - 900) * 1.75;
    ctx.beginPath();
    ctx.moveTo(xTop, FLOOR_Y + 4);
    ctx.lineTo(xBottom, WORLD_H);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(0, FLOOR_Y + 34);
  ctx.lineTo(WORLD_W, FLOOR_Y + 34);
  ctx.moveTo(0, FLOOR_Y + 74);
  ctx.lineTo(WORLD_W, FLOOR_Y + 74);
  ctx.stroke();
  ctx.restore();

  // Subtle floor marking under the apparatus.
  ctx.save();
  ctx.translate(900, 946);
  ctx.strokeStyle = 'rgba(218,164,44,0.22)';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 12]);
  ctx.beginPath();
  ctx.ellipse(0, 0, 280, 26, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Keep-clear text.
  ctx.fillStyle = 'rgba(210,225,240,0.10)';
  ctx.font = '700 20px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('KEEP CLEAR OF THE APPARATUS', 120, 972);

  // Bottom hazard lip.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, WORLD_H - 12, WORLD_W, 12);
  ctx.clip();
  hazardBand(ctx, 0, WORLD_H - 12, WORLD_W, 12, 26, 0.5);
  ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(0, WORLD_H - 12, WORLD_W, 12);

  // Drain grates near the sides.
  for (const gx of [78, 1642]) {
    ctx.fillStyle = '#0b0f15';
    rr(ctx, gx, FLOOR_Y + 30, 82, 16, 4);
    ctx.fill();
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = 'rgba(130,155,185,0.16)';
      ctx.fillRect(gx + 7 + i * 11, FLOOR_Y + 33, 5, 10);
    }
  }
}

function drawVignette(ctx: CanvasRenderingContext2D) {
  const g = ctx.createRadialGradient(900, 470, 260, 900, 500, 1080);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.36)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
}

function drawBay07Scene(ctx: CanvasRenderingContext2D) {
  // Back wall.
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#111823');
  wall.addColorStop(0.45, '#1b2635');
  wall.addColorStop(1, '#2a3546');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Wall panel seams.
  ctx.strokeStyle = 'rgba(5,9,14,0.42)';
  ctx.lineWidth = 2;
  for (const x of [64, 300, 560, 780, 1020, 1260, 1500, 1736]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,185,215,0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, 0);
    ctx.lineTo(x + 2, FLOOR_Y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(5,9,14,0.42)';
    ctx.lineWidth = 2;
  }
  ctx.strokeStyle = 'rgba(5,9,14,0.28)';
  ctx.beginPath();
  ctx.moveTo(44, 344);
  ctx.lineTo(1756, 344);
  ctx.stroke();

  drawWallTexture(ctx);

  // Lower wall wainscot.
  const lower = ctx.createLinearGradient(0, 730, 0, FLOOR_Y);
  lower.addColorStop(0, 'rgba(10,15,22,0.0)');
  lower.addColorStop(0.25, 'rgba(10,15,22,0.42)');
  lower.addColorStop(1, 'rgba(8,12,18,0.72)');
  ctx.fillStyle = lower;
  ctx.fillRect(44, 720, 1712, FLOOR_Y - 720);
  ctx.fillStyle = 'rgba(160,185,215,0.07)';
  ctx.fillRect(44, 720, 1712, 1.5);

  // Huge faded bay stencil.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.font = '800 172px "Barlow Condensed", sans-serif';
  ctx.fillText('BAY 07', 900, 196);
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1.5;
  ctx.strokeText('BAY 07', 900, 196);
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.font = '600 17px "Inter Variable", sans-serif';
  ctx.letterSpacing = '7px';
  ctx.fillText('PHYSICS TEST CHAMBER', 900, 272);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Faded diagonal stripe motif behind center-left wall.
  ctx.save();
  ctx.globalAlpha = 0.045;
  ctx.translate(470, 560);
  ctx.rotate(-0.5);
  for (let i = -4; i < 5; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#f0c35a' : '#0a0e14';
    ctx.fillRect(-14, i * 26, 380, 26);
  }
  ctx.restore();

  // Ceiling beam and service pipes.
  ctx.fillStyle = '#0a0f16';
  ctx.fillRect(0, 0, WORLD_W, 22);
  const pipe = ctx.createLinearGradient(0, 26, 0, 42);
  pipe.addColorStop(0, '#3a4859');
  pipe.addColorStop(0.5, '#1e2835');
  pipe.addColorStop(1, '#0c1119');
  ctx.fillStyle = pipe;
  ctx.fillRect(0, 26, WORLD_W, 14);
  for (let x = 40; x < WORLD_W; x += 180) {
    ctx.fillStyle = '#2a3644';
    rr(ctx, x, 22, 14, 22, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,210,235,0.12)';
    ctx.fillRect(x + 2, 24, 3, 18);
  }
  // Red valve wheel on the pipe.
  ctx.strokeStyle = '#b53d33';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(1470, 58, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#7c2b25';
  ctx.beginPath();
  ctx.arc(1470, 58, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8d2e27';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1470, 36);
  ctx.lineTo(1470, 43);
  ctx.stroke();

  // Wall decor.
  drawObservationWindow(ctx);
  drawInfoBoard(ctx);
  drawControlPanel(ctx);
  drawDoor(ctx);

  // Center platform suspension rods (behind deck).
  for (const cx of [598, 802]) {
    ctx.strokeStyle = '#0a0f16';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, MAPS.bay07.platforms[2].top);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(165,190,220,0.14)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 1.5, 0);
    ctx.lineTo(cx - 1.5, MAPS.bay07.platforms[2].top);
    ctx.stroke();
    ctx.fillStyle = '#3a4859';
    rr(ctx, cx - 8, 250, 16, 12, 3);
    ctx.fill();
    bolt(ctx, cx, 256, 2);
  }

  // Side walls / pillars.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#0c121a');
      g.addColorStop(0.65, '#1d2836');
      g.addColorStop(1, '#2f3c4d');
    } else {
      g.addColorStop(0, '#2f3c4d');
      g.addColorStop(0.35, '#1d2836');
      g.addColorStop(1, '#0c121a');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(170,195,225,0.12)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, 782, 44, 46);
    ctx.clip();
    hazardBand(ctx, px, 782, 44, 46, 24, 0.7);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px, 782, 44, 46);
  }

  // Warning sign on the left pillar-side wall.
  ctx.save();
  ctx.translate(146, 366);
  ctx.fillStyle = '#e0a92f';
  ctx.beginPath();
  ctx.moveTo(0, -34);
  ctx.lineTo(36, 28);
  ctx.lineTo(-36, 28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#12161c';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#15191f';
  ctx.font = '800 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 0, 11);
  ctx.restore();
  ctx.fillStyle = 'rgba(220,230,240,0.42)';
  ctx.font = '600 10px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HEAVY MACHINERY', 146, 410);

  // Lamps.
  drawLamp(ctx, 300, 48);
  drawLamp(ctx, 900, 44);
  drawLamp(ctx, 1520, 48);

  // Platforms.
  for (const p of MAPS.bay07.platforms) drawPlatform(ctx, p);

  // Floor.
  drawFloor(ctx);

  // Lintel shadow on floor.
  const floorShadow = ctx.createLinearGradient(0, FLOOR_Y - 46, 0, FLOOR_Y);
  floorShadow.addColorStop(0, 'rgba(0,0,0,0)');
  floorShadow.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, FLOOR_Y - 46, WORLD_W, 46);

  drawVignette(ctx);
}

/** Glowing reactor core hatch on the back wall of Bay 12. */
function drawCoreHatch(ctx: CanvasRenderingContext2D) {
  const cx = 900;
  const cy = 300;
  // Outer housing.
  const ring = ctx.createRadialGradient(cx, cy, 30, cx, cy, 150);
  ring.addColorStop(0, '#1f4a52');
  ring.addColorStop(0.65, '#12333a');
  ring.addColorStop(1, '#0a1c21');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120,225,205,0.26)';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    bolt(ctx, cx + Math.cos(a) * 127, cy + Math.sin(a) * 127, 3);
  }
  // Inner bezel.
  ctx.fillStyle = '#0a1d22';
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2c5c64';
  ctx.lineWidth = 7;
  ctx.stroke();
  // Glass core.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 94, 0, Math.PI * 2);
  ctx.clip();
  const glass = ctx.createRadialGradient(cx, cy, 6, cx, cy, 96);
  glass.addColorStop(0, '#e2fff8');
  glass.addColorStop(0.2, '#86f2df');
  glass.addColorStop(0.45, '#2a9f97');
  glass.addColorStop(0.78, '#123f4b');
  glass.addColorStop(1, '#071a20');
  ctx.fillStyle = glass;
  ctx.fillRect(cx - 96, cy - 96, 192, 192);
  // Rods and rings.
  ctx.strokeStyle = 'rgba(6,26,30,0.5)';
  ctx.lineWidth = 5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(cx + i * 42, cy - 96);
    ctx.lineTo(cx + i * 42, cy + 96);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(190,255,242,0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx, cy, 34 + i * 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Glare.
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.ellipse(cx - 30, cy - 36, 34, 14, -0.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Cross clamps.
  ctx.strokeStyle = '#16373e';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 102, cy);
  ctx.lineTo(cx - 40, cy);
  ctx.moveTo(cx + 40, cy);
  ctx.lineTo(cx + 102, cy);
  ctx.moveTo(cx, cy - 102);
  ctx.lineTo(cx, cy - 40);
  ctx.moveTo(cx, cy + 40);
  ctx.lineTo(cx, cy + 102);
  ctx.stroke();
  ctx.fillStyle = '#3d7078';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a8efe3';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
}

/** Tall coolant tank against the back wall. */
function drawCoolantTank(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number) {
  const w = 74;
  const body = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  body.addColorStop(0, '#0c2228');
  body.addColorStop(0.35, '#2b6a70');
  body.addColorStop(0.6, '#184048');
  body.addColorStop(1, '#08181d');
  ctx.fillStyle = body;
  rr(ctx, x - w / 2, top, w, bottom - top, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,12,16,0.8)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Coolant sight glass.
  const h = bottom - top - 44;
  ctx.fillStyle = '#061318';
  rr(ctx, x - 11, top + 20, 22, h, 9);
  ctx.fill();
  const liquid = ctx.createLinearGradient(0, top + 20, 0, top + 20 + h);
  liquid.addColorStop(0, '#8ff5e2');
  liquid.addColorStop(0.55, '#37b7ab');
  liquid.addColorStop(1, '#16545c');
  ctx.fillStyle = liquid;
  rr(ctx, x - 8, top + 26, 16, h - 12, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(230,255,250,0.4)';
  rr(ctx, x - 5, top + 32, 4, h - 30, 2);
  ctx.fill();
  // Bands.
  ctx.fillStyle = 'rgba(6,18,22,0.6)';
  for (const by of [top + 16, bottom - 30]) ctx.fillRect(x - w / 2 + 2, by, w - 4, 6);
  ctx.fillStyle = '#2f666d';
  rr(ctx, x - w / 2 + 6, top - 12, w - 12, 16, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,12,16,0.8)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** Teal coolant hall backdrop for Reactor Bay 12. */
function drawReactorScene(ctx: CanvasRenderingContext2D) {
  // Back wall.
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#07161c');
  wall.addColorStop(0.45, '#0f2a31');
  wall.addColorStop(1, '#1a3f45');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Panel seams.
  ctx.strokeStyle = 'rgba(2,8,12,0.45)';
  ctx.lineWidth = 2;
  for (const x of [150, 390, 630, 1170, 1410, 1650]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(120,220,205,0.07)';
  ctx.lineWidth = 1;
  for (const y of [220, 470, 700]) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
  }
  // Faint coolant glow low on the wall.
  const lowGlow = ctx.createLinearGradient(0, 620, 0, FLOOR_Y);
  lowGlow.addColorStop(0, 'rgba(80,220,200,0)');
  lowGlow.addColorStop(1, 'rgba(70,205,190,0.14)');
  ctx.fillStyle = lowGlow;
  ctx.fillRect(44, 620, 1712, FLOOR_Y - 620);

  // Faded bay stencil.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(190,255,242,0.05)';
  ctx.font = '800 132px "Barlow Condensed", sans-serif';
  ctx.fillText('BAY 12', 330, 168);
  ctx.fillStyle = 'rgba(190,255,245,0.2)';
  ctx.font = '600 16px "Inter Variable", sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('REACTOR TEST CHAMBER', 330, 246);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Horizontal coolant pipe under the ceiling beam.
  const pipe = ctx.createLinearGradient(0, 26, 0, 46);
  pipe.addColorStop(0, '#3b6770');
  pipe.addColorStop(0.5, '#1c3a41');
  pipe.addColorStop(1, '#0a1a1f');
  ctx.fillStyle = pipe;
  ctx.fillRect(0, 28, WORLD_W, 16);
  for (let x = 60; x < WORLD_W; x += 200) {
    ctx.fillStyle = '#26525a';
    rr(ctx, x, 22, 15, 26, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,255,242,0.14)';
    ctx.fillRect(x + 2, 25, 3, 20);
  }
  // Coolant valve wheel.
  ctx.strokeStyle = '#3fb7ab';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(1490, 66, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#1d6a66';
  ctx.beginPath();
  ctx.arc(1490, 66, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a8c84';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1490, 36);
  ctx.lineTo(1490, 51);
  ctx.stroke();

  // Coolant tanks behind the outer decks.
  drawCoolantTank(ctx, 132, 430, 690);
  drawCoolantTank(ctx, 1668, 430, 690);

  // Core hatch.
  drawCoreHatch(ctx);

  // Suspension rods for the center deck.
  for (const cx of [728, 1072]) {
    ctx.strokeStyle = '#051116';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, MAPS.reactor.platforms[2].top);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(150,235,220,0.16)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 1.5, 0);
    ctx.lineTo(cx - 1.5, MAPS.reactor.platforms[2].top);
    ctx.stroke();
    ctx.fillStyle = '#2c5a62';
    rr(ctx, cx - 8, 250, 16, 12, 3);
    ctx.fill();
    bolt(ctx, cx, 256, 2);
  }

  // Side walls / pillars.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#051116');
      g.addColorStop(0.65, '#0f2b32');
      g.addColorStop(1, '#1f4650');
    } else {
      g.addColorStop(0, '#1f4650');
      g.addColorStop(0.35, '#0f2b32');
      g.addColorStop(1, '#051116');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(160,240,225,0.16)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, 782, 44, 46);
    ctx.clip();
    hazardBand(ctx, px, 782, 44, 46, 24, 0.7);
    ctx.restore();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(px, 782, 44, 46);
  }

  // Cool lamps.
  drawLamp(ctx, 300, 48, true);
  drawLamp(ctx, 900, 44, true);
  drawLamp(ctx, 1520, 48, true);

  // Decks.
  for (const p of MAPS.reactor.platforms) drawPlatform(ctx, p, DECK_REACTOR);

  // Floor.
  drawFloor(ctx);

  // Lintel shadow on floor.
  const floorShadow = ctx.createLinearGradient(0, FLOOR_Y - 46, 0, FLOOR_Y);
  floorShadow.addColorStop(0, 'rgba(0,0,0,0)');
  floorShadow.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, FLOOR_Y - 46, WORLD_W, 46);

  drawVignette(ctx);
}

// ---------------------------------------------------------------------------
// Foundry 09 backdrop
// ---------------------------------------------------------------------------

function foundryArchPath(ctx: CanvasRenderingContext2D, cx: number, springY: number, hw: number, bottom: number) {
  ctx.beginPath();
  ctx.moveTo(cx - hw, bottom);
  ctx.lineTo(cx - hw, springY);
  ctx.bezierCurveTo(cx - hw, springY - hw * 1.15, cx + hw, springY - hw * 1.15, cx + hw, springY);
  ctx.lineTo(cx + hw, bottom);
  ctx.closePath();
}

function drawFoundryChain(ctx: CanvasRenderingContext2D, x: number, y1: number, y2: number) {
  ctx.save();
  ctx.lineCap = 'round';
  let i = 0;
  for (let y = y1; y < y2; y += 10.5) {
    const sway = i % 2 === 0 ? -1.2 : 1.2;
    ctx.beginPath();
    ctx.ellipse(x + sway, y + 6.5, 4.2, 7.2, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(8, 5, 4, 0.95)';
    ctx.lineWidth = 2.8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 165, 90, 0.22)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    i++;
  }
  ctx.restore();
}

function drawFoundryFlame(
  ctx: CanvasRenderingContext2D,
  x: number,
  baseY: number,
  w: number,
  h: number,
  color: string,
  alpha: number,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.5, baseY);
  ctx.bezierCurveTo(x - w * 0.64, baseY - h * 0.34, x - w * 0.22, baseY - h * 0.52, x - w * 0.08, baseY - h * 0.78);
  ctx.bezierCurveTo(x + w * 0.04, baseY - h * 0.93, x + w * 0.2, baseY - h * 0.98, x + w * 0.16, baseY - h);
  ctx.bezierCurveTo(x + w * 0.3, baseY - h * 0.64, x + w * 0.64, baseY - h * 0.42, x + w * 0.5, baseY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Huge furnace mouth on the back wall of Foundry 09. */
function drawFurnaceMouth(ctx: CanvasRenderingContext2D) {
  const cx = 900;
  const springY = 272;
  const bottom = 452;

  // Soft soot halo around the brickwork.
  const soot = ctx.createRadialGradient(cx, 300, 120, cx, 300, 340);
  soot.addColorStop(0, 'rgba(0, 0, 0, 0.34)');
  soot.addColorStop(0.6, 'rgba(0, 0, 0, 0.16)');
  soot.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = soot;
  ctx.fillRect(cx - 340, 30, 680, 560);

  // Frame drop shadow.
  foundryArchPath(ctx, cx + 3, springY + 5, 172, bottom + 6);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
  ctx.fill();

  // Heavy iron frame.
  foundryArchPath(ctx, cx, springY, 168, bottom);
  const frame = ctx.createLinearGradient(0, 120, 0, bottom);
  frame.addColorStop(0, '#5b463a');
  frame.addColorStop(0.32, '#3e2f27');
  frame.addColorStop(0.72, '#291e19');
  frame.addColorStop(1, '#17100d');
  ctx.fillStyle = frame;
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 4, 3, 0.92)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Bevel highlight along the frame.
  ctx.save();
  foundryArchPath(ctx, cx, springY, 160, bottom - 2);
  ctx.strokeStyle = 'rgba(240, 185, 130, 0.16)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();

  // Rivets around the arch crown and down both legs.
  for (let k = 0; k <= 12; k++) {
    const a = Math.PI + (k / 12) * Math.PI;
    bolt(ctx, cx + Math.cos(a) * 152, springY + Math.sin(a) * 136, 3.3);
  }
  for (const side of [-1, 1]) {
    for (const by of [312, 350, 388, 424]) {
      bolt(ctx, cx + side * 152, by, 3.2);
    }
  }

  // Inner iron bezel.
  foundryArchPath(ctx, cx, springY, 140, bottom);
  ctx.fillStyle = '#100907';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 150, 75, 0.22)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Glowing interior.
  ctx.save();
  foundryArchPath(ctx, cx, springY, 126, bottom + 2);
  ctx.clip();
  const base = ctx.createLinearGradient(0, 160, 0, bottom + 10);
  base.addColorStop(0, '#1b0907');
  base.addColorStop(0.45, '#5c1b0b');
  base.addColorStop(1, '#c64911');
  ctx.fillStyle = base;
  ctx.fillRect(cx - 150, 130, 300, 340);

  const heat = ctx.createRadialGradient(cx, bottom - 16, 6, cx, bottom - 16, 220);
  heat.addColorStop(0, 'rgba(255, 246, 205, 0.96)');
  heat.addColorStop(0.24, 'rgba(255, 200, 92, 0.9)');
  heat.addColorStop(0.52, 'rgba(255, 122, 36, 0.6)');
  heat.addColorStop(0.8, 'rgba(140, 34, 8, 0.22)');
  heat.addColorStop(1, 'rgba(70, 14, 4, 0)');
  ctx.fillStyle = heat;
  ctx.fillRect(cx - 150, 130, 300, 340);

  // Painted flame tongues rising from the coals.
  const tongues: Array<[number, number, number]> = [
    [806, 30, 100],
    [842, 42, 148],
    [884, 48, 180],
    [928, 44, 164],
    [968, 38, 140],
    [1000, 28, 92],
  ];
  for (const [fx, fw, fh] of tongues) {
    drawFoundryFlame(ctx, fx, bottom + 8, fw, fh, '#ff7b20', 0.5);
  }
  for (const [fx, fw, fh] of tongues) {
    drawFoundryFlame(ctx, fx + 2, bottom + 8, fw * 0.62, fh * 0.72, '#ffc247', 0.55);
  }
  for (const [fx, fw, fh] of tongues) {
    drawFoundryFlame(ctx, fx + 3, bottom + 8, fw * 0.34, fh * 0.44, '#fff2bc', 0.6);
  }

  // Chains hanging inside the mouth.
  drawFoundryChain(ctx, 856, 166, 318);
  drawFoundryChain(ctx, 948, 150, 286);

  // Grate bars in front of the fire.
  for (const bx of [792, 834, 878, 922, 966, 1008]) {
    const bar = ctx.createLinearGradient(bx - 5, 0, bx + 5, 0);
    bar.addColorStop(0, '#3d2d24');
    bar.addColorStop(0.4, '#1c1411');
    bar.addColorStop(1, '#0c0807');
    ctx.fillStyle = bar;
    ctx.fillRect(bx - 4.5, 140, 9, 320);
    ctx.fillStyle = 'rgba(255, 170, 95, 0.14)';
    ctx.fillRect(bx - 3.4, 155, 1.4, 300);
  }
  for (const by of [304, 368, 428]) {
    const cross = ctx.createLinearGradient(0, by - 4, 0, by + 5);
    cross.addColorStop(0, '#3b2c24');
    cross.addColorStop(1, '#0d0908');
    ctx.fillStyle = cross;
    ctx.fillRect(cx - 132, by - 4, 264, 9);
    ctx.fillStyle = 'rgba(255, 175, 100, 0.12)';
    ctx.fillRect(cx - 130, by - 3.4, 260, 1.2);
    for (const bx of [792, 834, 878, 922, 966, 1008]) bolt(ctx, bx, by + 0.5, 2.4);
  }

  // Hot haze at the top of the opening.
  const haze = ctx.createLinearGradient(0, 150, 0, 270);
  haze.addColorStop(0, 'rgba(12, 5, 4, 0.72)');
  haze.addColorStop(1, 'rgba(12, 5, 4, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(cx - 140, 140, 280, 130);
  ctx.restore();

  // Crisp inner outline over the glow.
  foundryArchPath(ctx, cx, springY, 126, bottom + 2);
  ctx.strokeStyle = 'rgba(8, 5, 4, 0.95)';
  ctx.lineWidth = 3.4;
  ctx.stroke();

  // Molten glow licking over the frame edges.
  const rim = ctx.createLinearGradient(0, bottom - 120, 0, bottom + 8);
  rim.addColorStop(0, 'rgba(255, 130, 45, 0)');
  rim.addColorStop(1, 'rgba(255, 130, 45, 0.24)');
  ctx.fillStyle = rim;
  foundryArchPath(ctx, cx, springY, 168, bottom + 4);
  ctx.fill();
}

/** Round floor vent grate with a hot glow underneath. */
function drawFoundryVentGrate(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  // Heat halo on the floor.
  const halo = ctx.createRadialGradient(gx, gy + 4, 3, gx, gy + 4, 42);
  halo.addColorStop(0, 'rgba(255, 132, 48, 0.36)');
  halo.addColorStop(0.5, 'rgba(255, 104, 34, 0.14)');
  halo.addColorStop(1, 'rgba(255, 90, 30, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(gx - 44, gy - 40, 88, 64);

  // Drop shadow and outer steel ring.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(gx + 2, gy + 3.5, 26, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  const ring = ctx.createLinearGradient(gx - 20, gy - 22, gx + 18, gy + 22);
  ring.addColorStop(0, '#655850');
  ring.addColorStop(0.45, '#382e28');
  ring.addColorStop(1, '#171210');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(gx, gy, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(5, 4, 3, 0.95)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Recessed well with glowing coals beneath the grate.
  const well = ctx.createRadialGradient(gx, gy + 2, 1, gx, gy, 17);
  well.addColorStop(0, '#ffc15c');
  well.addColorStop(0.32, '#e0621d');
  well.addColorStop(0.66, '#5a1f0e');
  well.addColorStop(1, '#1a0e0b');
  ctx.fillStyle = well;
  ctx.beginPath();
  ctx.arc(gx, gy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0a0706';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Slotted grate bars.
  ctx.save();
  ctx.beginPath();
  ctx.arc(gx, gy, 14.5, 0, Math.PI * 2);
  ctx.clip();
  for (let i = -2; i <= 2; i++) {
    const y = gy + i * 5.4;
    ctx.fillStyle = '#1b1310';
    rr(ctx, gx - 18, y - 1.9, 36, 3.8, 1.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 176, 88, 0.3)';
    ctx.fillRect(gx - 16, y - 2.4, 32, 0.9);
  }
  ctx.restore();

  // Rim highlight and bolts.
  ctx.strokeStyle = 'rgba(255, 195, 135, 0.2)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(gx, gy, 20.4, Math.PI * 1.04, Math.PI * 1.62);
  ctx.stroke();
  for (const [dx, dy] of [[-16, -9], [16, -9], [-16, 9], [16, 9]] as const) {
    bolt(ctx, gx + dx, gy + dy, 2);
  }
}

/** Dark iron and molten orange forge hall backdrop for Foundry 09. */
function drawFoundryScene(ctx: CanvasRenderingContext2D) {
  // Back wall: dark iron plates with a warm rusted base.
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#110e0f');
  wall.addColorStop(0.42, '#211a1a');
  wall.addColorStop(0.8, '#33241e');
  wall.addColorStop(1, '#432c20');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Panel seams.
  for (const x of [72, 300, 548, 700, 1100, 1244, 1474, 1698]) {
    ctx.strokeStyle = 'rgba(4, 3, 3, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 190, 140, 0.055)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 2, 0);
    ctx.lineTo(x + 2, FLOOR_Y);
    ctx.stroke();
    for (let by = 62; by < FLOOR_Y - 20; by += 104) bolt(ctx, x, by, 2.2);
  }
  for (const y of [332, 650]) {
    ctx.strokeStyle = 'rgba(4, 3, 3, 0.42)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 190, 140, 0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(44, y + 2);
    ctx.lineTo(1756, y + 2);
    ctx.stroke();
    for (let bx = 112; bx < 1740; bx += 148) bolt(ctx, bx, y, 2.2);
  }

  drawWallTexture(ctx);

  // Rust blooms, runs and drips (deterministic).
  let seed = 90210;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 9; i++) {
    const rx = 90 + rnd() * 1620;
    const ry = 260 + rnd() * 470;
    const rr2 = 70 + rnd() * 120;
    const bloom = ctx.createRadialGradient(rx, ry, 4, rx, ry, rr2);
    bloom.addColorStop(0, 'rgba(156, 76, 32, 0.17)');
    bloom.addColorStop(0.6, 'rgba(130, 58, 24, 0.08)');
    bloom.addColorStop(1, 'rgba(110, 45, 18, 0)');
    ctx.fillStyle = bloom;
    ctx.fillRect(rx - rr2, ry - rr2, rr2 * 2, rr2 * 2);
  }
  for (let i = 0; i < 30; i++) {
    const rx = 66 + rnd() * 1668;
    const ry = 110 + rnd() * 470;
    const len = 60 + rnd() * 200;
    const rw = 2.4 + rnd() * 5;
    const run = ctx.createLinearGradient(0, ry, 0, ry + len);
    run.addColorStop(0, 'rgba(178, 88, 38, 0.28)');
    run.addColorStop(0.55, 'rgba(140, 62, 25, 0.14)');
    run.addColorStop(1, 'rgba(110, 45, 18, 0)');
    ctx.fillStyle = run;
    ctx.fillRect(rx, ry, rw, len);
    ctx.fillStyle = 'rgba(150, 70, 28, 0.22)';
    ctx.fillRect(rx + rw * 0.3, ry + len, 1.5, 10 + rnd() * 22);
  }

  // Warm orange glow low on the wall and around the furnace.
  const lowGlow = ctx.createLinearGradient(0, 500, 0, FLOOR_Y);
  lowGlow.addColorStop(0, 'rgba(255, 115, 45, 0)');
  lowGlow.addColorStop(0.7, 'rgba(255, 118, 45, 0.11)');
  lowGlow.addColorStop(1, 'rgba(255, 132, 52, 0.22)');
  ctx.fillStyle = lowGlow;
  ctx.fillRect(44, 500, 1712, FLOOR_Y - 500);
  const furnaceGlow = ctx.createRadialGradient(900, 400, 40, 900, 400, 560);
  furnaceGlow.addColorStop(0, 'rgba(255, 142, 58, 0.22)');
  furnaceGlow.addColorStop(0.45, 'rgba(255, 112, 42, 0.09)');
  furnaceGlow.addColorStop(1, 'rgba(255, 100, 35, 0)');
  ctx.fillStyle = furnaceGlow;
  ctx.fillRect(44, 44, 1712, 856);

  // Huge faded wall stencil, left of the furnace.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 214, 178, 0.055)';
  ctx.font = '800 104px "Barlow Condensed", sans-serif';
  ctx.fillText('FOUNDRY 09', 356, 152);
  ctx.strokeStyle = 'rgba(255, 214, 178, 0.06)';
  ctx.lineWidth = 1.5;
  ctx.strokeText('FOUNDRY 09', 356, 152);
  ctx.fillStyle = 'rgba(255, 214, 180, 0.18)';
  ctx.font = '600 14px "Inter Variable", sans-serif';
  ctx.letterSpacing = '6px';
  ctx.fillText('HEAVY FORGE · LEVEL 0', 356, 218);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Faded "09" on the right wall.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 214, 178, 0.04)';
  ctx.font = '800 168px "Barlow Condensed", sans-serif';
  ctx.fillText('09', 1384, 436);
  ctx.strokeStyle = 'rgba(255, 214, 178, 0.045)';
  ctx.lineWidth = 1.5;
  ctx.strokeText('09', 1384, 436);
  ctx.restore();

  // Ceiling beam and thick service pipes.
  ctx.fillStyle = '#090706';
  ctx.fillRect(0, 0, WORLD_W, 22);
  const mainPipe = ctx.createLinearGradient(0, 26, 0, 48);
  mainPipe.addColorStop(0, '#6b5142');
  mainPipe.addColorStop(0.35, '#46352c');
  mainPipe.addColorStop(0.75, '#2a1f1a');
  mainPipe.addColorStop(1, '#120d0b');
  ctx.fillStyle = mainPipe;
  ctx.fillRect(0, 26, WORLD_W, 20);
  ctx.fillStyle = 'rgba(255, 205, 155, 0.16)';
  ctx.fillRect(0, 28, WORLD_W, 2);
  for (let x = 46; x < WORLD_W; x += 188) {
    ctx.fillStyle = '#3d2e26';
    rr(ctx, x, 22, 16, 28, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 4, 3, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 205, 155, 0.16)';
    ctx.fillRect(x + 2.5, 25, 2.5, 22);
    bolt(ctx, x + 10, 35, 1.8);
  }
  const thinPipe = ctx.createLinearGradient(0, 52, 0, 62);
  thinPipe.addColorStop(0, '#554236');
  thinPipe.addColorStop(1, '#1a1210');
  ctx.fillStyle = thinPipe;
  ctx.fillRect(44, 52, 1712, 9);
  for (let x = 120; x < 1740; x += 242) {
    ctx.fillStyle = '#3a2c25';
    rr(ctx, x, 49, 10, 15, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 200, 150, 0.12)';
    ctx.fillRect(x + 2, 51, 1.5, 11);
  }

  // Downpipes near the side walls.
  for (const px of [104, 1718]) {
    const dp = ctx.createLinearGradient(px - 11, 0, px + 11, 0);
    dp.addColorStop(0, '#1a1210');
    dp.addColorStop(0.35, '#544034');
    dp.addColorStop(0.65, '#33261f');
    dp.addColorStop(1, '#100b09');
    ctx.fillStyle = dp;
    rr(ctx, px - 11, 46, 22, 752, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(5, 4, 3, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (const cy of [116, 258, 420, 578, 724]) {
      ctx.fillStyle = '#382a23';
      rr(ctx, px - 15, cy, 30, 11, 3);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 200, 150, 0.14)';
      ctx.fillRect(px - 12, cy + 1.5, 2, 8);
      bolt(ctx, px + 7, cy + 5.5, 1.8);
    }
  }

  // Pipe valve wheels.
  const valve = (vx: number, vy: number) => {
    ctx.strokeStyle = '#261b17';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(vx, 46);
    ctx.lineTo(vx, vy - 14);
    ctx.stroke();
    ctx.strokeStyle = '#b05830';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(vx, vy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(vx - 12, vy);
    ctx.lineTo(vx + 12, vy);
    ctx.moveTo(vx, vy - 12);
    ctx.lineTo(vx, vy + 12);
    ctx.stroke();
    ctx.fillStyle = '#d89a55';
    ctx.beginPath();
    ctx.arc(vx, vy, 4, 0, Math.PI * 2);
    ctx.fill();
  };
  valve(628, 86);
  valve(1392, 86);

  // Breaker and gauge panel on the right wall.
  const bx = 1502;
  const by = 122;
  const bw = 140;
  const bh = 150;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  rr(ctx, bx + 5, by + 8, bw, bh, 8);
  ctx.fill();
  const box = ctx.createLinearGradient(0, by, 0, by + bh);
  box.addColorStop(0, '#42332b');
  box.addColorStop(1, '#1d1411');
  ctx.fillStyle = box;
  rr(ctx, bx, by, bw, bh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 195, 140, 0.2)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(8, 6, 5, 0.62)';
  rr(ctx, bx + 12, by + 12, bw - 24, 20, 4);
  ctx.fill();
  ctx.fillStyle = '#ffad5c';
  ctx.font = '700 10px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FURNACE CONTROL', bx + bw / 2, by + 22.5);
  const lampCols = ['#ffbf5a', '#ff8a3c', '#ffd98a'];
  lampCols.forEach((c, i) => {
    const lx = bx + 32 + i * 38;
    const ly = by + 50;
    ctx.beginPath();
    ctx.arc(lx, ly, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#0b0807';
    ctx.fill();
    ctx.save();
    ctx.shadowColor = c;
    ctx.shadowBlur = 11;
    ctx.beginPath();
    ctx.arc(lx, ly, 4.8, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.fillRect(lx - 13, ly + 15, 26, 2.2);
  });
  // Pressure dial.
  const gx = bx + 40;
  const gy = by + 106;
  ctx.beginPath();
  ctx.arc(gx, gy, 20, 0, Math.PI * 2);
  ctx.fillStyle = '#0d0a09';
  ctx.fill();
  ctx.strokeStyle = '#665145';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.strokeStyle = '#ffb052';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.lineTo(gx + 11, gy - 10);
  ctx.stroke();
  ctx.fillStyle = '#e9d2bb';
  ctx.beginPath();
  ctx.arc(gx, gy, 2.8, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = 'rgba(6, 4, 3, 0.7)';
    rr(ctx, bx + 78, by + 82 + i * 8, 46, 3.4, 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 190, 130, 0.1)';
    ctx.fillRect(bx + 78, by + 83 + i * 8, 46, 1);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(bx + 8, by + bh - 17, bw - 16, 8);
  ctx.clip();
  hazardBand(ctx, bx + 8, by + bh - 17, bw - 16, 8, 14, 0.75);
  ctx.restore();
  for (const [px, py] of [[bx + 10, by + 10], [bx + bw - 10, by + 10], [bx + 10, by + bh - 24], [bx + bw - 10, by + bh - 24]] as const) {
    bolt(ctx, px, py, 2);
  }
  // Conduit from the panel down the wall.
  ctx.fillStyle = '#241a16';
  rr(ctx, bx + bw - 30, by + bh, 9, 150, 3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 190, 130, 0.12)';
  ctx.fillRect(bx + bw - 28, by + bh + 4, 1.5, 142);
  for (const cy of [by + bh + 24, by + bh + 72, by + bh + 120]) {
    ctx.fillStyle = '#43332a';
    rr(ctx, bx + bw - 34, cy, 17, 7, 2);
    ctx.fill();
  }

  // Caution plate on the right wall.
  ctx.save();
  ctx.translate(1318, 184);
  ctx.rotate(-0.02);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  rr(ctx, -62, -25, 132, 56, 5);
  ctx.fill();
  ctx.fillStyle = '#2a201b';
  rr(ctx, -64, -28, 132, 56, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 195, 140, 0.24)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.save();
  ctx.beginPath();
  ctx.rect(-60, -24, 124, 8);
  ctx.clip();
  hazardBand(ctx, -60, -24, 124, 8, 13, 0.85);
  ctx.restore();
  ctx.fillStyle = '#ffb25f';
  ctx.font = '800 21px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HOT SLAG', 2, 0);
  ctx.fillStyle = 'rgba(245, 225, 205, 0.62)';
  ctx.font = '600 9px "Inter Variable", sans-serif';
  ctx.letterSpacing = '1.4px';
  ctx.fillText('KEEP BACK FROM CHANNEL', 2, 16);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Molten metal warning diamond on the left wall.
  ctx.save();
  ctx.translate(148, 360);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.moveTo(3, -30);
  ctx.lineTo(39, 31);
  ctx.lineTo(-33, 31);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e2a62e';
  ctx.beginPath();
  ctx.moveTo(0, -36);
  ctx.lineTo(37, 28);
  ctx.lineTo(-37, 28);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#120d0a';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.fillStyle = '#15100d';
  ctx.font = '800 34px "Barlow Condensed", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('!', 0, 10);
  ctx.restore();
  ctx.fillStyle = 'rgba(250, 215, 180, 0.5)';
  ctx.font = '600 10px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.letterSpacing = '1px';
  ctx.fillText('CAUTION · MOLTEN METAL', 148, 406);
  ctx.letterSpacing = '0px';

  // Furnace mouth.
  drawFurnaceMouth(ctx);

  // Suspension rods for the center deck (just outside the furnace frame).
  const centerTop = MAPS.foundry.platforms[1].top;
  for (const cx of [688, 1112]) {
    ctx.strokeStyle = '#090706';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, centerTop);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 190, 130, 0.16)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(cx - 1.8, 0);
    ctx.lineTo(cx - 1.8, centerTop);
    ctx.stroke();
    ctx.fillStyle = '#403027';
    rr(ctx, cx - 9, 250, 18, 14, 3);
    ctx.fill();
    ctx.strokeStyle = 'rgba(6, 4, 3, 0.75)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    bolt(ctx, cx, 257, 2.2);
  }

  // Side walls / pillars.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#0a0706');
      g.addColorStop(0.65, '#251b16');
      g.addColorStop(1, '#463328');
    } else {
      g.addColorStop(0, '#463328');
      g.addColorStop(0.35, '#251b16');
      g.addColorStop(1, '#0a0706');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(255, 190, 130, 0.16)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, 782, 44, 46);
    ctx.clip();
    hazardBand(ctx, px, 782, 44, 46, 24, 0.72);
    ctx.restore();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.fillRect(px, 782, 44, 46);
  }

  // Warm work lamps, placed clear of the furnace arch.
  drawLamp(ctx, 300, 48);
  drawLamp(ctx, 1520, 48);

  // Decks.
  for (const p of MAPS.foundry.platforms) drawPlatform(ctx, p, DECK_FOUNDRY);

  // Floor.
  drawFloor(ctx);

  // Lintel shadow at the wall-foot junction.
  const floorShadow = ctx.createLinearGradient(0, FLOOR_Y - 46, 0, FLOOR_Y);
  floorShadow.addColorStop(0, 'rgba(0, 0, 0, 0)');
  floorShadow.addColorStop(1, 'rgba(0, 0, 0, 0.36)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, FLOOR_Y - 46, WORLD_W, 46);

  // Warm reflections on the floor under the slag channel and vents.
  const reflect = ctx.createRadialGradient(930, 902, 10, 930, 902, 310);
  reflect.addColorStop(0, 'rgba(255, 130, 48, 0.22)');
  reflect.addColorStop(0.5, 'rgba(255, 108, 38, 0.07)');
  reflect.addColorStop(1, 'rgba(255, 100, 35, 0)');
  ctx.save();
  ctx.beginPath();
  ctx.rect(44, FLOOR_Y, 1712, 100);
  ctx.clip();
  ctx.fillStyle = reflect;
  ctx.fillRect(600, FLOOR_Y, 660, 100);
  for (const vx of [430, 1370]) {
    const vg = ctx.createRadialGradient(vx, 902, 6, vx, 902, 76);
    vg.addColorStop(0, 'rgba(255, 128, 46, 0.2)');
    vg.addColorStop(1, 'rgba(255, 100, 35, 0)');
    ctx.fillStyle = vg;
    ctx.fillRect(vx - 80, FLOOR_Y - 12, 160, 90);
  }
  ctx.restore();

  // Painted hazard lips either side of the slag channel.
  ctx.save();
  ctx.globalAlpha = 0.55;
  hazardBand(ctx, 780, FLOOR_Y + 4, 34, 9, 11, 0.7);
  hazardBand(ctx, 1046, FLOOR_Y + 4, 34, 9, 11, 0.7);
  ctx.restore();

  // Recessed slag trough: dark bed with a glowing hot rim (lava animates on top).
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  rr(ctx, 810, 878, 240, 30, 6);
  ctx.fill();
  const troughRim = ctx.createLinearGradient(0, 874, 0, 902);
  troughRim.addColorStop(0, '#5a4437');
  troughRim.addColorStop(0.45, '#33261f');
  troughRim.addColorStop(1, '#160f0c');
  ctx.fillStyle = troughRim;
  rr(ctx, 812, 875, 236, 27, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6, 4, 3, 0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Channel bed.
  const bed = ctx.createLinearGradient(0, 881, 0, 902);
  bed.addColorStop(0, '#2a0b06');
  bed.addColorStop(0.45, '#160705');
  bed.addColorStop(1, '#070302');
  ctx.fillStyle = bed;
  rr(ctx, 821, 881, 218, 21, 4);
  ctx.fill();
  // Hot rim glow inside the trough.
  ctx.save();
  ctx.shadowColor = 'rgba(255, 118, 40, 0.95)';
  ctx.shadowBlur = 12;
  const rimLine = ctx.createLinearGradient(824, 0, 1036, 0);
  rimLine.addColorStop(0, 'rgba(255, 140, 58, 0.35)');
  rimLine.addColorStop(0.5, 'rgba(255, 190, 96, 0.95)');
  rimLine.addColorStop(1, 'rgba(255, 140, 58, 0.35)');
  ctx.strokeStyle = rimLine;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(827, 882.4);
  ctx.lineTo(1033, 882.4);
  ctx.stroke();
  ctx.shadowBlur = 8;
  ctx.strokeStyle = 'rgba(255, 116, 42, 0.7)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(823.5, 886);
  ctx.lineTo(823.5, 898);
  ctx.moveTo(1036.5, 886);
  ctx.lineTo(1036.5, 898);
  ctx.stroke();
  ctx.restore();
  // Rivets on the trough rim.
  for (const rx of [817, 1043]) {
    for (const ry of [884, 895]) bolt(ctx, rx, ry, 2.2);
  }

  // Round floor vent grates.
  drawFoundryVentGrate(ctx, 430, 893);
  drawFoundryVentGrate(ctx, 1370, 893);

  // Slight embers glow along the floor near the channel ends.
  const endGlow = (ex: number) => {
    const eg = ctx.createRadialGradient(ex, 892, 2, ex, 892, 34);
    eg.addColorStop(0, 'rgba(255, 140, 55, 0.22)');
    eg.addColorStop(1, 'rgba(255, 110, 35, 0)');
    ctx.fillStyle = eg;
    ctx.fillRect(ex - 36, 862, 72, 60);
  };
  endGlow(804);
  endGlow(1056);

  drawVignette(ctx);
}

// ---------------------------------------------------------------------------
// Cryo Vault backdrop
// ---------------------------------------------------------------------------

function drawIcicle(ctx: CanvasRenderingContext2D, x: number, y: number, len: number, w: number) {
  const g = ctx.createLinearGradient(0, y, 0, y + len);
  g.addColorStop(0, 'rgba(200,240,255,0.9)');
  g.addColorStop(0.45, 'rgba(122,200,240,0.72)');
  g.addColorStop(1, 'rgba(70,140,200,0.32)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  ctx.lineTo(x + w / 2, y);
  ctx.lineTo(x + 0.8, y + len);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(235,250,255,0.34)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.22, y + 4);
  ctx.lineTo(x - 0.2, y + len * 0.72);
  ctx.stroke();
}

/** Tall stasis tube with a frozen silhouette inside. */
function drawStasisTube(ctx: CanvasRenderingContext2D, x: number, top: number, bottom: number) {
  const w = 108;
  // Soft cold halo on the wall.
  const halo = ctx.createRadialGradient(x, (top + bottom) / 2, 20, x, (top + bottom) / 2, 190);
  halo.addColorStop(0, 'rgba(90,190,255,0.18)');
  halo.addColorStop(1, 'rgba(70,160,240,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - 200, top - 40, 400, bottom - top + 80);

  // Top and bottom caps.
  const cap = ctx.createLinearGradient(0, top - 26, 0, top + 10);
  cap.addColorStop(0, '#43627f');
  cap.addColorStop(1, '#1a2d42');
  ctx.fillStyle = cap;
  rr(ctx, x - w / 2 - 12, top - 26, w + 24, 34, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,18,0.85)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  ctx.fillStyle = '#213a52';
  rr(ctx, x - w / 2 - 12, bottom - 8, w + 24, 32, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,18,0.85)';
  ctx.stroke();
  for (const bx of [x - w / 2 + 2, x + w / 2 - 2]) {
    bolt(ctx, bx, top - 9, 2.6);
    bolt(ctx, bx, bottom + 8, 2.6);
  }

  // Glass cylinder.
  const body = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  body.addColorStop(0, '#0c2035');
  body.addColorStop(0.28, '#5fb6e8');
  body.addColorStop(0.5, '#c8f1ff');
  body.addColorStop(0.74, '#3f92c8');
  body.addColorStop(1, '#0a1a2c');
  ctx.fillStyle = body;
  rr(ctx, x - w / 2, top, w, bottom - top, 15);
  ctx.fill();
  ctx.strokeStyle = 'rgba(3,9,16,0.9)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Inner liquid and frosted shimmer.
  ctx.save();
  rr(ctx, x - w / 2 + 4, top + 4, w - 8, bottom - top - 8, 11);
  ctx.clip();
  const liquid = ctx.createLinearGradient(0, top, 0, bottom);
  liquid.addColorStop(0, 'rgba(190,240,255,0.34)');
  liquid.addColorStop(0.5, 'rgba(90,185,240,0.3)');
  liquid.addColorStop(1, 'rgba(20,60,110,0.5)');
  ctx.fillStyle = liquid;
  ctx.fillRect(x - w / 2, top, w, bottom - top);

  // Frozen silhouette.
  const cy = top + (bottom - top) * 0.48;
  ctx.fillStyle = 'rgba(8,27,48,0.62)';
  ctx.beginPath();
  ctx.ellipse(x, cy + 92, 36, 78, 0, Math.PI, 0);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, cy - 38, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(x - 14, cy - 18, 28, 34);
  // Frost coating on the glass.
  ctx.fillStyle = 'rgba(225,248,255,0.16)';
  for (let i = 0; i < 7; i++) {
    const fy = top + 30 + i * 54;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, fy);
    ctx.lineTo(x - w / 2 + 42, fy + 10);
    ctx.lineTo(x - w / 2, fy + 26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w / 2, fy + 18);
    ctx.lineTo(x + w / 2 - 38, fy + 28);
    ctx.lineTo(x + w / 2, fy + 44);
    ctx.closePath();
    ctx.fill();
  }
  // Vertical glare.
  ctx.fillStyle = 'rgba(240,252,255,0.34)';
  rr(ctx, x - w * 0.24, top + 18, 8, bottom - top - 44, 4);
  ctx.fill();
  ctx.restore();

  // Rib bands.
  for (const by of [top + 76, bottom - 92]) {
    ctx.fillStyle = 'rgba(12,30,48,0.66)';
    ctx.fillRect(x - w / 2, by, w, 8);
    ctx.fillStyle = 'rgba(180,230,255,0.16)';
    ctx.fillRect(x - w / 2 + 2, by + 1, w - 4, 1.5);
  }

  // Frost crust at the base.
  ctx.fillStyle = 'rgba(214,244,255,0.36)';
  for (const [dx, hh] of [[-40, 14], [-22, 22], [2, 16], [24, 26], [42, 12]] as const) {
    ctx.beginPath();
    ctx.moveTo(x + dx - 8, bottom);
    ctx.lineTo(x + dx, bottom - hh);
    ctx.lineTo(x + dx + 8, bottom);
    ctx.closePath();
    ctx.fill();
  }
}

/** Circular frozen core on the back wall of Cryo Vault. */
function drawFrozenCore(ctx: CanvasRenderingContext2D) {
  const cx = 900;
  const cy = 286;
  // Cold halo.
  const halo = ctx.createRadialGradient(cx, cy, 40, cx, cy, 230);
  halo.addColorStop(0, 'rgba(110,210,255,0.22)');
  halo.addColorStop(0.55, 'rgba(70,160,240,0.08)');
  halo.addColorStop(1, 'rgba(50,130,220,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(cx - 230, cy - 230, 460, 460);

  // Outer housing.
  const ring = ctx.createRadialGradient(cx, cy, 30, cx, cy, 146);
  ring.addColorStop(0, '#2c5c82');
  ring.addColorStop(0.65, '#173a59');
  ring.addColorStop(1, '#0a1c30');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(cx, cy, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(140,215,255,0.32)';
  ctx.lineWidth = 3;
  ctx.stroke();
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    bolt(ctx, cx + Math.cos(a) * 127, cy + Math.sin(a) * 127, 3);
  }

  // Inner bezel.
  ctx.fillStyle = '#0a1b2c';
  ctx.beginPath();
  ctx.arc(cx, cy, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3d7199';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Frozen glass.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, 95, 0, Math.PI * 2);
  ctx.clip();
  const glass = ctx.createRadialGradient(cx - 18, cy - 22, 6, cx, cy, 100);
  glass.addColorStop(0, '#f0fcff');
  glass.addColorStop(0.24, '#a6e8ff');
  glass.addColorStop(0.5, '#3f9ed8');
  glass.addColorStop(0.8, '#143f6b');
  glass.addColorStop(1, '#071c33');
  ctx.fillStyle = glass;
  ctx.fillRect(cx - 100, cy - 100, 200, 200);

  // Ice crystal star.
  ctx.strokeStyle = 'rgba(232,250,255,0.78)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.2;
    const ex = cx + Math.cos(a) * 78;
    const ey = cy + Math.sin(a) * 78;
    ctx.lineWidth = i % 2 === 0 ? 5 : 3.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    for (const [d, len] of [[0.45, 20], [0.7, 15]] as const) {
      const bx = cx + Math.cos(a) * 78 * d;
      const by = cy + Math.sin(a) * 78 * d;
      for (const s of [-1, 1]) {
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + Math.cos(a + s * 0.9) * len, by + Math.sin(a + s * 0.9) * len);
        ctx.stroke();
      }
    }
  }
  ctx.fillStyle = '#f4fdff';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();
  // Fracture lines.
  ctx.strokeStyle = 'rgba(200,240,255,0.36)';
  ctx.lineWidth = 1.6;
  for (const [ax, ay, bx, by, mx, my] of [
    [-86, -24, -34, 16, -62, -8],
    [84, 30, 42, 56, 64, 34],
    [30, -84, 48, -36, 36, -62],
    [-36, 82, -12, 46, -26, 66],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(cx + ax, cy + ay);
    ctx.lineTo(cx + mx, cy + my);
    ctx.lineTo(cx + bx, cy + by);
    ctx.stroke();
  }
  // Glare.
  ctx.fillStyle = 'rgba(255,255,255,0.24)';
  ctx.beginPath();
  ctx.ellipse(cx - 34, cy - 42, 34, 13, -0.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Cross clamps.
  ctx.strokeStyle = '#1c4162';
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - 104, cy);
  ctx.lineTo(cx - 42, cy);
  ctx.moveTo(cx + 42, cy);
  ctx.lineTo(cx + 104, cy);
  ctx.moveTo(cx, cy - 104);
  ctx.lineTo(cx, cy - 42);
  ctx.moveTo(cx, cy + 42);
  ctx.lineTo(cx, cy + 104);
  ctx.stroke();
  ctx.fillStyle = '#4e84ac';
  ctx.beginPath();
  ctx.arc(cx, cy, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#bdeeff';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();

  // Long icicles under the ring.
  for (const [dx, len] of [[-96, 34], [-64, 48], [-20, 30], [26, 44], [70, 30], [100, 40]] as const) {
    drawIcicle(ctx, cx + dx, cy + Math.sqrt(Math.max(0, 140 * 140 - dx * dx)) - 4, len, 13);
  }
}

/** Round blue vent grate with frozen glow beneath. */
function drawCryoVentGrate(ctx: CanvasRenderingContext2D, gx: number, gy: number) {
  const halo = ctx.createRadialGradient(gx, gy + 4, 3, gx, gy + 4, 44);
  halo.addColorStop(0, 'rgba(120,210,255,0.34)');
  halo.addColorStop(0.55, 'rgba(90,175,245,0.14)');
  halo.addColorStop(1, 'rgba(70,150,235,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(gx - 46, gy - 42, 92, 66);

  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath();
  ctx.ellipse(gx + 2, gy + 3.5, 26, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  const ring = ctx.createLinearGradient(gx - 20, gy - 22, gx + 18, gy + 22);
  ring.addColorStop(0, '#7193b0');
  ring.addColorStop(0.45, '#38556e');
  ring.addColorStop(1, '#142534');
  ctx.fillStyle = ring;
  ctx.beginPath();
  ctx.arc(gx, gy, 23, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,10,18,0.95)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const well = ctx.createRadialGradient(gx, gy + 2, 1, gx, gy, 17);
  well.addColorStop(0, '#e6fcff');
  well.addColorStop(0.32, '#69c6f2');
  well.addColorStop(0.66, '#1e4d78');
  well.addColorStop(1, '#0a1c2c');
  ctx.fillStyle = well;
  ctx.beginPath();
  ctx.arc(gx, gy, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#081521';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.arc(gx, gy, 14.5, 0, Math.PI * 2);
  ctx.clip();
  for (let i = -2; i <= 2; i++) {
    const y = gy + i * 5.4;
    ctx.fillStyle = '#16293b';
    rr(ctx, gx - 18, y - 1.9, 36, 3.8, 1.3);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,238,255,0.34)';
    ctx.fillRect(gx - 16, y - 2.4, 32, 0.9);
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(190,235,255,0.24)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(gx, gy, 20.4, Math.PI * 1.04, Math.PI * 1.62);
  ctx.stroke();
  for (const [dx, dy] of [[-16, -9], [16, -9], [-16, 9], [16, 9]] as const) {
    bolt(ctx, gx + dx, gy + dy, 2);
  }
  // Frost spikes around the rim.
  ctx.fillStyle = 'rgba(212,244,255,0.42)';
  for (const [dx, dy, s] of [[-28, 6, 8], [27, 8, 7], [-20, -20, 6], [22, -19, 8]] as const) {
    ctx.beginPath();
    ctx.moveTo(gx + dx - s, gy + dy + 3);
    ctx.lineTo(gx + dx, gy + dy - s);
    ctx.lineTo(gx + dx + s, gy + dy + 3);
    ctx.closePath();
    ctx.fill();
  }
}

/** Frozen blue vault backdrop for Cryo Vault. */
function drawCryoScene(ctx: CanvasRenderingContext2D) {
  // Back wall: deep frozen blue steel.
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#06121f');
  wall.addColorStop(0.42, '#0d263b');
  wall.addColorStop(0.82, '#163b57');
  wall.addColorStop(1, '#1d4b69');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Panel seams.
  ctx.strokeStyle = 'rgba(1,7,13,0.5)';
  ctx.lineWidth = 2;
  for (const x of [150, 390, 630, 1170, 1410, 1650]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(150,220,255,0.07)';
  ctx.lineWidth = 1;
  for (const y of [220, 470, 700]) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
  }
  const lowGlow = ctx.createLinearGradient(0, 600, 0, FLOOR_Y);
  lowGlow.addColorStop(0, 'rgba(110,205,255,0)');
  lowGlow.addColorStop(1, 'rgba(100,190,255,0.16)');
  ctx.fillStyle = lowGlow;
  ctx.fillRect(44, 600, 1712, FLOOR_Y - 600);

  // Faded vault stencil behind the core.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(205,240,255,0.06)';
  ctx.font = '800 96px "Barlow Condensed", sans-serif';
  ctx.fillText('CRYO VAULT', 516, 158);
  ctx.fillStyle = 'rgba(200,242,255,0.24)';
  ctx.font = '600 13px "Inter Variable", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('DEEP FREEZE CHAMBER', 516, 222);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Frosted pipe under the ceiling beam.
  const pipe = ctx.createLinearGradient(0, 26, 0, 46);
  pipe.addColorStop(0, '#6f9cbb');
  pipe.addColorStop(0.5, '#335b7a');
  pipe.addColorStop(1, '#12293d');
  ctx.fillStyle = pipe;
  ctx.fillRect(0, 28, WORLD_W, 16);
  for (let x = 60; x < WORLD_W; x += 200) {
    ctx.fillStyle = '#416e90';
    rr(ctx, x, 22, 15, 26, 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(215,246,255,0.2)';
    ctx.fillRect(x + 2, 25, 3, 20);
  }
  // Cold mist creeping along the pipe.
  ctx.fillStyle = 'rgba(215,246,255,0.2)';
  for (let i = 0; i < 12; i++) {
    const mx = 80 + i * 142;
    const mw = 40 + ((i * 23) % 34);
    rr(ctx, mx, 24, mw, 5, 2.5);
    ctx.fill();
  }
  // Valve wheel.
  ctx.strokeStyle = '#7fc9ef';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(1480, 66, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#3a80ad';
  ctx.beginPath();
  ctx.arc(1480, 66, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#4f95c0';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(1480, 36);
  ctx.lineTo(1480, 51);
  ctx.stroke();

  // Stasis tubes on both sides.
  drawStasisTube(ctx, 220, 252, 678);
  drawStasisTube(ctx, 1580, 252, 678);

  // Frozen core in the middle.
  drawFrozenCore(ctx);

  // Suspension rods for the twin upper decks.
  for (const cx of [574, 768, 1032, 1226]) {
    ctx.strokeStyle = '#06121e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, 470);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(170,228,255,0.18)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx - 1.5, 0);
    ctx.lineTo(cx - 1.5, 470);
    ctx.stroke();
    ctx.fillStyle = '#3a6385';
    rr(ctx, cx - 8, 360, 16, 12, 3);
    ctx.fill();
    bolt(ctx, cx, 366, 2);
  }

  // Icicles along the ceiling beam.
  for (let i = 0; i < 22; i++) {
    const ix = 86 + i * 78 + ((i * 37) % 23);
    const len = 16 + ((i * 53 + 19) % 46);
    drawIcicle(ctx, ix, 18, len, 9 + ((i * 7) % 6));
  }

  // Side walls / pillars.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#040e19');
      g.addColorStop(0.65, '#0f2a40');
      g.addColorStop(1, '#25516f');
    } else {
      g.addColorStop(0, '#25516f');
      g.addColorStop(0.35, '#0f2a40');
      g.addColorStop(1, '#040e19');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(170,230,255,0.2)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
    // Frost band instead of hazard tape.
    ctx.fillStyle = 'rgba(190,232,255,0.34)';
    ctx.fillRect(px, 782, 44, 46);
    ctx.fillStyle = 'rgba(10,28,46,0.45)';
    for (let sy = 786; sy < 828; sy += 12) ctx.fillRect(px, sy, 44, 4);
  }

  // Cool lamps.
  drawLamp(ctx, 300, 48, true);
  drawLamp(ctx, 900, 44, true);
  drawLamp(ctx, 1500, 48, true);

  // Decks.
  for (const p of MAPS.cryo.platforms) drawPlatform(ctx, p, DECK_CRYO);

  // Floor.
  drawFloor(ctx);

  // Lintel shadow on floor.
  const floorShadow = ctx.createLinearGradient(0, FLOOR_Y - 46, 0, FLOOR_Y);
  floorShadow.addColorStop(0, 'rgba(0,0,0,0)');
  floorShadow.addColorStop(1, 'rgba(0,0,0,0.34)');
  ctx.fillStyle = floorShadow;
  ctx.fillRect(0, FLOOR_Y - 46, WORLD_W, 46);

  // Cold blue sheen across the floor and under the stasis tubes.
  ctx.save();
  ctx.beginPath();
  ctx.rect(44, FLOOR_Y, 1712, 100);
  ctx.clip();
  const sheen = ctx.createRadialGradient(900, 902, 20, 900, 902, 420);
  sheen.addColorStop(0, 'rgba(110,200,255,0.16)');
  sheen.addColorStop(1, 'rgba(90,170,250,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(460, FLOOR_Y, 880, 100);
  for (const sx of [220, 1580]) {
    const sg = ctx.createRadialGradient(sx, 902, 6, sx, 902, 88);
    sg.addColorStop(0, 'rgba(115,205,255,0.22)');
    sg.addColorStop(1, 'rgba(80,160,250,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 92, FLOOR_Y - 12, 184, 100);
  }
  ctx.restore();

  // Frost patches along the wall foot.
  ctx.fillStyle = 'rgba(205,240,255,0.24)';
  for (let i = 0; i < 16; i++) {
    const fx = 80 + i * 108 + ((i * 41) % 44);
    const fw = 30 + ((i * 31) % 48);
    const fh = 6 + ((i * 13) % 14);
    ctx.beginPath();
    ctx.moveTo(fx - fw / 2, FLOOR_Y);
    ctx.lineTo(fx - fw * 0.18, FLOOR_Y - fh);
    ctx.lineTo(fx + fw * 0.2, FLOOR_Y - fh * 0.7);
    ctx.lineTo(fx + fw / 2, FLOOR_Y);
    ctx.closePath();
    ctx.fill();
  }

  // Cryo vent grates on the floor.
  drawCryoVentGrate(ctx, 400, 893);
  drawCryoVentGrate(ctx, 1400, 893);

  drawVignette(ctx);
}

function drawGrate(ctx: CanvasRenderingContext2D, gx: number, gy: number, w: number, tint: string) {
  ctx.save();
  ctx.fillStyle = '#070b10';
  rr(ctx, gx - w / 2, gy - 7, w, 12, 3);
  ctx.fill();
  ctx.strokeStyle = 'rgba(190,215,235,0.3)';
  ctx.lineWidth = 1.4;
  rr(ctx, gx - w / 2, gy - 7, w, 12, 3);
  ctx.stroke();
  ctx.fillStyle = tint;
  for (let i = 0; i < Math.floor(w / 9); i++) {
    ctx.fillRect(gx - w / 2 + 6 + i * 9, gy - 4, 4, 6);
  }
  ctx.restore();
}

/** Assembly 01: robot factory floor with gantries, robot arms and a conveyor line. */
function drawAssemblyScene(ctx: CanvasRenderingContext2D) {
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#071222');
  wall.addColorStop(0.45, '#0f2438');
  wall.addColorStop(0.85, '#173a54');
  wall.addColorStop(1, '#1d4866');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Wall panels and seams.
  ctx.strokeStyle = 'rgba(2,8,16,0.5)';
  ctx.lineWidth = 2;
  for (const x of [150, 390, 630, 1170, 1410, 1650]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(140,205,255,0.08)';
  ctx.lineWidth = 1;
  for (const y of [230, 460, 690]) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
  }

  // Big stencil.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(200,236,255,0.07)';
  ctx.font = '800 96px "Barlow Condensed", sans-serif';
  ctx.fillText('ASSEMBLY 01', 900, 150);
  ctx.fillStyle = 'rgba(190,232,255,0.26)';
  ctx.font = '600 13px "Inter Variable", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('ROBOT LINE · FRAMES IN, FRAMES OUT', 900, 214);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Overhead gantry and crane rails.
  ctx.fillStyle = '#0d1c2c';
  ctx.fillRect(0, 26, WORLD_W, 20);
  ctx.fillStyle = '#2f5577';
  ctx.fillRect(0, 26, WORLD_W, 4);
  ctx.fillStyle = 'rgba(190,230,255,0.2)';
  for (const x of [100, 300, 500, 1300, 1500, 1700]) {
    ctx.fillRect(x, 30, 10, 12);
  }
  for (const cx of [340, 1460]) {
    ctx.strokeStyle = '#0a1622';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, 46);
    ctx.lineTo(cx, 140);
    ctx.stroke();
    ctx.fillStyle = '#26445f';
    rr(ctx, cx - 34, 140, 68, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#8fd2ff';
    ctx.beginPath();
    ctx.arc(cx, 152, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Two giant robot arms on the back wall.
  const arm = (bx: number, flip: number) => {
    ctx.save();
    ctx.translate(bx, 706);
    ctx.scale(flip, 1);
    ctx.fillStyle = '#1b344b';
    rr(ctx, -34, -40, 68, 54, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,10,18,0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const seg = (x1: number, y1: number, x2: number, y2: number, w: number) => {
      ctx.strokeStyle = '#2c5476';
      ctx.lineWidth = w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170,225,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1 - 2, y1 - 2);
      ctx.lineTo(x2 - 2, y2 - 2);
      ctx.stroke();
      ctx.fillStyle = '#8fd2ff';
      ctx.beginPath();
      ctx.arc(x2, y2, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0d1c2c';
      ctx.beginPath();
      ctx.arc(x2, y2, 3, 0, Math.PI * 2);
      ctx.fill();
    };
    seg(0, -34, 70, -150, 18);
    seg(70, -150, 170, -120, 14);
    // Claw.
    ctx.strokeStyle = '#3f6c90';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(170, -120);
    ctx.lineTo(196, -138);
    ctx.moveTo(170, -120);
    ctx.lineTo(198, -108);
    ctx.stroke();
    ctx.restore();
  };
  arm(250, 1);
  arm(1550, -1);

  // Conveyor belt band across the lower wall.
  const beltY = 772;
  ctx.fillStyle = '#132536';
  ctx.fillRect(90, beltY, 1620, 58);
  ctx.fillStyle = '#25455f';
  ctx.fillRect(90, beltY, 1620, 6);
  ctx.fillStyle = '#0a1520';
  ctx.fillRect(90, beltY + 48, 1620, 10);
  for (let x = 120; x < 1700; x += 56) {
    ctx.fillStyle = '#1c364d';
    ctx.beginPath();
    ctx.arc(x, beltY + 30, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(150,210,255,0.22)';
    ctx.beginPath();
    ctx.arc(x, beltY + 30, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Half-built frame shells on the belt.
  for (const [x, s] of [
    [350, 1],
    [880, 0.9],
    [1400, 1.05],
  ] as Array<[number, number]>) {
    ctx.save();
    ctx.translate(x, beltY);
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(160,200,235,0.32)';
    rr(ctx, -16, -64, 32, 46, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -74, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(127,227,255,0.5)';
    ctx.fillRect(-8, -80, 16, 3);
    ctx.restore();
  }

  // Hazard tape strips on the wall foot.
  hazardBand(ctx, 60, 848, 360, 16, 22, 0.42);
  hazardBand(ctx, 1380, 848, 360, 16, 22, 0.42);

  // Side pillars.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#040b15');
      g.addColorStop(0.65, '#102235');
      g.addColorStop(1, '#264a68');
    } else {
      g.addColorStop(0, '#264a68');
      g.addColorStop(0.35, '#102235');
      g.addColorStop(1, '#040b15');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(160,220,255,0.2)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
  }

  drawLamp(ctx, 300, 48, true);
  drawLamp(ctx, 900, 44, true);
  drawLamp(ctx, 1500, 48, true);

  for (const p of MAPS.assembly.platforms) drawPlatform(ctx, p, DECK_ASSEMBLY);
  drawFloor(ctx);

  // Cold blue sheen.
  ctx.save();
  const sheen = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 100);
  sheen.addColorStop(0, 'rgba(110,190,255,0.18)');
  sheen.addColorStop(1, 'rgba(90,160,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(44, FLOOR_Y, 1712, 100);
  ctx.restore();

  // Shock grate bases.
  for (const s of MAPS.assembly.hazards?.shock ?? []) {
    drawGrate(ctx, (s.left + s.right) / 2, FLOOR_Y - 2, s.right - s.left, 'rgba(140,220,255,0.55)');
  }
  drawVignette(ctx);
}

/** Toxic Sump 13: leaking green waste hall with pipes, drums and a big drain mouth. */
function drawSumpScene(ctx: CanvasRenderingContext2D) {
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#081008');
  wall.addColorStop(0.45, '#142312');
  wall.addColorStop(0.85, '#22381c');
  wall.addColorStop(1, '#2f4a22');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Concrete block seams.
  ctx.strokeStyle = 'rgba(3,8,3,0.55)';
  ctx.lineWidth = 2;
  for (let y = 130; y < FLOOR_Y; y += 130) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
  }
  for (let x = 140; x < 1756; x += 220) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }
  // Green slime streaks down the wall.
  for (let i = 0; i < 16; i++) {
    const sx = 90 + i * 108 + ((i * 47) % 40);
    const len = 40 + ((i * 73) % 150);
    const g = ctx.createLinearGradient(0, 40, 0, 40 + len);
    g.addColorStop(0, 'rgba(150,225,90,0.24)');
    g.addColorStop(1, 'rgba(150,225,90,0)');
    ctx.fillStyle = g;
    rr(ctx, sx, 40, 10 + ((i * 7) % 9), len, 5);
    ctx.fill();
  }

  // Stencil.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(215,245,170,0.07)';
  ctx.font = '800 96px "Barlow Condensed", sans-serif';
  ctx.fillText('SUMP 13', 900, 148);
  ctx.fillStyle = 'rgba(210,245,170,0.26)';
  ctx.font = '600 13px "Inter Variable", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('TOXIC WASTE · KEEP FRAMES OUT', 900, 212);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Big rusty drain mouth in the middle.
  ctx.save();
  ctx.translate(900, 520);
  ctx.fillStyle = '#0b120a';
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#3f5a33';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(0, 0, 118, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = '#3f5a33';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 118, Math.sin(a) * 118, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const drip = ctx.createLinearGradient(0, 60, 0, 230);
  drip.addColorStop(0, 'rgba(140,220,80,0.42)');
  drip.addColorStop(1, 'rgba(140,220,80,0)');
  ctx.fillStyle = drip;
  rr(ctx, -16, 112, 32, 150, 10);
  ctx.fill();
  ctx.restore();

  // Overhead pipes.
  const pipe = ctx.createLinearGradient(0, 30, 0, 56);
  pipe.addColorStop(0, '#6f8a5c');
  pipe.addColorStop(0.5, '#3a5030');
  pipe.addColorStop(1, '#16220f');
  ctx.fillStyle = pipe;
  ctx.fillRect(0, 34, WORLD_W, 20);
  for (let x = 70; x < WORLD_W; x += 190) {
    ctx.fillStyle = '#445c39';
    rr(ctx, x, 28, 16, 32, 3);
    ctx.fill();
  }
  // Leaking valve.
  ctx.fillStyle = '#5b7a4a';
  rr(ctx, 1268, 54, 26, 26, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,235,95,0.5)';
  rr(ctx, 1277, 80, 8, 60, 4);
  ctx.fill();

  // Toxic drums on a rack on the left.
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const dx = 200 + i * 58;
      const dy = 700 - j * 76;
      ctx.fillStyle = j === 0 ? '#3d6b2c' : '#345c25';
      rr(ctx, dx - 22, dy - 34, 44, 68, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,10,5,0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#d8e04a';
      ctx.fillRect(dx - 22, dy - 8, 44, 10);
      ctx.fillStyle = '#1b2412';
      ctx.font = '700 10px "Inter Variable", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TOX', dx, dy + 6);
      ctx.textAlign = 'left';
    }
  }

  // Side walls.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#040a04');
      g.addColorStop(0.65, '#152412');
      g.addColorStop(1, '#36552a');
    } else {
      g.addColorStop(0, '#36552a');
      g.addColorStop(0.35, '#152412');
      g.addColorStop(1, '#040a04');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(180,240,130,0.18)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
  }

  drawLamp(ctx, 300, 48, true);
  drawLamp(ctx, 1500, 48, true);

  for (const p of MAPS.sump.platforms) drawPlatform(ctx, p, DECK_SUMP);
  drawFloor(ctx);

  // Green glow rising from the floor.
  ctx.save();
  const glow = ctx.createLinearGradient(0, FLOOR_Y - 130, 0, FLOOR_Y + 100);
  glow.addColorStop(0, 'rgba(140,220,80,0)');
  glow.addColorStop(0.6, 'rgba(140,220,80,0.16)');
  glow.addColorStop(1, 'rgba(120,200,60,0.24)');
  ctx.fillStyle = glow;
  ctx.fillRect(44, FLOOR_Y - 130, 1712, 230);
  ctx.restore();

  // Sludge channel bases.
  for (const s of MAPS.sump.hazards?.sludge ?? []) {
    drawGrate(ctx, (s.left + s.right) / 2, FLOOR_Y - 2, s.right - s.left, 'rgba(150,230,90,0.6)');
  }
  drawVignette(ctx);
}

/** Morgue 04: cold autopsy ward with tile walls, body drawers and steel slabs. */
function drawMorgueScene(ctx: CanvasRenderingContext2D) {
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#101a18');
  wall.addColorStop(0.5, '#1b2a27');
  wall.addColorStop(0.88, '#2a3d39');
  wall.addColorStop(1, '#334a45');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Tile grid.
  ctx.strokeStyle = 'rgba(200,235,225,0.09)';
  ctx.lineWidth = 1.4;
  for (let x = 44; x <= 1756; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 780);
    ctx.stroke();
  }
  for (let y = 64; y <= 780; y += 64) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
  }
  // Drained blood channel along the wall foot.
  ctx.fillStyle = '#1a2624';
  ctx.fillRect(44, 780, 1712, 26);
  ctx.fillStyle = 'rgba(120,20,24,0.34)';
  ctx.fillRect(44, 792, 1712, 6);

  // Stencil.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(215,245,235,0.06)';
  ctx.font = '800 96px "Barlow Condensed", sans-serif';
  ctx.fillText('MORGUE 04', 900, 140);
  ctx.fillStyle = 'rgba(205,240,230,0.26)';
  ctx.font = '600 13px "Inter Variable", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('AUTOPSY WING · SPECIMENS IN, ANSWERS OUT', 900, 204);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Body drawers on the left wall.
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const dx = 120 + col * 130;
      const dy = 290 + row * 130;
      ctx.fillStyle = '#2b3f3c';
      rr(ctx, dx, dy, 112, 108, 6);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,10,9,0.8)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.fillStyle = '#3f5a56';
      rr(ctx, dx + 10, dy + 10, 92, 88, 4);
      ctx.fill();
      ctx.fillStyle = '#c5efe0';
      rr(ctx, dx + 44, dy + 46, 24, 12, 4);
      ctx.fill();
      ctx.fillStyle = '#101a18';
      ctx.font = '700 11px "Inter Variable", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`0${row * 2 + col + 1}`, dx + 56, dy + 30);
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(150,30,32,0.35)';
      ctx.fillRect(dx + 14, dy + 92, 84, 4);
    }
  }

  // Specimen jars shelf on the right wall.
  ctx.fillStyle = '#233532';
  rr(ctx, 1430, 380, 290, 14, 4);
  ctx.fill();
  for (let i = 0; i < 5; i++) {
    const jx = 1462 + i * 54;
    const liquid = i % 2 === 0 ? 'rgba(140,220,150,0.4)' : 'rgba(200,90,90,0.4)';
    ctx.fillStyle = 'rgba(190,235,225,0.14)';
    rr(ctx, jx, 310, 34, 70, 6);
    ctx.fill();
    ctx.fillStyle = liquid;
    rr(ctx, jx + 3, 336, 28, 41, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(235,215,195,0.5)';
    ctx.beginPath();
    ctx.arc(jx + 17, 358 + (i % 3) * 5, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8ba8a0';
    rr(ctx, jx - 2, 304, 38, 8, 3);
    ctx.fill();
  }

  // Hanging examination lamps.
  for (const lx of [300, 900, 1500]) {
    ctx.strokeStyle = '#0b1211';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, 56);
    ctx.stroke();
    ctx.fillStyle = '#334a45';
    ctx.beginPath();
    ctx.ellipse(lx, 62, 54, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(225,250,240,0.85)';
    ctx.beginPath();
    ctx.ellipse(lx, 66, 42, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    const cone = ctx.createLinearGradient(0, 68, 0, 500);
    cone.addColorStop(0, 'rgba(200,245,230,0.14)');
    cone.addColorStop(1, 'rgba(200,245,230,0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(lx - 40, 68);
    ctx.lineTo(lx + 40, 68);
    ctx.lineTo(lx + 170, 500);
    ctx.lineTo(lx - 170, 500);
    ctx.closePath();
    ctx.fill();
  }

  // Side walls.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#050b0a');
      g.addColorStop(0.65, '#182926');
      g.addColorStop(1, '#3a5651');
    } else {
      g.addColorStop(0, '#3a5651');
      g.addColorStop(0.35, '#182926');
      g.addColorStop(1, '#050b0a');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(190,235,220,0.2)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
  }

  for (const p of MAPS.morgue.platforms) drawPlatform(ctx, p, DECK_MORGUE);
  drawFloor(ctx);

  // Cold pale sheen.
  ctx.save();
  const sheen = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 100);
  sheen.addColorStop(0, 'rgba(190,240,225,0.16)');
  sheen.addColorStop(1, 'rgba(160,220,200,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(44, FLOOR_Y, 1712, 100);
  ctx.restore();
  drawVignette(ctx);
}

/** Orbital Dock 21: a space station dock with a window onto the stars and a planet. */
function drawOrbitScene(ctx: CanvasRenderingContext2D) {
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#070a16');
  wall.addColorStop(0.5, '#0d1327');
  wall.addColorStop(1, '#161e3a');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Giant observation window in the middle.
  const wx = 380;
  const wy = 150;
  const ww = 1040;
  const wh = 520;
  ctx.save();
  ctx.beginPath();
  rr(ctx, wx, wy, ww, wh, 26);
  ctx.clip();
  const space = ctx.createLinearGradient(0, wy, 0, wy + wh);
  space.addColorStop(0, '#02030a');
  space.addColorStop(0.65, '#070c20');
  space.addColorStop(1, '#101a3c');
  ctx.fillStyle = space;
  ctx.fillRect(wx, wy, ww, wh);
  // Stars.
  for (let i = 0; i < 130; i++) {
    const sx = wx + ((i * 197 + 31) % ww);
    const sy = wy + ((i * 113 + 17) % (wh - 180));
    const sr = 0.6 + ((i * 37) % 14) / 10;
    ctx.fillStyle = `rgba(220,235,255,${(0.35 + ((i * 53) % 50) / 100).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Planet rising from the bottom of the window.
  const planet = ctx.createRadialGradient(980, 780, 60, 900, 760, 520);
  planet.addColorStop(0, '#3f7cc4');
  planet.addColorStop(0.5, '#1d4287');
  planet.addColorStop(1, '#0a1a45');
  ctx.fillStyle = planet;
  ctx.beginPath();
  ctx.arc(900, 780, 430, 0, Math.PI * 2);
  ctx.fill();
  // Atmosphere rim.
  ctx.strokeStyle = 'rgba(140,200,255,0.5)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(900, 780, 430, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  // Cloud bands.
  ctx.strokeStyle = 'rgba(220,240,255,0.28)';
  ctx.lineWidth = 14;
  for (const [cy, sx] of [
    [500, 760],
    [560, 900],
    [620, 1040],
  ] as Array<[number, number]>) {
    ctx.beginPath();
    ctx.ellipse(sx, cy, 130, 26, -0.2, 0.2, Math.PI - 0.4);
    ctx.stroke();
  }
  ctx.restore();

  // Window frame and mullions.
  ctx.strokeStyle = '#2a3560';
  ctx.lineWidth = 18;
  rr(ctx, wx, wy, ww, wh, 26);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(170,190,255,0.22)';
  ctx.lineWidth = 2;
  rr(ctx, wx + 12, wy + 12, ww - 24, wh - 24, 18);
  ctx.stroke();
  ctx.fillStyle = '#222c52';
  for (const mx of [wx + ww / 3, wx + (ww * 2) / 3]) {
    ctx.fillRect(mx - 7, wy, 14, wh);
  }
  ctx.fillStyle = '#222c52';
  ctx.fillRect(wx, wy + wh / 2 - 5, ww, 10);

  // Stencil above the window.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(215,225,255,0.08)';
  ctx.font = '800 84px "Barlow Condensed", sans-serif';
  ctx.fillText('ORBITAL DOCK 21', 900, 78);
  ctx.fillStyle = 'rgba(200,215,255,0.3)';
  ctx.font = '600 13px "Inter Variable", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('LOW GRAVITY TEST BAY · HOLD THE HANDRAIL', 900, 128);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Wall struts at the sides of the window.
  for (const sx of [330, 1470]) {
    ctx.fillStyle = '#1b2346';
    ctx.fillRect(sx - 26, 0, 52, FLOOR_Y);
    ctx.fillStyle = 'rgba(170,190,255,0.16)';
    ctx.fillRect(sx - 26, 0, 3, FLOOR_Y);
    for (let by = 40; by < FLOOR_Y - 30; by += 92) bolt(ctx, sx, by, 3.4);
    ctx.fillStyle = '#8fa6ff';
    for (let ly = 70; ly < 760; ly += 130) {
      ctx.beginPath();
      ctx.arc(sx, ly, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Side walls.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#04060f');
      g.addColorStop(0.65, '#131b38');
      g.addColorStop(1, '#2b3866');
    } else {
      g.addColorStop(0, '#2b3866');
      g.addColorStop(0.35, '#131b38');
      g.addColorStop(1, '#04060f');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(170,190,255,0.22)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
  }

  // Emergency beacons instead of lamps.
  for (const bx of [220, 900, 1580]) {
    ctx.strokeStyle = '#0a0f20';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx, 34);
    ctx.stroke();
    ctx.fillStyle = '#23305c';
    rr(ctx, bx - 26, 34, 52, 12, 4);
    ctx.fill();
    ctx.fillStyle = '#ffcf6a';
    ctx.beginPath();
    ctx.arc(bx, 48, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const p of MAPS.orbit.platforms) drawPlatform(ctx, p, DECK_ORBIT);
  drawFloor(ctx);

  // Cool blue starlight on the floor.
  ctx.save();
  const sheen = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 100);
  sheen.addColorStop(0, 'rgba(130,160,255,0.2)');
  sheen.addColorStop(1, 'rgba(100,130,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(44, FLOOR_Y, 1712, 100);
  ctx.restore();

  // Low gravity warning stripes.
  hazardBand(ctx, 120, 852, 300, 16, 22, 0.4);
  hazardBand(ctx, 1380, 852, 300, 16, 22, 0.4);
  drawVignette(ctx);
}

/** Containment 06: the breach ward with a cell block, a glowing blast door and specimen tanks. */
function drawContainmentScene(ctx: CanvasRenderingContext2D) {
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#12060d');
  wall.addColorStop(0.45, '#28101c');
  wall.addColorStop(0.85, '#3c182c');
  wall.addColorStop(1, '#4d1f38');
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, WORLD_W, FLOOR_Y);

  // Wall panels and seams.
  ctx.strokeStyle = 'rgba(10,2,8,0.5)';
  ctx.lineWidth = 2;
  for (const x of [140, 470, 700, 1100, 1330, 1660]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, FLOOR_Y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,170,200,0.07)';
  ctx.lineWidth = 1;
  for (const y of [240, 470, 700]) {
    ctx.beginPath();
    ctx.moveTo(44, y);
    ctx.lineTo(1756, y);
    ctx.stroke();
  }

  // Big stencil.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255,214,228,0.07)';
  ctx.font = '800 100px "Barlow Condensed", sans-serif';
  ctx.fillText('CONTAINMENT 06', 900, 138);
  ctx.fillStyle = 'rgba(255,196,214,0.28)';
  ctx.font = '600 13px "Inter Variable", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('BREACH WARD · HOLD THE DOOR', 900, 206);
  ctx.letterSpacing = '0px';
  ctx.restore();

  // Overhead pipe run.
  ctx.fillStyle = '#1e0c16';
  ctx.fillRect(0, 28, WORLD_W, 16);
  ctx.fillStyle = '#6b2b46';
  ctx.fillRect(0, 28, WORLD_W, 3);
  for (const x of [180, 520, 860, 1200, 1540]) {
    ctx.fillStyle = '#3a1728';
    rr(ctx, x, 22, 18, 28, 4);
    ctx.fill();
  }

  // Cell block on the left wall: three barred cells with status lights.
  for (let i = 0; i < 3; i++) {
    const cx = 96 + i * 112;
    ctx.fillStyle = '#1b0b14';
    rr(ctx, cx, 300, 100, 250, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,2,6,0.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    const glow = ctx.createLinearGradient(0, 318, 0, 532);
    const tint = i === 1 ? 'rgba(143,240,200,' : 'rgba(255,120,150,';
    glow.addColorStop(0, `${tint}0.05)`);
    glow.addColorStop(1, `${tint}0.2)`);
    ctx.fillStyle = glow;
    rr(ctx, cx + 8, 318, 84, 216, 4);
    ctx.fill();
    // Barred gate.
    ctx.strokeStyle = '#2c1522';
    ctx.lineWidth = 4;
    for (let b = 0; b < 5; b++) {
      const bx = cx + 16 + b * 17;
      ctx.beginPath();
      ctx.moveTo(bx, 320);
      ctx.lineTo(bx, 532);
      ctx.stroke();
    }
    // A standing silhouette in the middle cell.
    if (i === 1) {
      ctx.fillStyle = 'rgba(12,26,24,0.8)';
      ctx.beginPath();
      ctx.arc(cx + 50, 392, 13, 0, Math.PI * 2);
      ctx.fill();
      rr(ctx, cx + 36, 408, 28, 62, 8);
      ctx.fill();
      rr(ctx, cx + 37, 468, 11, 46, 4);
      ctx.fill();
      rr(ctx, cx + 53, 468, 11, 46, 4);
      ctx.fill();
      ctx.fillStyle = '#8ff0c8';
      ctx.beginPath();
      ctx.arc(cx + 45.5, 390, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + 55, 390, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    // Status lamp above each cell.
    ctx.fillStyle = i === 1 ? '#8ff0c8' : '#ff6d8c';
    ctx.beginPath();
    ctx.arc(cx + 50, 284, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Blast door in the middle of the back wall.
  const dx = 790;
  const dy = 456;
  const dw = 220;
  const dh = 444;
  ctx.fillStyle = '#160912';
  rr(ctx, dx - 18, dy - 22, dw + 36, dh + 22, 12);
  ctx.fill();
  ctx.strokeStyle = '#531f36';
  ctx.lineWidth = 4;
  ctx.stroke();
  const doorG = ctx.createLinearGradient(0, dy, 0, dy + dh);
  doorG.addColorStop(0, '#3a1e2d');
  doorG.addColorStop(0.5, '#26121f');
  doorG.addColorStop(1, '#160a13');
  ctx.fillStyle = doorG;
  rr(ctx, dx, dy, dw, dh, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,1,4,0.9)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Two heavy door leaves with a hot red seam between them.
  ctx.fillStyle = '#2b1522';
  rr(ctx, dx + 12, dy + 14, dw / 2 - 18, dh - 28, 6);
  ctx.fill();
  rr(ctx, dx + dw / 2 + 6, dy + 14, dw / 2 - 18, dh - 28, 6);
  ctx.fill();
  ctx.save();
  ctx.shadowColor = '#ff3d66';
  ctx.shadowBlur = 16;
  ctx.fillStyle = 'rgba(255,80,120,0.75)';
  ctx.fillRect(dx + dw / 2 - 2.5, dy + 20, 5, dh - 40);
  ctx.restore();
  // Cross bolts on each leaf.
  ctx.fillStyle = '#0f050b';
  for (const by of [dy + 70, dy + 200, dy + 330]) {
    for (const bx of [dx + 42, dx + dw - 42]) {
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  hazardBand(ctx, dx + 14, dy + dh - 46, dw - 28, 14, 18, 0.55);
  // Warning sign over the door.
  ctx.fillStyle = '#190a12';
  rr(ctx, dx + 44, dy - 66, dw - 88, 34, 6);
  ctx.fill();
  ctx.strokeStyle = '#ff5f8a';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#ff8fab';
  ctx.font = '700 13px "Inter Variable", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('BLAST DOOR · KEEP SEALED', dx + dw / 2, dy - 48);

  // Specimen tanks on the right wall.
  for (const [tx, top, bot] of [
    [1470, 330, 640],
    [1600, 300, 640],
  ] as Array<[number, number, number]>) {
    const h = bot - top;
    ctx.fillStyle = '#1d0c16';
    rr(ctx, tx - 52, top - 16, 104, h + 32, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(8,2,6,0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
    const lg = ctx.createLinearGradient(0, top, 0, bot);
    lg.addColorStop(0, 'rgba(143,240,200,0.22)');
    lg.addColorStop(1, 'rgba(40,140,130,0.35)');
    ctx.fillStyle = lg;
    rr(ctx, tx - 42, top, 84, h, 16);
    ctx.fill();
    // Floating frame silhouette.
    ctx.fillStyle = 'rgba(8,24,22,0.62)';
    ctx.beginPath();
    ctx.arc(tx, top + h * 0.42, 14, 0, Math.PI * 2);
    ctx.fill();
    rr(ctx, tx - 16, top + h * 0.42 + 16, 32, 72, 9);
    ctx.fill();
    rr(ctx, tx - 15, top + h * 0.42 + 82, 12, 56, 4);
    ctx.fill();
    rr(ctx, tx + 3, top + h * 0.42 + 82, 12, 56, 4);
    ctx.fill();
    // Bubbles.
    ctx.fillStyle = 'rgba(200,255,235,0.4)';
    for (let b = 0; b < 7; b++) {
      const bx = tx - 28 + ((b * 53) % 56);
      const by = top + 26 + ((b * 97) % (h - 52));
      ctx.beginPath();
      ctx.arc(bx, by, 1.6 + (b % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#59304a';
    rr(ctx, tx - 38, top - 26, 76, 16, 5);
    ctx.fill();
    ctx.fillStyle = '#8ff0c8';
    ctx.beginPath();
    ctx.arc(tx + 24, top - 18, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Hazard tape strips on the wall foot.
  hazardBand(ctx, 80, 846, 330, 16, 22, 0.42);
  hazardBand(ctx, 1390, 846, 330, 16, 22, 0.42);

  // Side pillars.
  for (const side of [0, 1]) {
    const px = side === 0 ? 0 : 1756;
    const g = ctx.createLinearGradient(px, 0, px + 44, 0);
    if (side === 0) {
      g.addColorStop(0, '#0a0307');
      g.addColorStop(0.65, '#2a1020');
      g.addColorStop(1, '#5b233c');
    } else {
      g.addColorStop(0, '#5b233c');
      g.addColorStop(0.35, '#2a1020');
      g.addColorStop(1, '#0a0307');
    }
    ctx.fillStyle = g;
    ctx.fillRect(px, 0, 44, FLOOR_Y);
    ctx.fillStyle = 'rgba(255,170,200,0.2)';
    ctx.fillRect(side === 0 ? 43 : 1756, 0, 1.5, FLOOR_Y);
    for (let by = 30; by < FLOOR_Y - 50; by += 86) bolt(ctx, px + 22, by, 3.2);
  }

  drawLamp(ctx, 300, 48, true);
  drawLamp(ctx, 900, 44, true);
  drawLamp(ctx, 1500, 48, true);
  // Red warning beacons.
  for (const bx of [640, 1160]) {
    ctx.save();
    ctx.shadowColor = '#ff3d66';
    ctx.shadowBlur = 16;
    ctx.fillStyle = '#ff5f7a';
    ctx.beginPath();
    ctx.arc(bx, 74, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  for (const p of MAPS.containment.platforms) drawPlatform(ctx, p, DECK_CONTAINMENT);
  drawFloor(ctx);

  // Pink ward sheen.
  ctx.save();
  const sheen = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y + 100);
  sheen.addColorStop(0, 'rgba(255,120,160,0.16)');
  sheen.addColorStop(1, 'rgba(220,90,140,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(44, FLOOR_Y, 1712, 100);
  ctx.restore();

  // Furniture for the hazards: shock grates and freezing vent grates.
  for (const s of MAPS.containment.hazards?.shock ?? []) {
    drawGrate(ctx, (s.left + s.right) / 2, FLOOR_Y - 2, s.right - s.left, 'rgba(255,150,190,0.55)');
  }
  for (const vx of MAPS.containment.hazards?.cryoVents ?? []) drawCryoVentGrate(ctx, vx, 893);
  drawVignette(ctx);
}

export function buildBackdrop(mapId: MapId = 'bay07', RES = 2): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W * RES;
  canvas.height = WORLD_H * RES;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(RES, RES);
  if (mapId === 'reactor') drawReactorScene(ctx);
  else if (mapId === 'foundry') drawFoundryScene(ctx);
  else if (mapId === 'cryo') drawCryoScene(ctx);
  else if (mapId === 'assembly') drawAssemblyScene(ctx);
  else if (mapId === 'sump') drawSumpScene(ctx);
  else if (mapId === 'morgue') drawMorgueScene(ctx);
  else if (mapId === 'orbit') drawOrbitScene(ctx);
  else if (mapId === 'containment') drawContainmentScene(ctx);
  else drawBay07Scene(ctx);
  return canvas;
}
