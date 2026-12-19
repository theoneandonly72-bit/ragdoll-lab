/**
 * Ragdoll Lab v6.000 CONTAINMENT BREAK — LIVE EVENT.
 * A self-contained, deterministic canvas-2D cinematic (~58 s), in the style of a
 * Fortnite Chapter 2 "The End" live event: a quiet containment ward, an anomaly,
 * a colossal rift that eats the room, an implosion, and a title reveal.
 *
 * No imports, no DOM access beyond offscreen canvases created here.
 */

export type LiveEventCue =
  | 'tick'
  | 'alarm'
  | 'rift'
  | 'suction'
  | 'lightning'
  | 'implode'
  | 'boom'
  | 'title'
  | 'end';

export interface LiveEventOptions {
  onCue?: (cue: LiveEventCue) => void;
  onFinish?: () => void;
}

/* ------------------------------------------------------------------ */
/* Math and colour helpers                                             */
/* ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const W = 1600;
const H = 900;
const FLOOR_Y = 760;
const CEIL_Y = 120;
const RCX = 800;
const RCY = 330;
const FONT_COND = '"Barlow Condensed", "Arial Narrow", "Roboto Condensed", Impact, sans-serif';
const FONT_UI = '"Inter", "Segoe UI", Arial, sans-serif';

type Fill = string | CanvasGradient | CanvasPattern;

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function smooth(a: number, b: number, t: number): number {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
}
function easeOutCubic(x: number): number {
  const u = 1 - clamp(x, 0, 1);
  return 1 - u * u * u;
}
function easeInCubic(x: number): number {
  const u = clamp(x, 0, 1);
  return u * u * u;
}
function easeInOut(x: number): number {
  const u = clamp(x, 0, 1);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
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

/** Draws text with manual letter spacing. Returns the total width. */
function drawTracked(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  tracking: number,
  fill: Fill,
  align: 'left' | 'center' | 'right' = 'center',
  weight = 700,
  family: string = FONT_COND,
  alpha = 1,
): number {
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const chars = Array.from(text);
  const widths = chars.map((c) => ctx.measureText(c).width);
  let total = 0;
  for (const w of widths) total += w;
  total += tracking * Math.max(0, chars.length - 1);
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = fill;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }
  ctx.restore();
  return total;
}

/* ------------------------------------------------------------------ */
/* Scripted data                                                       */
/* ------------------------------------------------------------------ */

interface DebrisDef {
  kind: 'dummy' | 'crate' | 'barrel' | 'chunk' | 'pipe';
  /** Start position of the body centre. */
  x: number;
  y: number;
  size: number;
  spawn: number;
  flight: number;
  turns: number;
  dir: number;
  rot0: number;
  seed: number;
  color: string;
  rim: string;
  label: string;
  mark: string;
}

interface StreakDef {
  r01: number;
  a: number;
  speed: number;
  len: number;
  width: number;
  color: string;
}

interface BoltDef {
  start: number;
  dur: number;
  a: number;
  end: [number, number];
  shape: Array<[number, number]>;
  branch: Array<[number, number]> | null;
}

interface EmberDef {
  r01: number;
  a: number;
  speed: number;
  size: number;
  color: string;
  phase: number;
}

interface SpeedLineDef {
  a: number;
  r0: number;
  len: number;
  speed: number;
  width: number;
  seed: number;
}

interface CollapseDef {
  a: number;
  rStart: number;
  rEnd: number;
  delay: number;
  width: number;
  color: string;
}

interface RayDef {
  a: number;
  len: number;
  width: number;
  delay: number;
}

interface CueItem {
  t: number;
  cue: LiveEventCue;
}

const BOLT_TIMES = [17.2, 18.5, 19.9, 21.3, 22.6, 24.0, 25.3, 26.7, 28.1, 29.5, 30.9, 32.1, 33.1];

export class LiveEvent {
  private opts: LiveEventOptions;
  private _active = false;
  private _elapsed = 0;
  readonly duration = 58;

  private cueList: CueItem[] = [];
  private cueIdx = 0;

  private debris: DebrisDef[] = [];
  private streaks: StreakDef[] = [];
  private bolts: BoltDef[] = [];
  private embers: EmberDef[] = [];
  private speedLines: SpeedLineDef[] = [];
  private collapse: CollapseDef[] = [];
  private rays: RayDef[] = [];
  private motes: EmberDef[] = [];
  private crackPts: Array<[number, number]> = [];
  private crackBranches: Array<Array<[number, number]>> = [];
  private rimSpikes: number[] = [];

  private space: HTMLCanvasElement | null = null;
  private grain: HTMLCanvasElement | null = null;

  constructor(options: LiveEventOptions = {}) {
    this.opts = options;
    this.buildData();
    this.buildCueList();
    this.buildTextures();
  }

  get active(): boolean {
    return this._active;
  }

  get elapsed(): number {
    return this._elapsed;
  }

  start(): void {
    this._elapsed = 0;
    this.cueIdx = 0;
    this._active = true;
  }

  skip(): void {
    this.finish();
  }

  dispose(): void {
    this._active = false;
    this.space = null;
    this.grain = null;
  }

  update(dt: number): void {
    if (!this._active) return;
    this._elapsed += clamp(dt, 0, 0.25);
    while (this.cueIdx < this.cueList.length && this._elapsed >= this.cueList[this.cueIdx].t) {
      this.opts.onCue?.(this.cueList[this.cueIdx].cue);
      this.cueIdx++;
    }
    if (this._elapsed >= this.duration) this.finish();
  }

  private finish(): void {
    if (!this._active) return;
    this._active = false;
    this.opts.onFinish?.();
  }

  private buildCueList(): void {
    const list: CueItem[] = [];
    for (let i = 0; i < 10; i++) list.push({ t: i, cue: 'tick' });
    list.push({ t: 8, cue: 'alarm' });
    list.push({ t: 16, cue: 'rift' });
    list.push({ t: 20, cue: 'suction' });
    for (const b of this.bolts) list.push({ t: b.start, cue: 'lightning' });
    list.push({ t: 34, cue: 'implode' });
    list.push({ t: 36, cue: 'boom' });
    list.push({ t: 42, cue: 'title' });
    list.push({ t: 57.2, cue: 'end' });
    list.sort((a, b) => a.t - b.t);
    this.cueList = list;
  }

  private buildData(): void {
    const rnd = mulberry32(0x0c0ffee);

    /* --- Things that stand in the chamber and then get taken by the rift. --- */
    const debris: DebrisDef[] = [];
    const dummyXs = [272, 418, 1112, 1272, 1418];
    const dummySpawn = [22.6, 25.0, 21.4, 23.4, 26.4];
    const dummyLabels = ['NOOO!', 'HELP!', 'AAAAH!', 'NOT AGAIN!', 'WHYYY?'];
    const dummyMarks = ['', '?', '!', '?', '!'];
    for (let i = 0; i < dummyXs.length; i++) {
      debris.push({
        kind: 'dummy',
        x: dummyXs[i],
        y: FLOOR_Y - 86,
        size: 1,
        spawn: dummySpawn[i],
        flight: 4.1 + rnd() * 0.9,
        turns: 2.1 + rnd() * 1.3,
        dir: 1,
        rot0: (rnd() - 0.5) * 0.1,
        seed: 17 + rnd() * 80,
        color: '#070a12',
        rim: i % 2 === 0 ? '#e0c2ff' : '#ffcf9a',
        label: dummyLabels[i],
        mark: dummyMarks[i],
      });
    }
    const crates: Array<[number, number, number, number]> = [
      [188, 731, 58, 18.6],
      [248, 673, 56, 19.3],
      [608, 731, 58, 20.4],
      [668, 731, 58, 21.2],
      [638, 673, 56, 22.0],
      [726, 731, 50, 23.1],
      [1012, 731, 58, 19.0],
      [1072, 731, 58, 20.0],
      [1042, 673, 56, 21.6],
      [1498, 731, 58, 18.2],
      [1552, 673, 54, 22.8],
      [180, 567, 46, 22.2],
      [228, 567, 46, 24.0],
      [1340, 567, 46, 23.2],
    ];
    for (const [x, y, size, spawn] of crates) {
      debris.push({
        kind: 'crate',
        x,
        y,
        size,
        spawn,
        flight: 3.1 + rnd() * 1.1,
        turns: 1.8 + rnd() * 1.4,
        dir: 1,
        rot0: (rnd() - 0.5) * 0.12,
        seed: rnd() * 100,
        color: '#6a4324',
        rim: '#ffc27a',
        label: '',
        mark: '',
      });
    }
    const barrels: Array<[number, number, number, number]> = [
      [126, 728, 66, 19.6],
      [560, 728, 66, 21.0],
      [760, 728, 66, 20.2],
      [952, 728, 66, 22.4],
      [1158, 728, 66, 18.9],
      [1564, 728, 66, 20.8],
      [392, 567, 46, 23.6],
    ];
    for (const [x, y, size, spawn] of barrels) {
      debris.push({
        kind: 'barrel',
        x,
        y,
        size,
        spawn,
        flight: 2.9 + rnd() * 1.2,
        turns: 2.0 + rnd() * 1.6,
        dir: 1,
        rot0: (rnd() - 0.5) * 0.15,
        seed: rnd() * 100,
        color: '#9c3527',
        rim: '#ff9d6e',
        label: '',
        mark: '',
      });
    }
    const chunks: Array<[number, number, number, number]> = [
      [716, 288, 28, 16.15],
      [886, 284, 32, 16.3],
      [800, 150, 36, 16.05],
      [636, 128, 28, 16.5],
      [966, 136, 30, 16.6],
      [236, 122, 24, 16.8],
      [1364, 124, 26, 17.0],
      [540, 190, 22, 16.4],
      [1080, 186, 22, 16.7],
    ];
    for (const [x, y, size, spawn] of chunks) {
      debris.push({
        kind: 'chunk',
        x,
        y,
        size,
        spawn,
        flight: 2.3 + rnd() * 0.9,
        turns: 2.4 + rnd() * 1.8,
        dir: 1,
        rot0: rnd() * TAU,
        seed: rnd() * 100,
        color: '#0e1422',
        rim: '#c7a6ff',
        label: '',
        mark: '',
      });
    }
    debris.push({
      kind: 'pipe',
      x: 400,
      y: 108,
      size: 130,
      spawn: 16.25,
      flight: 3.0,
      turns: 1.7,
      dir: 1,
      rot0: 0.06,
      seed: 31,
      color: '#2a3446',
      rim: '#9fb6d8',
      label: '',
      mark: '',
    });
    debris.push({
      kind: 'pipe',
      x: 1210,
      y: 110,
      size: 150,
      spawn: 16.45,
      flight: 2.8,
      turns: 2.0,
      dir: 1,
      rot0: -0.05,
      seed: 57,
      color: '#2a3446',
      rim: '#9fb6d8',
      label: '',
      mark: '',
    });
    this.debris = debris;

    /* --- Accretion disc streaks. --- */
    const streakColors = ['#fff1c9', '#ffd27a', '#ffb04a', '#ff8a4a', '#ff5f8a', '#c79bff', '#8fd8ff'];
    const streaks: StreakDef[] = [];
    for (let i = 0; i < 130; i++) {
      const r01 = 0.63 + rnd() * 0.37;
      const cRoll = rnd();
      let color: string;
      if (r01 < 0.71) color = streakColors[cRoll < 0.55 ? 0 : 1];
      else if (r01 < 0.84) color = streakColors[2 + Math.floor(cRoll * 3)];
      else color = streakColors[5 + Math.floor(cRoll * 2)];
      streaks.push({
        r01,
        a: rnd() * TAU,
        speed: (0.9 + rnd() * 1.2) * (1.25 - r01 * 0.65),
        len: 0.16 + rnd() * 0.55,
        width: 0.8 + rnd() * 2.4,
        color,
      });
    }
    this.streaks = streaks;

    /* --- Embers orbiting the rift. --- */
    const embers: EmberDef[] = [];
    for (let i = 0; i < 110; i++) {
      const r01 = 0.9 + rnd() * 1.1;
      embers.push({
        r01,
        a: rnd() * TAU,
        speed: (0.25 + rnd() * 0.9) * (1.2 - r01 * 0.45),
        size: 1.1 + rnd() * 2.8,
        color: streakColors[Math.floor(rnd() * streakColors.length)],
        phase: rnd() * TAU,
      });
    }
    this.embers = embers;

    /* --- Lightning bolts around the rift. --- */
    const bolts: BoltDef[] = [];
    for (const start of BOLT_TIMES) {
      const a = rnd() * TAU;
      const far = 520 + rnd() * 240;
      const end: [number, number] = [
        clamp(RCX + Math.cos(a) * far * 1.15, 34, W - 34),
        clamp(RCY + Math.sin(a) * far * 0.82, 28, H - 30),
      ];
      const shape: Array<[number, number]> = [];
      const steps = 9;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const amp = 90 * Math.sin(s * Math.PI);
        shape.push([s, i === 0 || i === steps ? 0 : (rnd() * 2 - 1) * amp]);
      }
      let branch: Array<[number, number]> | null = null;
      if (rnd() < 0.75) {
        branch = [];
        const s0 = 0.35 + rnd() * 0.3;
        const dir = rnd() < 0.5 ? -1 : 1;
        for (let i = 0; i <= 4; i++) {
          const s = s0 + i * 0.11;
          branch.push([s, dir * i * 34 + (rnd() * 2 - 1) * 18]);
        }
      }
      bolts.push({ start, dur: 0.2, a, end, shape, branch });
    }
    this.bolts = bolts;

    /* --- Inward speed lines during the suction. --- */
    const speedLines: SpeedLineDef[] = [];
    for (let i = 0; i < 74; i++) {
      speedLines.push({
        a: rnd() * TAU,
        r0: 620 + rnd() * 520,
        len: 90 + rnd() * 230,
        speed: 0.55 + rnd() * 0.9,
        width: 0.8 + rnd() * 2.2,
        seed: rnd(),
      });
    }
    this.speedLines = speedLines;

    /* --- Implosion streaks and boom rays. --- */
    const collapse: CollapseDef[] = [];
    for (let i = 0; i < 90; i++) {
      collapse.push({
        a: rnd() * TAU,
        rStart: 520 + rnd() * 620,
        rEnd: 6,
        delay: rnd() * 0.45,
        width: 1 + rnd() * 2.6,
        color: rnd() < 0.5 ? '#ffe0a8' : '#d9b8ff',
      });
    }
    this.collapse = collapse;
    const rays: RayDef[] = [];
    for (let i = 0; i < 64; i++) {
      rays.push({ a: (i / 64) * TAU + (rnd() - 0.5) * 0.09, len: 0.45 + rnd() * 0.9, width: 2 + rnd() * 8, delay: rnd() * 0.12 });
    }
    this.rays = rays;

    /* --- Small sparks that orbit the lingering singularity. --- */
    const motes: EmberDef[] = [];
    for (let i = 0; i < 30; i++) {
      motes.push({
        r01: 0,
        a: rnd() * TAU,
        speed: 0.25 + rnd() * 0.5,
        size: 1 + rnd() * 2,
        color: rnd() < 0.5 ? '#ffe6b8' : '#cdb2ff',
        phase: rnd() * TAU,
      });
      motes[motes.length - 1].r01 = 60 + rnd() * 170;
    }
    this.motes = motes;

    /* --- The crack that splits the chamber in two. --- */
    const crack: Array<[number, number]> = [];
    const cSteps = 15;
    for (let i = 0; i <= cSteps; i++) {
      const s = i / cSteps;
      const y = lerp(FLOOR_Y + 4, 44, s);
      const jitter = i === 0 || i === cSteps ? 0 : (rnd() * 2 - 1) * (10 + 12 * Math.sin(s * Math.PI));
      crack.push([RCX + jitter + Math.sin(s * 6.3) * 16, y]);
    }
    this.crackPts = crack;
    const branches: Array<Array<[number, number]>> = [];
    for (let b = 0; b < 4; b++) {
      const sy = 620 - b * 120;
      const dir = b % 2 === 0 ? -1 : 1;
      const pts: Array<[number, number]> = [];
      let px = RCX + dir * 8;
      let py = sy;
      for (let i = 0; i < 5; i++) {
        px += dir * (16 + rnd() * 22);
        py += (rnd() * 2 - 1) * 22 - 8;
        pts.push([px, py]);
      }
      branches.push(pts);
    }
    this.crackBranches = branches;

    /* --- Jagged torn-metal rim around the rift. --- */
    const spikes: number[] = [];
    for (let i = 0; i < 34; i++) spikes.push(i % 2 === 0 ? 0.985 : 1.03 + rnd() * 0.13);
    this.rimSpikes = spikes;
  }

  private buildTextures(): void {
    if (typeof document === 'undefined') return;

    /* Deep space backdrop. */
    const space = document.createElement('canvas');
    space.width = W;
    space.height = H;
    const sc = space.getContext('2d');
    if (sc) {
      sc.fillStyle = '#04050c';
      sc.fillRect(0, 0, W, H);
      const neb = (x: number, y: number, r: number, rgb: string, a: number) => {
        const g = sc.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${rgb},${a})`);
        g.addColorStop(1, `rgba(${rgb},0)`);
        sc.fillStyle = g;
        sc.fillRect(x - r, y - r, r * 2, r * 2);
      };
      neb(260, 190, 560, '92,62,190', 0.34);
      neb(1290, 640, 640, '255,86,140', 0.16);
      neb(820, 430, 620, '56,104,210', 0.2);
      neb(1080, 150, 420, '255,150,70', 0.12);
      neb(150, 760, 480, '40,140,170', 0.14);
      const rnd = mulberry32(0x51a25);
      for (let i = 0; i < 760; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const sz = 0.5 + Math.pow(rnd(), 3) * 2.4;
        const a = 0.25 + rnd() * 0.75;
        const tint = rnd();
        sc.fillStyle = tint < 0.14 ? `rgba(255,214,170,${a})` : tint < 0.28 ? `rgba(170,205,255,${a})` : `rgba(255,255,255,${a})`;
        sc.beginPath();
        sc.arc(x, y, sz, 0, TAU);
        sc.fill();
      }
      for (let i = 0; i < 16; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const g = sc.createRadialGradient(x, y, 0, x, y, 9);
        g.addColorStop(0, 'rgba(255,255,255,0.95)');
        g.addColorStop(0.25, 'rgba(210,225,255,0.4)');
        g.addColorStop(1, 'rgba(210,225,255,0)');
        sc.fillStyle = g;
        sc.fillRect(x - 9, y - 9, 18, 18);
        sc.fillStyle = 'rgba(255,255,255,0.35)';
        sc.fillRect(x - 15, y - 0.6, 30, 1.2);
        sc.fillRect(x - 0.6, y - 15, 1.2, 30);
      }
    }
    this.space = space;

    /* Film grain tile. */
    const grain = document.createElement('canvas');
    grain.width = 128;
    grain.height = 128;
    const gc = grain.getContext('2d');
    if (gc) {
      const img = gc.createImageData(128, 128);
      const rnd = mulberry32(0x6a41);
      for (let i = 0; i < img.data.length; i += 4) {
        const v = rnd() < 0.5 ? 0 : 255;
        img.data[i] = v;
        img.data[i + 1] = v;
        img.data[i + 2] = v;
        img.data[i + 3] = Math.floor(rnd() * 46);
      }
      gc.putImageData(img, 0, 0);
    }
    this.grain = grain;
  }

  /** Spiral path of a lifted object toward the rift. */
  private spiral(d: DebrisDef, t: number): { p: number; x: number; y: number } {
    const p = clamp((t - d.spawn) / d.flight, 0, 1);
    const r0 = Math.hypot(d.x - RCX, d.y - RCY);
    const a0 = Math.atan2(d.y - RCY, d.x - RCX);
    const r = r0 * Math.pow(1 - p, 1.42);
    const a = a0 + d.dir * (0.35 + p * p * d.turns);
    return { p, x: RCX + Math.cos(a) * r, y: RCY + Math.sin(a) * r * 0.97 };
  }

  /* ------------------------------------------------------------------ */
  /* Chamber and rift                                                    */
  /* ------------------------------------------------------------------ */

  private cameraAt(t: number): { zoom: number; fx: number; fy: number; rot: number } {
    if (t < 8) {
      const u = easeInOut(clamp(t / 8, 0, 1));
      return { zoom: 1.05 + 0.09 * u, fx: 800, fy: 466 - 26 * u, rot: 0 };
    }
    if (t < 16) {
      const u = smooth(8, 16, t);
      return { zoom: 1.14 + 0.05 * u, fx: 800, fy: 440 + 34 * u, rot: 0 };
    }
    const u = clamp((t - 16) / 18, 0, 1);
    return {
      zoom: 1.19 - 0.22 * smooth(16, 21, t) - 0.06 * smooth(24, 34, t) + 0.032 * Math.sin(u * Math.PI * 5) * (1 - u * 0.65),
      fx: 800,
      fy: 440 - 66 * smooth(16, 22, t) + 66 * smooth(24, 34, t),
      rot: 0.007 * Math.sin(t * 0.9) * smooth(17, 20, t),
    };
  }

  private shakeAt(t: number): { x: number; y: number; rot: number } {
    let amp = 0;
    if (t >= 8 && t < 10) amp = 5 * (1 - (t - 8) / 2);
    if (t >= 10 && t < 16) amp = Math.max(amp, 0.9 + 0.7 * Math.sin((t - 10) * 2.2));
    if (t >= 16) {
      const dec = 1 - smooth(32.2, 34, t);
      amp = Math.max(amp, (2.2 + 7 * smooth(16, 20, t) + 2.6 * smooth(22, 31, t)) * dec);
    }
    if (t < 8) amp = 0;
    const x = (Math.sin(t * 53.1) + Math.sin(t * 37.7 + 1.3) * 0.6) * 0.5 * amp;
    const y = (Math.sin(t * 46.3 + 0.7) + Math.sin(t * 29.9) * 0.6) * 0.5 * amp;
    return { x, y, rot: Math.sin(t * 33.3) * 0.0016 * amp };
  }

  private applyCamera(ctx: CanvasRenderingContext2D, t: number): void {
    const cam = this.cameraAt(t);
    const sh = this.shakeAt(t);
    ctx.translate(W / 2 + sh.x, H / 2 + sh.y);
    ctx.rotate(cam.rot + sh.rot);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.fx, -cam.fy);
  }

  private lampLevel(i: number, t: number): number {
    const die = 8.15 + i * 0.88;
    if (t < die - 0.6) return 1;
    if (t < die) {
      const f = Math.sin(t * 71 + i * 3.1) * Math.sin(t * 37 + i * 1.7);
      return f > 0.05 ? 1 : 0.18;
    }
    return 0;
  }

  private drawChamber(ctx: CanvasRenderingContext2D, t: number): void {
    /* Deep background. */
    ctx.fillStyle = '#03040a';
    ctx.fillRect(-500, -500, W + 1000, H + 1000);

    /* Back wall. */
    const wall = ctx.createLinearGradient(0, CEIL_Y, 0, FLOOR_Y);
    wall.addColorStop(0, '#0c111b');
    wall.addColorStop(0.45, '#121a28');
    wall.addColorStop(1, '#0a0e17');
    ctx.fillStyle = wall;
    ctx.fillRect(0, CEIL_Y, W, FLOOR_Y - CEIL_Y);
    ctx.strokeStyle = 'rgba(160,190,230,0.07)';
    ctx.lineWidth = 2;
    for (let x = 160; x < W; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, CEIL_Y);
      ctx.lineTo(x, FLOOR_Y);
      ctx.stroke();
    }
    for (const y of [248, 400, 560, 660]) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    /* Faint wall panels. */
    ctx.fillStyle = 'rgba(255,255,255,0.018)';
    for (const [px, py, pw, ph] of [
      [190, 268, 120, 110],
      [1320, 268, 120, 110],
      [190, 430, 120, 110],
      [1320, 430, 120, 110],
    ] as Array<[number, number, number, number]>) {
      roundRectPath(ctx, px, py, pw, ph, 6);
      ctx.fill();
    }
    /* Wall stencil. */
    drawTracked(ctx, 'SECTOR 06 · BREACH WARD', 250, 300, 22, 5, 'rgba(170,195,230,0.16)', 'center', 600, FONT_COND, 1);
    drawTracked(ctx, 'AUTHORIZED FRAMES ONLY', 1350, 300, 18, 4, 'rgba(255,120,130,0.22)', 'center', 600, FONT_COND, 1);

    /* Pipes. */
    for (const py of [148, 172]) {
      ctx.fillStyle = '#0a0e16';
      ctx.fillRect(0, py, W, 12);
      ctx.fillStyle = 'rgba(160,190,230,0.12)';
      ctx.fillRect(0, py + 1, W, 2);
    }
    ctx.fillStyle = '#0a0e16';
    for (const px of [96, 1504]) ctx.fillRect(px, CEIL_Y, 16, FLOOR_Y - CEIL_Y);

    /* Ceiling slab and trusses. */
    ctx.fillStyle = '#05070c';
    ctx.fillRect(-500, -500, W + 1000, CEIL_Y + 500);
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 98, W, 22);
    ctx.strokeStyle = 'rgba(150,180,220,0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 99);
    ctx.lineTo(W, 99);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(140,170,210,0.12)';
    ctx.lineWidth = 5;
    for (let x = 40; x < W; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, 60);
      ctx.lineTo(x + 75, 98);
      ctx.moveTo(x + 75, 60);
      ctx.lineTo(x, 98);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 34, 60);
      ctx.lineTo(x - 34, 98);
      ctx.stroke();
    }
    ctx.fillStyle = '#0e1420';
    ctx.fillRect(0, 58, W, 6);

    /* Side pillars. */
    for (const side of [0, 1]) {
      const px = side === 0 ? 0 : W - 84;
      const g = ctx.createLinearGradient(px, 0, px + 84, 0);
      g.addColorStop(0, '#04060b');
      g.addColorStop(0.5, '#0e1420');
      g.addColorStop(1, '#070a11');
      ctx.fillStyle = g;
      ctx.fillRect(px, CEIL_Y, 84, FLOOR_Y - CEIL_Y);
      ctx.fillStyle = 'rgba(150,180,220,0.1)';
      ctx.fillRect(side === 0 ? 82 : W - 84, CEIL_Y, 2, FLOOR_Y - CEIL_Y);
      /* Hazard strip at the base. */
      ctx.save();
      ctx.beginPath();
      ctx.rect(side === 0 ? 20 : W - 70, FLOOR_Y - 96, 50, 96);
      ctx.clip();
      ctx.fillStyle = 'rgba(245,169,59,0.5)';
      ctx.fillRect(side === 0 ? 20 : W - 70, FLOOR_Y - 96, 50, 96);
      ctx.fillStyle = '#0a0d14';
      for (let i = -3; i < 9; i++) {
        ctx.beginPath();
        const bx = (side === 0 ? 20 : W - 70) + i * 26;
        ctx.moveTo(bx, FLOOR_Y);
        ctx.lineTo(bx + 12, FLOOR_Y);
        ctx.lineTo(bx + 56, FLOOR_Y - 96);
        ctx.lineTo(bx + 44, FLOOR_Y - 96);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    /* Lamps and their light cones. */
    const lampXs = [270, 560, 1040, 1330];
    for (let i = 0; i < lampXs.length; i++) {
      const lx = lampXs[i];
      const lvl = this.lampLevel(i, t);
      ctx.strokeStyle = '#1b2333';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(lx, CEIL_Y);
      ctx.lineTo(lx, 150);
      ctx.stroke();
      if (lvl > 0.02) {
        const cone = ctx.createLinearGradient(0, 158, 0, FLOOR_Y);
        cone.addColorStop(0, `rgba(255,204,130,${0.2 * lvl})`);
        cone.addColorStop(0.6, `rgba(255,190,110,${0.06 * lvl})`);
        cone.addColorStop(1, 'rgba(255,190,110,0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx - 22, 158);
        ctx.lineTo(lx - 120, FLOOR_Y);
        ctx.lineTo(lx + 120, FLOOR_Y);
        ctx.lineTo(lx + 22, 158);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = `rgba(255,220,150,${0.13 * lvl})`;
        ctx.beginPath();
        ctx.ellipse(lx, FLOOR_Y + 4, 130, 16, 0, 0, TAU);
        ctx.fill();
      }
      roundRectPath(ctx, lx - 30, 146, 60, 12, 4);
      ctx.fillStyle = lvl > 0.02 ? '#ffd89a' : '#232b3a';
      ctx.fill();
      ctx.strokeStyle = '#0a0d14';
      ctx.lineWidth = 2;
      roundRectPath(ctx, lx - 30, 146, 60, 12, 4);
      ctx.stroke();
    }

    /* Blast door frame. */
    const doorOpen = smooth(16, 19.4, t);
    ctx.fillStyle = '#070a11';
    ctx.fillRect(800 - 218, 282, 436, FLOOR_Y - 282);
    ctx.strokeStyle = 'rgba(160,185,220,0.16)';
    ctx.lineWidth = 2;
    ctx.strokeRect(800 - 218, 282, 436, FLOOR_Y - 282);
    /* Lintel hazard stripes. */
    ctx.save();
    ctx.beginPath();
    ctx.rect(800 - 208, 276, 416, 14);
    ctx.clip();
    ctx.fillStyle = '#b98a2c';
    ctx.fillRect(800 - 208, 276, 416, 14);
    ctx.fillStyle = '#0a0d14';
    for (let i = -2; i < 20; i++) {
      const bx = 800 - 208 + i * 24;
      ctx.beginPath();
      ctx.moveTo(bx, 290);
      ctx.lineTo(bx + 10, 290);
      ctx.lineTo(bx + 24, 276);
      ctx.lineTo(bx + 14, 276);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    /* Light behind the door once it opens. */
    if (doorOpen > 0.01) {
      const glow = ctx.createLinearGradient(0, 300, 0, FLOOR_Y);
      glow.addColorStop(0, `rgba(214,180,255,${0.85 * doorOpen})`);
      glow.addColorStop(0.5, `rgba(255,235,210,${0.9 * doorOpen})`);
      glow.addColorStop(1, `rgba(160,110,255,${0.55 * doorOpen})`);
      ctx.fillStyle = '#000';
      ctx.fillRect(800 - 200, 300, 400, FLOOR_Y - 300);
      ctx.fillStyle = glow;
      ctx.fillRect(800 - 200, 300, 400, FLOOR_Y - 300);
    }

    /* Door leaves. */
    const slide = doorOpen * 186;
    for (const side of [-1, 1] as Array<-1 | 1>) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(side < 0 ? 800 - 200 : 800, 300, 200, FLOOR_Y - 300);
      ctx.clip();
      ctx.translate(side * slide, 0);
      const leaf = ctx.createLinearGradient(0, 300, 0, FLOOR_Y);
      leaf.addColorStop(0, '#232c3d');
      leaf.addColorStop(0.5, '#2d3950');
      leaf.addColorStop(1, '#1a2232');
      ctx.fillStyle = leaf;
      ctx.fillRect(800 - 200, 300, 400, FLOOR_Y - 300);
      /* Inset panels. */
      ctx.fillStyle = 'rgba(5,8,14,0.42)';
      for (let col = 0; col < 2; col++) {
        for (let row = 0; row < 3; row++) {
          const px = 800 + side * (14 + col * 92);
          roundRectPath(ctx, px, 320 + row * 120, 78, 104, 6);
          ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(170,195,230,0.16)';
      ctx.lineWidth = 2;
      for (let col = 0; col < 2; col++) {
        for (let row = 0; row < 3; row++) {
          const px = 800 + side * (14 + col * 92);
          roundRectPath(ctx, px, 320 + row * 120, 78, 104, 6);
          ctx.stroke();
        }
      }
      /* Hazard band at the bottom. */
      ctx.save();
      ctx.beginPath();
      ctx.rect(800 - 200, 700, 400, 30);
      ctx.clip();
      ctx.fillStyle = 'rgba(185,138,44,0.85)';
      ctx.fillRect(800 - 200, 700, 400, 30);
      ctx.fillStyle = '#0a0d14';
      for (let i = -2; i < 22; i++) {
        const bx = 800 - 200 + i * 26;
        ctx.beginPath();
        ctx.moveTo(bx, 730);
        ctx.lineTo(bx + 12, 730);
        ctx.lineTo(bx + 30, 700);
        ctx.lineTo(bx + 18, 700);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      /* Big stencil digits: 0 on the left leaf, 6 on the right leaf. */
      ctx.fillStyle = 'rgba(215,225,240,0.13)';
      ctx.font = `700 170px ${FONT_COND}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(side < 0 ? '0' : '6', 800 + side * 100, 520);
      /* Inner seam rim. */
      ctx.fillStyle = 'rgba(170,195,230,0.22)';
      ctx.fillRect(side < 0 ? 800 - 4 : 800, 300, 4, FLOOR_Y - 300);
      ctx.restore();
    }
    /* Closed-door seam and handle. */
    if (doorOpen < 0.5) {
      ctx.fillStyle = `rgba(255,190,110,${0.35 * (1 - doorOpen * 2)})`;
      ctx.fillRect(800 - 7, 500, 14, 8);
    }

    /* Door beacons. */
    const beaconStrong = t >= 8 && t < 19 ? 1 : 0.55;
    const beaconRate = t >= 8 ? 5.5 : 1.7;
    for (const bx of [742, 858]) {
      const b = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * beaconRate + (bx - 800) * 0.04));
      const bg = ctx.createRadialGradient(bx, 264, 0, bx, 264, 34);
      bg.addColorStop(0, `rgba(255,70,90,${0.75 * b * beaconStrong})`);
      bg.addColorStop(1, 'rgba(255,70,90,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(bx - 36, 228, 72, 72);
      ctx.fillStyle = `rgba(255,${Math.round(90 + 80 * b)},110,${0.6 + 0.4 * b})`;
      ctx.beginPath();
      ctx.arc(bx, 264, 6, 0, TAU);
      ctx.fill();
    }
    /* Alarm beacon sweeps while the alarm is on. */
    if (t >= 8 && t < 34) {
      const env = smooth(8, 8.6, t) * (1 - smooth(31, 34, t));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const bx of [742, 858]) {
        const ang = t * 2.6 + (bx - 800) * 0.01;
        const len = 330;
        const spread = 0.16;
        const g = ctx.createLinearGradient(bx, 264, bx + Math.cos(ang) * len, 264 + Math.sin(ang) * len);
        g.addColorStop(0, `rgba(255,60,80,${0.3 * env})`);
        g.addColorStop(1, 'rgba(255,60,80,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(bx, 264);
        ctx.lineTo(bx + Math.cos(ang - spread) * len, 264 + Math.sin(ang - spread) * len);
        ctx.lineTo(bx + Math.cos(ang + spread) * len, 264 + Math.sin(ang + spread) * len);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    /* Keypad beside the door. */
    roundRectPath(ctx, 1040, 548, 40, 56, 5);
    ctx.fillStyle = '#0b0f18';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,185,220,0.2)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 1040, 548, 40, 56, 5);
    ctx.stroke();
    const kpBlink = 0.5 + 0.5 * Math.sin(t * (t >= 8 ? 11 : 2));
    ctx.fillStyle = t >= 8 ? `rgba(255,70,90,${0.45 + 0.55 * kpBlink})` : 'rgba(110,230,160,0.75)';
    ctx.beginPath();
    ctx.arc(1060, 562, 4, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,185,220,0.22)';
    for (let i = 0; i < 3; i++) ctx.fillRect(1048, 574 + i * 8, 24, 3);

    /* Catwalks. */
    for (const [cx0, cw] of [
      [100, 320],
      [1180, 320],
    ] as Array<[number, number]>) {
      ctx.fillStyle = '#111826';
      ctx.fillRect(cx0, 590, cw, 14);
      ctx.fillStyle = 'rgba(180,205,235,0.18)';
      ctx.fillRect(cx0, 590, cw, 2);
      ctx.strokeStyle = '#162033';
      ctx.lineWidth = 4;
      for (let x = cx0 + 14; x <= cx0 + cw - 10; x += 74) {
        ctx.beginPath();
        ctx.moveTo(x, 590);
        ctx.lineTo(x, 538);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(cx0 + 6, 540);
      ctx.lineTo(cx0 + cw - 6, 540);
      ctx.stroke();
      /* Support brackets. */
      ctx.strokeStyle = 'rgba(140,170,210,0.2)';
      ctx.lineWidth = 3;
      for (const bx of [cx0 + 30, cx0 + cw - 30]) {
        ctx.beginPath();
        ctx.moveTo(bx, 604);
        ctx.lineTo(bx, 640);
        ctx.lineTo(bx + (bx < 800 ? 26 : -26), 604);
        ctx.stroke();
      }
    }

    /* Floor. */
    const floor = ctx.createLinearGradient(0, FLOOR_Y, 0, H);
    floor.addColorStop(0, '#0e1420');
    floor.addColorStop(0.25, '#0a0e17');
    floor.addColorStop(1, '#05070c');
    ctx.fillStyle = floor;
    ctx.fillRect(-500, FLOOR_Y, W + 1000, H - FLOOR_Y + 500);
    ctx.fillStyle = 'rgba(180,205,235,0.2)';
    ctx.fillRect(-500, FLOOR_Y, W + 1000, 3);
    /* Hazard band along the floor edge. */
    ctx.save();
    ctx.beginPath();
    ctx.rect(90, FLOOR_Y + 3, W - 180, 16);
    ctx.clip();
    ctx.fillStyle = 'rgba(185,138,44,0.55)';
    ctx.fillRect(90, FLOOR_Y + 3, W - 180, 16);
    ctx.fillStyle = '#080b11';
    for (let x = 40; x < W; x += 34) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR_Y + 19);
      ctx.lineTo(x + 14, FLOOR_Y + 19);
      ctx.lineTo(x + 32, FLOOR_Y + 3);
      ctx.lineTo(x + 18, FLOOR_Y + 3);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    /* Floor seams and grate in front of the door. */
    ctx.strokeStyle = 'rgba(150,180,220,0.08)';
    ctx.lineWidth = 2;
    for (let x = 200; x < W; x += 200) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR_Y + 22);
      ctx.lineTo(x - 26, H);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(4,6,10,0.65)';
    roundRectPath(ctx, 800 - 140, 806, 280, 30, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,170,210,0.16)';
    for (let i = 0; i < 12; i++) ctx.fillRect(800 - 124 + i * 22, 812, 10, 18);

    /* Floor glow from the rift. */
    if (t >= 16) {
      const u = smooth(16, 22, t);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const eg = ctx.createRadialGradient(800, FLOOR_Y + 8, 0, 800, FLOOR_Y + 8, 520);
      eg.addColorStop(0, `rgba(190,150,255,${0.32 * u})`);
      eg.addColorStop(0.45, `rgba(255,150,90,${0.12 * u})`);
      eg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(0, FLOOR_Y + 8);
      ctx.scale(1, 0.22);
      ctx.translate(0, -(FLOOR_Y + 8));
      ctx.fillStyle = eg;
      ctx.fillRect(0, FLOOR_Y + 8 - 520, W, 1040);
      ctx.restore();
      ctx.restore();
    }

    /* Ambient darkening while the lamps die. */
    const dark = smooth(8, 13.5, t) * 0.62;
    if (dark > 0.01) {
      ctx.fillStyle = `rgba(2,3,8,${dark})`;
      ctx.fillRect(-500, -500, W + 1000, H + 1000);
    }
  }

  private drawCrack(ctx: CanvasRenderingContext2D, t: number): void {
    const intensity = smooth(8, 9, t) * (1 - smooth(19, 22, t) * 0.9);
    if (intensity <= 0.01) return;
    const flick = 0.7 + 0.3 * Math.sin(t * 23) * Math.sin(t * 9.7 + 1);
    const trace = (pts: Array<[number, number]>) => {
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    trace(this.crackPts);
    ctx.shadowColor = 'rgba(160,110,255,0.9)';
    ctx.shadowBlur = 26;
    ctx.strokeStyle = `rgba(150,95,255,${0.5 * intensity * flick})`;
    ctx.lineWidth = 17;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `rgba(232,215,255,${0.85 * intensity * flick})`;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,255,255,${0.95 * intensity * flick})`;
    ctx.lineWidth = 2;
    ctx.stroke();
    for (const br of this.crackBranches) {
      ctx.beginPath();
      ctx.moveTo(RCX, br[0][1] + 14);
      for (const pt of br) ctx.lineTo(pt[0], pt[1]);
      ctx.strokeStyle = `rgba(205,175,255,${0.7 * intensity * flick})`;
      ctx.lineWidth = 3.4;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.75 * intensity * flick})`;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawRift(ctx: CanvasRenderingContext2D, t: number): void {
    this.drawCrack(ctx, t);
    const grow = easeOutCubic(clamp((t - 16) / 8, 0, 1));
    const R = 390 * grow;
    if (R < 3) return;
    const cx = RCX;
    const cy = RCY;

    /* Outer glow. */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    let g = ctx.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 2.5);
    g.addColorStop(0, `rgba(190,140,255,${0.34 * grow})`);
    g.addColorStop(0.35, `rgba(255,110,150,${0.14 * grow})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 2.5, 0, TAU);
    ctx.fill();
    ctx.restore();

    /* Jagged torn-metal rim. */
    ctx.save();
    ctx.beginPath();
    const n = this.rimSpikes.length;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const rr = R * this.rimSpikes[i];
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * 0.97;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#120b1e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(205,165,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    /* Event horizon. */
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1, R * 0.6), 0, TAU);
    ctx.fill();

    /* Accretion disc: base glow, streaks, embers, rings, flare. */
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    g = ctx.createRadialGradient(cx, cy, R * 0.58, cx, cy, R);
    g.addColorStop(0, 'rgba(255,240,200,0.95)');
    g.addColorStop(0.16, 'rgba(255,185,95,0.78)');
    g.addColorStop(0.42, 'rgba(255,105,70,0.46)');
    g.addColorStop(0.7, 'rgba(175,100,255,0.3)');
    g.addColorStop(1, 'rgba(80,50,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.fill();

    ctx.lineCap = 'round';
    const spin = t * (0.55 + grow * 0.7) * 1.6;
    for (const s of this.streaks) {
      const rr = R * s.r01;
      const ang = s.a + spin * s.speed;
      ctx.globalAlpha = (0.22 + 0.6 * (1 - Math.abs(s.r01 - 0.72) / 0.34)) * grow;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, ang, ang + s.len);
      ctx.stroke();
    }
    for (const e of this.embers) {
      const a = e.a + t * e.speed * 1.3;
      const rr = R * e.r01;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.2 + e.phase));
      ctx.globalAlpha = tw * grow * 0.9;
      ctx.fillStyle = e.color;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 0.95, e.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    /* Photon ring. */
    ctx.strokeStyle = 'rgba(255,244,214,0.95)';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#ffb247';
    ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1, R * 0.6), 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(200,160,255,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.645, 0, TAU);
    ctx.stroke();

    /* Lensing rings. */
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.2);
    ctx.strokeStyle = 'rgba(255,214,150,0.5)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 1.3, R * 0.36, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(160,120,255,0.28)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 1.42, R * 0.42, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();

    /* Core flare and anamorphic bar. */
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.3);
    g.addColorStop(0, 'rgba(255,255,245,0.85)');
    g.addColorStop(0.4, 'rgba(255,215,150,0.35)');
    g.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - R * 0.3, cy - R * 0.3, R * 0.6, R * 0.6);
    const bar = ctx.createLinearGradient(cx - R * 1.9, 0, cx + R * 1.9, 0);
    bar.addColorStop(0, 'rgba(255,210,150,0)');
    bar.addColorStop(0.5, 'rgba(255,235,205,0.65)');
    bar.addColorStop(1, 'rgba(255,210,150,0)');
    ctx.fillStyle = bar;
    ctx.fillRect(cx - R * 1.9, cy - 3, R * 3.8, 6);

    /* Light shafts pouring out of the rift. */
    const shafts: Array<[number, number, number]> = [
      [Math.PI / 2 - 0.55, 0.22, 0.1],
      [Math.PI / 2, 0.26, 0.13],
      [Math.PI / 2 + 0.55, 0.22, 0.1],
    ];
    for (const [ang, spread, a] of shafts) {
      const g2 = ctx.createLinearGradient(cx, cy, cx + Math.cos(ang) * 760, cy + Math.sin(ang) * 760);
      g2.addColorStop(0, `rgba(220,180,255,${a * grow})`);
      g2.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang - 0.12) * R * 0.9, cy + Math.sin(ang - 0.12) * R * 0.9);
      ctx.lineTo(cx + Math.cos(ang - spread) * 900, cy + Math.sin(ang - spread) * 900);
      ctx.lineTo(cx + Math.cos(ang + spread) * 900, cy + Math.sin(ang + spread) * 900);
      ctx.lineTo(cx + Math.cos(ang + 0.12) * R * 0.9, cy + Math.sin(ang + 0.12) * R * 0.9);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private drawLightning(ctx: CanvasRenderingContext2D, t: number): void {
    const R = 390 * easeOutCubic(clamp((t - 16) / 8, 0, 1));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of this.bolts) {
      const u = (t - b.start) / b.dur;
      if (u < 0 || u > 1) continue;
      const a = Math.sin(Math.PI * u);
      const sx = RCX + Math.cos(b.a) * R * 0.85;
      const sy = RCY + Math.sin(b.a) * R * 0.85 * 0.95;
      const dx = b.end[0] - sx;
      const dy = b.end[1] - sy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      const mapPts = (shape: Array<[number, number]>): Array<[number, number]> =>
        shape.map(([s, perp]) => [sx + dx * s + nx * perp, sy + dy * s + ny * perp] as [number, number]);
      const strokePts = (pts: Array<[number, number]>, glow: boolean) => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        if (glow) {
          ctx.shadowColor = 'rgba(170,120,255,0.95)';
          ctx.shadowBlur = 24;
          ctx.strokeStyle = `rgba(150,110,255,${0.5 * a})`;
          ctx.lineWidth = 11;
          ctx.stroke();
          ctx.shadowBlur = 0;
        }
        ctx.strokeStyle = `rgba(240,230,255,${0.95 * a})`;
        ctx.lineWidth = 3.2;
        ctx.stroke();
        ctx.strokeStyle = `rgba(255,255,255,${a})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      };
      strokePts(mapPts(b.shape), true);
      if (b.branch) {
        ctx.shadowBlur = 0;
        ctx.strokeStyle = `rgba(220,200,255,${0.75 * a})`;
        ctx.lineWidth = 1.8;
        const bp = mapPts(b.branch);
        ctx.beginPath();
        ctx.moveTo(bp[0][0], bp[0][1]);
        for (let i = 1; i < bp.length; i++) ctx.lineTo(bp[i][0], bp[i][1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawSuctionFx(ctx: CanvasRenderingContext2D, t: number): void {
    const env = smooth(18.5, 21, t) * (1 - smooth(32.4, 34, t));
    if (env <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const s of this.speedLines) {
      const cyc = ((t * s.speed * 0.55 + s.seed) % 1 + 1) % 1;
      const a = s.a;
      const ca = Math.cos(a);
      const sa = Math.sin(a) * 0.92;
      const r = lerp(s.r0, 150, cyc);
      const l = s.len * (0.5 + 0.6 * cyc);
      const al = Math.sin(Math.PI * cyc) * 0.42 * env;
      ctx.strokeStyle = `rgba(255,236,215,${al})`;
      ctx.lineWidth = s.width;
      ctx.beginPath();
      ctx.moveTo(RCX + ca * r, RCY + sa * r);
      ctx.lineTo(RCX + ca * (r + l), RCY + sa * (r + l));
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Chamber residents and flying debris                                 */
  /* ------------------------------------------------------------------ */

  private drawDebris(ctx: CanvasRenderingContext2D, t: number): void {
    for (const d of this.debris) {
      let x = d.x;
      let y = d.y;
      let rot = d.rot0;
      let s = 1;
      let p = 0;
      if (t >= d.spawn) {
        const sp = this.spiral(d, t);
        p = sp.p;
        if (p >= 1) continue;
        x = sp.x;
        y = sp.y;
        rot = d.rot0 + d.dir * (p * 7.5 + p * p * 3) + Math.sin(t * 5 + d.seed) * 0.28 * p;
        s = 1 - 0.6 * p * p;
      }
      if (d.kind === 'dummy' && p <= 0) {
        /* Floor shadow while it still stands. */
        ctx.fillStyle = 'rgba(0,0,0,0.55)';
        ctx.beginPath();
        ctx.ellipse(d.x, FLOOR_Y + 5, 30, 8, 0, 0, TAU);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(s, s);
      if (d.kind === 'dummy') this.drawDummyShape(ctx, d, t, p);
      else if (d.kind === 'crate') this.drawCrateShape(ctx, d.size, d.rim);
      else if (d.kind === 'barrel') this.drawBarrelShape(ctx, d.size, d.rim);
      else if (d.kind === 'pipe') this.drawPipeShape(ctx, d.size, d.rim);
      else this.drawChunkShape(ctx, d.size, d.rim, d.seed);
      ctx.restore();

      /* Light trail as the object spirals in. */
      if (p > 0.05 && p < 0.92) {
        const prev = this.spiral(d, t - 0.07);
        const a = Math.sin(Math.PI * clamp((p - 0.05) / 0.87, 0, 1)) * 0.4;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = d.rim;
        ctx.globalAlpha = a;
        ctx.lineWidth = 2 + 3 * (1 - p);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.restore();
      }
      if (d.kind === 'dummy' && p > 0.02 && p < 0.74) {
        ctx.save();
        ctx.translate(x, y - 128 * s);
        this.drawShout(ctx, 0, 0, d.label, p);
        ctx.restore();
      }
      if (d.kind === 'dummy' && p <= 0 && d.mark) {
        const sIdx = Math.floor(d.seed);
        const ta = 9.3 + (sIdx % 5) * 0.45;
        const a = smooth(ta, ta + 0.3, t) * (1 - smooth(11.8, 12.6, t));
        if (a > 0.01) {
          const bob = Math.sin(t * 5 + sIdx) * 4;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(d.x + 26, d.y - 104 + bob);
          ctx.font = `800 40px ${FONT_UI}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(8,6,16,0.92)';
          ctx.lineWidth = 9;
          ctx.strokeText(d.mark, 0, 0);
          ctx.fillStyle = d.mark === '!' ? '#ffd166' : '#e9dcff';
          ctx.fillText(d.mark, 0, 0);
          ctx.restore();
        }
      }
    }
  }

  private drawShout(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, p: number): void {
    const a = smooth(0.02, 0.12, p) * (1 - smooth(0.55, 0.72, p));
    if (a <= 0.01) return;
    const pop = 1 + 0.07 * Math.sin(p * 22);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(pop, pop);
    ctx.globalAlpha *= a;
    ctx.font = `800 24px ${FONT_UI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(8,6,16,0.9)';
    ctx.lineWidth = 7;
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = '#fff6e4';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  private drawDummyShape(ctx: CanvasRenderingContext2D, d: DebrisDef, t: number, p: number): void {
    ctx.save();
    ctx.translate(2, -2);
    ctx.globalAlpha *= 0.9;
    this.paintDummy(ctx, d, t, p, d.rim);
    ctx.restore();
    this.paintDummy(ctx, d, t, p, d.color);
  }

  /** One colour pass of the ragdoll silhouette. Origin is the body centre. */
  private paintDummy(ctx: CanvasRenderingContext2D, d: DebrisDef, t: number, p: number, color: string): void {
    const standing = p <= 0;
    const sIdx = Math.floor(d.seed);
    const alarm = standing ? smooth(9.4 + (sIdx % 4) * 0.3, 10.0 + (sIdx % 4) * 0.3, t) : 1;
    const panic = standing ? smooth(16.5 + (sIdx % 3) * 0.25, 17.3 + (sIdx % 3) * 0.25, t) : 1;
    const wave = (ph: number, sp = 8) => Math.sin(t * (sp + (sIdx % 3)) + ph + d.seed * 0.7);
    const flail = (ph: number) => wave(ph, 9) * (0.55 + 0.4 * panic);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    roundRectPath(ctx, -17, -46, 34, 54, 12);
    ctx.fill();
    roundRectPath(ctx, -12, 2, 24, 15, 5);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -63, 15.5, 0, TAU);
    ctx.fill();
    for (const side of [-1, 1]) {
      const shx = side * 16;
      const shy = -37;
      let ex: number;
      let ey: number;
      let hx: number;
      let hy: number;
      if (standing) {
        const raise = Math.max(alarm * 0.32, panic);
        const hAng = wave(side * 1.7 + 0.4, 6);
        ex = lerp(side * 22, side * 36, raise);
        ey = lerp(-17, -52, raise);
        hx = lerp(side * 22, side * (26 + 7 * hAng), raise);
        hy = lerp(4, -80 - 7 * hAng, raise);
      } else {
        const f1 = flail(side + 1.3);
        const f2 = flail(side + 3.4);
        hx = side * (30 + 12 * f1);
        hy = -64 + 16 * f2;
        ex = (shx + hx) / 2 + side * 9 + f2 * 4;
        ey = (shy + hy) / 2 + 3;
      }
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(shx, shy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hx, hy, 5, 0, TAU);
      ctx.fill();

      const hipx = side * 7;
      const hipy = 13;
      let kx: number;
      let ky: number;
      let fx: number;
      let fy: number;
      if (standing) {
        kx = side * 8;
        ky = 46;
        fx = side * 8;
        fy = 80;
      } else {
        const g1 = flail(2 + side * 0.9);
        const g2 = flail(3.8 + side * 0.9);
        kx = side * (10 + 8 * g1);
        ky = 44 + 10 * g1;
        fx = side * (12 + 16 * g2);
        fy = 76 + 14 * g2;
      }
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(hipx, hipy);
      ctx.lineTo(kx, ky);
      ctx.stroke();
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(kx, ky);
      ctx.lineTo(fx, fy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(fx, fy, 5.5, 0, TAU);
      ctx.fill();
    }
  }

  private drawCrateShape(ctx: CanvasRenderingContext2D, size: number, rim: string): void {
    const h = size / 2;
    const g = ctx.createLinearGradient(-h, -h, h, h);
    g.addColorStop(0, '#3a2717');
    g.addColorStop(0.5, '#6a4324');
    g.addColorStop(1, '#2a1b0f');
    ctx.fillStyle = g;
    roundRectPath(ctx, -h, -h, size, size, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(20,12,6,0.85)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, -h + 8, -h + 8, size - 16, size - 16, 3);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-h + 10, -h + 10);
    ctx.lineTo(h - 10, h - 10);
    ctx.moveTo(h - 10, -h + 10);
    ctx.lineTo(-h + 10, h - 10);
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha *= 0.6;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-h + 3, -h + 2);
    ctx.lineTo(h - 3, -h + 2);
    ctx.moveTo(h - 2, -h + 3);
    ctx.lineTo(h - 2, h - 3);
    ctx.stroke();
    ctx.restore();
  }

  private drawBarrelShape(ctx: CanvasRenderingContext2D, size: number, rim: string): void {
    const w = size * 0.72;
    const h = size;
    const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    g.addColorStop(0, '#3a120d');
    g.addColorStop(0.35, '#9c3527');
    g.addColorStop(0.7, '#7a2419');
    g.addColorStop(1, '#2e0d09');
    ctx.fillStyle = g;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15,6,4,0.8)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 2, -h * 0.28);
    ctx.lineTo(w / 2 - 2, -h * 0.28);
    ctx.moveTo(-w / 2 + 2, h * 0.28);
    ctx.lineTo(w / 2 - 2, h * 0.28);
    ctx.stroke();
    ctx.save();
    ctx.globalAlpha *= 0.6;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 7, -h / 2 + 3);
    ctx.lineTo(w / 2 - 8, -h / 2 + 3);
    ctx.stroke();
    ctx.restore();
  }

  private drawChunkShape(ctx: CanvasRenderingContext2D, size: number, rim: string, seed: number): void {
    const rnd = mulberry32(Math.floor(seed * 1000) + 7);
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      const r = size * (0.62 + rnd() * 0.45);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r * 0.8;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#0c111c';
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }

  private drawPipeShape(ctx: CanvasRenderingContext2D, size: number, rim: string): void {
    const h = 15;
    const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#4a5a73');
    g.addColorStop(0.45, '#2a3446');
    g.addColorStop(1, '#141a26');
    ctx.fillStyle = g;
    roundRectPath(ctx, -size / 2, -h / 2, size, h, 6);
    ctx.fill();
    ctx.save();
    ctx.globalAlpha *= 0.55;
    ctx.strokeStyle = rim;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-size / 2 + 6, -h / 2 + 2);
    ctx.lineTo(size / 2 - 6, -h / 2 + 2);
    ctx.stroke();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* The show: calm, anomaly, rift (0..34 s)                             */
  /* ------------------------------------------------------------------ */

  private drawShow(ctx: CanvasRenderingContext2D, t: number): void {
    ctx.fillStyle = '#03040a';
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    this.applyCamera(ctx, t);
    this.drawChamber(ctx, t);
    if (t >= 8) this.drawRift(ctx, t);
    this.drawDebris(ctx, t);
    if (t >= 16) {
      this.drawLightning(ctx, t);
      this.drawSuctionFx(ctx, t);
    }
    ctx.restore();

    /* Red alarm wash. */
    if (t >= 8 && t < 34) {
      const env = smooth(8, 8.6, t) * (1 - smooth(31, 34, t));
      const strobe = t < 16 ? 0.5 + 0.5 * Math.sin((t - 8) * 9) : 0.4 + 0.3 * Math.sin(t * 6.4);
      ctx.fillStyle = `rgba(255,40,70,${(0.05 + 0.09 * strobe) * env})`;
      ctx.fillRect(0, 0, W, H);
    }
    this.drawShowHud(ctx, t);
  }

  private drawShowHud(ctx: CanvasRenderingContext2D, t: number): void {
    const hudA = 1 - smooth(13.2, 14.6, t);
    if (hudA > 0.01) {
      ctx.save();
      ctx.globalAlpha = hudA;
      const pulse = 0.55 + 0.45 * Math.sin(t * 6);
      ctx.fillStyle = `rgba(255,70,90,${0.6 + 0.4 * pulse})`;
      ctx.beginPath();
      ctx.arc(74, 834, 6 + 3 * pulse, 0, TAU);
      ctx.fill();
      drawTracked(ctx, 'LIVE', 92, 841, 22, 4, 'rgba(255,120,135,0.95)', 'left', 700, FONT_UI);
      drawTracked(ctx, 'CONTAINMENT 06', 186, 843, 30, 2.5, 'rgba(255,255,255,0.92)', 'left', 700, FONT_COND);
      drawTracked(ctx, 'LIVE EVENT  ·  12:00 UTC', 64, 871, 15, 3, 'rgba(230,236,250,0.62)', 'left', 600, FONT_UI);

      const rem = clamp(10 - t, 0, 10);
      const secs = clamp(Math.ceil(rem - 0.0001), 0, 10);
      const txt = `00:${String(secs).padStart(2, '0')}`;
      const urgent = rem <= 3.001;
      const blinkU = urgent ? 0.6 + 0.4 * Math.sin(t * 14) : 1;
      drawTracked(ctx, 'T-MINUS', 1540, 62, 19, 5, 'rgba(230,236,250,0.7)', 'right', 600, FONT_UI);
      drawTracked(ctx, txt, 1542, 134, 80, 2, urgent ? `rgba(255,90,110,${blinkU})` : '#ffd88a', 'right', 700, FONT_COND);
      ctx.fillStyle = 'rgba(245,169,59,0.65)';
      ctx.fillRect(1390, 147, 152, 2);
      ctx.restore();
    }
    if (t >= 10 && t < 14.8) {
      const a = smooth(10, 10.15, t) * (1 - smooth(13.4, 14.7, t));
      const blink = 0.55 + 0.45 * Math.sin((t - 10) * 16);
      ctx.save();
      ctx.globalAlpha = a * blink;
      ctx.shadowColor = 'rgba(255,40,80,0.8)';
      ctx.shadowBlur = 26;
      drawTracked(ctx, 'CONTAINMENT BREAK', 800, 206, 100, 10, '#ff3d5e', 'center', 700, FONT_COND);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,80,105,0.8)';
      ctx.fillRect(470, 222, 660, 3);
      drawTracked(ctx, 'ALL PERSONNEL: EVACUATE THE WARD', 800, 252, 22, 6, 'rgba(255,170,180,0.92)', 'center', 600, FONT_COND);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Implosion, boom and the lingering singularity (34..42 s)            */
  /* ------------------------------------------------------------------ */

  private drawAftermath(ctx: CanvasRenderingContext2D, t: number): void {
    if (t < 36) {
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, W, H);
      if (t < 34.85) {
        const col = clamp((t - 34) / 0.85, 0, 1);
        const cx = 800;
        const cy = 450;
        const rr = 560 * Math.pow(1 - col, 1.6) + 6;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const a = 0.3 + 0.7 * col;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(80, rr * 2.4));
        g.addColorStop(0, `rgba(255,246,224,${a})`);
        g.addColorStop(0.22, `rgba(255,190,110,${a * 0.75})`);
        g.addColorStop(0.55, `rgba(170,110,255,${a * 0.35})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
        ctx.lineCap = 'round';
        for (const s of this.collapse) {
          const u = easeInCubic(clamp(col * 1.2 - s.delay, 0, 1));
          const r = lerp(s.rStart, s.rEnd, u);
          const len = 60 + 180 * u;
          const ca = Math.cos(s.a);
          const sa = Math.sin(s.a);
          ctx.globalAlpha = (0.35 + 0.65 * u) * (1 - u * 0.3);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.width;
          ctx.beginPath();
          ctx.moveTo(cx + ca * r, cy + sa * r);
          ctx.lineTo(cx + ca * (r + len), cy + sa * (r + len));
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = `rgba(255,240,212,${Math.min(1, col * 3) * 0.9})`;
        ctx.lineWidth = 4 + 8 * col;
        ctx.shadowColor = '#ffb247';
        ctx.shadowBlur = 30;
        ctx.beginPath();
        ctx.arc(cx, cy, rr, 0, TAU);
        ctx.stroke();
        ctx.restore();
      } else {
        const pt = (t - 34.85) / 1.15;
        const cx = 800;
        const cy = 450;
        const pulse = 0.5 + 0.5 * Math.sin(pt * Math.PI * 7);
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 150);
        g.addColorStop(0, `rgba(255,250,236,${0.8 + 0.2 * pulse})`);
        g.addColorStop(0.18, `rgba(255,214,148,${0.45 + 0.2 * pulse})`);
        g.addColorStop(0.55, `rgba(170,110,255,${0.12 + 0.08 * pulse})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 150, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#fffdf4';
        ctx.beginPath();
        ctx.arc(cx, cy, 3.4 + 2.2 * pulse, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = `rgba(255,220,170,${0.22 + 0.3 * pulse})`;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 30 + 9 * Math.sin(pt * Math.PI * 3), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      return;
    }

    /* The boom at 36 s. */
    if (this.space) ctx.drawImage(this.space, 0, 0, W, H);
    else {
      ctx.fillStyle = '#04050c';
      ctx.fillRect(0, 0, W, H);
    }
    const white = 1 - smooth(36.25, 38.4, t);
    if (white > 0.001) {
      ctx.fillStyle = `rgba(255,248,232,${white})`;
      ctx.fillRect(0, 0, W, H);
    }
    const bu = clamp((t - 36) / 1.9, 0, 1);
    if (bu < 1) {
      const cx = 800;
      const cy = 450;
      const ra = 1 - bu;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const r of this.rays) {
        const p = easeOutCubic(clamp((t - 36 - r.delay) / 0.95, 0, 1));
        if (p <= 0) continue;
        const r0 = 50 + p * 280;
        const r1 = r0 + (140 + 620 * r.len) * p * ra + 30;
        const ca = Math.cos(r.a);
        const sa = Math.sin(r.a);
        ctx.strokeStyle = `rgba(255,226,172,${0.85 * ra * p})`;
        ctx.lineWidth = r.width * ra + 0.6;
        ctx.beginPath();
        ctx.moveTo(cx + ca * r0, cy + sa * r0);
        ctx.lineTo(cx + ca * r1, cy + sa * r1);
        ctx.stroke();
      }
      const ringR = easeOutCubic(bu) * 1280;
      ctx.strokeStyle = `rgba(255,240,215,${0.85 * (1 - bu)})`;
      ctx.lineWidth = 26 * (1 - bu) + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,180,110,${0.5 * (1 - bu)})`;
      ctx.lineWidth = 60 * (1 - bu) + 1;
      ctx.beginPath();
      ctx.arc(cx, cy, ringR * 0.9, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    if (t > 38) this.drawSingularity(ctx, 800, 430, t, smooth(38, 39.4, t) * (1 - smooth(41, 42.6, t) * 0.5));
  }

  /** A small bright singularity with a tilted halo and orbiting motes. */
  private drawSingularity(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number, alpha: number): void {
    if (alpha <= 0.01) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.6);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(alpha, 0, 1);
    let g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 180 + 30 * pulse);
    g.addColorStop(0, 'rgba(255,250,236,0.95)');
    g.addColorStop(0.1, 'rgba(255,226,172,0.75)');
    g.addColorStop(0.34, 'rgba(255,150,80,0.22)');
    g.addColorStop(0.68, 'rgba(150,90,220,0.1)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 220, 0, TAU);
    ctx.fill();
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 20 + 3 * pulse);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.55, 'rgba(255,240,210,0.95)');
    g.addColorStop(1, 'rgba(255,200,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, TAU);
    ctx.fill();
    for (const m of this.motes) {
      const a = m.a + t * m.speed;
      const r = m.r01 + 10 * Math.sin(t * 0.7 + m.phase);
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.9 + m.phase));
      ctx.globalAlpha = clamp(alpha, 0, 1) * tw * 0.85;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.42 - 8, m.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.24);
    ctx.strokeStyle = `rgba(255,220,170,${0.55 + 0.2 * pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 64, 17, 0, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,150,255,0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 88, 24, 0, 0, TAU);
    ctx.stroke();
    const bar = ctx.createLinearGradient(-280, 0, 280, 0);
    bar.addColorStop(0, 'rgba(255,220,170,0)');
    bar.addColorStop(0.5, 'rgba(255,235,200,0.6)');
    bar.addColorStop(1, 'rgba(255,220,170,0)');
    ctx.fillStyle = bar;
    ctx.fillRect(-280, -1.5, 560, 3);
    ctx.restore();
    ctx.restore();
  }

  /* ------------------------------------------------------------------ */
  /* Title cards and end card (42..58 s)                                 */
  /* ------------------------------------------------------------------ */

  private drawFinale(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.space) ctx.drawImage(this.space, 0, 0, W, H);
    else {
      ctx.fillStyle = '#04050c';
      ctx.fillRect(0, 0, W, H);
    }

    const singA = t < 52.6 ? 1 - smooth(50.6, 52.6, t) * 0.9 : 0.1;
    this.drawSingularity(ctx, 800, 372, t, singA);

    const titleOut = 1 - smooth(51.2, 52.5, t);
    if (t >= 42 && titleOut > 0.001) {
      ctx.save();
      ctx.globalAlpha = titleOut;
      const ka = smooth(42.3, 43.3, t);
      drawTracked(ctx, 'THE LAB IS OPEN', 800, 352, 27, 15, 'rgba(245,182,84,0.95)', 'center', 600, FONT_UI, ka);
      const lineW = 170 * easeOutCubic(clamp((t - 42.8) / 1.6, 0, 1));
      if (lineW > 1) {
        ctx.strokeStyle = 'rgba(245,176,74,0.75)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(800 - 20 - lineW, 366);
        ctx.lineTo(800 - 20, 366);
        ctx.moveTo(800 + 20, 366);
        ctx.lineTo(800 + 20 + lineW, 366);
        ctx.stroke();
      }
      const app = smooth(44.1, 45.3, t);
      if (app > 0.001) {
        const size = 104 + 12 * (1 - easeOutCubic(clamp((t - 44.1) / 1.8, 0, 1)));
        const tracking = lerp(0.03, 0.12, smooth(44.1, 47.2, t)) * size;
        const y = 470;
        const g = ctx.createLinearGradient(0, y - 92, 0, y + 18);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.45, '#ffeac2');
        g.addColorStop(1, '#ffc35c');
        ctx.save();
        ctx.shadowColor = 'rgba(255,160,70,0.55)';
        ctx.shadowBlur = 36;
        drawTracked(ctx, 'CONTAINMENT BREAK', 800, y, size, tracking, g, 'center', 700, FONT_COND, app);
        ctx.restore();
        if (t > 45 && t < 51.6) {
          const cyc = ((t - 45) / 2.6) % 1;
          const bx = lerp(-0.55, 1.55, cyc);
          const sg = ctx.createLinearGradient(800 - 620, 0, 800 + 620, 0);
          sg.addColorStop(clamp(bx - 0.09, 0, 1), 'rgba(255,255,255,0)');
          sg.addColorStop(clamp(bx, 0.001, 0.999), 'rgba(255,253,240,0.9)');
          sg.addColorStop(clamp(bx + 0.09, 0, 1), 'rgba(255,255,255,0)');
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          drawTracked(ctx, 'CONTAINMENT BREAK', 800, y, size, tracking, sg, 'center', 700, FONT_COND, app);
          ctx.restore();
        }
        const ra = smooth(46.6, 47.6, t);
        if (ra > 0.001) {
          ctx.save();
          ctx.globalAlpha *= ra;
          ctx.fillStyle = 'rgba(245,176,74,0.85)';
          ctx.save();
          ctx.translate(800, 504);
          ctx.rotate(Math.PI / 4);
          ctx.fillRect(-5, -5, 10, 10);
          ctx.restore();
          ctx.fillRect(800 - 150, 503, 130, 2);
          ctx.fillRect(800 + 20, 503, 130, 2);
          ctx.restore();
        }
      }
      const subA = smooth(48, 49.4, t);
      drawTracked(ctx, 'RAGDOLL LAB  ·  v6.000  ·  NOW LIVE', 800, 548, 28, 9, 'rgba(232,237,248,0.95)', 'center', 600, FONT_COND, subA);
      ctx.restore();
    }

    if (t >= 52) {
      const ea = smooth(52, 53.4, t);
      ctx.save();
      ctx.globalAlpha = ea;
      ctx.fillStyle = 'rgba(3,4,10,0.55)';
      ctx.fillRect(0, 0, W, H);
      const gg = ctx.createRadialGradient(800, 330, 0, 800, 330, 460);
      gg.addColorStop(0, 'rgba(245,170,70,0.18)');
      gg.addColorStop(1, 'rgba(245,170,70,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(0, 0, W, H);
      this.drawSkullMark(ctx, 800, 300, 96, ea);
      const rise = 14 * (1 - easeOutCubic(clamp((t - 52.3) / 1.5, 0, 1)));
      const tg = ctx.createLinearGradient(0, 452, 0, 504);
      tg.addColorStop(0, '#ffffff');
      tg.addColorStop(0.55, '#ffeac2');
      tg.addColorStop(1, '#ffc866');
      drawTracked(ctx, 'WELCOME TO THE NEXT CHAPTER', 800, 472 + rise, 52, 9, tg, 'center', 700, FONT_COND, smooth(52.3, 53.6, t));
      drawTracked(ctx, 'CONTAINMENT BREAK  ·  LIVE NOW', 800, 518, 22, 7, 'rgba(245,176,74,0.95)', 'center', 600, FONT_COND, smooth(53.0, 54.2, t));
      ctx.fillStyle = `rgba(245,176,74,${0.5 * smooth(53.2, 54.4, t)})`;
      ctx.fillRect(690, 540, 220, 2);
      drawTracked(ctx, 'DECEMBER 20, 2026  ·  12:00 UTC', 800, 846, 17, 5, 'rgba(255,255,255,0.5)', 'center', 600, FONT_UI, smooth(54.0, 55.2, t));
      ctx.restore();
    }
    const fo = smooth(57.45, 57.96, t);
    if (fo > 0.001) {
      ctx.fillStyle = `rgba(0,0,0,${fo})`;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawSkullMark(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, alpha: number): void {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha *= clamp(alpha, 0, 1);
    ctx.translate(cx, cy);
    const h = size / 2;
    const r = size * 0.24;
    ctx.save();
    ctx.shadowColor = 'rgba(255,180,80,0.8)';
    ctx.shadowBlur = 42;
    const halo = ctx.createLinearGradient(0, -h, 0, h);
    halo.addColorStop(0, '#ffc35c');
    halo.addColorStop(1, '#d07a1e');
    ctx.fillStyle = halo;
    roundRectPath(ctx, -h, -h, size, size, r);
    ctx.fill();
    ctx.restore();
    const g = ctx.createLinearGradient(0, -h, 0, h);
    g.addColorStop(0, '#ffcf74');
    g.addColorStop(0.55, '#f5a93b');
    g.addColorStop(1, '#d5811f');
    ctx.fillStyle = g;
    roundRectPath(ctx, -h, -h, size, size, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,235,200,0.55)';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, -h + 2, -h + 2, size - 4, size - 4, r - 1);
    ctx.stroke();
    /* Skull. */
    ctx.fillStyle = '#1a1308';
    ctx.beginPath();
    ctx.arc(0, -size * 0.07, size * 0.26, 0, TAU);
    ctx.fill();
    roundRectPath(ctx, -size * 0.17, size * 0.06, size * 0.34, size * 0.2, size * 0.07);
    ctx.fill();
    ctx.fillStyle = '#f5a93b';
    ctx.beginPath();
    ctx.arc(-size * 0.105, -size * 0.085, size * 0.062, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(size * 0.105, -size * 0.085, size * 0.062, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.005);
    ctx.lineTo(-size * 0.035, size * 0.045);
    ctx.lineTo(size * 0.035, size * 0.045);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f5a93b';
    ctx.lineWidth = size * 0.022;
    for (const dx of [-0.06, 0, 0.06]) {
      ctx.beginPath();
      ctx.moveTo(size * dx, size * 0.1);
      ctx.lineTo(size * dx, size * 0.25);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGlobalOverlays(ctx: CanvasRenderingContext2D, t: number): void {
    if (this.grain) {
      const ox = Math.floor((t * 61) % 128);
      const oy = Math.floor((t * 97) % 128);
      ctx.save();
      ctx.globalAlpha = 0.07;
      ctx.globalCompositeOperation = 'overlay';
      ctx.translate(-ox, -oy);
      const pat = ctx.createPattern(this.grain, 'repeat');
      if (pat) {
        ctx.fillStyle = pat;
        ctx.fillRect(0, 0, W + 128, H + 128);
      }
      ctx.restore();
    }
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, H * 0.98);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
    const ha = smooth(0.8, 1.6, t) * (1 - smooth(56.6, 57.5, t));
    if (ha > 0.01) {
      ctx.save();
      ctx.globalAlpha = ha;
      const txt = 'ESC  or click to skip';
      ctx.font = `600 17px ${FONT_UI}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width;
      roundRectPath(ctx, W - 52 - tw - 24, H - 58, tw + 48, 34, 17);
      ctx.fillStyle = 'rgba(6,8,14,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(txt, W - 64, H - 40);
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------------ */
  /* Frame entry                                                         */
  /* ------------------------------------------------------------------ */

  draw(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (!this._active) return;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'rgba(0,0,0,0)';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    const sc = Math.min(width / W, height / H);
    const ox = (width - W * sc) / 2;
    const oy = (height - H * sc) / 2;
    ctx.translate(ox, oy);
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    const t = this._elapsed;
    if (t < 34) this.drawShow(ctx, t);
    else if (t < 42) this.drawAftermath(ctx, t);
    else this.drawFinale(ctx, t);
    this.drawGlobalOverlays(ctx, t);
    ctx.restore();
  }
}

/* ------------------------------------------------------------------ */
/* Pre-show countdown: a smooth 10 -> 0 roll, then the LIVE event runs */
/* ------------------------------------------------------------------ */

interface DustDef {
  x: number;
  y: number;
  r: number;
  speed: number;
  a: number;
  phase: number;
  warm: boolean;
}

/**
 * Counts down from 10 to 0. Every value is computed from the elapsed time
 * handed in by the caller, so the dial, the bar and the number move on every
 * frame and never depend on timer steps.
 */
export class CountdownShow {
  readonly duration = 10;
  private dust: DustDef[] = [];

  constructor() {
    const rnd = mulberry32(0x10c0ffee);
    for (let i = 0; i < 90; i++) {
      this.dust.push({
        x: rnd() * W,
        y: rnd() * H,
        r: 0.8 + rnd() * 2.2,
        speed: 9 + rnd() * 30,
        a: 0.1 + rnd() * 0.34,
        phase: rnd() * TAU,
        warm: rnd() < 0.35,
      });
    }
  }

  /** elapsed: seconds since the countdown started (0 .. duration). */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, elapsed: number): void {
    const t = clamp(elapsed, 0, this.duration);
    const rem = Math.max(0, this.duration - t);
    const prog = 1 - rem / this.duration;
    const urgent = rem <= 3.0;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'rgba(0,0,0,0)';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    const sc = Math.min(width / W, height / H);
    ctx.translate((width - W * sc) / 2, (height - H * sc) / 2);
    ctx.scale(sc, sc);
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();

    /* Backdrop. */
    const bg = ctx.createRadialGradient(800, 440, 40, 800, 450, 1040);
    bg.addColorStop(0, '#10141f');
    bg.addColorStop(0.55, '#070a12');
    bg.addColorStop(1, '#020308');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    /* Warm glow rising from the floor. */
    const glow = 0.5 + 0.5 * Math.sin(t * 1.3);
    const fg = ctx.createRadialGradient(800, 980, 60, 800, 980, 780);
    fg.addColorStop(0, `rgba(255,120,60,${0.12 + 0.05 * glow + (urgent ? 0.05 : 0)})`);
    fg.addColorStop(0.5, 'rgba(255,110,50,0.04)');
    fg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, 0, W, H);

    /* Floating dust, drifting up and easing sideways. */
    for (const d of this.dust) {
      const y = (((d.y - t * d.speed) % H) + H) % H;
      const x = d.x + Math.sin(t * 0.55 + d.phase) * 16;
      const tw = 0.55 + 0.45 * Math.sin(t * 1.7 + d.phase);
      ctx.globalAlpha = d.a * tw;
      ctx.fillStyle = d.warm ? '#ffc98a' : '#9fb4da';
      ctx.beginPath();
      ctx.arc(x, y, d.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const uiA = smooth(0, 0.5, t);
    const cx = 800;
    const cy = 466;
    const R = 164;
    const frac01 = rem - Math.floor(rem);
    const sinceTick = 1 - frac01;

    /* Top HUD line. */
    ctx.save();
    ctx.globalAlpha = uiA;
    const dotPulse = 0.55 + 0.45 * Math.sin(t * 6);
    ctx.fillStyle = `rgba(255,70,90,${0.6 + 0.4 * dotPulse})`;
    ctx.beginPath();
    ctx.arc(74, 56, 6 + 3 * dotPulse, 0, TAU);
    ctx.fill();
    drawTracked(ctx, 'LIVE', 92, 63, 20, 4, 'rgba(255,120,135,0.95)', 'left', 700, FONT_UI);
    drawTracked(ctx, 'CONTAINMENT 06', 180, 65, 28, 2.5, 'rgba(255,255,255,0.92)', 'left', 700, FONT_COND);
    drawTracked(ctx, 'RAGDOLL LAB  ·  v6.000', 1540, 63, 18, 4, 'rgba(230,236,250,0.55)', 'right', 600, FONT_UI);

    /* Headings above the dial. */
    const rise = 10 * (1 - easeOutCubic(clamp(t / 0.7, 0, 1)));
    drawTracked(ctx, 'LIVE EVENT  ·  CONTAINMENT BREAK', cx, 148 + rise, 24, 9, 'rgba(245,182,84,0.95)', 'center', 600, FONT_COND);
    drawTracked(ctx, 'LIVE EVENT BEGINS IN', cx, 192 + rise, 18, 7, 'rgba(230,236,250,0.7)', 'center', 600, FONT_UI);
    ctx.restore();

    /* Dial: soft inner disc, track, ticks, draining arc, head and second pulse. */
    ctx.save();
    ctx.globalAlpha = uiA;
    const disc = ctx.createRadialGradient(cx, cy, 8, cx, cy, R - 10);
    disc.addColorStop(0, 'rgba(255,255,255,0.045)');
    disc.addColorStop(1, 'rgba(255,255,255,0.012)');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(cx, cy, R - 10, 0, TAU);
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(255,255,255,0.085)';
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, TAU);
    ctx.stroke();

    const tickN = 60;
    for (let i = 0; i < tickN; i++) {
      const f = i / tickN;
      const a = -Math.PI / 2 + f * TAU;
      const major = i % 6 === 0;
      const r0 = R + 16;
      const r1 = R + (major ? 30 : 24);
      const lit = f <= prog;
      ctx.strokeStyle = lit
        ? urgent
          ? 'rgba(255,120,135,0.95)'
          : 'rgba(255,199,110,0.95)'
        : 'rgba(255,255,255,0.16)';
      ctx.lineWidth = major ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.stroke();
    }

    const headA = -Math.PI / 2 + prog * TAU;
    if (prog > 0.0015) {
      ctx.save();
      ctx.shadowColor = urgent ? 'rgba(255,60,90,0.85)' : 'rgba(255,160,70,0.8)';
      ctx.shadowBlur = 26;
      const ag = ctx.createLinearGradient(cx - R, cy + R, cx + R, cy - R);
      if (urgent) {
        ag.addColorStop(0, '#ff3556');
        ag.addColorStop(1, '#ff8a78');
      } else {
        ag.addColorStop(0, '#ffb04d');
        ag.addColorStop(0.5, '#ffd98c');
        ag.addColorStop(1, '#ffe9bd');
      }
      ctx.strokeStyle = ag;
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.arc(cx, cy, R, -Math.PI / 2, headA);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#fffdf4';
      ctx.shadowColor = urgent ? 'rgba(255,80,100,0.95)' : 'rgba(255,200,120,0.95)';
      ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(headA) * R, cy + Math.sin(headA) * R, 6.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    /* One thin ring leaves the dial on each whole second. */
    const pr = R + 34 + 46 * sinceTick;
    ctx.strokeStyle = urgent ? `rgba(255,110,130,${(1 - sinceTick) * 0.32})` : `rgba(255,214,150,${(1 - sinceTick) * 0.26})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, pr, 0, TAU);
    ctx.stroke();

    /* Remaining time with one decimal: "10.0" ... "0.0". Fixed digit cells keep it centred. */
    const label = rem.toFixed(1);
    const [whole, frac] = label.split('.');
    const bigSize = whole.length > 1 ? 142 : 168;
    const smallSize = 70;
    ctx.save();
    ctx.translate(cx, cy);
    const kick = 1 + 0.035 * Math.pow(sinceTick, 4);
    ctx.scale(kick, kick);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'center';
    ctx.font = `700 ${bigSize}px ${FONT_COND}`;
    let cell = 0;
    for (const ch of '0123456789') cell = Math.max(cell, ctx.measureText(ch).width);
    cell += 3;
    ctx.font = `700 ${smallSize}px ${FONT_COND}`;
    const cellS = ctx.measureText('0').width + 2;
    const dotW = ctx.measureText('.').width;
    const total = whole.length * cell + dotW + frac.length * cellS;
    const base = 52;
    const numCol = urgent ? '#ff6377' : '#ffe2a8';
    ctx.shadowColor = urgent ? 'rgba(255,70,95,0.75)' : 'rgba(255,170,80,0.6)';
    ctx.shadowBlur = 30;
    ctx.fillStyle = numCol;
    let x = -total / 2;
    ctx.font = `700 ${bigSize}px ${FONT_COND}`;
    for (const ch of whole) {
      ctx.fillText(ch, x + cell / 2, base);
      x += cell;
    }
    ctx.font = `700 ${smallSize}px ${FONT_COND}`;
    ctx.fillText('.', x + dotW / 2, base);
    x += dotW;
    for (const ch of frac) {
      ctx.fillText(ch, x + cellS / 2, base);
      x += cellS;
    }
    ctx.shadowBlur = 0;
    drawTracked(ctx, 'SECONDS', 0, 100, 14, 5, 'rgba(230,236,250,0.45)', 'center', 600, FONT_UI);
    ctx.restore();
    ctx.restore();

    /* Progress bar, draining left to right. */
    ctx.save();
    ctx.globalAlpha = uiA;
    const barW = 600;
    const barX = cx - barW / 2;
    const barY = 700;
    roundRectPath(ctx, barX, barY, barW, 8, 4);
    ctx.fillStyle = 'rgba(255,255,255,0.1)';
    ctx.fill();
    const fillW = barW * (rem / this.duration);
    if (fillW > 0.5) {
      ctx.save();
      ctx.shadowColor = urgent ? 'rgba(255,70,95,0.7)' : 'rgba(255,170,80,0.55)';
      ctx.shadowBlur = 14;
      const bg2 = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      bg2.addColorStop(0, urgent ? '#ff5a6e' : '#ffd88a');
      bg2.addColorStop(1, urgent ? '#ff2d4f' : '#ff8a4d');
      roundRectPath(ctx, barX, barY, Math.max(8, fillW), 8, 4);
      ctx.fillStyle = bg2;
      ctx.fill();
      ctx.restore();
    }
    const statusBlink = urgent ? 0.72 + 0.28 * Math.sin(t * 9) : 1;
    ctx.globalAlpha = uiA * statusBlink;
    drawTracked(
      ctx,
      urgent ? 'GET READY  ·  THE WARD IS GOING DARK' : 'THE LIVE EVENT STARTS AUTOMATICALLY AT ZERO',
      cx,
      756,
      18,
      5,
      urgent ? 'rgba(255,125,140,0.95)' : 'rgba(230,236,250,0.55)',
      'center',
      600,
      FONT_UI,
    );
    ctx.restore();

    /* Vignette. */
    const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.38, W / 2, H / 2, H * 0.98);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);

    /* Skip hint, same pill as the live event. */
    const ha = smooth(0.8, 1.6, t);
    if (ha > 0.01) {
      ctx.save();
      ctx.globalAlpha = ha;
      const txt = 'ESC  or click to start the event now';
      ctx.font = `600 17px ${FONT_UI}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(txt).width;
      roundRectPath(ctx, W - 52 - tw - 24, H - 58, tw + 48, 34, 17);
      ctx.fillStyle = 'rgba(6,8,14,0.55)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.72)';
      ctx.fillText(txt, W - 64, H - 40);
      ctx.restore();
    }

    /* Fade to white over the last 0.3 s, then the live event takes over. */
    const fade = smooth(this.duration - 0.3, this.duration, t);
    if (fade > 0.001) {
      ctx.fillStyle = `rgba(255,248,232,${fade})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }
}
