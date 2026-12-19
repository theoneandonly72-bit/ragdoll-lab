/**
 * Shared types for the 3D view. The 2D game builds a plain snapshot every frame;
 * the 3D renderer (three-d.ts) only reads it and draws the same simulation in 3D.
 */

export interface Snap3DPart {
  x: number;
  y: number;
  angle: number;
  /** Part kind: head, torso, pelvis, upperArm, lowerArm, thigh, shin, etc. */
  kind: string;
  /** Body size in world pixels. */
  w: number;
  h: number;
  color: string;
  /** Head / hand / foot hints for prop sizing. */
  side: number;
  detached: boolean;
}

export interface Snap3DSubject {
  id: number;
  x: number;
  y: number;
  alive: boolean;
  /** Facing: 1 looks right, -1 looks left. */
  facing: number;
  skin: string;
  shirt: string;
  pants: string;
  accent: string;
  /** 0..1 frozen solid. */
  frozen: number;
  /** 0..1 alarm / panic. */
  panic: number;
  /** 0..1 how dead / limp: 0 upright, 1 limp. */
  limp: number;
  /** Headgear style of the dummy kind: 'helmet' | 'cap' | 'crown' | 'rivet' | 'horns' | 'visor' | 'halo' | 'none'. */
  gear: string;
  parts: Snap3DPart[];
  /** Current speech line, if any. */
  speech: string | null;
}

export interface Snap3DProp {
  x: number;
  y: number;
  angle: number;
  w: number;
  h: number;
  kind: 'crate' | 'barrel' | 'glass' | 'shard' | 'gib';
  /** 1 = full health, 0..1 = damaged. */
  hp: number;
  color?: string;
}

export interface Snap3DParticle {
  x: number;
  y: number;
  size: number;
  color: string;
  alpha: number;
  /** 'spark' | 'smoke' | 'blood' | 'fire' | 'glow' | 'ice' | 'glass' | 'dust' | 'ring' */
  kind: string;
}

export interface Snap3DShot {
  x: number;
  y: number;
  /** 'bolt' | 'rocket' | 'grenade' | 'plasma' | 'saw' | 'tracer' | 'rock' */
  kind: string;
  color: string;
  scale: number;
  angle: number;
}

export interface Snap3DImpact {
  x: number;
  y: number;
  /** 0..1 progress of the impact frame. */
  t: number;
  power: number;
}

export interface Snap3DFrame {
  /** Seconds since the page started drawing (for gentle camera drift and flicker). */
  time: number;
  dt: number;
  mapId: string;
  mapName: string;
  accent: string;
  platforms: Array<{ left: number; right: number; top: number; thick: number }>;
  subjects: Snap3DSubject[];
  props: Snap3DProp[];
  particles: Snap3DParticle[];
  shots: Snap3DShot[];
  /** 2D camera: world point (x, y) appears at screen originX + (x - cam.x + shakeX) * scale. */
  cam: { x: number; y: number; zoom: number };
  originX: number;
  originY: number;
  scale: number;
  shakeX: number;
  shakeY: number;
  /** World-space cursor, for the aiming laser / reticle glow. */
  cursor: { x: number; y: number; inside: boolean };
  /** World-space hit point of the latest impact frame, or null. */
  impact: Snap3DImpact | null;
  /** 0..1 screen white flash (large explosions, event beams). */
  flash: number;
  /** 0..1 dim for pause / event. */
  dim: number;
  paused: boolean;
  /** Active live event phase light tint (hex) or null. */
  eventTint: string | null;
}

/** Renderer-independent 3D view contract. */
export interface View3D {
  setVisible(visible: boolean): void;
  setMap(map: { id: string; name: string; accent: string; platforms: Array<{ left: number; right: number; top: number; thick: number }> }): void;
  render(frame: Snap3DFrame): void;
  /** Orbit offset from dragging with the right mouse button (pixels). */
  orbitBy(dx: number, dy: number): void;
  resetOrbit(): void;
  dispose(): void;
}
