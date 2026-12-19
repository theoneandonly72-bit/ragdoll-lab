import type * as Matter from 'matter-js';

export interface Palette {
  name: string;
  skin: string;
  skinShade: string;
  hair: string;
  suit: string;
  pants: string;
  pantsDark: string;
  boots: string;
  accent: string;
}

export const PALETTES: Palette[] = [
  {
    name: 'Tangerine',
    skin: '#f1bc8e',
    skinShade: '#cf9065',
    hair: '#3a2a21',
    suit: '#e8823a',
    pants: '#cf6a25',
    pantsDark: '#a8501a',
    boots: '#242832',
    accent: '#ffe0b8',
  },
  {
    name: 'Teal',
    skin: '#c98f66',
    skinShade: '#a36a44',
    hair: '#1d1b1c',
    suit: '#2f9d97',
    pants: '#23827e',
    pantsDark: '#19635f',
    boots: '#242932',
    accent: '#c4f4ec',
  },
  {
    name: 'Mustard',
    skin: '#915d3e',
    skinShade: '#6f442a',
    hair: '#151313',
    suit: '#e0b83f',
    pants: '#c39a2a',
    pantsDark: '#96741c',
    boots: '#262a33',
    accent: '#fff1b8',
  },
  {
    name: 'Cobalt',
    skin: '#f2c6a0',
    skinShade: '#d09a72',
    hair: '#7c5128',
    suit: '#4f82e0',
    pants: '#3b6bc4',
    pantsDark: '#2a5099',
    boots: '#232834',
    accent: '#d6e4ff',
  },
  {
    name: 'Orchid',
    skin: '#b97a56',
    skinShade: '#935b3c',
    hair: '#2c1d1d',
    suit: '#d45b8e',
    pants: '#b64476',
    pantsDark: '#8a3159',
    boots: '#242830',
    accent: '#ffd6e7',
  },
  {
    name: 'Violet',
    skin: '#e8b58f',
    skinShade: '#c18a64',
    hair: '#a8432f',
    suit: '#8465d6',
    pants: '#6b4fc0',
    pantsDark: '#4e3896',
    boots: '#262935',
    accent: '#e4d8ff',
  },
];

export type PartKind = 'head' | 'torso' | 'pelvis' | 'upperArm' | 'lowerArm' | 'thigh' | 'shin';

export const PART_HP: Record<PartKind, number> = {
  head: 55,
  torso: 160,
  pelvis: 85,
  upperArm: 46,
  lowerArm: 34,
  thigh: 58,
  shin: 42,
};

export const PART_SHAPE: Record<PartKind, { w: number; h: number; radius: number }> = {
  head: { w: 35, h: 35, radius: 17.5 },
  torso: { w: 34, h: 58, radius: 10 },
  pelvis: { w: 32, h: 20, radius: 7 },
  upperArm: { w: 12.5, h: 36, radius: 6.2 },
  lowerArm: { w: 11, h: 34, radius: 5.5 },
  thigh: { w: 15, h: 42, radius: 7 },
  shin: { w: 13, h: 40, radius: 6.5 },
};

export type DummyKind =
  | 'normal'
  | 'police'
  | 'hostile'
  | 'big'
  | 'titan'
  | 'ninja'
  | 'bomber'
  | 'robot'
  | 'mech'
  | 'drone'
  | 'cyborg'
  | 'revenant'
  | 'rogue'
  | 'squad';

/** Robot frames: metal bodies with sparks and oil instead of blood. */
export function isRobotKind(kind: DummyKind): boolean {
  return kind === 'robot' || kind === 'mech' || kind === 'drone';
}

/** Drones blow up when they go down, like Bombers. */
export function isExplosiveKind(kind: DummyKind): boolean {
  return kind === 'bomber' || kind === 'drone';
}

export interface DummyTypeDef {
  id: DummyKind;
  name: string;
  blurb: string;
  tint: string;
  /** Health and part HP multiplier. */
  healthMul: number;
  /** Body and drawing scale. */
  scale: number;
  /** Walking speed multiplier. */
  speedMul: number;
  /** Extra density on top of the larger volume. */
  densityMul: number;
}

export const DUMMY_TYPES: DummyTypeDef[] = [
  {
    id: 'normal',
    name: 'Normal',
    blurb: 'Balanced test subject.',
    tint: '#f5a93b',
    healthMul: 1,
    scale: 1,
    speedMul: 1,
    densityMul: 1,
  },
  {
    id: 'police',
    name: 'Police',
    blurb: 'Tough. Breaks up fights.',
    tint: '#5d9bff',
    healthMul: 1.35,
    scale: 1.04,
    speedMul: 1.12,
    densityMul: 1.08,
  },
  {
    id: 'hostile',
    name: 'Hostile',
    blurb: 'Picks fights with others.',
    tint: '#ff6a55',
    healthMul: 0.95,
    scale: 1,
    speedMul: 1.2,
    densityMul: 1,
  },
  {
    id: 'big',
    name: 'Big',
    blurb: 'Huge, heavy and hard to knock down.',
    tint: '#9c8cff',
    healthMul: 2.3,
    scale: 1.32,
    speedMul: 0.74,
    densityMul: 1.3,
  },
  {
    id: 'titan',
    name: 'Titan',
    blurb: 'Colossal armored boss. Very tough.',
    tint: '#ffcf5a',
    healthMul: 4.2,
    scale: 1.5,
    speedMul: 0.62,
    densityMul: 1.45,
  },
  {
    id: 'ninja',
    name: 'Ninja',
    blurb: 'Very fast and hard to hit. Lightly built.',
    tint: '#5fe6d4',
    healthMul: 0.8,
    scale: 0.96,
    speedMul: 1.65,
    densityMul: 0.88,
  },
  {
    id: 'bomber',
    name: 'Bomber',
    blurb: 'Explodes when defeated. Keep your distance.',
    tint: '#ff9a3d',
    healthMul: 1.2,
    scale: 1.08,
    speedMul: 0.9,
    densityMul: 1.04,
  },
  {
    id: 'robot',
    name: 'Rust-Bot',
    blurb: 'Metal frame. Sparks instead of blood. Immune to bleeding.',
    tint: '#8fb4c9',
    healthMul: 1.5,
    scale: 1,
    speedMul: 1.04,
    densityMul: 1.16,
  },
  {
    id: 'mech',
    name: 'War Mech',
    blurb: 'Heavy armored robot with a glowing core. Very tough.',
    tint: '#ff7a5a',
    healthMul: 3.6,
    scale: 1.4,
    speedMul: 0.68,
    densityMul: 1.5,
  },
  {
    id: 'drone',
    name: 'Tick Drone',
    blurb: 'Small, fast robot that blows up when it goes down.',
    tint: '#ffd24a',
    healthMul: 0.65,
    scale: 0.82,
    speedMul: 1.55,
    densityMul: 0.86,
  },
  {
    id: 'cyborg',
    name: 'Cyborg',
    blurb: 'Half human, half machine. Fast and tough, with a steel arm.',
    tint: '#a7e3ff',
    healthMul: 1.8,
    scale: 1.06,
    speedMul: 1.24,
    densityMul: 1.1,
  },
  {
    id: 'revenant',
    name: 'Revenant',
    blurb: 'Will not stay down. Gets back up a few seconds after it falls. Remove the head or erase it to stop it.',
    tint: '#8ff0c8',
    healthMul: 1.5,
    scale: 1.04,
    speedMul: 1.08,
    densityMul: 1.08,
  },
];

/** Raid-only fighters. They never show in the spawn bar. */
export const RAID_DUMMY_TYPES: DummyTypeDef[] = [
  {
    id: 'rogue',
    name: 'Rogue',
    blurb: 'Escaped test subject with a pipe.',
    tint: '#ff6a3d',
    healthMul: 1,
    scale: 1.02,
    speedMul: 1.12,
    densityMul: 1,
  },
  {
    id: 'squad',
    name: 'Special forces',
    blurb: 'Armored operator with a rifle.',
    tint: '#63d8ff',
    healthMul: 5,
    scale: 1.06,
    speedMul: 1.2,
    densityMul: 1.15,
  },
];

export const DUMMY_TYPE_BY_ID: Record<DummyKind, DummyTypeDef> = [...DUMMY_TYPES, ...RAID_DUMMY_TYPES].reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<DummyKind, DummyTypeDef>,
);

/** Fixed uniform palettes for the special dummy types. */
export const POLICE_PALETTE: Palette = {
  name: 'Police',
  skin: '#e9b58a',
  skinShade: '#c38c62',
  hair: '#2a211c',
  suit: '#2f528f',
  pants: '#1f3258',
  pantsDark: '#14223f',
  boots: '#15181f',
  accent: '#ffd76a',
};

export const HOSTILE_PALETTE: Palette = {
  name: 'Hostile',
  skin: '#d99b73',
  skinShade: '#ad714c',
  hair: '#171416',
  suit: '#3b3a45',
  pants: '#4d4636',
  pantsDark: '#332e23',
  boots: '#1a1c22',
  accent: '#ff8a5a',
};

export const BIG_PALETTE: Palette = {
  name: 'Big',
  skin: '#e2ac84',
  skinShade: '#b98058',
  hair: '#2c1f2e',
  suit: '#6a54c6',
  pants: '#4c3d98',
  pantsDark: '#352a6e',
  boots: '#1d2030',
  accent: '#e2d6ff',
};

export const TITAN_PALETTE: Palette = {
  name: 'Titan',
  skin: '#c7b299',
  skinShade: '#93816e',
  hair: '#2a2d35',
  suit: '#4a5366',
  pants: '#353d4d',
  pantsDark: '#242a36',
  boots: '#181c24',
  accent: '#ffc24a',
};

export const NINJA_PALETTE: Palette = {
  name: 'Ninja',
  skin: '#d9a47c',
  skinShade: '#b07c58',
  hair: '#12141a',
  suit: '#1d2738',
  pants: '#162030',
  pantsDark: '#0d1420',
  boots: '#0b0f16',
  accent: '#5fe6d4',
};

export const BOMBER_PALETTE: Palette = {
  name: 'Bomber',
  skin: '#e0a67c',
  skinShade: '#b67b54',
  hair: '#241b18',
  suit: '#b24a2a',
  pants: '#4c2c26',
  pantsDark: '#33201c',
  boots: '#1b1a1c',
  accent: '#ffb347',
};

export const ROBOT_PALETTE: Palette = {
  name: 'Rust-Bot',
  skin: '#9aa9b8',
  skinShade: '#61707f',
  hair: '#3f4a56',
  suit: '#5e7183',
  pants: '#46566a',
  pantsDark: '#2f3c4c',
  boots: '#1c2430',
  accent: '#7fe3ff',
};

export const MECH_PALETTE: Palette = {
  name: 'War Mech',
  skin: '#8b939c',
  skinShade: '#555d66',
  hair: '#363c44',
  suit: '#4d5560',
  pants: '#3a4049',
  pantsDark: '#262b32',
  boots: '#181c22',
  accent: '#ff6a4a',
};

export const DRONE_PALETTE: Palette = {
  name: 'Tick Drone',
  skin: '#e6c25a',
  skinShade: '#a8872f',
  hair: '#3c3a30',
  suit: '#b7953a',
  pants: '#7e672c',
  pantsDark: '#57471e',
  boots: '#2a2620',
  accent: '#ffe27a',
};

export const CYBORG_PALETTE: Palette = {
  name: 'Cyborg',
  skin: '#d8a581',
  skinShade: '#aa7854',
  hair: '#1c2028',
  suit: '#3d4f66',
  pants: '#2b3848',
  pantsDark: '#1c2532',
  boots: '#141a22',
  accent: '#9fe6ff',
};

export const REVENANT_PALETTE: Palette = {
  name: 'Revenant',
  skin: '#cfe4d8',
  skinShade: '#8fa89c',
  hair: '#1d2b2c',
  suit: '#28595a',
  pants: '#1c3f44',
  pantsDark: '#122a2f',
  boots: '#0e1a1d',
  accent: '#8ff0c8',
};

export const ROGUE_PALETTE: Palette = {
  name: 'Rogue',
  skin: '#e3a87d',
  skinShade: '#b87c54',
  hair: '#2b1c18',
  suit: '#e86a2c',
  pants: '#b84a1f',
  pantsDark: '#843316',
  boots: '#1b1d24',
  accent: '#ffd08a',
};

export const SQUAD_PALETTE: Palette = {
  name: 'Special forces',
  skin: '#d7a27c',
  skinShade: '#aa7652',
  hair: '#1c2028',
  suit: '#27384d',
  pants: '#1b2839',
  pantsDark: '#111b28',
  boots: '#0d1118',
  accent: '#63d8ff',
};

export interface RagdollPart {
  /** Unique name inside a ragdoll, e.g. "torso", "upperArmL". */
  name: string;
  kind: PartKind;
  side: -1 | 0 | 1;
  body: Matter.Body;
  ragdoll: Ragdoll;
  hp: number;
  maxHp: number;
  detached: boolean;
}

export interface SpeechBubble {
  text: string;
  /** Seconds left on screen. */
  life: number;
  maxLife: number;
}

export interface Ragdoll {
  id: number;
  parts: RagdollPart[];
  constraints: Map<string, Matter.Constraint>;
  alive: boolean;
  health: number;
  maxHealth: number;
  bleed: number;
  bleedAcc: number;
  burn: number;
  frozen: number;
  char: number;
  hurtTimer: number;
  deadTime: number;
  causeOfDeath: string;
  palette: Palette;
  bloodiness: number;
  impactCooldown: number;
  removed: boolean;
  /** 0..1 strength of the standing controller. 0 means fully limp. */
  balance: number;
  /** Seconds before a ragdoll can balance again after a hit or a grab. */
  stagger: number;
  /** Where the feet stand while balanced. */
  rootX: number;
  /** Support surface height under the feet while balanced. */
  rootY: number;
  /** Random phase for idle sway. */
  standPhase: number;
  /** Electric shock timer (visual twitch / sparking). */
  shock: number;
  /** Seconds left lying limp before the subject starts to get up. */
  downTimer: number;
  /** Current speech bubble, or null when silent. */
  speech: SpeechBubble | null;
  /** Walk direction: -1 left, 0 stand still, 1 right. */
  walkDir: -1 | 0 | 1;
  /** Seconds until the next walk or idle choice. */
  walkTimer: number;
  /** Stride cycle phase in radians. */
  walkPhase: number;
  /** 0..1 blend for the walk animation. */
  walkAmt: number;
  /** Seconds until this subject tries to chat with a neighbor. */
  chatTimer: number;
  /** Subject id this subject looks at while talking (0 = none). */
  talkWithId: number;
  /** Seconds before this subject can speak again. */
  voiceCooldown: number;
  /** Panic expression timer (wide eyes, open mouth while grabbed). */
  panic: number;
  /** Dummy type chosen in the Dummy Spawner. */
  kind: DummyKind;
  /** Drawing and body scale (1 for normal dummies, more for big ones). */
  scale: number;
  /** Seconds before this dummy can shove another dummy again. */
  attackCooldown: number;
  /** Destination x for a stroll. null means no goal. */
  walkGoal: number | null;
  /** Seconds to wait after walking into an obstacle or another dummy. */
  blockedTimer: number;
  /** Raid fighter team. Normal sandbox subjects have no faction. */
  faction?: 'rogue' | 'squad';
  /** Rogue goal position near the weapon arm. */
  raidSlotX?: number;
  /** Aim angle for squad rifles and facing during a raid. */
  aimAngle?: number;
  /** Acid corrosion timer: green goo eats the frame over time. */
  acid: number;
  /** Neck blood spurt timer after the head is torn off. */
  spurt: number;
  /** Revenant: simulation time when it gets back up. 0 means it stays down. */
  reviveAt: number;
  /** Seconds left of the shocked witness pose after another dummy dies. */
  witness: number;
  /** World point of the thing that scared this dummy (body, blast, rift). */
  fearX: number;
  fearY: number;
  /** 0..1 runaway dread: sprinting, arms up, screaming. */
  dread: number;
  /** Seconds left of passing panic on to nearby dummies. */
  panicSpread: number;
  /** 0..1 blast flinch, used by the shield-face pose. */
  flinch: number;
}

export interface Rocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  life: number;
  age: number;
  trailAcc: number;
  seed: number;
}

export interface Bolt {
  points: Array<{ x: number; y: number }>;
  life: number;
  maxLife: number;
  width: number;
  seed: number;
}

export interface Prop {
  kind: 'crate' | 'barrel';
  body: Matter.Body;
  hp: number;
  maxHp: number;
  alive: boolean;
  seed: number;
  burn: number;
  char: number;
}

export interface GlassPane {
  id: number;
  body: Matter.Body;
  x: number;
  y: number;
  w: number;
  h: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  seed: number;
}

export interface Grenade {
  body: Matter.Body;
  fuse: number;
  fuseMax: number;
  seed: number;
  /** Blast radius and power. Defaults to a normal grenade when missing. */
  radius?: number;
  power?: number;
  /** Small bomblet from the Cluster Bomb. Draws smaller. */
  mini?: boolean;
  /** Proximity mine dropped by the Mines tool. */
  mine?: boolean;
  /** Seconds before a mine arms. */
  arm?: number;
  /** Cryo Bomb: freezes targets in a wide area instead of blowing up. */
  cryo?: boolean;
  /** EMP Charge: bursts into an electric pulse that stuns targets in a wide area. */
  emp?: boolean;
}

export interface Shard {
  body: Matter.Body;
  life: number;
  maxLife: number;
  size: number;
  seed: number;
}

export type GibKind = 'skull' | 'brain' | 'meat' | 'eye' | 'gear' | 'plate' | 'bolt';

/** Loose gore piece with its own physics body: skull chips, brains, gears. */
export interface Gib {
  body: Matter.Body;
  kind: GibKind;
  size: number;
  life: number;
  maxLife: number;
  seed: number;
  color: string;
}

export type Meta =
  | { type: 'part'; part: RagdollPart }
  | { type: 'prop'; prop: Prop }
  | { type: 'glass'; glass: GlassPane }
  | { type: 'grenade'; grenade: Grenade }
  | { type: 'shard'; shard: Shard }
  | { type: 'gib'; gib: Gib }
  | { type: 'static'; staticKind: 'ground' | 'wall' | 'platform' };

export function setMeta(body: Matter.Body, meta: Meta): void {
  const plugin = body.plugin as Record<string, unknown>;
  plugin.meta = meta;
}

export function getMeta(body: Matter.Body): Meta | undefined {
  return (body.plugin as Record<string, unknown> | undefined)?.meta as Meta | undefined;
}
