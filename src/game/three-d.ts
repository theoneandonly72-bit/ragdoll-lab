/**
 * Ragdoll Lab 3D view. Reads the plain snapshot from the 2D simulation every frame
 * and draws the same chamber, dummies, props, particles and shots as a full 3D
 * theatre with real depth, shadows, dynamic lights and bloom.
 *
 * Coordinates: world x (right) -> three x; world y (down, 1000 tall) -> three y = 900 - y,
 * so the lab floor (world y = 900) sits on three y = 0. z is depth toward the viewer.
 */

import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { Snap3DFrame, Snap3DPart, View3D } from './view3d';

const FLOOR_Y = 900;
const FOV = 32;
const BASE_EXPOSURE = 1.32;

let webglProbe: boolean | null = null;

/** True when this browser can make a WebGL context for the 3D view. */
export function isWebGL3DSupported(): boolean {
  if (webglProbe !== null) return webglProbe;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    webglProbe = !!gl;
  } catch {
    webglProbe = false;
  }
  return webglProbe;
}

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function makeCanvas(w: number, h: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, g: c.getContext('2d')! };
}

function hexToRgba(hex: string, alpha: number): string {
  const m = hex.match(/rgba?\(([^)]+)\)/);
  if (m) {
    const n = m[1].split(',').map((s) => parseFloat(s));
    return `rgba(${Math.round(n[0] || 0)},${Math.round(n[1] || 0)},${Math.round(n[2] || 0)},${alpha})`;
  }
  const c = new THREE.Color();
  try {
    c.set(hex);
  } catch {
    c.set('#f5a93b');
  }
  const r = Math.round(c.r * 255);
  const g = Math.round(c.g * 255);
  const b = Math.round(c.b * 255);
  return `rgba(${r},${g},${b},${alpha})`;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Parses '#rrggbb' or 'rgb()/rgba()' strings into linear-ish three values stored in a cache. */
const colorCache = new Map<string, [number, number, number]>();
function parseColor(input: string): [number, number, number] {
  const hit = colorCache.get(input);
  if (hit) return hit;
  let out: [number, number, number] = [1, 1, 1];
  try {
    if (input.startsWith('#')) {
      const c = new THREE.Color(input);
      out = [c.r, c.g, c.b];
    } else {
      const m = input.match(/rgba?\(([^)]+)\)/);
      if (m) {
        const nums = m[1].split(',').map((s) => parseFloat(s));
        out = [(nums[0] || 0) / 255, (nums[1] || 0) / 255, (nums[2] || 0) / 255];
      } else {
        const c = new THREE.Color(input);
        out = [c.r, c.g, c.b];
      }
    }
  } catch {
    out = [1, 1, 1];
  }
  if (colorCache.size > 600) colorCache.clear();
  colorCache.set(input, out);
  return out;
}

function makeGlowTexture(): THREE.CanvasTexture {
  const { c, g } = makeCanvas(128, 128);
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.26)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeHazardTexture(): THREE.CanvasTexture {
  const { c, g } = makeCanvas(256, 32);
  g.fillStyle = '#121419';
  g.fillRect(0, 0, 256, 32);
  g.fillStyle = '#f5c03a';
  for (let x = -40; x < 280; x += 36) {
    g.beginPath();
    g.moveTo(x, 32);
    g.lineTo(x + 16, 32);
    g.lineTo(x + 34, 0);
    g.lineTo(x + 18, 0);
    g.closePath();
    g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.fillRect(0, 0, 256, 4);
  g.fillRect(0, 28, 256, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(5, 1);
  return t;
}

function makeFloorTexture(): THREE.CanvasTexture {
  const { c, g } = makeCanvas(512, 512);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#141a23');
  grad.addColorStop(1, '#0c1117');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(160,200,255,0.06)';
  g.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }
  // Faint hazard band near the front lip.
  g.globalAlpha = 0.12;
  g.strokeStyle = '#f5c03a';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 492);
  g.globalAlpha = 1;
  for (let i = 0; i < 26; i++) {
    const x = (Math.sin(i * 91.7) * 0.5 + 0.5) * 512;
    const y = (Math.sin(i * 37.3 + 1.3) * 0.5 + 0.5) * 512;
    const r = 18 + (Math.sin(i * 5.1) * 0.5 + 0.5) * 46;
    const rg = g.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, 'rgba(0,0,0,0.22)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  t.anisotropy = 4;
  return t;
}

function makeWoodTexture(): THREE.CanvasTexture {
  const { c, g } = makeCanvas(256, 256);
  g.fillStyle = '#b07a3c';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) {
    const y = i * 64;
    g.fillStyle = i % 2 ? '#a56e33' : '#b98243';
    g.fillRect(0, y + 2, 256, 60);
    g.fillStyle = 'rgba(60,32,10,0.55)';
    g.fillRect(0, y, 256, 4);
    g.fillStyle = 'rgba(255,220,160,0.08)';
    g.fillRect(0, y + 5, 256, 6);
  }
  g.strokeStyle = 'rgba(70,40,15,0.25)';
  g.lineWidth = 1.5;
  for (let i = 0; i < 22; i++) {
    const y = (i * 53) % 256;
    const x = (i * 97) % 200;
    g.beginPath();
    g.moveTo(x, y);
    g.bezierCurveTo(x + 20, y + 3, x + 40, y - 3, x + 64, y + 1);
    g.stroke();
  }
  // Metal corners and a diagonal brace.
  g.fillStyle = '#3c434d';
  for (const [x, y] of [
    [0, 0],
    [232, 0],
    [0, 232],
    [232, 232],
  ]) {
    g.fillRect(x, y, 24, 24);
  }
  g.fillStyle = '#262c34';
  for (const [x, y] of [
    [6, 6],
    [240, 6],
    [6, 240],
    [240, 240],
  ]) {
    g.beginPath();
    g.arc(x, y, 4, 0, Math.PI * 2);
    g.fill();
  }
  g.save();
  g.translate(128, 128);
  g.rotate(-Math.PI / 4);
  g.fillStyle = '#8b5a2a';
  g.fillRect(-190, -15, 380, 30);
  g.fillStyle = 'rgba(50,28,8,0.5)';
  g.fillRect(-190, 11, 380, 4);
  g.fillRect(-190, -15, 380, 4);
  g.restore();
  g.strokeStyle = '#5d3c1a';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 248, 248);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeBarrelTexture(): THREE.CanvasTexture {
  const { c, g } = makeCanvas(256, 256);
  g.fillStyle = '#b8322c';
  g.fillRect(0, 0, 256, 256);
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.42)');
  grad.addColorStop(0.32, 'rgba(255,180,160,0.22)');
  grad.addColorStop(0.6, 'rgba(0,0,0,0.05)');
  grad.addColorStop(1, 'rgba(0,0,0,0.42)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#f2c23a';
  g.fillRect(0, 96, 256, 64);
  g.fillStyle = '#1b1d22';
  for (let x = -20; x < 280; x += 34) {
    g.beginPath();
    g.moveTo(x, 160);
    g.lineTo(x + 14, 160);
    g.lineTo(x + 30, 96);
    g.lineTo(x + 16, 96);
    g.closePath();
    g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.beginPath();
  g.ellipse(128, 128, 26, 26, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#f2c23a';
  g.lineWidth = 5;
  g.beginPath();
  g.ellipse(128, 128, 26, 26, 0, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.25)';
  g.fillRect(0, 10, 256, 8);
  g.fillRect(0, 238, 256, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function makeWallTexture(name: string, accent: string): THREE.CanvasTexture {
  const { c, g } = makeCanvas(2048, 1024);
  const grad = g.createLinearGradient(0, 0, 0, 1024);
  grad.addColorStop(0, '#121823');
  grad.addColorStop(0.5, '#0c111a');
  grad.addColorStop(1, '#080c12');
  g.fillStyle = grad;
  g.fillRect(0, 0, 2048, 1024);
  // Panel seams.
  g.strokeStyle = 'rgba(190,215,255,0.055)';
  g.lineWidth = 3;
  for (let x = 0; x <= 2048; x += 128) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 1024);
    g.stroke();
  }
  for (const y of [160, 620, 800]) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(2048, y);
    g.stroke();
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 6;
  for (let x = 0; x <= 2048; x += 128) {
    g.beginPath();
    g.moveTo(x + 4, 0);
    g.lineTo(x + 4, 1024);
    g.stroke();
  }
  // Rivets.
  g.fillStyle = 'rgba(200,220,255,0.10)';
  for (let x = 24; x < 2048; x += 128) {
    for (let y = 24; y < 1024; y += 128) {
      g.beginPath();
      g.arc(x, y, 3.5, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Accent strip near the top.
  g.fillStyle = accent;
  g.globalAlpha = 0.75;
  g.fillRect(0, 132, 2048, 6);
  g.globalAlpha = 0.25;
  g.fillRect(0, 140, 2048, 20);
  g.globalAlpha = 1;
  // Hanging cables.
  g.strokeStyle = 'rgba(6,8,12,0.75)';
  g.lineWidth = 5;
  for (const x0 of [210, 230, 1520, 1540, 990, 1010]) {
    g.beginPath();
    g.moveTo(x0, 0);
    g.bezierCurveTo(x0 + 14, 120, x0 - 12, 190, x0 + 6, 240 + (x0 % 37));
    g.stroke();
  }
  // Big chamber name.
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '900 210px "Arial Black", Impact, "Barlow Condensed", sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.065)';
  g.fillText(name.toUpperCase(), 1024 + 6, 480 + 6);
  g.fillStyle = hexToRgba(accent, 0.24);
  g.fillText(name.toUpperCase(), 1024, 480);
  g.strokeStyle = hexToRgba(accent, 0.42);
  g.lineWidth = 4;
  g.strokeText(name.toUpperCase(), 1024, 480);
  // Small labels.
  g.font = '700 46px "Barlow Condensed", "Arial Narrow", sans-serif';
  g.fillStyle = 'rgba(210,225,245,0.24)';
  const spaced = (text: string, cx: number, cy: number, gap: number) => {
    const widths = [...text].map((ch) => g.measureText(ch).width + gap);
    const total = widths.reduce((a, b) => a + b, 0) - gap;
    let x = cx - total / 2;
    [...text].forEach((ch, i) => {
      g.fillText(ch, x + widths[i] / 2 - gap / 2, cy);
      x += widths[i];
    });
  };
  spaced('PHYSICS TEST CHAMBER', 1024, 650, 12);
  g.fillStyle = hexToRgba(accent, 0.5);
  g.fillRect(1024 - 120, 692, 240, 5);
  // Caution tape low on the wall.
  g.save();
  g.globalAlpha = 0.85;
  g.translate(0, 900);
  for (const [x0, x1] of [
    [60, 560],
    [1480, 1980],
  ]) {
    g.fillStyle = '#0e1116';
    g.fillRect(x0, 0, x1 - x0, 30);
    g.fillStyle = '#e0ae2e';
    for (let x = x0 - 30; x < x1; x += 44) {
      g.beginPath();
      g.moveTo(x, 30);
      g.lineTo(x + 16, 30);
      g.lineTo(x + 46, 0);
      g.lineTo(x + 30, 0);
      g.closePath();
      g.fill();
    }
  }
  g.restore();
  // Vignette shading on the wall edges.
  const vg = g.createLinearGradient(0, 0, 2048, 0);
  vg.addColorStop(0, 'rgba(0,0,0,0.55)');
  vg.addColorStop(0.18, 'rgba(0,0,0,0)');
  vg.addColorStop(0.82, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.55)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 2048, 1024);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function makeSpeechTexture(text: string): THREE.CanvasTexture {
  const { c, g } = makeCanvas(512, 160);
  g.clearRect(0, 0, 512, 160);
  const font = '700 40px "Inter", "Segoe UI", Arial, sans-serif';
  g.font = font;
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > 440 && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  const shown = lines.slice(0, 3);
  const lineH = 46;
  const boxH = 44 + shown.length * lineH;
  const y0 = 8;
  g.fillStyle = 'rgba(8,11,18,0.92)';
  g.strokeStyle = 'rgba(255,255,255,0.38)';
  g.lineWidth = 4;
  const r = 22;
  const x0 = 16;
  const bw = 480;
  g.beginPath();
  g.moveTo(x0 + r, y0);
  g.lineTo(x0 + bw - r, y0);
  g.quadraticCurveTo(x0 + bw, y0, x0 + bw, y0 + r);
  g.lineTo(x0 + bw, y0 + boxH - r);
  g.quadraticCurveTo(x0 + bw, y0 + boxH, x0 + bw - r, y0 + boxH);
  g.lineTo(x0 + 274, y0 + boxH);
  g.lineTo(x0 + 250, y0 + boxH + 24);
  g.lineTo(x0 + 232, y0 + boxH);
  g.lineTo(x0 + r, y0 + boxH);
  g.quadraticCurveTo(x0, y0 + boxH, x0, y0 + boxH - r);
  g.lineTo(x0, y0 + r);
  g.quadraticCurveTo(x0, y0, x0 + r, y0);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#f4f6fb';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = font;
  shown.forEach((ln, i) => g.fillText(ln, 256, y0 + 22 + 24 + i * lineH));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 2;
  return t;
}

// ---------------------------------------------------------------------------
// Per-frame pools
// ---------------------------------------------------------------------------

interface SubjectRig {
  group: THREE.Group;
  meshes: Array<THREE.Mesh | null>;
  eyeL: THREE.Mesh;
  eyeR: THREE.Mesh;
  eyeMat: THREE.MeshBasicMaterial;
  ice: THREE.Mesh;
  gear: THREE.Mesh;
  bubble: THREE.Sprite;
  bubbleText: string;
  seenAt: number;
}

const PARTICLE_VERT = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
varying float vAlpha;
varying vec3 vColor;
uniform float uScale;
void main() {
  vAlpha = aAlpha;
  vColor = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.0, 512.0);
  gl_Position = projectionMatrix * mv;
}`;

const PARTICLE_FRAG = `
uniform sampler2D uMap;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 t = texture2D(uMap, gl_PointCoord);
  float a = t.a * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor * t.rgb, a);
}`;

interface ParticleLayer {
  points: THREE.Points;
  geo: THREE.BufferGeometry;
  mat: THREE.ShaderMaterial;
  pos: Float32Array;
  col: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  cap: number;
}

interface ShotPoolItem {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_SPHERE = new THREE.SphereGeometry(0.5, 18, 14);
const UNIT_TORUS = new THREE.TorusGeometry(0.5, 0.07, 8, 40);
const UNIT_CYL = new THREE.CylinderGeometry(0.5, 0.5, 1, 22);
const UNIT_CONE = new THREE.ConeGeometry(0.5, 1, 12);
const UNIT_CAPSULE = new THREE.CapsuleGeometry(0.5, 1.2, 4, 10);
const UNIT_TETRA = new THREE.TetrahedronGeometry(0.62);
const UNIT_PLANE = new THREE.PlaneGeometry(1, 1);

const ADDITIVE_KINDS = new Set(['spark', 'fire', 'glow', 'ring', 'ice', 'ember', 'lightning']);

class ThreeView implements View3D {
  private host: HTMLElement;
  private canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private bloom: UnrealBloomPass | null = null;
  private visible = false;
  private failed = false;
  private cssW = 1;
  private cssH = 1;
  private pr = 1;

  private chamber: THREE.Group | null = null;
  private accentLights: THREE.PointLight[] = [];
  private hemi: THREE.HemisphereLight;
  private ambient: THREE.AmbientLight;
  private keyLight: THREE.DirectionalLight;

  private glowTex: THREE.CanvasTexture;
  private hazardTex: THREE.CanvasTexture;
  private floorTex: THREE.CanvasTexture;
  private woodTex: THREE.CanvasTexture;
  private barrelTex: THREE.CanvasTexture;
  private wallTex: THREE.CanvasTexture | null = null;

  private stdMats = new Map<string, THREE.MeshStandardMaterial>();
  private basicMats = new Map<string, THREE.MeshBasicMaterial>();
  private crateMat: THREE.MeshStandardMaterial;
  private barrelMat: THREE.MeshStandardMaterial;
  private glassMat: THREE.MeshPhysicalMaterial;
  private shardMat: THREE.MeshPhysicalMaterial;
  private gibMats = new Map<string, THREE.MeshStandardMaterial>();
  private iceMat: THREE.MeshPhysicalMaterial;
  private hazardStripMat: THREE.MeshStandardMaterial;
  private darkMetal: THREE.MeshStandardMaterial;
  private midMetal: THREE.MeshStandardMaterial;

  private rigs = new Map<number, SubjectRig>();
  private propPools = new Map<string, THREE.Mesh[]>();
  private shotPools = new Map<string, ShotPoolItem[]>();
  private shotSeen: number[] = [];
  private layers: { add: ParticleLayer; norm: ParticleLayer };
  private bubbleCache = new Map<string, THREE.CanvasTexture>();
  private bubbleSeen: string[] = [];

  private flashPlane: THREE.Mesh;
  private flashMat: THREE.MeshBasicMaterial;
  private impactRing: THREE.Mesh;
  private impactRing2: THREE.Mesh;
  private impactGlow: THREE.Sprite;
  private laserLine: THREE.Line;
  private laserGeo: THREE.BufferGeometry;
  private reticle: THREE.Group;
  private reticleMat: THREE.MeshBasicMaterial;
  private reticleDot: THREE.Mesh;
  private dust: THREE.Points;

  private orbitTarget = { x: 0, y: 0 };
  private orbitCur = { x: 0, y: 0 };
  private frameIndex = 0;
  private lastT = 0;
  private warned = false;

  constructor(host: HTMLElement) {
    this.host = host;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'game3d';
    this.canvas.setAttribute('aria-hidden', 'true');
    const s = this.canvas.style;
    s.position = 'fixed';
    s.inset = '0';
    s.width = '100%';
    s.height = '100%';
    s.pointerEvents = 'none';
    s.zIndex = '1';
    s.display = 'none';
    s.background = '#05070c';
    host.appendChild(this.canvas);

    this.glowTex = makeGlowTexture();
    this.hazardTex = makeHazardTexture();
    this.floorTex = makeFloorTexture();
    this.woodTex = makeWoodTexture();
    this.barrelTex = makeBarrelTexture();

    this.scene.background = new THREE.Color(0x04060a);
    this.scene.fog = new THREE.FogExp2(0x0a1019, 0.00026);

    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 10, 9000);
    this.scene.add(this.camera);

    this.hemi = new THREE.HemisphereLight(0xbcd2f0, 0x141a24, 1.15);
    this.scene.add(this.hemi);
    this.ambient = new THREE.AmbientLight(0x5a6c8a, 0.62);
    this.scene.add(this.ambient);

    this.keyLight = new THREE.DirectionalLight(0xfff0d8, 2.15);
    this.keyLight.position.set(420, 1650, 1250);
    this.keyLight.target.position.set(900, 260, 20);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -1100;
    this.keyLight.shadow.camera.right = 1100;
    this.keyLight.shadow.camera.top = 850;
    this.keyLight.shadow.camera.bottom = -850;
    this.keyLight.shadow.camera.near = 200;
    this.keyLight.shadow.camera.far = 4200;
    this.keyLight.shadow.bias = -0.0008;
    this.keyLight.shadow.normalBias = 1.6;
    this.scene.add(this.keyLight);
    this.scene.add(this.keyLight.target);

    // Shared materials.
    this.darkMetal = new THREE.MeshStandardMaterial({ color: 0x1b222d, roughness: 0.72, metalness: 0.55 });
    this.midMetal = new THREE.MeshStandardMaterial({ color: 0x2a3442, roughness: 0.58, metalness: 0.6 });
    this.crateMat = new THREE.MeshStandardMaterial({ map: this.woodTex, roughness: 0.82, metalness: 0.05 });
    this.barrelMat = new THREE.MeshStandardMaterial({ map: this.barrelTex, roughness: 0.5, metalness: 0.45 });
    this.glassMat = new THREE.MeshPhysicalMaterial({
      color: 0xa8e6ff,
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.34,
      emissive: 0x1b6a8f,
      emissiveIntensity: 0.7,
      depthWrite: false,
    });
    this.shardMat = new THREE.MeshPhysicalMaterial({
      color: 0xbdefff,
      roughness: 0.1,
      metalness: 0,
      transparent: true,
      opacity: 0.62,
      emissive: 0x2b83a8,
      emissiveIntensity: 0.8,
    });
    this.iceMat = new THREE.MeshPhysicalMaterial({
      color: 0x9fe6ff,
      roughness: 0.06,
      metalness: 0,
      transparent: true,
      opacity: 0.42,
      emissive: 0x2f8fe0,
      emissiveIntensity: 0.65,
      depthWrite: false,
    });
    this.hazardStripMat = new THREE.MeshStandardMaterial({ map: this.hazardTex, roughness: 0.55, metalness: 0.3 });

    // Screen flash plane, attached to the camera so it always fills the view.
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xfff4dc,
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.flashPlane = new THREE.Mesh(UNIT_PLANE, this.flashMat);
    this.flashPlane.position.set(0, 0, -20);
    this.flashPlane.renderOrder = 999;
    this.flashPlane.frustumCulled = false;
    this.flashPlane.visible = false;
    this.camera.add(this.flashPlane);

    // Impact rings.
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.4, 2.0, 1.15),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    this.impactRing = new THREE.Mesh(UNIT_TORUS, ringMat);
    this.impactRing.visible = false;
    this.scene.add(this.impactRing);
    const ringMat2 = ringMat.clone();
    ringMat2.color = new THREE.Color(1.9, 2.3, 2.7);
    this.impactRing2 = new THREE.Mesh(UNIT_TORUS, ringMat2);
    this.impactRing2.visible = false;
    this.scene.add(this.impactRing2);
    const glowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: new THREE.Color(2.6, 2.1, 1.2),
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
    this.impactGlow = new THREE.Sprite(glowMat);
    this.impactGlow.visible = false;
    this.impactGlow.renderOrder = 5;
    this.scene.add(this.impactGlow);

    // Aiming laser.
    this.laserGeo = new THREE.BufferGeometry();
    this.laserGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
    this.laserGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 0, 0, 0]), 3));
    const laserMat = new THREE.LineBasicMaterial({ color: new THREE.Color(1.4, 1.0, 0.45), transparent: true, opacity: 0.32, depthWrite: false });
    this.laserLine = new THREE.Line(this.laserGeo, laserMat);
    this.laserLine.frustumCulled = false;
    this.laserLine.visible = false;
    this.scene.add(this.laserLine);

    // Reticle ring + dot.
    this.reticle = new THREE.Group();
    this.reticleMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(2.2, 1.5, 0.6),
      transparent: true,
      opacity: 0.92,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    const r1 = new THREE.Mesh(UNIT_TORUS, this.reticleMat);
    r1.scale.set(30, 30, 30);
    this.reticle.add(r1);
    this.reticleDot = new THREE.Mesh(UNIT_SPHERE, this.reticleMat);
    this.reticleDot.scale.set(5, 5, 5);
    this.reticle.add(this.reticleDot);
    const tickGeo = new THREE.BoxGeometry(1, 1, 1);
    for (const [dx, dy, sx, sy] of [
      [0, -23, 16, 2.5],
      [0, 23, 16, 2.5],
      [-23, 0, 2.5, 16],
      [23, 0, 2.5, 16],
    ]) {
      const tick = new THREE.Mesh(tickGeo, this.reticleMat);
      tick.position.set(dx, dy, 0);
      tick.scale.set(sx, sy, 1);
      this.reticle.add(tick);
    }
    this.reticle.renderOrder = 6;
    this.reticle.visible = false;
    this.scene.add(this.reticle);

    // Particle layers.
    this.layers = {
      add: this.makeParticleLayer(950, THREE.AdditiveBlending),
      norm: this.makeParticleLayer(550, THREE.NormalBlending),
    };

    // Floating dust motes for depth.
    this.dust = this.makeDust();
    this.scene.add(this.dust);

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = BASE_EXPOSURE;
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.setClearColor(0x04060a, 1);

      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.42, 0.5, 0.86);
      this.composer.addPass(this.bloom);
      this.composer.addPass(new OutputPass());
    } catch (err) {
      this.failed = true;
      this.renderer = null;
      this.composer = null;
      console.warn('[3D view] WebGL is not available. Staying in 2D.', err);
    }
  }

  private stdMat(color: string, roughness = 0.72, metalness = 0.06): THREE.MeshStandardMaterial {
    const key = `${color}|${roughness}|${metalness}`;
    let m = this.stdMats.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness, metalness });
      this.stdMats.set(key, m);
    }
    return m;
  }

  private basicMat(r: number, g: number, b: number): THREE.MeshBasicMaterial {
    const key = `${r}|${g}|${b}`;
    let m = this.basicMats.get(key);
    if (!m) {
      m = new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });
      this.basicMats.set(key, m);
    }
    return m;
  }

  private accentMat(hex: string, mult: number): THREE.MeshBasicMaterial {
    const c = new THREE.Color(hex);
    return this.basicMat(c.r * mult, c.g * mult, c.b * mult);
  }

  private gibMat(color: string): THREE.MeshStandardMaterial {
    let m = this.gibMats.get(color);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), roughness: 0.8, metalness: 0.05 });
      this.gibMats.set(color, m);
    }
    return m;
  }

  private makeParticleLayer(cap: number, blending: THREE.Blending): ParticleLayer {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(cap * 3);
    const col = new Float32Array(cap * 3);
    const size = new Float32Array(cap);
    const alpha = new Float32Array(cap);
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setDrawRange(0, 0);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.glowTex }, uScale: { value: 600 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 3;
    this.scene.add(points);
    return { points, geo, mat, pos, col, size, alpha, cap };
  }

  private makeDust(): THREE.Points {
    const n = 260;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const alpha = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos[i * 3] = 40 + Math.random() * 1720;
      pos[i * 3 + 1] = 20 + Math.random() * 880;
      pos[i * 3 + 2] = -60 + Math.random() * 220;
      col[i * 3] = 0.55;
      col[i * 3 + 1] = 0.68;
      col[i * 3 + 2] = 0.9;
      size[i] = 4 + Math.random() * 7;
      alpha[i] = 0.05 + Math.random() * 0.14;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: this.glowTex }, uScale: { value: 600 } },
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    return pts;
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  setVisible(visible: boolean): void {
    this.visible = visible && !this.failed;
    this.canvas.style.display = this.visible ? 'block' : 'none';
    if (this.visible) this.resize();
  }

  orbitBy(dx: number, dy: number): void {
    this.orbitTarget.x = clamp(this.orbitTarget.x + dx, -900, 900);
    this.orbitTarget.y = clamp(this.orbitTarget.y + dy, -180, 260);
  }

  resetOrbit(): void {
    this.orbitTarget.x = 0;
    this.orbitTarget.y = 0;
  }

  setMap(map: { id: string; name: string; accent: string; platforms: Array<{ left: number; right: number; top: number; thick: number }> }): void {
    if (this.failed) return;
    if (this.chamber) {
      this.scene.remove(this.chamber);
      this.disposeObject(this.chamber);
      this.chamber = null;
    }
    if (this.wallTex) {
      this.wallTex.dispose();
      this.wallTex = null;
    }
    for (const l of this.accentLights) this.scene.remove(l);
    this.accentLights = [];
    // Clear dynamic pools so map changes never leave old dummies behind.
    for (const rig of this.rigs.values()) {
      this.scene.remove(rig.group);
      this.disposeObject(rig.group);
    }
    this.rigs.clear();
    for (const pool of this.propPools.values()) {
      for (const m of pool) {
        this.scene.remove(m);
        if (m.material && m.material !== this.crateMat && m.material !== this.barrelMat && m.material !== this.glassMat && m.material !== this.shardMat) {
          (m.material as THREE.Material).dispose?.();
        }
      }
    }
    this.propPools.clear();

    const accent = new THREE.Color().set(map.accent || '#f5a93b').getStyle();
    this.wallTex = makeWallTexture(map.name, accent);

    const g = new THREE.Group();
    const add = (mesh: THREE.Mesh, cast = false, receive = true) => {
      mesh.castShadow = cast;
      mesh.receiveShadow = receive;
      g.add(mesh);
      return mesh;
    };

    // --- Floor ------------------------------------------------------------
    const floor = add(new THREE.Mesh(new THREE.BoxGeometry(1900, 26, 250), this.darkMetal));
    floor.position.set(900, -13, 20);
    const floorTop = add(new THREE.Mesh(UNIT_PLANE, new THREE.MeshStandardMaterial({ map: this.floorTex, roughness: 0.58, metalness: 0.4 })));
    floorTop.scale.set(1900, 250, 1);
    floorTop.rotation.x = -Math.PI / 2;
    floorTop.position.set(900, 0.4, 20);
    const fascia = add(new THREE.Mesh(new THREE.BoxGeometry(1900, 30, 10), this.hazardStripMat));
    fascia.position.set(900, -14, 148);

    // --- Walls, ceiling ---------------------------------------------------
    const wall = new THREE.Mesh(
      UNIT_PLANE,
      new THREE.MeshStandardMaterial({ map: this.wallTex, roughness: 0.86, metalness: 0.18 }),
    );
    wall.scale.set(1900, 1000, 1);
    wall.position.set(900, 400, -88);
    wall.receiveShadow = true;
    g.add(wall);

    // Back wall pillars and beams for relief.
    for (const x of [46, 900, 1754]) {
      const p = add(new THREE.Mesh(new THREE.BoxGeometry(46, 1010, 36), this.midMetal));
      p.position.set(x, 400, -74);
    }
    const beamTop = add(new THREE.Mesh(new THREE.BoxGeometry(1900, 40, 44), this.midMetal));
    beamTop.position.set(900, 884, -68);
    const beamLow = add(new THREE.Mesh(new THREE.BoxGeometry(1900, 16, 26), this.darkMetal));
    beamLow.position.set(900, 104, -76);

    for (const x of [-14, 1814]) {
      const sw = add(new THREE.Mesh(new THREE.BoxGeometry(28, 1010, 260), this.darkMetal));
      sw.position.set(x, 400, 20);
    }
    const ceil = add(new THREE.Mesh(new THREE.BoxGeometry(1900, 30, 260), this.darkMetal));
    ceil.position.set(900, 922, 20);
    for (const x of [180, 560, 940, 1320, 1680]) {
      const truss = add(new THREE.Mesh(new THREE.BoxGeometry(18, 40, 190), this.midMetal));
      truss.position.set(x, 888, 16);
    }
    const pipeMat = new THREE.MeshStandardMaterial({ color: 0x39424f, roughness: 0.45, metalness: 0.75 });
    for (const [y, z, r] of [
      [872, -38, 11],
      [842, -14, 8],
      [858, 66, 7],
    ]) {
      const pipe = add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1820, 14), pipeMat));
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(900, y, z);
    }

    // --- Overhead lamps ---------------------------------------------------
    for (const x of [330, 900, 1470]) {
      const fix = new THREE.Mesh(new THREE.BoxGeometry(170, 12, 50), this.midMetal);
      fix.position.set(x, 866, 36);
      g.add(fix);
      const tube = new THREE.Mesh(new THREE.BoxGeometry(146, 5, 30), this.basicMat(2.3, 1.95, 1.35));
      tube.position.set(x, 859, 38);
      g.add(tube);
      const glow = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: this.glowTex,
          color: new THREE.Color(1.0, 0.82, 0.55),
          blending: THREE.AdditiveBlending,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
          toneMapped: false,
        }),
      );
      glow.position.set(x, 848, 52);
      glow.scale.set(380, 150, 1);
      g.add(glow);
    }

    // --- Accent light strips and glow ------------------------------------
    const accentMain = new THREE.Color(accent);
    const stripMat = this.basicMat(accentMain.r * 2.2, accentMain.g * 2.2, accentMain.b * 2.2);
    for (const y of [852, 96]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(1640, 5, 5), stripMat);
      strip.position.set(900, y, -82);
      g.add(strip);
    }
    for (const x of [90, 1710]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(5, 720, 5), stripMat);
      strip.position.set(x, 470, -82);
      g.add(strip);
    }
    const wallGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: this.glowTex,
        color: new THREE.Color(accentMain.r * 0.8, accentMain.g * 0.8, accentMain.b * 0.8),
        blending: THREE.AdditiveBlending,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    wallGlow.position.set(900, 470, -76);
    wallGlow.scale.set(1250, 720, 1);
    g.add(wallGlow);

    // Floor grid for depth.
    const grid = new THREE.GridHelper(1900, 38, accentMain.clone().multiplyScalar(0.55), 0x1a2330);
    const gm = grid.material as THREE.Material;
    gm.transparent = true;
    gm.opacity = 0.28;
    gm.depthWrite = false;
    grid.position.set(900, 1.2, 22);
    grid.scale.set(1, 1, 0.135);
    g.add(grid);

    // --- Platforms ---------------------------------------------------------
    for (const p of map.platforms) {
      const w = Math.max(20, p.right - p.left);
      const cx = (p.left + p.right) / 2;
      const yTop = FLOOR_Y - p.top;
      const thick = Math.max(10, p.thick);
      const depth = 200;
      const zc = -80 + depth / 2;
      const slabMat = new THREE.MeshStandardMaterial({ color: 0x232c38, roughness: 0.6, metalness: 0.55 });
      const slab = add(new THREE.Mesh(new THREE.BoxGeometry(w, thick, depth), slabMat), true, true);
      slab.position.set(cx, yTop - thick / 2, zc);
      const top = add(new THREE.Mesh(UNIT_PLANE, new THREE.MeshStandardMaterial({ map: this.floorTex, roughness: 0.55, metalness: 0.45 })));
      top.rotation.x = -Math.PI / 2;
      top.scale.set(w, depth, 1);
      top.position.set(cx, yTop + 0.4, zc);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(7, thick * 0.56), 5), this.hazardStripMat);
      strip.position.set(cx, yTop - thick / 2, zc + depth / 2 + 2.5);
      g.add(strip);
      // Glow line under the front lip.
      const lip = new THREE.Mesh(new THREE.BoxGeometry(w - 16, 3, 3), this.basicMat(accentMain.r * 1.3, accentMain.g * 1.3, accentMain.b * 1.3));
      lip.position.set(cx, yTop - thick - 3, zc + depth / 2 + 1);
      g.add(lip);
      // Support brackets against the back wall.
      for (const bx of [p.left + Math.min(34, w * 0.2), p.right - Math.min(34, w * 0.2)]) {
        const br = add(new THREE.Mesh(new THREE.BoxGeometry(14, 76, 110), this.darkMetal));
        br.position.set(bx, yTop - thick - 34, -54);
      }
    }

    // --- Accent point lights ------------------------------------------------
    for (const [x, y, z, i] of [
      [300, 430, 120, 230000],
      [900, 520, 150, 260000],
      [1500, 430, 120, 230000],
    ]) {
      const l = new THREE.PointLight(accentMain, i, 1600, 2);
      l.position.set(x, y, z);
      this.scene.add(l);
      this.accentLights.push(l);
    }

    this.chamber = g;
    this.scene.add(g);
    this.dust.position.set(0, 0, 0);
  }

  dispose(): void {
    this.visible = false;
    this.canvas.style.display = 'none';
    if (this.chamber) {
      this.scene.remove(this.chamber);
      this.disposeObject(this.chamber);
      this.chamber = null;
    }
    for (const rig of this.rigs.values()) this.disposeObject(rig.group);
    this.rigs.clear();
    for (const t of this.bubbleCache.values()) t.dispose();
    this.bubbleCache.clear();
    this.composer?.dispose?.();
    this.renderer?.dispose();
    this.renderer = null;
    this.canvas.remove();
  }

  // -------------------------------------------------------------------------
  // Rendering
  // -------------------------------------------------------------------------

  private resize(): void {
    const w = this.host.clientWidth || window.innerWidth || 1280;
    const h = this.host.clientHeight || window.innerHeight || 720;
    const pr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.cssW = w;
    this.cssH = h;
    this.pr = pr;
    if (!this.renderer) return;
    this.renderer.setPixelRatio(pr);
    this.renderer.setSize(w, h, false);
    if (this.composer) {
      this.composer.setPixelRatio(pr);
      this.composer.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    // Flash plane sized to cover the view at 20 units in front of the camera.
    const fh = 2 * 20 * Math.tan((FOV * Math.PI) / 360);
    this.flashPlane.scale.set(fh * this.camera.aspect * 1.08, fh * 1.08, 1);
    // Point size scale: render pixels per world unit at distance 1.
    const pScale = (h * pr) / (2 * Math.tan((FOV * Math.PI) / 360));
    for (const layer of [this.layers.add, this.layers.norm]) layer.mat.uniforms.uScale.value = pScale;
    const dm = this.dust.material as THREE.ShaderMaterial;
    dm.uniforms.uScale.value = pScale;
  }

  render(frame: Snap3DFrame): void {
    if (!this.visible || this.failed || !this.renderer) return;
    try {
      const w = this.host.clientWidth || window.innerWidth || 1280;
      const h = this.host.clientHeight || window.innerHeight || 720;
      const pr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (w !== this.cssW || h !== this.cssH || pr !== this.pr) this.resize();
      this.frameIndex++;
      const dt = clamp(frame.dt || 0.016, 0.001, 0.1);
      this.lastT = frame.time;

      this.updateCamera(frame);
      this.updateSubjects(frame);
      this.updateProps(frame);
      this.updateParticles(frame);
      this.updateShots(frame);
      this.updateImpact(frame);
      this.updateCursor(frame);

      // Atmosphere.
      const exposure = BASE_EXPOSURE * (1 - 0.55 * clamp(frame.dim, 0, 1));
      this.renderer.toneMappingExposure = exposure;
      if (frame.eventTint) {
        const tint = new THREE.Color(frame.eventTint);
        this.hemi.color.copy(tint).lerp(new THREE.Color(0xa9c2e6), 0.35);
        this.ambient.color.copy(tint).multiplyScalar(0.55);
      } else {
        this.hemi.color.set(0xa9c2e6);
        this.ambient.color.set(0x3a4a63);
      }
      const flash = clamp(frame.flash, 0, 1);
      this.flashMat.opacity = flash * 0.82;
      this.flashPlane.visible = flash > 0.004;

      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    } catch (err) {
      if (!this.warned) {
        this.warned = true;
        console.warn('[3D view] render error, hiding 3D view.', err);
      }
      this.setVisible(false);
    }
  }

  private updateCamera(frame: Snap3DFrame): void {
    const w = this.cssW;
    const h = this.cssH;
    const scale = Math.max(0.05, frame.scale || 1);
    // World point that sits at the centre of the screen in the 2D view.
    const cxW = frame.cam.x + (w / 2 - frame.originX) / scale;
    const cyW = frame.cam.y + (h / 2 - frame.originY) / scale;
    const target = new THREE.Vector3(cxW, FLOOR_Y - cyW, 12);
    const e = 1 - Math.exp(-(frame.dt || 0.016) * 9);
    this.orbitCur.x += (this.orbitTarget.x - this.orbitCur.x) * e;
    this.orbitCur.y += (this.orbitTarget.y - this.orbitCur.y) * e;
    const visH = h / scale;
    const D = visH / 2 / Math.tan((FOV * Math.PI) / 360);
    const yaw = this.orbitCur.x * 0.0032;
    const pitch = clamp(this.orbitCur.y * 0.0022, -0.42, 0.5);
    const cp = Math.cos(pitch);
    const cam = this.camera;
    cam.position.set(
      target.x + Math.sin(yaw) * cp * D,
      target.y + Math.sin(pitch) * D,
      target.z + Math.cos(yaw) * cp * D,
    );
    cam.near = Math.max(5, D * 0.02);
    cam.far = D * 3 + 4000;
    cam.lookAt(target);
    cam.updateProjectionMatrix();

    // Keep the dust mostly around the chamber and slowly drifting.
    this.dust.rotation.y = Math.sin(frame.time * 0.05) * 0.01;
  }

  private getRig(subjId: number): SubjectRig {
    let rig = this.rigs.get(subjId);
    if (rig) return rig;
    const group = new THREE.Group();
    this.scene.add(group);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x15171c, toneMapped: false });
    const eyeL = new THREE.Mesh(UNIT_SPHERE, eyeMat);
    const eyeR = new THREE.Mesh(UNIT_SPHERE, eyeMat);
    eyeL.scale.setScalar(3.2);
    eyeR.scale.setScalar(3.2);
    group.add(eyeL, eyeR);
    const ice = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.iceMat);
    ice.visible = false;
    ice.renderOrder = 4;
    group.add(ice);
    const gear = new THREE.Mesh(UNIT_BOX, this.stdMat('#39424f', 0.5, 0.6));
    gear.visible = false;
    group.add(gear);
    const bubbleMat = new THREE.SpriteMaterial({ map: null as unknown as THREE.Texture, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
    const bubble = new THREE.Sprite(bubbleMat);
    bubble.visible = false;
    bubble.renderOrder = 8;
    group.add(bubble);
    rig = { group, meshes: [], eyeL, eyeR, eyeMat, ice, gear, bubble, bubbleText: '', seenAt: this.frameIndex };
    this.rigs.set(subjId, rig);
    return rig;
  }

  private partMaterial(subj: Snap3DFrame['subjects'][number], p: Snap3DPart): THREE.MeshStandardMaterial {
    const k = p.kind.toLowerCase();
    let color = subj.shirt;
    if (k.includes('head')) color = subj.skin;
    else if (k.includes('hand')) color = subj.skin;
    else if (k.includes('forearm') || k.includes('lowerarm') || k.includes('arm')) color = k.includes('upper') ? subj.shirt : subj.skin;
    else if (k.includes('foot') || k.includes('feet')) color = subj.accent;
    else if (k.includes('pelvis') || k.includes('thigh') || k.includes('shin') || k.includes('leg')) color = subj.pants;
    else if (k.includes('torso') || k.includes('chest')) color = subj.shirt;
    return this.stdMat(color, 0.68, 0.06);
  }

  private updateSubjects(frame: Snap3DFrame): void {
    const seen = new Set<number>();
    for (const subj of frame.subjects) {
      if (!subj.parts || subj.parts.length === 0) continue;
      seen.add(subj.id);
      const rig = this.getRig(subj.id);
      rig.seenAt = this.frameIndex;
      rig.group.visible = true;

      let head: Snap3DPart | null = null;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      const facing = subj.facing >= 0 ? 1 : -1;

      for (let i = 0; i < subj.parts.length; i++) {
        const p = subj.parts[i];
        let mesh = rig.meshes[i];
        if (!mesh) {
          mesh = new THREE.Mesh(UNIT_BOX, this.stdMat('#888888'));
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          rig.meshes.push(mesh);
          rig.group.add(mesh);
        }
        const k = p.kind.toLowerCase();
        const isHead = k.includes('head');
        mesh.visible = true;
        if (isHead) {
          if (mesh.geometry !== UNIT_SPHERE) mesh.geometry = UNIT_SPHERE;
        } else if (mesh.geometry !== UNIT_BOX) {
          mesh.geometry = UNIT_BOX;
        }
        mesh.material = this.partMaterial(subj, p);
        const depth = isHead ? p.w * 0.95 : k.includes('torso') ? 34 : k.includes('pelvis') ? 32 : 20;
        let z = 44;
        if (k.includes('arm')) z = 48 + p.side * 12;
        else if (k.includes('thigh') || k.includes('shin') || k.includes('leg')) z = 42 + p.side * 6;
        else if (isHead) z = 46;
        if (!subj.alive) z = 34 + (i % 3) * 6;
        mesh.position.set(p.x, FLOOR_Y - p.y, z);
        mesh.rotation.set(0, 0, -p.angle);
        if (isHead) mesh.scale.set(p.w * 1.02, p.h * 1.02, p.w * 0.95);
        else mesh.scale.set(p.w, p.h, depth);

        if (p.x - p.w < minX) minX = p.x - p.w;
        if (p.x + p.w > maxX) maxX = p.x + p.w;
        if (p.y - p.h < minY) minY = p.y - p.h;
        if (p.y + p.h > maxY) maxY = p.y + p.h;
        if (isHead) head = p;
      }
      for (let i = subj.parts.length; i < rig.meshes.length; i++) {
        const m = rig.meshes[i];
        if (m) m.visible = false;
      }

      // Eyes sit on the face, looking toward the viewer.
      if (head) {
        const a = head.angle;
        const ux = Math.cos(a);
        const uy = -Math.sin(a);
        const vx = -Math.sin(a);
        const vy = -Math.cos(a);
        const hx = head.x;
        const hy = FLOOR_Y - head.y;
        const ex = head.w * 0.2;
        const ey = -head.h * 0.04;
        const zf = 46 + head.w * 0.5 + 1.5;
        rig.eyeL.position.set(hx + ux * -ex + vx * ey, hy + uy * -ex + vy * ey, zf);
        rig.eyeR.position.set(hx + ux * ex + vx * ey, hy + uy * ex + vy * ey, zf);
        rig.eyeL.visible = true;
        rig.eyeR.visible = true;
        const panic = clamp(subj.panic, 0, 1);
        if (panic > 0.15) rig.eyeMat.color.setRGB(2.2, 0.25 + 0.25 * (1 - panic), 0.18);
        else if (subj.frozen > 0.2) rig.eyeMat.color.setRGB(0.35, 0.65, 0.9);
        else rig.eyeMat.color.setRGB(0.05, 0.055, 0.07);
        const es = 3.2 + panic * 1.9;
        rig.eyeL.scale.setScalar(es);
        rig.eyeR.scale.setScalar(es);

        // Headgear.
        this.placeGear(rig, subj, head, facing);
      } else {
        rig.eyeL.visible = false;
        rig.eyeR.visible = false;
        rig.gear.visible = false;
      }

      // Ice shell when frozen.
      const frozen = clamp(subj.frozen, 0, 1);
      if (frozen > 0.2 && isFinite(minX) && maxX > minX) {
        const cw = maxX - minX + 34;
        const ch = maxY - minY + 30;
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        rig.ice.visible = true;
        rig.ice.position.set(cx, FLOOR_Y - cy, 46);
        rig.ice.scale.set(cw, ch, 78);
        this.iceMat.opacity = 0.2 + Math.min(0.35, frozen * 0.3);
      } else {
        rig.ice.visible = false;
      }

      // Speech bubble above the head.
      if (subj.speech) {
        const tex = this.bubbleTexture(subj.speech);
        const mat = rig.bubble.material as THREE.SpriteMaterial;
        if (rig.bubbleText !== subj.speech || mat.map !== tex) {
          mat.map = tex;
          mat.needsUpdate = true;
          rig.bubbleText = subj.speech;
        }
        const hx = head ? head.x : subj.x;
        const hy = head ? FLOOR_Y - head.y : FLOOR_Y - subj.y - 150;
        rig.bubble.visible = true;
        rig.bubble.position.set(hx, hy + 78, 96);
        rig.bubble.scale.set(200, 62.5, 1);
      } else {
        rig.bubble.visible = false;
      }
    }
    for (const [id, rig] of this.rigs) {
      if (!seen.has(id) || rig.seenAt !== this.frameIndex) rig.group.visible = false;
    }
    // Drop bubble textures that have not been used for a while.
    if (this.bubbleCache.size > 70) {
      for (const [k, t] of this.bubbleCache) {
        if (!this.bubbleSeen.includes(k)) {
          t.dispose();
          this.bubbleCache.delete(k);
        }
      }
      this.bubbleSeen = this.bubbleSeen.slice(-30);
    }
  }

  private bubbleTexture(text: string): THREE.CanvasTexture {
    let t = this.bubbleCache.get(text);
    if (!t) {
      t = makeSpeechTexture(text);
      this.bubbleCache.set(text, t);
    }
    if (!this.bubbleSeen.includes(text)) {
      this.bubbleSeen.push(text);
      if (this.bubbleSeen.length > 60) this.bubbleSeen.shift();
    }
    return t;
  }

  private placeGear(rig: SubjectRig, subj: Snap3DFrame['subjects'][number], head: Snap3DPart, facing: number): void {
    const gear = (subj.gear || 'none').toLowerCase();
    if (gear === 'none' || gear === '') {
      rig.gear.visible = false;
      return;
    }
    const a = head.angle;
    const ux = Math.cos(a);
    const uy = -Math.sin(a);
    const vx = -Math.sin(a);
    const vy = -Math.cos(a);
    const hx = head.x;
    const hy = FLOOR_Y - head.y;
    const top = -head.h * 0.42;
    rig.gear.visible = true;
    rig.gear.rotation.set(0, 0, -a);
    if (gear === 'halo') {
      rig.gear.geometry = UNIT_TORUS;
      rig.gear.material = this.basicMat(2.4, 2.0, 0.7);
      rig.gear.position.set(hx + vx * (-head.h * 0.78), hy + vy * (-head.h * 0.78), 46);
      rig.gear.scale.set(head.w * 1.25, head.w * 1.25, head.w * 1.25);
    } else if (gear === 'crown') {
      rig.gear.geometry = UNIT_BOX;
      rig.gear.material = this.basicMat(2.2, 1.7, 0.45);
      rig.gear.position.set(hx + vx * top - ux * 0, hy + vy * top, 46);
      rig.gear.scale.set(head.w * 1.05, head.h * 0.34, head.w * 0.95);
    } else if (gear === 'helmet' || gear === 'cap') {
      rig.gear.geometry = UNIT_SPHERE;
      rig.gear.material = this.stdMat(gear === 'helmet' ? '#2f3a4a' : '#3c4a5e', 0.5, 0.5);
      rig.gear.position.set(hx + vx * (top - 1), hy + vy * (top - 1), 46);
      rig.gear.scale.set(head.w * 1.12, head.h * 0.78, head.w * 1.1);
    } else if (gear === 'visor' || gear === 'visorband') {
      rig.gear.geometry = UNIT_BOX;
      rig.gear.material = this.basicMat(1.7, 0.3, 0.35);
      rig.gear.position.set(hx, hy + vy * (-head.h * 0.06), 46 + head.w * 0.5 + 2.4);
      rig.gear.scale.set(head.w * 0.92, head.h * 0.24, 3);
    } else if (gear === 'rivet' || gear === 'rivets' || gear === 'bolt') {
      rig.gear.geometry = UNIT_SPHERE;
      rig.gear.material = this.stdMat('#8c96a6', 0.35, 0.85);
      rig.gear.position.set(hx, hy + vy * top, 46);
      rig.gear.scale.set(head.w * 0.5, head.h * 0.4, head.w * 0.5);
    } else if (gear === 'horns') {
      rig.gear.geometry = UNIT_CONE;
      rig.gear.material = this.stdMat('#e6e0d0', 0.5, 0.1);
      void facing;
      rig.gear.position.set(hx + vx * top, hy + vy * top, 46);
      rig.gear.scale.set(head.w * 0.7, head.h * 0.9, head.w * 0.7);
    } else {
      // Any unknown headgear: a small cap plate.
      rig.gear.geometry = UNIT_BOX;
      rig.gear.material = this.stdMat('#39424f', 0.5, 0.6);
      rig.gear.position.set(hx + vx * top, hy + vy * top, 46);
      rig.gear.scale.set(head.w * 1.0, head.h * 0.28, head.w * 0.9);
    }
  }

  private updateProps(frame: Snap3DFrame): void {
    for (const pool of this.propPools.values()) for (const m of pool) m.visible = false;
    const used = new Map<string, number>();
    for (const p of frame.props) {
      const kind = p.kind || 'crate';
      let pool = this.propPools.get(kind);
      if (!pool) {
        pool = [];
        this.propPools.set(kind, pool);
      }
      const idx = used.get(kind) ?? 0;
      used.set(kind, idx + 1);
      let mesh = pool[idx];
      if (!mesh) {
        let geo: THREE.BufferGeometry = UNIT_BOX;
        let mat: THREE.Material = this.crateMat;
        if (kind === 'crate') {
          geo = UNIT_BOX;
          mat = this.crateMat;
        } else if (kind === 'barrel') {
          geo = UNIT_CYL;
          mat = this.barrelMat;
        } else if (kind === 'glass') {
          geo = UNIT_BOX;
          mat = this.glassMat;
        } else if (kind === 'shard') {
          geo = UNIT_TETRA;
          mat = this.shardMat;
        } else {
          geo = UNIT_BOX;
          mat = this.gibMat(p.color || '#b9c1cc');
        }
        mesh = new THREE.Mesh(geo, mat);
        mesh.castShadow = kind === 'crate' || kind === 'barrel';
        mesh.receiveShadow = kind !== 'shard' && kind !== 'gib';
        pool.push(mesh);
        this.scene.add(mesh);
      }
      mesh.visible = true;
      if (kind === 'gib' && p.color) mesh.material = this.gibMat(p.color);
      const z = kind === 'glass' ? 34 : kind === 'gib' ? 58 : 46;
      mesh.position.set(p.x, FLOOR_Y - p.y, z);
      mesh.rotation.set(0, 0, -p.angle);
      if (kind === 'barrel') mesh.scale.set(p.w, p.h, p.w);
      else if (kind === 'glass') mesh.scale.set(p.w, p.h, 14);
      else if (kind === 'shard') mesh.scale.setScalar(Math.max(6, p.w));
      else mesh.scale.set(p.w, p.h, kind === 'crate' ? Math.max(20, p.w) : Math.max(8, p.w));
    }
  }

  private updateParticles(frame: Snap3DFrame): void {
    let na = 0;
    let nn = 0;
    const add = this.layers.add;
    const norm = this.layers.norm;
    for (const p of frame.particles) {
      if (p.alpha <= 0.01) continue;
      const additive = ADDITIVE_KINDS.has(p.kind);
      const layer = additive ? add : norm;
      const i = additive ? na : nn;
      if (i >= layer.cap) continue;
      if (additive) na++;
      else nn++;
      layer.pos[i * 3] = p.x;
      layer.pos[i * 3 + 1] = FLOOR_Y - p.y;
      layer.pos[i * 3 + 2] = 54 + (i % 7) * 3;
      const [r, g, b] = parseColor(p.color || '#ffffff');
      const boost = additive ? 1.55 : 0.95;
      layer.col[i * 3] = r * boost;
      layer.col[i * 3 + 1] = g * boost;
      layer.col[i * 3 + 2] = b * boost;
      layer.size[i] = Math.max(4, p.size * (p.kind === 'smoke' || p.kind === 'blood' ? 3.2 : 2.2));
      layer.alpha[i] = clamp(p.alpha, 0, 1);
    }
    for (const [layer, n] of [
      [add, na],
      [norm, nn],
    ] as Array<[ParticleLayer, number]>) {
      layer.geo.setDrawRange(0, n);
      const attrs = layer.geo.attributes;
      attrs.position.needsUpdate = true;
      attrs.aColor.needsUpdate = true;
      attrs.aSize.needsUpdate = true;
      attrs.aAlpha.needsUpdate = true;
    }
  }

  private updateShots(frame: Snap3DFrame): void {
    for (const pool of this.shotPools.values()) for (const it of pool) it.mesh.visible = false;
    const used = new Map<string, number>();
    for (const s of frame.shots) {
      const kind = s.kind || 'bolt';
      let pool = this.shotPools.get(kind);
      if (!pool) {
        pool = [];
        this.shotPools.set(kind, pool);
      }
      const idx = used.get(kind) ?? 0;
      used.set(kind, idx + 1);
      let item = pool[idx];
      if (!item) {
        let geo: THREE.BufferGeometry = UNIT_SPHERE;
        if (kind === 'bolt') geo = UNIT_BOX;
        else if (kind === 'tracer') geo = UNIT_BOX;
        else if (kind === 'rocket') geo = UNIT_CONE;
        else if (kind === 'saw') geo = UNIT_CYL;
        else if (kind === 'grenade' || kind === 'rock') geo = UNIT_SPHERE;
        const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.visible = false;
        pool.push({ mesh, mat });
        this.scene.add(mesh);
        item = { mesh, mat };
      }
      const mesh = item.mesh;
      mesh.visible = true;
      const [r, g, b] = parseColor(s.color || '#ffd27a');
      const sc = Math.max(0.3, s.scale || 1);
      let boost = 2.0;
      if (kind === 'grenade' || kind === 'rock') boost = 0.55;
      if (kind === 'rocket') boost = 1.8;
      item.mat.color.setRGB(r * boost + (kind === 'grenade' ? 0.06 : 0), g * boost, b * boost);
      mesh.position.set(s.x, FLOOR_Y - s.y, 62);
      mesh.rotation.set(0, 0, 0);
      if (kind === 'bolt' || kind === 'tracer') {
        mesh.rotation.z = -s.angle;
        mesh.scale.set(30 * sc, 3.4 * sc, 3.4 * sc);
      } else if (kind === 'rocket') {
        mesh.rotation.z = -s.angle - Math.PI / 2;
        mesh.scale.set(16 * sc, 34 * sc, 16 * sc);
      } else if (kind === 'saw') {
        mesh.rotation.x = Math.PI / 2;
        mesh.rotation.z = -s.angle;
        mesh.scale.set(46 * sc, 5, 46 * sc);
      } else if (kind === 'plasma') {
        mesh.scale.setScalar(20 * sc);
      } else if (kind === 'grenade') {
        mesh.scale.setScalar(18 * sc);
      } else {
        mesh.scale.setScalar(22 * sc);
      }
    }
  }

  private updateImpact(frame: Snap3DFrame): void {
    const f = frame.impact;
    if (!f) {
      this.impactRing.visible = false;
      this.impactRing2.visible = false;
      this.impactGlow.visible = false;
      return;
    }
    const t = clamp(f.t, 0, 1);
    const x = f.x;
    const y = FLOOR_Y - f.y;
    const power = clamp(f.power || 1, 0.6, 2.2);
    const fade = Math.pow(1 - t, 1.3);
    this.impactRing.visible = true;
    this.impactRing.position.set(x, y, 78);
    const r1 = (30 + 230 * t) * power;
    this.impactRing.scale.set(r1, r1, r1);
    (this.impactRing.material as THREE.MeshBasicMaterial).opacity = fade;
    this.impactRing2.visible = t > 0.12;
    const t2 = clamp((t - 0.12) / 0.88, 0, 1);
    const r2 = (20 + 300 * t2) * power;
    this.impactRing2.position.set(x, y, 80);
    this.impactRing2.scale.set(r2, r2, r2);
    (this.impactRing2.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - t2, 1.6) * 0.85;
    this.impactGlow.visible = true;
    this.impactGlow.position.set(x, y, 84);
    const gs = (120 + 260 * t) * power * 1.8;
    this.impactGlow.scale.set(gs, gs, 1);
    (this.impactGlow.material as THREE.SpriteMaterial).opacity = Math.pow(1 - t, 2.2);
  }

  private updateCursor(frame: Snap3DFrame): void {
    const inside = frame.cursor.inside && !frame.paused;
    this.reticle.visible = inside;
    this.laserLine.visible = inside;
    if (!inside) return;
    const x = frame.cursor.x;
    const y = FLOOR_Y - frame.cursor.y;
    this.reticle.position.set(x, y, 88);
    const pos = this.laserGeo.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    arr[0] = 1180;
    arr[1] = FLOOR_Y - 892;
    arr[2] = 96;
    arr[3] = x;
    arr[4] = y;
    arr[5] = 86;
    pos.needsUpdate = true;
    this.laserGeo.computeBoundingSphere();
    const fade = 0.5 + 0.12 * Math.sin(frame.time * 6);
    (this.laserLine.material as THREE.LineBasicMaterial).opacity = fade;
  }

  private disposeObject(root: THREE.Object3D): void {
    const shared = new Set<unknown>([
      this.darkMetal, this.midMetal, this.crateMat, this.barrelMat, this.glassMat, this.shardMat, this.iceMat, this.hazardStripMat, this.flashMat, this.reticleMat,
      ...this.stdMats.values(), ...this.basicMats.values(), ...this.gibMats.values(),
    ]);
    const sharedTex = new Set<unknown>([this.glowTex, this.hazardTex, this.floorTex, this.woodTex, this.barrelTex, this.wallTex]);
    const sharedGeo = new Set<unknown>([UNIT_BOX, UNIT_SPHERE, UNIT_TORUS, UNIT_CYL, UNIT_CONE, UNIT_CAPSULE, UNIT_TETRA, UNIT_PLANE]);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry && !sharedGeo.has(mesh.geometry)) mesh.geometry.dispose();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const disposeMat = (m: THREE.Material) => {
        if (shared.has(m)) return;
        const map = (m as THREE.MeshStandardMaterial).map as THREE.Texture | null | undefined;
        if (map && !sharedTex.has(map)) map.dispose();
        m.dispose?.();
      };
      if (Array.isArray(mat)) mat.forEach(disposeMat);
      else if (mat) disposeMat(mat);
    });
  }
}

/** Creates the 3D view and its hidden canvas inside `host`. Returns a safe no-op stub when WebGL is missing. */
export function createView3D(host: HTMLElement): View3D {
  if (!isWebGL3DSupported()) {
    return {
      setVisible() {},
      setMap() {},
      render() {},
      orbitBy() {},
      resetOrbit() {},
      dispose() {},
    };
  }
  try {
    return new ThreeView(host);
  } catch (err) {
    console.warn('[3D view] Could not start the 3D view. Staying in 2D.', err);
    return {
      setVisible() {},
      setMap() {},
      render() {},
      orbitBy() {},
      resetOrbit() {},
      dispose() {},
    };
  }
}
