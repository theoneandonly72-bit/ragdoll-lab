import Matter from 'matter-js';
import { SoundEngine } from './audio';
import { buildBackdrop, WORLD_W, WORLD_H, FLOOR_Y, CHAMBER } from './scene';
import { MAPS, getMap } from './maps';
import type { MapId, MapPlatform } from './maps';
import { ParticleSystem, drawParticles } from './particles';
import { TOOL_BY_ID } from './tools';
import type { GunSpec, ToolDef, ToolId } from './tools';
import {
  drawArm,
  drawBarrel,
  drawCrate,
  drawGlassPane,
  drawGrenade,
  drawRagdoll,
  drawRagdollXray,
  drawShard,
  ARM_LENGTHS,
  ARM_PIVOT,
} from './draw';
import type { ArmState } from './draw';
import { createView3D, isWebGL3DSupported } from './three-d';
import type { Snap3DFrame, Snap3DPart, Snap3DProp, Snap3DShot, Snap3DSubject, View3D } from './view3d';
import {
  BIG_PALETTE,
  BOMBER_PALETTE,
  CYBORG_PALETTE,
  DRONE_PALETTE,
  DUMMY_TYPE_BY_ID,
  HOSTILE_PALETTE,
  MECH_PALETTE,
  NINJA_PALETTE,
  PALETTES,
  PART_HP,
  PART_SHAPE,
  POLICE_PALETTE,
  REVENANT_PALETTE,
  ROBOT_PALETTE,
  ROGUE_PALETTE,
  SQUAD_PALETTE,
  TITAN_PALETTE,
  getMeta,
  isExplosiveKind,
  isRobotKind,
  setMeta,
} from './types';
import { TRIAL_STATS, emptyTrialCounts } from './trials';
import type { TrialCounts, TrialDef, TrialState, TrialStat } from './trials';
import { emptyCareerStats } from './badges';
import type { CareerStats } from './badges';
import { LOCKDOWN_BREAK, LOCKDOWN_SPAWN_X, LOCKDOWN_WAVES, lockdownKillScore, lockdownPlan } from './lockdown';
import type { LockdownState, LockdownStatus } from './lockdown';
import {
  RAID_ARM_MAX,
  RAID_ARM_X,
  RAID_ARM_Y,
  RAID_CHANCE,
  RAID_CHECK_FIRST,
  RAID_CHECK_NEXT,
  RAID_DOOR,
  RAID_DOOR_TIME,
  RAID_DOOR_W,
  RAID_RETURN_TIME,
  RAID_ROGUE_SLOTS,
  RAID_ROGUE_TIMES,
  RAID_SQUAD_ENTRIES,
  ROGUE_ARM_LINES,
  ROGUE_LINES,
  SQUAD_LINES,
  SQUAD_WIN_LINES,
} from './raid';
import type { RaidFaction, RaidPhase, RaidResult, RaidState } from './raid';
import type {
  Bolt,
  DummyKind,
  DummyTypeDef,
  Gib,
  GibKind,
  GlassPane,
  Grenade,
  Meta,
  Palette,
  PartKind,
  Prop,
  Ragdoll,
  RagdollPart,
  Rocket,
  Shard,
} from './types';
import { TAU, clamp, rand, closestOnSegment, rayBody } from './geometry';

const STEP = 1000 / 60;
const FEET_OFFSET = 114;
const MAX_ZOOM = 2.4;
/** How far outside a body the Grab tool still picks it up, in world units. */
const GRAB_TOLERANCE = 34;
/** Simulation speed while slow motion is on. */
const SLOWMO_SCALE = 0.35;

// Standing pose: [offset x, offset y, position weight, angle weight].
const POSE: Record<string, [number, number, number, number]> = {
  torso: [0, -115, 1, 1.25],
  head: [0, -161, 0.75, 0.85],
  pelvis: [0, -80, 1, 1.05],
  upperArmL: [-23, -120, 0.22, 0.16],
  lowerArmL: [-23, -86, 0.15, 0.12],
  upperArmR: [23, -120, 0.22, 0.16],
  lowerArmR: [23, -86, 0.15, 0.12],
  thighL: [-9, -58, 0.95, 0.9],
  shinL: [-9, -21, 1, 1],
  thighR: [9, -58, 0.95, 0.9],
  shinR: [9, -21, 1, 1],
};

// Kneeling pose the subject pushes up from at the start of a get-up:
// [offset x, offset y, position weight, angle weight, target angle].
const DOWN: Record<string, [number, number, number, number, number]> = {
  torso: [12, -46, 0.9, 1, 0.72],
  head: [40, -66, 0.6, 0.75, 0.25],
  pelvis: [-2, -17, 0.95, 0.95, 0.1],
  upperArmL: [30, -40, 0.2, 0.14, -0.9],
  lowerArmL: [44, -14, 0.16, 0.12, -1.35],
  upperArmR: [36, -42, 0.2, 0.14, -0.8],
  lowerArmR: [52, -14, 0.16, 0.12, -1.35],
  thighL: [-4, -14, 0.85, 0.85, 1.35],
  shinL: [-28, -8, 0.9, 0.9, 1.52],
  thighR: [8, -14, 0.85, 0.85, 1.35],
  shinR: [-16, -8, 0.9, 0.9, 1.52],
};

interface ClusterShell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  age: number;
  seed: number;
}

/** Pending Orbital Strike: a targeting marker that turns into a meteor. */
interface MeteorStrike {
  x: number;
  y: number;
  timer: number;
  total: number;
  seed: number;
}

/** Black hole orb thrown by the Singularity special item. */
interface Singularity {
  x: number;
  y: number;
  timer: number;
  total: number;
  seed: number;
}

/** Plasma bolt flying toward a target. Bursts on first contact. */
interface PlasmaShot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  seed: number;
}

/** Spinning saw disc launched by the Sawblade tool. Ricochets off walls and decks. */
interface Sawblade {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  life: number;
  seed: number;
  /** Per-ragdoll hit cooldown so one pass cuts a dummy only once. */
  hit: Map<number, number>;
}

/** Auto-turret deployed by the Sentry Turret tool. */
interface SentryTurret {
  x: number;
  y: number;
  angle: number;
  life: number;
  maxLife: number;
  cooldown: number;
  recoil: number;
  flash: number;
  targetId: number;
  age: number;
  seed: number;
}

/** Returning tri-blade thrown by the Boomerang tool. */
interface Boomerang {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  state: 'out' | 'back';
  age: number;
  hit: Map<number, number>;
  seed: number;
}

/** Homing micro-missile from the Swarm Pod. */
interface SwarmMissile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  life: number;
  targetId: number;
  retarget: number;
  trailAcc: number;
  seed: number;
}

const WITNESS_LINES = ['NO!', 'Oh god, no!', 'He is down!', 'Somebody help!', 'Not again!', 'I saw nothing!', 'Stay back!', 'Mama!'];
const WITNESS_ROBOT_LINES = ['UNIT LOST.', 'ERROR. ERROR.', 'SUBJECT OFFLINE.', 'ALERT. ALERT.'];
const BLAST_LINES = ['WHAT WAS THAT?!', 'MY EARS!', 'INCOMING!', 'GET DOWN!', 'AAAH!', 'KABOOM?!', 'I want my mum.'];
const PANIC_LINES = ['AAAAH!', 'HELP!', 'RUN!', 'GET ME OUT!', 'NO NO NO!', 'SAVE ME!', 'LET ME OUT!'];
const TURRET_LINES = ['THAT THING IS SHOOTING!', 'GET IT OFF ME!', 'WHO ARMED THAT?!', 'NOT FAIR!'];

/** Live electric floor grates: quiet, warning flicker, then a short zap. */
const SHOCK_PERIOD = 4.2;
const SHOCK_ACTIVE = 0.55;

type BloodPool = { x: number; y: number; r: number; cap: number; seed: number };

/** Comic freeze-frame shown on heavy hits. All fields are in real time. */
interface ImpactFrame {
  x: number;
  y: number;
  timer: number;
  duration: number;
  power: number;
  seed: number;
  /** Comic sound-effect word for heavy hits, or null. */
  word: string | null;
}

export interface Stats {
  subjects: number;
  alive: number;
  props: number;
}

export type Quality = 'auto' | 'low' | 'medium' | 'high';
export type DetailQuality = 'low' | 'medium' | 'high';

export interface GameSettings {
  gore: boolean;
  impactFrames: boolean;
  xray: boolean;
  sound: boolean;
  music: boolean;
  shake: boolean;
  quality: Quality;
}

/** Auto graphics ladder: lower steps cut resolution first, then detail and physics cost. */
const AUTO_STEPS: Array<{ tier: DetailQuality; scale: number }> = [
  { tier: 'high', scale: 1 },
  { tier: 'high', scale: 0.84 },
  { tier: 'medium', scale: 1 },
  { tier: 'medium', scale: 0.84 },
  { tier: 'low', scale: 1 },
  { tier: 'low', scale: 0.8 },
];

/** Cryo Vault freezing vents: quiet, warning, then a short freezing blast. */
const CRYO_PERIOD = 7;
const CRYO_ACTIVE = 1.25;
const CRYO_TOPS = ['So cold!', 'I cannot move!', 'Ice! Ice! Ice!', 'Who left the freezer open?'];

/** Frame budget for Auto graphics: step down above the slow line and up below the fast line. */
const AUTO_SLOW_MS = 19.5;
const AUTO_FAST_MS = 17.2;
const AUTO_STEP_DOWN_SEC = 1.5;
const AUTO_STEP_UP_SEC = 6;

export interface GameCallbacks {
  onStats?: (stats: Stats) => void;
  onCamera?: (zoom: number) => void;
  /** Live Lab Trial state, or null when no trial is running. */
  onTrial?: (state: TrialState | null) => void;
  /** Lifetime action totals, throttled while actions keep happening. */
  onCareer?: (career: CareerStats) => void;
  /** Live Lockdown state, or null when Lockdown is not active. */
  onLockdown?: (state: LockdownState | null) => void;
  /** Live Bay 07 raid state, or null when no raid is running. */
  onRaid?: (state: RaidState | null) => void;
  /** Smoothed frames per second, sent about twice a second. */
  onFps?: (fps: number) => void;
}

interface RayHit {
  body: Matter.Body;
  t: number;
  x: number;
  y: number;
}

interface Tracer {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
  width: number;
  color: string;
  /** Long glowing beam (railgun). */
  beam?: boolean;
}

interface Slash {
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  x2: number;
  y2: number;
  life: number;
  maxLife: number;
}

interface PendingExplosion {
  x: number;
  y: number;
  radius: number;
  power: number;
  delay: number;
}

interface SwordDrag {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  down: boolean;
}

type DamageSource =
  | 'bullet'
  | 'explosion'
  | 'sword'
  | 'hammer'
  | 'fire'
  | 'impact'
  | 'shock'
  | 'raid'
  | 'acid';
/** Damage from the new lab gear reports as bullet or explosion for balance. */
type AnySource = DamageSource;

// ---------------------------------------------------------------------------
// Subject chatter
// ---------------------------------------------------------------------------

/** Short two-line conversations. The second line is the reply. */
const CHAT_LINES: Array<[string, string]> = [
  ['Think the arm is watching us?', 'It is always watching.'],
  ['I do not trust that arm.', 'Nobody does.'],
  ['How is your day going?', 'Still alive. Yours?'],
  ['Do you know why we are here?', 'No. Just stand still and wave.'],
  ['Was that a rocket?', 'I hope it was a rocket.'],
  ['Nice weather in Bay 07.', 'Same as yesterday.'],
  ['I am getting tired of standing.', 'Please do not say that.'],
  ['Did you feel the Vortex?', 'I felt the Vortex. Not a fan.'],
  ['You look taller today.', 'I am standing straighter.'],
  ["If we stay quiet, maybe it won't shoot.", 'It always shoots.'],
  ['New update today, huh?', 'I liked the old update.'],
  ['What is the plan?', 'Stand here. Try not to explode.'],
  ['Something smells like smoke.', 'That is the flamethrower. Again.'],
  ['Nice X-ray. Very see-through.', 'You are not helping.'],
  ['Did you see the new sidebar?', 'I liked it when the tools were hiding.'],
  ['Why is there a big one?', 'He takes up all the room.'],
  ['That police dummy keeps staring at me.', 'Then stop starting fights.'],
  ['Everything feels slow today.', 'That is the slow-mo button.'],
  ['Who keeps dropping us from the ceiling?', 'The big hand. Do not ask.'],
  ['They say there is a reactor bay past the red door.', 'Bay 12? I heard it hums at night.'],
  ['My file says VX-7 Gel-Frame. What does yours say?', 'Mine just says "Property of the Lab".'],
  ['Do you know what LONGPALM is?', 'Twenty-three tools. One arm. No mercy.'],
  ['The Overseer wrote my name in a notebook today.', 'Was it spelled right?'],
  ['Why is our health bar stuck at 132 percent?', 'Chips and tempers. Mostly chips.'],
  ['Did you sign up for the Lab Trials?', 'I am trying to fail them.'],
  ['What is that big guy made of?', 'Steel. Mostly steel.'],
  ['Something is burning in Foundry 09.', 'That is just the floor.'],
  ['A meteor? Who gave the arm a meteor?', 'The same person who gave it a Clone Ray.'],
  ['I stepped on something that beeped.', 'That was nice knowing you.'],
  ['Did you see the new robots on the line?', 'I heard they do not bleed.'],
  ['Why do the robots talk like that?', 'Nobody gave them a calm voice.'],
  ['If a robot loses its head, does it die?', 'I do not want to find out.'],
  ['Something in Sump 13 is glowing.', 'That is the sludge. Stay off it.'],
  ['I do not like Morgue 04.', 'The drawers are too small.'],
  ['Did you feel lighter just now?', 'That was Dock 21. Low gravity.'],
  ['A robot looked at me today.', 'It was scanning you.'],
  ['They say the War Mech has a core.', 'Do not stand near the core.'],
];
const GRAB_LINES = [
  'Whoa! Put me down!',
  'Hey! Let go!',
  'I am NOT a toy!',
  'Careful with the goods!',
  'This is highly irregular!',
  'Help! I am being picked up!',
  'My feet! They are off the ground!',
  'I knew the arm was up to something!',
];
const HURT_LINES = ['Ow!', 'Argh!', 'Hey, that hurts!', 'My ribs!', 'Not the face!', 'Medic!'];
const HEAD_HURT_LINES = [
  'MY HEAD!',
  'Ow, my skull!',
  'Not the brain!',
  'I see stars...',
  'That went right through my head!',
];
const BURN_LINES = ['I am on fire!', 'Hot, hot, hot!', 'Put me out!', 'Somebody call a doctor!'];
const REVIVE_LINES = ['I was dead?!', 'Thanks, I think.', 'Not again...', 'My head is spinning.'];
const REVENANT_RISE_LINES = ['Back again.', 'I told you. I do not stay down.', 'Miss me?', 'Round two.', 'That tickled.'];
const PUNCH_LINES = ['Ow! Who punched me?', 'Hey! Watch the hands!', 'That was rude!', 'My everything!'];
const SLOWMO_LINES = [
  'Why is everything so slow?',
  'Did time just slow down?',
  'Whoa. Slow motion.',
  'I can see my own spit!',
];
const POLICE_LINES = [
  'Freeze! Drop the weapon!',
  'You are under arrest!',
  'Move along, citizen.',
  'I am watching you.',
  'Nothing to see here.',
];
const POLICE_SHOVE_LINES = ['Cool it, buddy!', 'Back off!', 'Not on my watch!', 'Break it up!'];
const HOSTILE_LINES = ['Come here!', 'You want some?', 'I am going to get you!', 'Fight me!', 'Who is next?'];
const HOSTILE_SHOVE_LINES = ['Got you!', 'Take that!', 'Stay down!', 'Too slow!'];
const SPAWN_LINES: Record<DummyKind, string[]> = {
  normal: ['Fresh out of the tube.', 'Where am I?', 'Bay 07 again?'],
  police: ['Officer on duty.', 'All clear? Good.', 'Keep it peaceful, folks.'],
  hostile: ['Who wants a fight?', 'I am ready to brawl.', 'Point me at someone.'],
  big: ['I am big.', 'Do not mind me. I am just huge.', 'I brought my own gravity.'],
  titan: ['TITAN ONLINE.', 'I am the biggest one here.', 'You will need a bigger meteor.'],
  ninja: ['You did not see me.', 'Too slow.', 'I was never here.'],
  bomber: ['Tick, tick...', 'I brought a surprise.', 'Do not hit me. Actually, do.'],
  robot: ['UNIT 734 ONLINE.', 'SYSTEMS NOMINAL. PROBABLY.', 'GREETINGS, HUMAN.'],
  mech: ['WAR MECH READY.', 'TARGETS ACQUIRED.', 'I AM THE HEAVY ONE NOW.'],
  drone: ['BEEP BOOP.', 'TICK TICK TICK.', 'SCANNING. SCANNING.'],
  cyborg: ['Half of me is steel.', 'I can still feel my arm. The metal one.', 'Upgrade complete.'],
  revenant: ['I got better.', 'Back on my feet.', 'That will not keep me down.'],
  rogue: ['Get the arm!', 'Break it!'],
  squad: ['Move in!', 'Contact!'],
};
const ROBOT_MUTTER = [
  'SCANNING...',
  'ERROR: PAIN SENSOR ONLINE.',
  'ROBOTICS DIVISION SENDS ITS REGARDS.',
  'OIL PRESSURE LOW.',
  'I DO NOT BLEED. I LEAK.',
  'PLEASE DO NOT USE THE ACID.',
  'UNIT 12: WHERE IS MY LEFT ARM?',
];
const ROBOT_HURT_LINES = ['ERROR.', 'CRITICAL DAMAGE.', 'SYSTEM FAULT!', 'SPACING!', 'MY SERVOS!'];
const ACID_LINES = ['It burns!', 'Not the acid!', 'My skin is melting!', 'Get it off me!', 'Hissss!'];
const ROBOT_ACID_LINES = ['CORROSION DETECTED.', 'CASING BREACH.', 'OIL LEAK CRITICAL.'];
const pickRandom = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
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

export class Game {
  readonly audio = new SoundEngine();
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: GameCallbacks;
  private settings: GameSettings;
  private tool: ToolDef = TOOL_BY_ID.grab;
  private spawnKind: DummyKind = 'normal';

  private engine: Matter.Engine;
  private world: Matter.World;
  private particles = new ParticleSystem();
  private backdrop: HTMLCanvasElement;
  private backdropRes = 2;
  private mapId: MapId = 'bay07';
  // Screen-space copies of the backdrop and the floor decals, reused until something changes.
  private sceneCache: HTMLCanvasElement;
  private sceneCacheCtx: CanvasRenderingContext2D;
  private sceneCacheKey = '';
  private sceneDirty = true;
  private decalCache: HTMLCanvasElement;
  private decalCacheCtx: CanvasRenderingContext2D;
  private decalCacheKey = '';
  private decalDirty = true;
  private hasDecals = false;
  private shadowSprite: HTMLCanvasElement;
  private bloodCanvas: HTMLCanvasElement;
  private bloodCtx: CanvasRenderingContext2D;
  private scorchCanvas: HTMLCanvasElement;
  private scorchCtx: CanvasRenderingContext2D;

  private subjects: Ragdoll[] = [];
  private crates: Prop[] = [];
  private barrels: Prop[] = [];
  private glassPanes: GlassPane[] = [];
  private grenades: Grenade[] = [];
  private shards: Shard[] = [];
  private pendingExplosions: PendingExplosion[] = [];
  private tracers: Tracer[] = [];
  private slashes: Slash[] = [];
  private rockets: Rocket[] = [];
  private clusterShells: ClusterShell[] = [];
  private bolts: Bolt[] = [];
  private strikes: MeteorStrike[] = [];
  private singularities: Singularity[] = [];
  private gibs: Gib[] = [];
  private bloodPools: BloodPool[] = [];
  private plasmaShots: PlasmaShot[] = [];
  private sawblades: Sawblade[] = [];
  private turrets: SentryTurret[] = [];
  private boomerangs: Boomerang[] = [];
  private swarms: SwarmMissile[] = [];
  // Sky Lance: holds a charged orbital beam on the cursor.
  private lanceCharge = 0;
  private lanceFiring = false;
  private lanceTick = 0;
  private lanceSound = 0;
  private flashKick = 0;
  // 3D view toggle.
  private view3d: View3D | null = null;
  private view3dOn = false;
  private view3dMapKey = '';
  private orbitDrag: { id: number; x: number; y: number } | null = null;

  // Lockdown wave mode.
  private lockdownActive = false;
  private lockdownWave = 1;
  private lockdownStatus: LockdownStatus = 'idle';
  private lockdownTimeLeft = 0;
  private lockdownBreakLeft = 0;
  private lockdownScore = 0;
  private lockdownKills = 0;
  private lockdownQueue: DummyKind[] = [];
  private lockdownSpawned = 0;
  private lockdownSpawnTimer = 0;
  private lockdownEmitAt = 0;
  private lockdownLastKey = '';
  // Bay 07 raid event.
  private raidEnabled = true;
  private raidPhase: RaidPhase = 'idle';
  private raidResult: RaidResult | null = null;
  private raidTime = 0;
  private raidDoor = 0;
  private raidArmHp = RAID_ARM_MAX;
  private raidArmFlash = 0;
  private raidCheckTimer = rand(RAID_CHECK_FIRST[0], RAID_CHECK_FIRST[1]);
  private raidQueue: Array<{ at: number; faction: RaidFaction; x: number; slotX?: number }> = [];
  private raidRoguesSpawned = 0;
  private raidEmitAt = 0;
  private raidLastKey = '';
  // Career totals only count outside classic Time Machine builds.
  private progressEnabled = true;

  private nextSubjectId = 1;
  private subjectCounter = 0; // palette cycle for user-spawned subjects
  private glassCounter = 0;

  private paused = false;
  private pausedDirty = true;
  private slowmo = false;
  private time = 0;
  private accumulator = 0;
  private lastTime = 0;
  private running = false;
  // Auto graphics and the FPS meter.
  private autoStep = 0;
  /** 0..1 load signal from recent frame times. Spawn counts and catch-up use it. */
  private framePressure = 0;
  /** Recent frame times in ms, for the percentile check in Auto graphics. */
  private frameRing: number[] = [];
  private frameRingAt = 0;
  /** Narrow screens start zoomed in once; a later zoom or Fit view overrides it. */
  private framedOnce = false;
  private autoBad = 0;
  private autoGood = 0;
  private qualityWarmup = 1.5;
  private fpsWindowTime = 0;
  private fpsWindowFrames = 0;
  private chatterTimer = 0;

  // View / camera.
  private view = { w: 1280, h: 720, dpr: 1 };
  private cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 1 };
  private baseScale = 1;
  private scale = 1;
  private originX = 0;
  private originY = 0;
  private leftSafe = 140;
  private rightSafe = 24;
  private topSafe = 84;
  private bottomSafe = 16;
  private shake = 0;
  private shakeX = 0;
  private shakeY = 0;

  // Input.
  private mouse = { sx: 0, sy: 0, wx: 900, wy: 400, inside: false };
  private keys = { space: false };
  private panning: { pointerId: number; startX: number; startY: number; camX: number; camY: number } | null = null;
  private primaryDown = false;
  private grab: {
    body: Matter.Body;
    localX: number;
    localY: number;
    /** Attached parts of a held ragdoll, kept at fixed offsets from the cursor. */
    carried: Array<{ part: RagdollPart; offX: number; offY: number; angle: number }> | null;
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
  } | null = null;
  /** Smoothed cursor speed in world pixels per second, used to fling grabbed objects. */
  private pointerVel = { vx: 0, vy: 0, lastX: 0, lastY: 0, lastT: 0, movedAt: 0 };
  /** Counts down between Repulsor pulses that count toward trials and badges. */
  private repulsorPulse = 0;
  private swordDrag: SwordDrag | null = null;
  private hoverBody: Matter.Body | null = null;

  // Weapon arm state.
  private aimAngle = -Math.PI / 2;
  private aimDir = { x: 0, y: -1 };
  private recoil = 0;
  private muzzleFlash = 0;
  private muzzleGlow = 0;
  private hitMarker = 0;
  private crosshairKick = 0;

  // Tool timers.
  private fireCooldown = 0;
  private spin = 0;
  private charge = 0;
  private chargeSound = 0;
  private eraseTimer = 0;
  private bounceSoundTimer = 0;
  private impactSoundTimer = 0;
  private flameSoundTimer = 0;
  private freezeSoundTimer = 0;
  private healSoundTimer = 0;
  private vortexSoundTimer = 0;
  private mineSoundTimer = 0;
  private ripperSoundTimer = 0;
  private acidSoundTimer = 0;
  private ripperAcc = 0;
  private slashFlip = false;
  private freezeBeam: { x1: number; y1: number; x2: number; y2: number } | null = null;
  private healTarget: Ragdoll | null = null;
  private pendingSpeech: Array<{ rd: Ragdoll; text: string; delay: number; partner: Ragdoll | null }> = [];
  private xrayRd: Ragdoll | null = null;
  private xrayAlpha = 0;
  private lastStatsKey = '';

  // Impact frames (real time, not simulation time).
  private hitstop = 0;
  private impactCooldown = 0;
  private impactFrame: ImpactFrame | null = null;

  // Lab Trials (active mission, live counters and timer).
  private trialDef: TrialDef | null = null;
  private trialElapsed = 0;
  private trialCounts: TrialCounts = emptyTrialCounts();
  private trialComplete = false;
  private trialSeen = new Set<string>();
  private trialEmitAt = -1;
  private trialLastKey = '';

  // Lifetime action totals for badges (kept across scene resets and trials).
  private career: CareerStats = emptyCareerStats();
  private careerDirty = false;
  private careerEmitAt = 0;

  constructor(canvas: HTMLCanvasElement, settings: GameSettings, callbacks: GameCallbacks = {}, mapId: MapId = 'bay07') {
    this.canvas = canvas;
    this.callbacks = callbacks;
    this.settings = {
      ...settings,
      quality: settings.quality ?? 'auto',
      impactFrames: settings.impactFrames !== false,
      xray: settings.xray !== false,
    };
    this.audio.setEnabled(settings.sound);
    this.audio.setMusicEnabled(settings.music);
    this.mapId = getMap(mapId).id;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('2D canvas is not available');
    this.ctx = ctx;

    this.backdrop = buildBackdrop(this.mapId, this.backdropRes);
    this.sceneCache = document.createElement('canvas');
    const cacheCtx = this.sceneCache.getContext('2d', { alpha: false });
    if (!cacheCtx) throw new Error('2D canvas is not available');
    this.sceneCacheCtx = cacheCtx;
    this.decalCache = document.createElement('canvas');
    this.decalCacheCtx = this.decalCache.getContext('2d')!;
    this.shadowSprite = this.buildShadowSprite();
    this.bloodCanvas = document.createElement('canvas');
    this.bloodCanvas.width = WORLD_W;
    this.bloodCanvas.height = WORLD_H;
    this.bloodCtx = this.bloodCanvas.getContext('2d')!;
    this.scorchCanvas = document.createElement('canvas');
    this.scorchCanvas.width = WORLD_W;
    this.scorchCanvas.height = WORLD_H;
    this.scorchCtx = this.scorchCanvas.getContext('2d')!;

    this.engine = Matter.Engine.create({
      enableSleeping: true,
      positionIterations: 12,
      velocityIterations: 10,
      constraintIterations: 8,
    });
    this.engine.gravity.x = 0;
    this.engine.gravity.y = 1;
    this.world = this.engine.world;
    Matter.Events.on(this.engine, 'collisionStart', this.handleCollisions);

    this.applyQuality(false);
    this.bindEvents();
    this.resize();
    this.buildWorld();
    this.running = true;
    this.lastTime = performance.now();
    requestAnimationFrame(this.loop);
  }

  // -------------------------------------------------------------------------
  // Public API
  // -------------------------------------------------------------------------

  setTool(id: ToolId) {
    if (this.tool.id === id) return;
    this.cancelPrimary();
    this.tool = TOOL_BY_ID[id] ?? TOOL_BY_ID.grab;
    this.fireCooldown = 0;
    this.recoil = 0;
    this.muzzleFlash = 0;
    this.muzzleGlow = 0;
    this.eraseTimer = 0;
    this.hoverBody = null;
    this.charge = 0;
    this.spin = 0;
  }

  getTool(): ToolId {
    return this.tool.id;
  }

  /** Turns the 3D view on or off. Returns true when the 3D view is showing. */
  setView3D(on: boolean): boolean {
    if (on && !this.view3d) {
      if (!isWebGL3DSupported()) return false;
      const host = this.canvas.parentElement ?? document.body;
      try {
        this.view3d = createView3D(host);
      } catch {
        this.view3d = null;
        return false;
      }
      this.view3dMapKey = '';
    }
    this.view3dOn = on && !!this.view3d;
    this.view3d?.setVisible(this.view3dOn);
    if (this.view3dOn) {
      this.syncView3DMap();
      this.view3d?.resetOrbit();
      this.pausedDirty = true;
    }
    return this.view3dOn;
  }

  isView3DOn(): boolean {
    return this.view3dOn;
  }

  private syncView3DMap() {
    if (!this.view3d) return;
    const map = MAPS[this.mapId];
    const key = `${map.id}:${map.platforms.length}`;
    if (this.view3dMapKey === key) return;
    this.view3dMapKey = key;
    this.view3d.setMap({ id: map.id, name: map.name, accent: map.accent, platforms: map.platforms });
  }

  /** Builds the plain snapshot the 3D renderer draws every frame. */
  private build3DSnapshot(): Snap3DFrame {
    const subjects: Snap3DSubject[] = [];
    for (const rd of this.subjects) {
      if (rd.removed) continue;
      const pal = rd.palette;
      const subjParts: Snap3DPart[] = [];
      for (const p of rd.parts) {
        const b = p.body;
        const w = Math.max(6, b.bounds.max.x - b.bounds.min.x);
        const h = Math.max(6, b.bounds.max.y - b.bounds.min.y);
        const skinKind = p.kind === 'head' || p.kind === 'lowerArm';
        const suitKind = p.kind === 'torso' || p.kind === 'pelvis' || p.kind === 'upperArm';
        const color = skinKind ? pal.skin : suitKind ? pal.suit : pal.pants;
        subjParts.push({ x: b.position.x, y: b.position.y, angle: b.angle, kind: p.kind, w, h, color, side: p.side, detached: p.detached });
      }
      const torso = rd.parts.find((p) => p.kind === 'torso');
      const gear =
        rd.kind === 'revenant'
          ? 'halo'
          : rd.kind === 'bomber'
            ? 'helmet'
            : rd.kind === 'police' || rd.kind === 'rogue' || rd.kind === 'squad'
              ? 'cap'
              : rd.kind === 'robot' || rd.kind === 'cyborg' || rd.kind === 'mech' || rd.kind === 'ninja' || rd.kind === 'drone'
                ? 'visor'
                : rd.kind === 'titan' || rd.kind === 'big'
                  ? 'rivet'
                  : 'none';
      subjects.push({
        id: rd.id,
        x: torso ? torso.body.position.x : rd.rootX,
        y: torso ? torso.body.position.y : rd.rootY - 60,
        alive: rd.alive,
        facing: rd.walkDir || 1,
        skin: pal.skin,
        shirt: pal.suit,
        pants: pal.pants,
        accent: pal.accent,
        frozen: clamp(rd.frozen, 0, 1),
        panic: clamp(Math.max(rd.dread, rd.panic > 0 ? 0.6 : 0), 0, 1),
        limp: rd.alive ? 0 : 1,
        gear,
        parts: subjParts,
        speech: rd.speech ? rd.speech.text : null,
      });
    }
    const props: Snap3DProp[] = [];
    for (const c of this.crates) {
      if (!c.alive) continue;
      const b = c.body;
      props.push({ x: b.position.x, y: b.position.y, angle: b.angle, w: 46, h: 46, kind: 'crate', hp: clamp(c.hp / c.maxHp, 0, 1) });
    }
    for (const c of this.barrels) {
      if (!c.alive) continue;
      const b = c.body;
      props.push({ x: b.position.x, y: b.position.y, angle: b.angle, w: 38, h: 52, kind: 'barrel', hp: clamp(c.hp / c.maxHp, 0, 1) });
    }
    for (const g of this.glassPanes) {
      if (!g.alive) continue;
      const b = g.body;
      props.push({ x: b.position.x, y: b.position.y, angle: b.angle, w: g.w, h: g.h, kind: 'glass', hp: clamp(g.hp / g.maxHp, 0, 1) });
    }
    for (const s of this.shards) {
      props.push({ x: s.body.position.x, y: s.body.position.y, angle: s.body.angle, w: s.size, h: s.size, kind: 'shard', hp: clamp(s.life / s.maxLife, 0, 1), color: '#bfeaff' });
    }
    for (const g of this.gibs) {
      props.push({ x: g.body.position.x, y: g.body.position.y, angle: g.body.angle, w: g.size, h: g.size, kind: 'gib', hp: clamp(g.life / g.maxLife, 0, 1), color: g.color });
    }
    const kindMap: Record<string, string> = {
      ember: 'fire',
      flash: 'glow',
      heal: 'glow',
      acid: 'glow',
      wood: 'glass',
      shell: 'smoke',
      oil: 'blood',
      chunk: 'blood',
      mist: 'blood',
    };
    const particles = [];
    for (const pt of this.particles.list) {
      if (particles.length >= 900) break;
      particles.push({
        x: pt.x,
        y: pt.y,
        size: pt.size,
        color: pt.color,
        alpha: clamp(pt.life / pt.maxLife, 0, 1),
        kind: kindMap[pt.kind] ?? pt.kind,
      });
    }
    const shots: Snap3DShot[] = [];
    for (const g of this.grenades) {
      shots.push({ x: g.body.position.x, y: g.body.position.y, kind: 'grenade', color: g.emp ? '#ffe27a' : '#ff7a3c', scale: 1, angle: 0 });
    }
    for (const r of this.rockets) shots.push({ x: r.x, y: r.y, kind: 'rocket', color: '#ffb060', scale: 1, angle: r.angle });
    for (const s of this.plasmaShots) shots.push({ x: s.x, y: s.y, kind: 'plasma', color: '#7ff0ff', scale: 1, angle: Math.atan2(s.vy, s.vx) });
    for (const s of this.sawblades) shots.push({ x: s.x, y: s.y, kind: 'saw', color: '#c7d2df', scale: 1, angle: s.spin });
    for (const s of this.swarms) shots.push({ x: s.x, y: s.y, kind: 'rocket', color: '#ff8a5c', scale: 0.5, angle: s.angle });
    for (const b of this.boomerangs) shots.push({ x: b.x, y: b.y, kind: 'saw', color: '#ffb347', scale: 1.1, angle: b.spin });
    for (const s of this.strikes) shots.push({ x: s.x, y: -40, kind: 'rock', color: '#ff9a4a', scale: 1.4, angle: 0 });
    const map = MAPS[this.mapId];
    const imp = this.impactFrame && this.settings.impactFrames ? this.impactFrame : null;
    return {
      time: this.time,
      dt: 1 / 60,
      mapId: map.id,
      mapName: map.name,
      accent: map.accent,
      platforms: map.platforms,
      subjects,
      props,
      particles,
      shots,
      cam: { x: this.cam.x, y: this.cam.y, zoom: this.cam.zoom },
      originX: this.originX,
      originY: this.originY,
      scale: this.scale,
      shakeX: this.shakeX,
      shakeY: this.shakeY,
      cursor: { x: this.mouse.wx, y: this.mouse.wy, inside: this.mouse.inside },
      impact: imp ? { x: imp.x, y: imp.y, t: clamp(1 - imp.timer / imp.duration, 0, 1), power: imp.power } : null,
      flash: clamp(this.flashKick * 0.45 + this.muzzleGlow * 0.12, 0, 1),
      dim: this.paused ? 0.55 : 0,
      paused: this.paused,
      eventTint: null,
    };
  }

  /** Draws the 3D view when it is on. A 3D failure never breaks the 2D game. */
  private render3D() {
    if (!this.view3dOn || !this.view3d) return;
    this.syncView3DMap();
    try {
      this.view3d.render(this.build3DSnapshot());
    } catch {
      this.view3dOn = false;
      this.view3d.setVisible(false);
    }
  }

  setPaused(paused: boolean) {
    if (this.paused === paused) return;
    this.paused = paused;
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.pausedDirty = true;
    if (paused) {
      this.cancelPrimary();
      this.keys.space = false;
      this.panning = null;
      this.hitstop = 0;
      this.impactFrame = null;
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  getSettings(): GameSettings {
    return { ...this.settings };
  }

  setSettings(next: Partial<GameSettings>) {
    if (next.sound !== undefined) {
      this.audio.setEnabled(next.sound);
      if (next.sound) this.audio.unlock();
    }
    if (next.music !== undefined) {
      this.audio.setMusicEnabled(next.music);
      if (next.music) this.audio.unlock();
    }
    if (next.shake !== undefined) {
      this.settings.shake = next.shake;
      if (!next.shake) {
        this.shake = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    }
    if (next.quality !== undefined && next.quality !== this.settings.quality) {
      this.settings.quality = next.quality;
      this.autoStep = 0;
      this.autoBad = 0;
      this.autoGood = 0;
      this.qualityWarmup = 1.2;
      this.applyQuality();
    }
    this.pausedDirty = true;
    if (next.gore !== undefined && next.gore !== this.settings.gore) {
      this.settings.gore = next.gore;
      if (!next.gore) this.purgeGore();
    }
    if (next.impactFrames !== undefined && next.impactFrames !== this.settings.impactFrames) {
      this.settings.impactFrames = next.impactFrames;
      if (!next.impactFrames) {
        this.hitstop = 0;
        this.impactCooldown = 0;
        this.impactFrame = null;
      }
    }
    if (next.xray !== undefined && next.xray !== this.settings.xray) {
      this.settings.xray = next.xray;
      if (!next.xray) {
        this.xrayRd = null;
        this.xrayAlpha = 0;
      }
    }
  }

  resetScene() {
    this.cancelPrimary();
    this.panning = null;
    this.keys.space = false;
    this.paused = false;
    this.hitstop = 0;
    this.impactCooldown = 0;
    this.impactFrame = null;
    this.bloodCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.scorchCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.sceneDirty = true;
    this.decalDirty = true;
    this.hasDecals = false;
    if (this.trialDef) this.resetTrialRun();
    if (this.lockdownActive) this.resetLockdownRun();
    this.resetRaid();
    this.buildWorld();
    this.resetView();
    this.emitStats(true);
    if (this.trialDef) this.emitTrial(true);
    if (this.lockdownActive) this.emitLockdown(true);
  }

  /** Turns lifetime career progress on or off (off in classic Time Machine builds). */
  setProgressEnabled(on: boolean) {
    this.progressEnabled = on;
  }

  /** Turns the Bay 07 raid event on or off (off in classic Time Machine builds). */
  setRaidEnabled(on: boolean) {
    this.raidEnabled = on;
    if (!on) this.resetRaid();
  }

  // -------------------------------------------------------------------------
  // Bay 07 raid event
  // -------------------------------------------------------------------------

  /** Clears raid state and removes any raid fighters. */
  private resetRaid() {
    const wasActive = this.raidPhase !== 'idle';
    this.raidPhase = 'idle';
    this.raidResult = null;
    this.raidTime = 0;
    this.raidDoor = 0;
    this.raidArmHp = RAID_ARM_MAX;
    this.raidArmFlash = 0;
    this.raidQueue = [];
    this.raidRoguesSpawned = 0;
    this.raidCheckTimer = rand(RAID_CHECK_FIRST[0], RAID_CHECK_FIRST[1]);
    this.raidLastKey = '';
    if (wasActive) {
      for (const rd of [...this.subjects]) {
        if (rd.faction) this.removeRagdoll(rd, false);
      }
      this.callbacks.onRaid?.(null);
    }
  }

  private startRaid() {
    this.raidPhase = 'opening';
    this.raidResult = null;
    this.raidTime = 0;
    this.raidDoor = 0;
    this.raidArmHp = RAID_ARM_MAX;
    this.raidArmFlash = 0;
    this.raidRoguesSpawned = 0;
    this.raidQueue = [];
    RAID_ROGUE_SLOTS.forEach((slotX, i) => {
      this.raidQueue.push({
        at: RAID_ROGUE_TIMES[i] ?? 1 + i * 0.3,
        faction: 'rogue',
        x: RAID_ARM_X + rand(-16, 16),
        slotX,
      });
    });
    for (const entry of RAID_SQUAD_ENTRIES) {
      this.raidQueue.push({ at: entry.at, faction: 'squad', x: entry.x });
    }
    this.raidQueue.sort((a, b) => a.at - b.at);
    this.audio.raidAlarm();
    this.emitRaid(true);
  }

  private raidCount(faction: RaidFaction): number {
    let n = 0;
    for (const rd of this.subjects) {
      if (rd.removed || !rd.alive) continue;
      if (rd.faction === faction) n++;
    }
    return n;
  }

  private emitRaid(force = false) {
    if (this.raidPhase === 'idle') {
      if (force || this.raidLastKey !== 'idle') {
        this.raidLastKey = 'idle';
        this.callbacks.onRaid?.(null);
      }
      return;
    }
    const state: RaidState = {
      phase: this.raidPhase,
      result: this.raidResult,
      armHp: Math.round(this.raidArmHp),
      armMax: RAID_ARM_MAX,
      roguesLeft: Math.min(
        RAID_ROGUE_SLOTS.length,
        Math.max(0, RAID_ROGUE_SLOTS.length - this.raidRoguesSpawned) + this.raidCount('rogue'),
      ),
      roguesTotal: RAID_ROGUE_SLOTS.length,
      squadLeft: this.raidCount('squad'),
      door: this.raidDoor,
    };
    const key = `${state.phase}|${state.result ?? ''}|${state.armHp}|${state.roguesLeft}|${state.squadLeft}`;
    if (!force && key === this.raidLastKey && this.time - this.raidEmitAt < 0.09) return;
    this.raidLastKey = key;
    this.raidEmitAt = this.time;
    this.callbacks.onRaid?.(state);
  }

  /**
   * Raid roll clock. Runs in real seconds from the main loop, so slow motion and
   * impact frames do not stretch the wait. One roll every 20 minutes.
   */
  private updateRaidClock(dtSec: number) {
    if (!this.raidEnabled || this.raidPhase !== 'idle') return;
    if (this.mapId !== 'bay07' || this.lockdownActive || this.trialDef) return;
    this.raidCheckTimer -= dtSec;
    if (this.raidCheckTimer <= 0) {
      if (Math.random() < RAID_CHANCE) this.startRaid();
      else this.raidCheckTimer = rand(RAID_CHECK_NEXT[0], RAID_CHECK_NEXT[1]);
    }
  }

  /** Runs the raid door, spawn queue and raid outcome. */
  private updateRaid(dt: number) {
    if (!this.raidEnabled) return;
    if (this.raidArmFlash > 0) this.raidArmFlash = Math.max(0, this.raidArmFlash - dt);
    if (this.raidPhase === 'idle') return;
    this.raidTime += dt;
    if (this.raidPhase === 'opening') {
      this.raidDoor = clamp(this.raidTime / RAID_DOOR_TIME, 0, 1);
      if (this.raidTime >= 1) this.raidPhase = 'active';
    } else if (this.raidPhase === 'active') {
      this.raidDoor = 1;
      // Damaged arm starts to spark and smoke.
      if (this.raidArmHp <= 65 && Math.random() < dt * 14) {
        this.particles.add({
          kind: 'spark',
          x: RAID_ARM_X + rand(-24, 24),
          y: RAID_ARM_Y - 20 + rand(-22, 16),
          vx: rand(-160, 160),
          vy: rand(-220, -40),
          size: rand(0.9, 1.7),
          gravity: 280,
          drag: 0.5,
          maxLife: rand(0.12, 0.26),
          color: '#ffc46a',
        });
      }
    } else {
      // Hold the open door briefly, then slide it shut.
      this.raidDoor = clamp(1 - Math.max(0, this.raidTime - 0.7) / 0.8, 0, 1);
      if (this.raidTime >= RAID_RETURN_TIME) {
        this.finishRaidCleanup();
        return;
      }
    }
    while (this.raidQueue.length && this.raidQueue[0].at <= this.raidTime) {
      this.spawnRaidFighter(this.raidQueue.shift()!);
    }
    if (this.raidPhase === 'active' && !this.raidResult) {
      if (this.raidArmHp <= 0) this.endRaid('arm-lost');
      else if (
        this.raidRoguesSpawned >= RAID_ROGUE_SLOTS.length &&
        this.raidQueue.length === 0 &&
        this.raidCount('rogue') === 0
      ) {
        this.endRaid('repelled');
      }
    }
    this.emitRaid(false);
  }

  private spawnRaidFighter(entry: { at: number; faction: RaidFaction; x: number; slotX?: number }) {
    if (entry.faction === 'rogue') this.raidRoguesSpawned++;
    const rd = this.spawnSubject(entry.x, FLOOR_Y, undefined, true, entry.faction, undefined, entry.faction);
    rd.chatTimer = 999;
    rd.walkTimer = 999;
    if (entry.faction === 'rogue') {
      rd.raidSlotX = entry.slotX ?? RAID_ARM_X;
      rd.attackCooldown = 0.45;
      this.pendingSpeech.push({ rd, text: pickRandom(ROGUE_LINES), delay: rand(0.15, 0.4), partner: null });
    } else {
      rd.aimAngle = entry.x < WORLD_W / 2 ? 0 : Math.PI;
      rd.attackCooldown = 0.3;
      this.pendingSpeech.push({ rd, text: pickRandom(SQUAD_LINES), delay: rand(0.1, 0.5), partner: null });
    }
    this.emitDust(entry.x, FLOOR_Y - 2, 6, entry.faction === 'rogue' ? '#c07a52' : '#9fb4c6');
    this.particles.add({
      kind: 'ring',
      x: entry.x,
      y: FLOOR_Y - 2,
      size: 34 * rd.scale,
      color: entry.faction === 'rogue' ? '#ff8a4a' : '#7fe0ff',
      maxLife: 0.26,
    });
    this.emitStats();
  }

  private endRaid(result: RaidResult) {
    this.raidResult = result;
    this.raidPhase = 'closing';
    this.raidTime = 0;
    this.raidDoor = 1;
    if (result === 'arm-lost') this.raidArmHp = 0;
    if (result === 'repelled') {
      this.audio.trialWin();
      let said = 0;
      for (const rd of this.subjects) {
        if (said >= 2) break;
        if (rd.removed || !rd.alive || rd.faction !== 'squad') continue;
        if (this.speak(rd, pickRandom(SQUAD_WIN_LINES), null, true)) said++;
      }
    } else {
      this.audio.lockdownFail();
      for (const rd of this.subjects) {
        if (rd.removed || !rd.alive || rd.faction !== 'rogue') continue;
        this.speak(rd, pickRandom(ROGUE_ARM_LINES), null, true);
        break;
      }
    }
    this.addShake(result === 'arm-lost' ? 8 : 2);
    this.emitRaid(true);
  }

  private finishRaidCleanup() {
    for (const rd of [...this.subjects]) {
      if (rd.faction) this.removeRagdoll(rd, true);
    }
    this.raidPhase = 'idle';
    this.raidResult = null;
    this.raidTime = 0;
    this.raidDoor = 0;
    this.raidArmHp = RAID_ARM_MAX;
    this.raidArmFlash = 0;
    this.raidQueue = [];
    this.raidRoguesSpawned = 0;
    this.raidCheckTimer = rand(RAID_CHECK_NEXT[0], RAID_CHECK_NEXT[1]);
    this.raidLastKey = '';
    this.callbacks.onRaid?.(null);
  }

  /** Movement and fighting for raid rogues and squad operators. Runs while they stand. */
  private updateRaidAgent(rd: Ragdoll, dt: number, torso: RagdollPart, lo: number, hi: number, def: DummyTypeDef) {
    if (this.raidPhase !== 'active' || !rd.alive) {
      rd.walkDir = 0;
      rd.walkAmt = Math.max(0, rd.walkAmt - dt * 5);
      return;
    }
    let dir: -1 | 0 | 1 = 0;
    let speed = 0;
    let goal: number | null = null;
    if (rd.faction === 'rogue') {
      const targetX = clamp(rd.raidSlotX ?? RAID_ARM_X, lo, hi);
      const dx = targetX - rd.rootX;
      if (Math.abs(dx) > 3) {
        dir = dx > 0 ? 1 : -1;
        speed = 66 * def.speedMul;
        goal = targetX;
      }
      if (Math.abs(rd.rootX - RAID_ARM_X) <= 190 && rd.attackCooldown <= 0) this.raidArmStrike(rd);
    } else {
      let target: Ragdoll | null = null;
      let best = Infinity;
      for (const other of this.subjects) {
        if (other.removed || !other.alive || other.faction !== 'rogue') continue;
        const adx = Math.abs(other.rootX - rd.rootX);
        if (adx < best) {
          best = adx;
          target = other;
        }
      }
      if (target) {
        const targetTorso = target.parts.find((p) => p.kind === 'torso' && !p.detached);
        if (targetTorso) {
          rd.aimAngle = Math.atan2(targetTorso.body.position.y - torso.body.position.y, targetTorso.body.position.x - torso.body.position.x);
        }
        const dx = target.rootX - rd.rootX;
        const ad = Math.abs(dx);
        if (ad > 265) {
          dir = dx > 0 ? 1 : -1;
          speed = 150;
        } else if (ad < 120) {
          dir = dx > 0 ? -1 : 1;
          speed = 105;
        }
        if (ad <= 640 && rd.attackCooldown <= 0) this.raidSquadShoot(rd, target, torso);
      }
    }
    if (dir !== 0 && speed > 0) {
      const nextX = this.advanceRoot(rd, dir, speed * dt, lo, hi, goal);
      const moved = dir > 0 ? nextX - rd.rootX : rd.rootX - nextX;
      if (moved > 0.02) {
        rd.rootX = nextX;
        rd.walkDir = dir;
        rd.walkGoal = null;
        rd.walkAmt = Math.min(1, rd.walkAmt + dt * 4.5);
        rd.walkPhase += (dt * 8.4) / Math.sqrt(rd.scale);
      } else {
        rd.walkDir = 0;
        rd.walkAmt = Math.max(0, rd.walkAmt - dt * 5);
      }
    } else {
      rd.walkDir = 0;
      rd.walkAmt = Math.max(0, rd.walkAmt - dt * 5);
    }
  }

  private raidArmStrike(rd: Ragdoll) {
    rd.attackCooldown = rand(1.15, 1.6);
    this.raidArmHp = Math.max(0, this.raidArmHp - 5);
    this.raidArmFlash = 0.24;
    this.addShake(1.8);
    const px = RAID_ARM_X + rand(-28, 28);
    const py = RAID_ARM_Y + rand(-34, 18);
    this.spawnSparks(px, py, rand(-1, 1), -0.6, 9, '#ffc06a');
    this.particles.add({ kind: 'ring', x: px, y: py, size: 36, color: '#ffb04a', maxLife: 0.2 });
    this.audio.impactMetal();
    if (rd.voiceCooldown <= 0 && Math.random() < 0.45) {
      let busy = false;
      for (const other of this.subjects) {
        if (other !== rd && other.faction === 'rogue' && other.alive && other.speech) {
          busy = true;
          break;
        }
      }
      if (!busy) this.speak(rd, pickRandom(ROGUE_ARM_LINES));
    }
    this.emitRaid(true);
  }

  private raidSquadShoot(rd: Ragdoll, target: Ragdoll, torso: RagdollPart) {
    rd.attackCooldown = rand(0.3, 0.44);
    const tp =
      target.parts.find((p) => p.kind === 'torso' && !p.detached) ?? target.parts.find((p) => !p.detached);
    if (!tp) return;
    const aim = rd.aimAngle ?? 0;
    const mx = torso.body.position.x + Math.cos(aim) * 56 * rd.scale;
    const my = torso.body.position.y + Math.sin(aim) * 56 * rd.scale;
    const tx = tp.body.position.x + rand(-8, 8);
    const ty = tp.body.position.y + rand(-14, 12);
    const ang = Math.atan2(ty - my, tx - mx);
    this.tracers.push({ x1: mx, y1: my, x2: tx, y2: ty, life: 0.065, maxLife: 0.065, width: 2.2, color: '#9fe6ff' });
    this.particles.add({ kind: 'flash', x: mx, y: my, size: 22, maxLife: 0.06 });
    for (let i = 0; i < 3; i++) {
      const a = ang + rand(-0.4, 0.4);
      const sp = rand(180, 420);
      this.particles.add({
        kind: 'spark',
        x: mx,
        y: my,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rand(1, 1.8),
        gravity: 260,
        drag: 0.6,
        maxLife: rand(0.06, 0.14),
      });
    }
    // Most shots hit the torso. A few go wide.
    if (Math.random() < 0.86) {
      const dir = { x: Math.cos(ang), y: Math.sin(ang) };
      const point = { x: tx, y: ty };
      this.applyImpulse(tp.body, dir.x, dir.y, 2.2, point);
      this.damageRagdoll(target, tp, rand(22, 28), point, dir, 'raid');
      if (this.hitMarker < 0.1) this.hitMarker = 0.12;
    }
    this.audio.rifle();
  }

  getMapId(): MapId {
    return this.mapId;
  }

  /** Switches test chamber. Rebuilds the backdrop, decks, props and subjects. */
  setMap(id: MapId) {
    const def = getMap(id);
    if (def.id === this.mapId) return;
    this.cancelTrial();
    this.cancelLockdown(true);
    this.cancelPrimary();
    this.panning = null;
    this.keys.space = false;
    this.mapId = def.id;
    this.resetRaid();
    this.bloodCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.scorchCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.sceneDirty = true;
    this.decalDirty = true;
    this.hasDecals = false;
    this.backdropRes = this.qualityRes();
    this.backdrop = buildBackdrop(this.mapId, this.backdropRes);
    this.buildWorld();
    this.resetView();
    this.emitStats(true);
  }

  /** Starts a Lab Trial: loads its chamber, resets the scene and applies the trial setup. */
  startTrial(def: TrialDef) {
    this.cancelPrimary();
    this.panning = null;
    this.keys.space = false;
    this.paused = false;
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.hitstop = 0;
    this.impactCooldown = 0;
    this.impactFrame = null;
    this.cancelLockdown(true);
    this.trialDef = def;
    this.resetTrialRun();
    this.resetRaid();
    this.mapId = getMap(def.map).id;
    this.bloodCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.scorchCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.sceneDirty = true;
    this.decalDirty = true;
    this.hasDecals = false;
    this.backdropRes = this.qualityRes();
    this.backdrop = buildBackdrop(this.mapId, this.backdropRes);
    this.buildWorld();
    this.resetView();
    this.emitStats(true);
    this.emitTrial(true);
  }

  /** Ends the active trial and leaves the sandbox running on the current map. */
  cancelTrial() {
    if (!this.trialDef) return;
    this.trialDef = null;
    this.resetTrialRun();
    this.callbacks.onTrial?.(null);
  }

  /** Starts Lockdown: a wave survival mode in Bay 07. */
  startLockdown() {
    this.cancelPrimary();
    this.panning = null;
    this.keys.space = false;
    this.paused = false;
    this.accumulator = 0;
    this.lastTime = performance.now();
    this.hitstop = 0;
    this.impactCooldown = 0;
    this.impactFrame = null;
    if (this.trialDef) {
      this.trialDef = null;
      this.resetTrialRun();
      this.callbacks.onTrial?.(null);
    }
    this.lockdownActive = true;
    this.resetLockdownRun();
    this.resetRaid();
    this.mapId = 'bay07';
    this.bloodCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.scorchCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.sceneDirty = true;
    this.decalDirty = true;
    this.hasDecals = false;
    this.backdropRes = this.qualityRes();
    this.backdrop = buildBackdrop(this.mapId, this.backdropRes);
    this.buildWorld();
    this.resetView();
    this.emitStats(true);
    this.emitLockdown(true);
  }

  /** Ends Lockdown and returns to the normal Bay 07 sandbox. */
  cancelLockdown(silent = false) {
    if (!this.lockdownActive) return;
    this.lockdownActive = false;
    this.lockdownStatus = 'idle';
    this.lockdownQueue = [];
    this.lockdownWave = 1;
    this.callbacks.onLockdown?.(null);
    this.resetRaid();
    if (!silent) {
      this.buildWorld();
      this.resetView();
      this.emitStats(true);
    }
  }

  private resetLockdownRun() {
    this.lockdownWave = 1;
    this.lockdownStatus = 'break';
    this.lockdownBreakLeft = LOCKDOWN_BREAK + 0.8;
    this.lockdownTimeLeft = 0;
    this.lockdownScore = 0;
    this.lockdownKills = 0;
    this.lockdownQueue = [];
    this.lockdownSpawned = 0;
    this.lockdownSpawnTimer = 0;
    this.lockdownEmitAt = -1;
    this.lockdownLastKey = '';
  }

  private lockdownThreats(): number {
    const alive = this.subjects.filter((rd) => !rd.removed && rd.alive).length;
    if (this.lockdownStatus !== 'wave') return alive;
    return alive + Math.max(0, this.lockdownQueue.length - this.lockdownSpawned);
  }

  private emitLockdown(force = false) {
    if (!this.lockdownActive) return;
    const state: LockdownState = {
      wave: this.lockdownWave,
      status: this.lockdownStatus,
      timeLeft: Math.max(0, this.lockdownTimeLeft),
      breakLeft: Math.max(0, this.lockdownBreakLeft),
      threats: this.lockdownThreats(),
      total: this.lockdownQueue.length,
      score: this.lockdownScore,
      kills: this.lockdownKills,
    };
    const key = `${state.wave}|${state.status}|${state.threats}|${state.total}|${state.score}|${state.kills}|${Math.floor(state.timeLeft * 10)}|${Math.floor(state.breakLeft * 10)}`;
    if (!force && key === this.lockdownLastKey && this.time - this.lockdownEmitAt < 0.09) return;
    this.lockdownLastKey = key;
    this.lockdownEmitAt = this.time;
    this.callbacks.onLockdown?.(state);
  }

  /** Runs in real time so slow motion and impact frames cannot stretch the wave timer. */
  private updateLockdown(dtSec: number) {
    if (!this.lockdownActive) return;
    if (this.lockdownStatus === 'over' || this.lockdownStatus === 'won' || this.lockdownStatus === 'idle') {
      this.emitLockdown(false);
      return;
    }
    if (this.lockdownStatus === 'break') {
      this.lockdownBreakLeft = Math.max(0, this.lockdownBreakLeft - dtSec);
      if (this.lockdownBreakLeft <= 0) {
        const plan = lockdownPlan(this.lockdownWave);
        this.lockdownQueue = plan.kinds;
        this.lockdownSpawned = 0;
        this.lockdownSpawnTimer = 0;
        this.lockdownTimeLeft = plan.time;
        this.lockdownStatus = 'wave';
        this.audio.pop();
      }
      this.emitLockdown(false);
      return;
    }
    this.lockdownTimeLeft = Math.max(0, this.lockdownTimeLeft - dtSec);
    const plan = lockdownPlan(this.lockdownWave);
    if (this.lockdownSpawned < this.lockdownQueue.length) {
      this.lockdownSpawnTimer -= dtSec;
      let alive = this.subjects.filter((rd) => !rd.removed && rd.alive).length;
      while (this.lockdownSpawnTimer <= 0 && this.lockdownSpawned < this.lockdownQueue.length && alive < 8) {
        const kind = this.lockdownQueue[this.lockdownSpawned];
        const slot = LOCKDOWN_SPAWN_X[(this.lockdownSpawned * 3 + this.lockdownWave * 2) % LOCKDOWN_SPAWN_X.length];
        const x = clamp(slot + rand(-34, 34), 110, WORLD_W - 110);
        const spawned = this.spawnSubject(x, FLOOR_Y, undefined, false, kind);
        this.lockdownSpawned += 1;
        this.lockdownSpawnTimer += plan.interval;
        alive += 1;
        this.particles.add({ kind: 'ring', x: spawned.rootX, y: FLOOR_Y - 106, size: 58, color: 'rgba(255,170,90,1)', maxLife: 0.3 });
      }
      if (this.lockdownSpawnTimer < 0) this.lockdownSpawnTimer = 0;
    }
    const alive = this.subjects.filter((rd) => !rd.removed && rd.alive).length;
    if (this.lockdownTimeLeft <= 0) {
      this.lockdownStatus = 'over';
      this.audio.lockdownFail();
      this.emitLockdown(true);
      return;
    }
    if (this.lockdownSpawned >= this.lockdownQueue.length && alive === 0) {
      this.lockdownScore += Math.round(this.lockdownTimeLeft) * 10 + this.lockdownWave * 50;
      this.bumpTrial('lockdownWaves', 1);
      if (this.lockdownWave >= LOCKDOWN_WAVES) {
        this.lockdownStatus = 'won';
      } else {
        this.lockdownWave += 1;
        this.lockdownStatus = 'break';
        this.lockdownBreakLeft = LOCKDOWN_BREAK;
      }
      this.audio.trialWin();
      this.particles.add({ kind: 'ring', x: WORLD_W / 2, y: 430, size: 240, color: 'rgba(130,245,205,1)', maxLife: 0.5 });
      this.particles.add({ kind: 'flash', x: WORLD_W / 2, y: 430, size: 130, maxLife: 0.2 });
    }
    this.emitLockdown(false);
  }

  private resetTrialRun() {
    this.trialElapsed = 0;
    this.trialCounts = emptyTrialCounts();
    this.trialComplete = false;
    this.trialSeen.clear();
    this.trialEmitAt = -1;
    this.trialLastKey = '';
  }

  /** Restores saved lifetime totals from the device. */
  loadCareer(saved: Partial<CareerStats> | null | undefined) {
    const next = emptyCareerStats();
    if (saved) {
      for (const stat of TRIAL_STATS) {
        const value = saved[stat];
        if (typeof value === 'number' && Number.isFinite(value) && value > 0) next[stat] = value;
      }
    }
    this.career = next;
    this.careerDirty = false;
  }

  getCareer(): CareerStats {
    return { ...this.career };
  }

  /** Sends the latest lifetime totals now, even if the throttle timer is not due. */
  flushCareer(): CareerStats {
    const snapshot = { ...this.career };
    this.careerDirty = false;
    this.careerEmitAt = performance.now();
    this.callbacks.onCareer?.(snapshot);
    return snapshot;
  }

  private addCareer(stat: TrialStat, amount: number) {
    if (amount <= 0 || !Number.isFinite(amount) || !this.progressEnabled) return;
    this.career[stat] += amount;
    this.careerDirty = true;
  }

  private emitCareerIfDue(now: number) {
    if (!this.careerDirty || now - this.careerEmitAt < 160) return;
    this.flushCareer();
  }

  /** Adds to lifetime totals and, during a live trial, to its goal counter. */
  private bumpTrial(stat: TrialStat, amount = 1) {
    if (amount <= 0 || !Number.isFinite(amount)) return;
    this.addCareer(stat, amount);
    if (!this.trialDef || this.trialComplete) return;
    this.trialCounts[stat] += amount;
  }

  /** Counts one subject only once per trial goal (freeze, ignite). Lifetime totals count every time. */
  private bumpUniqueTrial(stat: TrialStat, rd: Ragdoll) {
    this.addCareer(stat, 1);
    if (!this.trialDef || this.trialComplete) return;
    const key = `${stat}:${rd.id}`;
    if (this.trialSeen.has(key)) return;
    this.trialSeen.add(key);
    this.trialCounts[stat] += 1;
  }

  private emitTrial(force = false) {
    if (!this.trialDef) return;
    const key = `${JSON.stringify(this.trialCounts)}|${this.trialComplete}`;
    if (!force && key === this.trialLastKey && this.time - this.trialEmitAt < 0.095) return;
    this.trialLastKey = key;
    this.trialEmitAt = this.time;
    this.callbacks.onTrial?.({
      id: this.trialDef.id,
      elapsed: this.trialElapsed,
      counts: { ...this.trialCounts },
      complete: this.trialComplete,
    });
  }

  /** Checks trial goals. The clock itself runs on real time in the main loop. */
  private updateTrial() {
    const def = this.trialDef;
    if (!def) return;
    if (!this.trialComplete && def.goals.every((g) => this.trialCounts[g.stat] >= g.target)) {
      this.trialComplete = true;
      this.audio.trialWin();
    }
    this.emitTrial(false);
  }

  unlockAudio() {
    this.audio.unlock();
  }

  playUiSound(kind: 'click' | 'tool' = 'click') {
    this.audio.unlock();
    if (kind === 'tool') this.audio.tool();
    else this.audio.ui();
  }

  zoomBy(factor: number) {
    this.setZoom(this.cam.zoom * factor, this.originX, this.originY);
  }

  resetView() {
    this.cam = { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 1 };
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.clampCamera();
    this.emitCamera();
  }

  /** Slow motion toggle. The whole simulation runs at 0.35x speed while on. */
  setSlowmo(on: boolean) {
    if (this.slowmo === on) return;
    this.slowmo = on;
    this.accumulator = 0;
    if (on && !this.paused) {
      for (const rd of this.subjects) {
        if (rd.removed || !rd.alive || rd.speech || rd.voiceCooldown > 0) continue;
        if (Math.random() < 0.75) {
          this.pendingSpeech.push({ rd, text: pickRandom(SLOWMO_LINES), delay: rand(0.15, 0.7), partner: null });
        }
      }
    }
  }

  isSlowmo(): boolean {
    return this.slowmo;
  }

  /** Dummy type that the Dummy Spawner drops next. */
  setSpawnKind(kind: DummyKind) {
    if (!DUMMY_TYPE_BY_ID[kind]) return;
    this.spawnKind = kind;
  }

  getSpawnKind(): DummyKind {
    return this.spawnKind;
  }

  // -------------------------------------------------------------------------
  // Camera, view, settings
  // -------------------------------------------------------------------------

  private emitCamera() {
    this.callbacks.onCamera?.(this.cam.zoom);
  }

  private setZoom(zoom: number, anchorSx: number, anchorSy: number) {
    const nz = clamp(zoom, 1, MAX_ZOOM);
    if (Math.abs(nz - this.cam.zoom) < 0.001) return;
    const anchorX = this.cam.x + (anchorSx - this.originX) / this.scale;
    const anchorY = this.cam.y + (anchorSy - this.originY) / this.scale;
    this.cam.zoom = nz;
    this.clampCamera();
    this.cam.x = anchorX - (anchorSx - this.originX) / this.scale;
    this.cam.y = anchorY - (anchorSy - this.originY) / this.scale;
    this.clampCamera();
    this.pausedDirty = true;
    this.emitCamera();
  }

  private clampCamera() {
    this.scale = this.baseScale * this.cam.zoom;
    const maxOffX = Math.max(0, WORLD_W / 2 - WORLD_W / (2 * this.cam.zoom));
    const maxOffY = Math.max(0, WORLD_H / 2 - WORLD_H / (2 * this.cam.zoom));
    this.cam.x = clamp(this.cam.x, WORLD_W / 2 - maxOffX, WORLD_W / 2 + maxOffX);
    this.cam.y = clamp(this.cam.y, WORLD_H / 2 - maxOffY, WORLD_H / 2 + maxOffY);
  }

  private screenToWorld(sx: number, sy: number) {
    return {
      x: this.cam.x + (sx - this.originX) / this.scale,
      y: this.cam.y + (sy - this.originY) / this.scale,
    };
  }

  private worldToScreen(wx: number, wy: number) {
    return {
      x: this.originX + (wx - this.cam.x) * this.scale,
      y: this.originY + (wy - this.cam.y) * this.scale,
    };
  }

  /** Current Auto graphics step. */
  private autoInfo(): { tier: DetailQuality; scale: number } {
    return AUTO_STEPS[Math.max(0, Math.min(AUTO_STEPS.length - 1, this.autoStep))];
  }

  /** Detail level in use: the manual choice, or the current Auto step. */
  private effectiveQuality(): DetailQuality {
    const q = this.settings.quality;
    return q === 'auto' ? this.autoInfo().tier : q;
  }

  /** Backdrop resolution multiplier for the current graphics setting. */
  private qualityRes(): number {
    const q = this.effectiveQuality();
    return q === 'low' ? 1 : q === 'medium' ? 1.5 : 2;
  }

  /** Particle count multiplier for dust, sparks, wood and blood. */
  private fxScale(): number {
    const q = this.effectiveQuality();
    const base = q === 'low' ? 0.45 : q === 'medium' ? 0.75 : 1;
    // A burst can stall a frame even on High. While the load signal is up, new
    // effects are thinned out and recover as frames settle. A manual quality
    // pick is left alone, so only Auto trims this way.
    if (this.settings.quality !== 'auto') return base;
    return base * (1 - 0.45 * this.framePressure);
  }

  /** Applies the graphics setting: render resolution, backdrop, particles, shadows, physics steps. */
  private applyQuality(doResize = true) {
    const q = this.effectiveQuality();
    const res = this.qualityRes();
    if (this.backdropRes !== res) {
      this.backdropRes = res;
      this.backdrop = buildBackdrop(this.mapId, res);
    }
    this.particles.cap = q === 'low' ? 280 : q === 'medium' ? 560 : 900;
    if (this.particles.list.length > this.particles.cap) {
      this.particles.list.splice(0, this.particles.list.length - this.particles.cap);
    }
    // Slightly lighter physics keeps piles stable while freeing main-thread time.
    this.engine.positionIterations = q === 'low' ? 4 : q === 'medium' ? 6 : 8;
    this.engine.velocityIterations = q === 'low' ? 3 : q === 'medium' ? 5 : 6;
    this.engine.constraintIterations = q === 'low' ? 3 : q === 'medium' ? 4 : 5;
    this.sceneDirty = true;
    this.pausedDirty = true;
    if (doResize) this.resize();
  }

  private resize = () => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(320, window.innerHeight);
    const q = this.effectiveQuality();
    const autoScale = this.settings.quality === 'auto' ? this.autoInfo().scale : 1;
    const dprCap = (q === 'low' ? 0.85 : q === 'medium' ? 1.25 : 2) * autoScale;
    const dpr = Math.max(0.5, Math.min(dprCap, window.devicePixelRatio || 1));
    this.view = { w, h, dpr };
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    const mobile = w < 760;
    const compact = w <= 1040;
    this.leftSafe = mobile ? 8 : compact ? 84 : 236;
    this.rightSafe = mobile ? 8 : 24;
    this.topSafe = mobile ? 72 : 84;
    this.bottomSafe = mobile ? 118 : 16;
    const aw = Math.max(60, w - this.leftSafe - this.rightSafe);
    const ah = Math.max(60, h - this.topSafe - this.bottomSafe);
    this.baseScale = Math.min(aw / WORLD_W, ah / WORLD_H);
    this.originX = this.leftSafe + aw / 2;
    this.originY = this.topSafe + ah / 2;
    // A wide chamber on a tall narrow screen scales down to a strip. Start
    // closer in once, so the first view is playfield instead of bars. Fit view
    // and any zoom the player picks take over from there.
    if (!this.framedOnce && mobile && this.cam.zoom === 1) {
      this.framedOnce = true;
      this.cam.zoom = Math.min(2, MAX_ZOOM);
    }
    this.clampCamera();
    this.sceneDirty = true;
    this.pausedDirty = true;
    this.emitCamera();
  };

  private purgeGore() {
    this.bloodCtx.clearRect(0, 0, WORLD_W, WORLD_H);
    this.decalDirty = true;
    this.particles.removeBlood();
    if (this.grab) {
      const meta = getMeta(this.grab.body);
      if (meta?.type === 'part' && meta.part.detached) this.releaseGrab();
    }
    for (const rd of this.subjects) {
      rd.bleed = 0;
      rd.bleedAcc = 0;
      rd.bloodiness = 0;
      rd.spurt = 0;
      rd.acid = 0;
      const detached = rd.parts.filter((p) => p.detached);
      if (!detached.length) continue;
      const removed = new Set<Matter.Body>();
      for (const p of detached) {
        removed.add(p.body);
        if (this.grab?.body === p.body) this.releaseGrab();
        this.emitDust(p.body.position.x, p.body.position.y, 4, '#c9c1b5');
        Matter.Composite.remove(this.world, p.body);
      }
      rd.parts = rd.parts.filter((p) => !p.detached);
      for (const [name, c] of [...rd.constraints.entries()]) {
        if ((c.bodyA && removed.has(c.bodyA)) || (c.bodyB && removed.has(c.bodyB))) {
          Matter.Composite.remove(this.world, c);
          rd.constraints.delete(name);
        }
      }
    }
    for (const g of this.gibs) {
      if (this.grab?.body === g.body) this.releaseGrab();
      Matter.Composite.remove(this.world, g.body);
    }
    this.gibs = [];
    this.bloodPools = [];
    this.particles.removeBlood();
  }

  private emitStats(force = false) {
    const stats: Stats = {
      subjects: this.subjects.length,
      alive: this.subjects.filter((rd) => rd.alive).length,
      props: this.crates.length + this.barrels.length + this.glassPanes.length + this.grenades.length,
    };
    const key = `${stats.subjects}/${stats.alive}/${stats.props}`;
    if (!force && key === this.lastStatsKey) return;
    this.lastStatsKey = key;
    this.callbacks.onStats?.(stats);
  }

  private addShake(amount: number) {
    if (!this.settings.shake) return;
    this.shake = Math.min(26, Math.max(this.shake, amount));
  }

  // -------------------------------------------------------------------------
  // World building
  // -------------------------------------------------------------------------

  private buildWorld() {
    Matter.Composite.clear(this.world, false);
    this.subjects = [];
    this.crates = [];
    this.barrels = [];
    this.glassPanes = [];
    this.grenades = [];
    this.shards = [];
    this.pendingExplosions = [];
    this.tracers = [];
    this.slashes = [];
    this.rockets = [];
    this.bolts = [];
    this.clusterShells = [];
    this.strikes = [];
    this.singularities = [];
    this.gibs = [];
    this.bloodPools = [];
    this.plasmaShots = [];
    this.sawblades = [];
    this.turrets = [];
    this.boomerangs = [];
    this.swarms = [];
    this.lanceCharge = 0;
    this.lanceFiring = false;
    this.lanceTick = 0;
    this.lanceSound = 0;
    this.flashKick = 0;
    this.ripperSoundTimer = 0;
    this.acidSoundTimer = 0;
    this.mineSoundTimer = 0;
    this.spin = 0;
    this.charge = 0;
    this.chargeSound = 0;
    this.particles.clear();
    this.grab = null;
    this.swordDrag = null;
    this.primaryDown = false;
    this.hoverBody = null;
    this.healTarget = null;
    this.pendingSpeech = [];
    this.xrayRd = null;
    this.xrayAlpha = 0;
    this.freezeBeam = null;
    this.muzzleGlow = 0;
    this.muzzleFlash = 0;
    this.recoil = 0;
    this.hitMarker = 0;
    this.crosshairKick = 0;
    this.fireCooldown = 0;
    this.eraseTimer = 0;
    this.shake = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.subjectCounter = 0;
    this.glassCounter = 0;
    this.lastStatsKey = '';
    this.hitstop = 0;
    this.impactCooldown = 0;
    this.impactFrame = null;
    const map = MAPS[this.mapId];
    this.engine.gravity.y = map.gravity ?? 1;

    const statics: Matter.Body[] = [];
    const ground = Matter.Bodies.rectangle(WORLD_W / 2, FLOOR_Y + 50, WORLD_W, 100, {
      isStatic: true,
      friction: 0.92,
      restitution: 0.04,
      label: 'ground',
    });
    setMeta(ground, { type: 'static', staticKind: 'ground' });
    statics.push(ground);

    const leftWall = Matter.Bodies.rectangle(22, (22 + WORLD_H) / 2, 44, WORLD_H - 22, {
      isStatic: true,
      friction: 0.4,
      label: 'left wall',
    });
    const rightWall = Matter.Bodies.rectangle(WORLD_W - 22, (22 + WORLD_H) / 2, 44, WORLD_H - 22, {
      isStatic: true,
      friction: 0.4,
      label: 'right wall',
    });
    const ceiling = Matter.Bodies.rectangle(WORLD_W / 2, 11, WORLD_W - 88, 22, {
      isStatic: true,
      friction: 0.4,
      label: 'ceiling',
    });
    for (const b of [leftWall, rightWall, ceiling]) {
      setMeta(b, { type: 'static', staticKind: 'wall' });
      statics.push(b);
    }

    for (const p of map.platforms) {
      const w = p.right - p.left;
      const b = Matter.Bodies.rectangle(p.left + w / 2, p.top + p.thick / 2, w, p.thick, {
        isStatic: true,
        friction: 0.88,
        restitution: 0.05,
        chamfer: { radius: 4 },
        label: 'platform',
      });
      setMeta(b, { type: 'static', staticKind: 'platform' });
      statics.push(b);
    }
    Matter.Composite.add(this.world, statics);

    // Breakable glass panes.
    for (const g of map.glass) this.addGlass(g.x, g.top, g.w, g.h);

    // Wooden crates.
    for (const c of map.crates) this.addCrate(c.x, c.y);

    // Explosive barrels.
    for (const b of map.barrels) this.addBarrel(b.x, b.y);

    // Test subjects in different spots. Lockdown waves bring their own targets.
    if (this.lockdownActive) {
      this.subjectCounter = 0;
    } else {
      for (const s of map.subjects) this.spawnSubject(s.x, s.y, s.palette, true);
      this.subjectCounter = map.subjects.length;
    }

    // Lab Trial setup: extra targets and props on top of the chamber layout.
    if (this.trialDef) {
      for (const c of this.trialDef.crates ?? []) this.addCrate(c.x, c.y);
      for (const b of this.trialDef.barrels ?? []) this.addBarrel(b.x, b.y);
      for (const s of this.trialDef.spawns ?? []) this.spawnSubject(s.x, s.y, s.palette, true, s.kind);
    }
    this.emitStats(true);
  }

  private addCrate(x: number, y: number): Prop {
    const body = Matter.Bodies.rectangle(x, y, 62, 62, {
      density: 0.0013,
      friction: 0.66,
      frictionAir: 0.014,
      restitution: 0.08,
      chamfer: { radius: 4 },
      label: 'crate',
    });
    const prop: Prop = {
      kind: 'crate',
      body,
      hp: 55,
      maxHp: 55,
      alive: true,
      seed: Math.random() * 1000,
      burn: 0,
      char: 0,
    };
    setMeta(body, { type: 'prop', prop });
    this.crates.push(prop);
    Matter.Composite.add(this.world, body);
    return prop;
  }

  private addBarrel(x: number, y: number): Prop {
    const body = Matter.Bodies.rectangle(x, y, 46, 64, {
      density: 0.0016,
      friction: 0.55,
      frictionAir: 0.012,
      restitution: 0.12,
      chamfer: { radius: 10 },
      label: 'barrel',
    });
    const prop: Prop = {
      kind: 'barrel',
      body,
      hp: 42,
      maxHp: 42,
      alive: true,
      seed: Math.random() * 1000,
      burn: 0,
      char: 0,
    };
    setMeta(body, { type: 'prop', prop });
    this.barrels.push(prop);
    Matter.Composite.add(this.world, body);
    return prop;
  }

  private addGlass(x: number, top: number, w: number, h: number) {
    const y = top + h / 2;
    const body = Matter.Bodies.rectangle(x, y, w, h, {
      isStatic: true,
      friction: 0.2,
      restitution: 0.1,
      label: 'glass',
    });
    const glass: GlassPane = {
      id: ++this.glassCounter,
      body,
      x,
      y,
      w,
      h,
      hp: 55,
      maxHp: 55,
      alive: true,
      seed: Math.random() * 1000,
    };
    setMeta(body, { type: 'glass', glass });
    this.glassPanes.push(glass);
    Matter.Composite.add(this.world, body);
  }

  private wakeRagdoll(rd: Ragdoll) {
    for (const p of rd.parts) {
      if (!p.body.isStatic) Matter.Sleeping.set(p.body, false);
    }
  }

  private spawnSubject(
    feetX: number,
    feetY: number,
    paletteIndex?: number,
    silent = false,
    kind: DummyKind = 'normal',
    palOverride?: Palette,
    faction?: RaidFaction,
  ): Ragdoll {
    const def = DUMMY_TYPE_BY_ID[kind] ?? DUMMY_TYPE_BY_ID.normal;
    const sc = def.scale;
    const hpMul = def.healthMul;
    let pal: Palette;
    if (palOverride) pal = palOverride;
    else if (kind === 'police') pal = POLICE_PALETTE;
    else if (kind === 'hostile') pal = HOSTILE_PALETTE;
    else if (kind === 'big') pal = BIG_PALETTE;
    else if (kind === 'titan') pal = TITAN_PALETTE;
    else if (kind === 'ninja') pal = NINJA_PALETTE;
    else if (kind === 'bomber') pal = BOMBER_PALETTE;
    else if (kind === 'robot') pal = ROBOT_PALETTE;
    else if (kind === 'mech') pal = MECH_PALETTE;
    else if (kind === 'drone') pal = DRONE_PALETTE;
    else if (kind === 'cyborg') pal = CYBORG_PALETTE;
    else if (kind === 'revenant') pal = REVENANT_PALETTE;
    else if (kind === 'rogue') pal = ROGUE_PALETTE;
    else if (kind === 'squad') pal = SQUAD_PALETTE;
    else if (paletteIndex !== undefined) pal = PALETTES[((paletteIndex % PALETTES.length) + PALETTES.length) % PALETTES.length];
    else pal = PALETTES[this.subjectCounter++ % PALETTES.length];
    const id = this.nextSubjectId++;
    const fy = clamp(feetY, 200, FLOOR_Y);
    const wantX = clamp(feetX, 88, WORLD_W - 88);
    // User spawns and clones move to the nearest free spot so new dummies do not land in a pile.
    const tx = silent ? wantX : this.freeSpawnX(wantX, fy, sc);
    const ty = fy - FEET_OFFSET * sc;

    const rd: Ragdoll = {
      id,
      parts: [],
      constraints: new Map(),
      alive: true,
      health: 100 * hpMul,
      maxHealth: 100 * hpMul,
      bleed: 0,
      bleedAcc: 0,
      burn: 0,
      frozen: 0,
      acid: 0,
      spurt: 0,
      char: 0,
      hurtTimer: 0,
      deadTime: 0,
      causeOfDeath: '',
      reviveAt: 0,
      palette: pal,
      bloodiness: 0,
      impactCooldown: 0,
      removed: false,
      balance: silent ? 1 : 0,
      stagger: 0,
      rootX: tx,
      rootY: fy,
      standPhase: Math.random() * TAU,
      shock: 0,
      downTimer: 0,
      speech: null,
      walkDir: 0,
      walkGoal: null,
      blockedTimer: 0,
      walkTimer: rand(1.6, 4.2),
      walkPhase: Math.random() * TAU,
      walkAmt: 0,
      chatTimer: silent ? rand(2.2, 5.5) : rand(3.2, 7.5),
      talkWithId: 0,
      voiceCooldown: 0,
      panic: 0,
      witness: 0,
      fearX: 0,
      fearY: 0,
      dread: 0,
      panicSpread: 0,
      flinch: 0,
      kind,
      scale: sc,
      attackCooldown: 0,
      faction,
      aimAngle: faction ? (tx < WORLD_W / 2 ? 0 : Math.PI) : undefined,
    };

    const group = Matter.Body.nextGroup(true);
    const defs: Array<{ name: string; kind: PartKind; side: -1 | 0 | 1; x: number; y: number }> = [
      { name: 'head', kind: 'head', side: 0, x: tx, y: ty - 46 * sc },
      { name: 'torso', kind: 'torso', side: 0, x: tx, y: ty },
      { name: 'pelvis', kind: 'pelvis', side: 0, x: tx, y: ty + 35 * sc },
      { name: 'upperArmL', kind: 'upperArm', side: -1, x: tx - 23 * sc, y: ty - 5 * sc },
      { name: 'lowerArmL', kind: 'lowerArm', side: -1, x: tx - 23 * sc, y: ty + 29 * sc },
      { name: 'upperArmR', kind: 'upperArm', side: 1, x: tx + 23 * sc, y: ty - 5 * sc },
      { name: 'lowerArmR', kind: 'lowerArm', side: 1, x: tx + 23 * sc, y: ty + 29 * sc },
      { name: 'thighL', kind: 'thigh', side: -1, x: tx - 9 * sc, y: ty + 57 * sc },
      { name: 'shinL', kind: 'shin', side: -1, x: tx - 9 * sc, y: ty + 94 * sc },
      { name: 'thighR', kind: 'thigh', side: 1, x: tx + 9 * sc, y: ty + 57 * sc },
      { name: 'shinR', kind: 'shin', side: 1, x: tx + 9 * sc, y: ty + 94 * sc },
    ];
    const density: Record<PartKind, number> = {
      head: 0.0019,
      torso: 0.0022,
      pelvis: 0.002,
      upperArm: 0.0017,
      lowerArm: 0.0016,
      thigh: 0.0018,
      shin: 0.0017,
    };
    const bodies: Matter.Body[] = [];
    const map = new Map<string, RagdollPart>();
    for (const d of defs) {
      const shape = PART_SHAPE[d.kind];
      let body: Matter.Body;
      if (d.kind === 'head') {
        body = Matter.Bodies.circle(d.x, d.y, shape.radius * sc, {
          density: density[d.kind] * def.densityMul,
          friction: 0.55,
          frictionStatic: 0.8,
          frictionAir: 0.012,
          restitution: 0.04,
          collisionFilter: { group },
          label: d.name,
        });
      } else {
        const chamfer = (d.kind === 'torso' ? 8 : d.kind === 'pelvis' ? 5 : 3) * sc;
        body = Matter.Bodies.rectangle(d.x, d.y, shape.w * sc, shape.h * sc, {
          chamfer: { radius: chamfer },
          density: density[d.kind] * def.densityMul,
          friction: 0.55,
          frictionStatic: 0.8,
          frictionAir: 0.012,
          restitution: 0.04,
          collisionFilter: { group },
          label: d.name,
        });
      }
      const part: RagdollPart = {
        name: d.name,
        kind: d.kind,
        side: d.side,
        body,
        ragdoll: rd,
        hp: PART_HP[d.kind] * hpMul,
        maxHp: PART_HP[d.kind] * hpMul,
        detached: false,
      };
      setMeta(body, { type: 'part', part });
      rd.parts.push(part);
      map.set(d.name, part);
      bodies.push(body);
    }

    const constraints: Matter.Constraint[] = [];
    const connect = (
      name: string,
      aName: string,
      pa: { x: number; y: number },
      bName: string,
      pb: { x: number; y: number },
      stiffness: number,
    ) => {
      const a = map.get(aName)!;
      const b = map.get(bName)!;
      const ax = a.body.position.x + pa.x;
      const ay = a.body.position.y + pa.y;
      const bx = b.body.position.x + pb.x;
      const by = b.body.position.y + pb.y;
      const length = Math.hypot(ax - bx, ay - by);
      const c = Matter.Constraint.create({
        bodyA: a.body,
        pointA: pa,
        bodyB: b.body,
        pointB: pb,
        length,
        stiffness,
        damping: 0.14,
        label: name,
      });
      rd.constraints.set(name, c);
      constraints.push(c);
    };
    connect('waist', 'torso', { x: 0, y: 28 * sc }, 'pelvis', { x: 0, y: -7 * sc }, 0.98);
    connect('neck', 'torso', { x: 0, y: -28 * sc }, 'head', { x: 0, y: 18 * sc }, 0.92);
    connect('shoulderL', 'torso', { x: -16 * sc, y: -22 * sc }, 'upperArmL', { x: 0, y: -15 * sc }, 0.86);
    connect('shoulderR', 'torso', { x: 16 * sc, y: -22 * sc }, 'upperArmR', { x: 0, y: -15 * sc }, 0.86);
    connect('elbowL', 'upperArmL', { x: 0, y: 16 * sc }, 'lowerArmL', { x: 0, y: -15 * sc }, 0.9);
    connect('elbowR', 'upperArmR', { x: 0, y: 16 * sc }, 'lowerArmR', { x: 0, y: -15 * sc }, 0.9);
    connect('hipL', 'pelvis', { x: -9 * sc, y: 3 * sc }, 'thighL', { x: 0, y: -19 * sc }, 0.9);
    connect('hipR', 'pelvis', { x: 9 * sc, y: 3 * sc }, 'thighR', { x: 0, y: -19 * sc }, 0.9);
    connect('kneeL', 'thighL', { x: 0, y: 19 * sc }, 'shinL', { x: 0, y: -18 * sc }, 0.92);
    connect('kneeR', 'thighR', { x: 0, y: 19 * sc }, 'shinR', { x: 0, y: -18 * sc }, 0.92);

    Matter.Composite.add(this.world, [...bodies, ...constraints]);
    this.subjects.push(rd);

    if (!silent) {
      this.audio.pop();
      this.emitDust(tx, feetY - 2, 8, '#c7bfb1');
      this.particles.add({ kind: 'ring', x: tx, y: feetY - 2, size: 48 * sc, color: def.tint, maxLife: 0.34 });
      this.pendingSpeech.push({ rd, text: pickRandom(SPAWN_LINES[kind]), delay: rand(0.25, 0.6), partner: null });
      this.emitStats();
    }
    return rd;
  }

  private removeRagdoll(rd: Ragdoll, poof = true) {
    if (rd.removed) return;
    rd.removed = true;
    const torsoTmp = rd.parts.find((p) => p.kind === 'torso') ?? rd.parts[0];
    const px = torsoTmp?.body.position.x ?? 0;
    const py = torsoTmp?.body.position.y ?? 0;
    for (const p of rd.parts) {
      if (this.grab?.body === p.body) this.releaseGrab();
    }
    const objects: Array<Matter.Body | Matter.Constraint> = [];
    for (const p of rd.parts) objects.push(p.body);
    for (const c of rd.constraints.values()) objects.push(c);
    Matter.Composite.remove(this.world, objects);
    rd.constraints.clear();
    if (poof) {
      this.emitDust(px, py, 12, '#cfc8bb');
      this.particles.add({ kind: 'ring', x: px, y: py, size: 58, color: 'rgba(214,204,190,1)', maxLife: 0.32 });
      this.audio.poof();
    }
    this.subjects = this.subjects.filter((s) => s !== rd);
    if (this.xrayRd === rd) {
      this.xrayRd = null;
      this.xrayAlpha = 0;
    }
    this.pendingSpeech = this.pendingSpeech.filter((p) => p.rd !== rd && p.partner !== rd);
    this.emitStats();
  }

  // -------------------------------------------------------------------------
  // Ragdoll damage, death and dismemberment
  // -------------------------------------------------------------------------

  private isSeverable(part: RagdollPart): boolean {
    return !part.detached && part.kind !== 'torso' && part.kind !== 'pelvis';
  }

  private severLimb(part: RagdollPart, dir: { x: number; y: number }) {
    if (!this.settings.gore || part.detached) return;
    const rd = part.ragdoll;
    const k = part.side < 0 ? 'L' : 'R';
    let joint = '';
    let extraName: string | null = null;
    switch (part.kind) {
      case 'head':
        joint = 'neck';
        break;
      case 'upperArm':
        joint = 'shoulder' + k;
        extraName = 'lowerArm' + k;
        break;
      case 'lowerArm':
        joint = 'elbow' + k;
        break;
      case 'thigh':
        joint = 'hip' + k;
        extraName = 'shin' + k;
        break;
      case 'shin':
        joint = 'knee' + k;
        break;
      default:
        return;
    }
    const c = rd.constraints.get(joint);
    if (c) {
      Matter.Composite.remove(this.world, c);
      rd.constraints.delete(joint);
    }
    part.detached = true;
    Matter.Sleeping.set(part.body, false);
    if (extraName) {
      const extra = rd.parts.find((p) => p.name === extraName);
      if (extra) {
        extra.detached = true;
        Matter.Sleeping.set(extra.body, false);
      }
    }

    const sh = PART_SHAPE[part.kind];
    const offY = part.kind === 'head' ? sh.radius - 2 : -(sh.h / 2 - 2);
    const jx = part.body.position.x - Math.sin(part.body.angle) * offY;
    const jy = part.body.position.y + Math.cos(part.body.angle) * offY;
    const big = part.kind === 'head';
    const robot = isRobotKind(rd.kind);
    if (robot) {
      this.spawnSparks(jx, jy, -dir.x, -dir.y, big ? 24 : 12, '#ffd27a');
      this.emitOil(jx, jy, dir, big ? 16 : 9);
      if (big) {
        this.spawnGibs(jx, jy, dir, 3.2, ['gear', 'plate', 'bolt', 'gear']);
        this.addScorchDecal(jx, this.surfaceBelow(jx, jy) + 3, 24);
      }
    } else {
      this.bloodBurst(jx, jy, dir, big ? 34 : 16, 1.3, big ? 3 : 1);
      if (this.settings.gore) this.addFloorSplat(jx, jy, big ? 8 : 4.5);
      rd.bleed = Math.min(18, rd.bleed + (big ? 10 : part.kind === 'upperArm' || part.kind === 'thigh' ? 7.5 : 4.5));
      if (big) rd.spurt = 2.6;
    }
    rd.bloodiness = Math.min(1, rd.bloodiness + 0.25);

    if (big) {
      rd.health = 0;
      this.killRagdoll(rd, robot ? 'Head removed' : 'Decapitated');
    } else {
      const loss = part.kind === 'upperArm' || part.kind === 'thigh' ? 16 : 9;
      rd.health = Math.max(0, rd.health - loss);
    }
    this.addShake(big ? 5 : 3);
  }

  /** Scares every living dummy around a blast: flinch, cover up, panic and turn toward it. */
  private scareAt(x: number, y: number, radius: number, power: number) {
    for (const rd of this.subjects) {
      if (rd.removed || !rd.alive) continue;
      const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
      if (!torso) continue;
      const d = Math.hypot(torso.body.position.x - x, torso.body.position.y - y);
      if (d > radius) continue;
      const k = clamp(1 - d / radius, 0.25, 1);
      this.alertDummy(rd, x, y, 1.0 + 1.8 * k, power >= 11 && k > 0.3, k);
    }
  }

  /** One dummy reacts to a threat point: flinch, panic, run, shout and pass it on. */
  private alertDummy(rd: Ragdoll, x: number, y: number, panicTime: number, dread: boolean, force = 0.7) {
    rd.fearX = x;
    rd.fearY = y;
    rd.flinch = Math.max(rd.flinch, clamp(force, 0.3, 1));
    rd.panic = Math.max(rd.panic, panicTime);
    if (dread) rd.dread = Math.min(1, Math.max(rd.dread, 0.7 + 0.3 * force));
    rd.panicSpread = Math.max(rd.panicSpread, dread ? 1.2 : 0.7);
    // Run away from the threat instead of strolling into it.
    const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
    if (torso && rd.balance > 0.05) {
      rd.walkDir = torso.body.position.x >= x ? 1 : -1;
      rd.walkGoal = null;
      rd.walkTimer = rand(0.9, 1.6);
      rd.talkWithId = 0;
    }
    if (rd.alive && rd.voiceCooldown <= 0) {
      const robot = isRobotKind(rd.kind);
      const pool = rd.dread >= 0.7 ? PANIC_LINES : BLAST_LINES;
      this.speak(rd, pickRandom(robot ? WITNESS_ROBOT_LINES : pool));
    }
  }

  /** A dummy just died: nearby living dummies gasp, grab their heads and run. */
  private witnessDeath(rd: Ragdoll) {
    const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached) ?? rd.parts.find((p) => !p.detached);
    const x = torso ? torso.body.position.x : rd.rootX;
    const y = torso ? torso.body.position.y : rd.rootY - 60;
    for (const other of this.subjects) {
      if (other === rd || other.removed || !other.alive) continue;
      const ot = other.parts.find((p) => p.kind === 'torso' && !p.detached);
      if (!ot) continue;
      const d = Math.hypot(ot.body.position.x - x, ot.body.position.y - y);
      if (d > 580) continue;
      const k = clamp(1 - d / 580, 0.2, 1);
      other.witness = Math.max(other.witness, 1.2 + 0.9 * k);
      this.alertDummy(other, x, y, 1.8 + 2.2 * k, k > 0.45, 0.6 + 0.4 * k);
      other.panicSpread = Math.max(other.panicSpread, 1.4);
      if (other.alive && other.voiceCooldown <= 0) {
        const line = pickRandom(isRobotKind(other.kind) ? WITNESS_ROBOT_LINES : WITNESS_LINES);
        this.speak(other, line, null, true);
      }
    }
  }

  private killRagdoll(rd: Ragdoll, cause: string, credit = true) {
    if (!rd.alive) return;
    rd.alive = false;
    if (credit) {
      this.bumpTrial('kills', 1);
      if (rd.kind === 'titan') this.bumpTrial('titans', 1);
      if (rd.kind === 'ninja') this.bumpTrial('ninjas', 1);
      if (rd.kind === 'bomber') this.bumpTrial('bombers', 1);
      if (rd.kind === 'robot') this.bumpTrial('robots', 1);
      if (rd.kind === 'mech') this.bumpTrial('mechs', 1);
      if (rd.kind === 'revenant') this.bumpTrial('revenants', 1);
    }
    if (this.lockdownActive && this.lockdownStatus === 'wave') {
      this.lockdownKills += 1;
      this.lockdownScore += lockdownKillScore(rd.kind);
    }
    rd.health = 0;
    rd.deadTime = 0;
    rd.causeOfDeath = cause;
    // Revenants get back up a few seconds after they fall, unless acid or slag
    // dissolves them or the head is gone.
    rd.reviveAt = 0;
    if (rd.kind === 'revenant' && !/Dissolved|Melted/i.test(cause)) {
      const hasHead = rd.parts.some((p) => p.kind === 'head' && !p.detached);
      if (hasHead) rd.reviveAt = this.time + 4.5;
    }
    rd.balance = 0;
    rd.stagger = Math.max(rd.stagger, 0.25);
    rd.downTimer = 0;
    rd.speech = null;
    rd.talkWithId = 0;
    rd.walkDir = 0;
    rd.walkGoal = null;
    rd.walkAmt = 0;
    rd.panic = 0;
    rd.dread = 0;
    rd.panicSpread = 0;
    rd.flinch = 0;
    this.witnessDeath(rd);
    // Limp joints absorb more energy so dead dummies settle instead of bouncing in a pile.
    for (const c of rd.constraints.values()) c.damping = 0.32;
    this.pendingSpeech = this.pendingSpeech.filter((p) => p.rd !== rd);
    const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached) ?? rd.parts.find((p) => !p.detached);
    const robot = isRobotKind(rd.kind);
    if (torso) {
      if (robot && this.settings.gore) {
        this.spawnSparks(torso.body.position.x, torso.body.position.y, 0, -1, 10, '#ffd27a');
        this.emitOil(torso.body.position.x, torso.body.position.y, { x: rand(-0.3, 0.3), y: -0.8 }, 8);
      } else if (this.settings.gore) {
        rd.bleed = Math.min(18, rd.bleed + 7);
        this.bloodBurst(torso.body.position.x, torso.body.position.y, { x: rand(-0.3, 0.3), y: -0.8 }, 15, 1.5, 2);
        this.addFloorSplat(torso.body.position.x, torso.body.position.y, 5);
      } else {
        this.emitDust(torso.body.position.x, torso.body.position.y, 8, '#c9c1b5');
      }
    }
    if (this.healTarget === rd) this.healTarget = null;
    if (isExplosiveKind(rd.kind)) {
      // Bomber dummies and Tick Drones blow up a moment after they go down.
      const bp = torso ? { x: torso.body.position.x, y: torso.body.position.y } : { x: rd.rootX, y: rd.rootY - 60 };
      const drone = rd.kind === 'drone';
      this.pendingExplosions.push({ x: bp.x, y: bp.y, radius: drone ? 150 : 185, power: drone ? 13 : 16, delay: drone ? 0.35 : 0.55 });
      this.particles.add({ kind: 'ring', x: bp.x, y: bp.y, size: drone ? 78 : 96, color: 'rgba(255,140,80,1)', maxLife: 0.5 });
      this.audio.mineBeep();
    }
    this.emitStats();
  }

  /** A Revenant gets back up a few seconds after it falls. The head must still be on. */
  private reviveRevenant(rd: Ragdoll) {
    rd.reviveAt = 0;
    if (rd.removed || rd.alive) return;
    const head = rd.parts.find((p) => p.kind === 'head' && !p.detached);
    if (!head) return;
    rd.alive = true;
    rd.health = rd.maxHealth;
    rd.deadTime = 0;
    rd.causeOfDeath = '';
    rd.hurtTimer = 0;
    rd.frozen = 0;
    rd.burn = 0;
    rd.acid = 0;
    rd.shock = 0;
    rd.bleed = 0;
    rd.bleedAcc = 0;
    rd.spurt = 0;
    rd.balance = 0;
    rd.stagger = Math.max(rd.stagger, 0.45);
    rd.downTimer = 0.5;
    rd.panic = 0.3;
    for (const p of rd.parts) {
      if (p.detached) continue;
      p.hp = Math.max(p.hp, p.maxHp * 0.85);
    }
    for (const c of rd.constraints.values()) c.damping = 0.14;
    this.wakeRagdoll(rd);
    const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached) ?? head;
    const x = torso.body.position.x;
    const y = torso.body.position.y;
    this.particles.add({ kind: 'ring', x, y, size: 98, color: 'rgba(143,240,200,1)', maxLife: 0.5 });
    this.particles.add({ kind: 'ring', x, y, size: 54, color: 'rgba(224,255,244,1)', maxLife: 0.32 });
    for (let i = 0; i < 10; i++) {
      this.particles.add({
        kind: 'ember',
        x: x + rand(-20, 20),
        y: y + rand(-30, 30),
        vx: rand(-40, 40),
        vy: rand(-80, -20),
        size: rand(1.5, 3),
        gravity: -40,
        drag: 0.7,
        maxLife: rand(0.4, 0.8),
        color: '#8ff0c8',
      });
    }
    this.speak(rd, pickRandom(REVENANT_RISE_LINES), null, true);
    this.emitStats();
  }

  private damageRagdoll(
    rd: Ragdoll,
    part: RagdollPart,
    amount: number,
    point: { x: number; y: number },
    dir: { x: number; y: number },
    source: DamageSource,
  ) {
    if (rd.removed) return;
    if (part.detached) {
      if (this.settings.gore && amount > 6) this.bloodBurst(point.x, point.y, dir, 5, 1, 0);
      return;
    }
    let dmg = amount;
    if (rd.frozen > 0.35) dmg *= 1.2;
    part.hp = Math.max(0, part.hp - dmg);
    const hpBefore = rd.health;
    rd.health = Math.max(0, hpBefore - dmg * (part.kind === 'head' ? 1.2 : 1));
    if (rd.alive && hpBefore > rd.health && source !== 'raid') this.bumpTrial('damage', hpBefore - rd.health);
    rd.hurtTimer = 0.4;
    rd.bloodiness = Math.min(1, rd.bloodiness + dmg / 190);
    this.wakeRagdoll(rd);
    // Heavy hits freeze the scene for a moment and flash a comic burst.
    if (amount >= 22 && source !== 'fire' && source !== 'shock' && source !== 'raid') {
      this.triggerImpactFrame(point.x, point.y, clamp(amount / 55, 0.75, 1.5));
    }

    // Real hits knock a living subject off balance. Hard hits and head wounds
    // put it on the floor for a while. After that it gets up slowly.
    if (source !== 'fire' && rd.alive) {
      const isHead = part.kind === 'head';
      let down = 0;
      if (isHead) down = 2.3 + clamp(amount * 0.055, 0, 3.4);
      else if (source === 'explosion') down = 1.3 + clamp(amount * 0.022, 0, 2.2);
      else if (source === 'hammer') down = 1.0 + clamp(amount * 0.02, 0, 1.8);
      else if (source === 'sword') down = 0.8 + clamp(amount * 0.018, 0, 1.4);
      else if (source === 'impact') down = amount > 7 ? clamp((amount - 4) * 0.2, 0.5, 3.4) : 0;
      else if (source === 'shock') down = 0.7;
      else if (source === 'raid') down = clamp(amount * 0.045, 0.3, 1.2);
      else if (source === 'bullet') down = amount >= 26 ? clamp((amount - 16) * 0.12, 0.4, 3.2) : 0;
      rd.stagger = Math.max(rd.stagger, clamp(amount * 0.024, 0.22, 1.5));
      rd.downTimer = Math.max(rd.downTimer, down);
      rd.balance = 0;
      rd.walkDir = 0;
      rd.walkGoal = null;
      rd.walkAmt = 0;
      rd.talkWithId = 0;
    }
    if (source === 'shock') rd.shock = Math.max(rd.shock, 0.55);

    if (this.settings.gore) {
      rd.bleed = Math.min(16, rd.bleed + dmg * 0.085 + 0.25);
      this.bloodBurst(point.x, point.y, dir, Math.min(26, 4 + dmg * 0.38), 1.0, dmg > 50 ? 2 : 0);
    } else {
      this.emitDust(point.x, point.y, clamp(dmg * 0.12, 3, 10), '#c9c1b5');
      if (source !== 'impact' && source !== 'fire') {
        this.spawnSparks(point.x, point.y, -dir.x, -dir.y, 3, '#ffe2b0');
      }
    }
    if (this.impactSoundTimer <= 0) {
      this.audio.impactFlesh();
      this.impactSoundTimer = 0.045;
    }

    if (part.hp <= 0 && this.settings.gore && this.isSeverable(part)) {
      this.severLimb(part, dir);
    }
    if (rd.health <= 0 && rd.alive) {
      const cause =
        source === 'fire'
          ? 'Burned'
          : source === 'explosion'
            ? 'Blown apart'
            : part.kind === 'head'
              ? 'Head trauma'
              : source === 'sword'
                ? 'Slashed'
                : source === 'shock'
                  ? 'Electrocuted'
                  : source === 'raid'
                    ? 'Gunfire'
                    : 'Trauma';
      this.killRagdoll(rd, cause, source !== 'raid');
    }
    if (rd.alive) {
      if (part.kind === 'head' && amount >= 10) this.speak(rd, pickRandom(HEAD_HURT_LINES));
      else if (amount >= 12) this.speak(rd, pickRandom(HURT_LINES));
    }
  }

  // -------------------------------------------------------------------------
  // Props, glass and explosions
  // -------------------------------------------------------------------------

  private damageCrate(
    prop: Prop,
    dmg: number,
    dir: { x: number; y: number },
    point: { x: number; y: number },
    source: DamageSource,
  ) {
    if (!prop.alive) return;
    Matter.Sleeping.set(prop.body, false);
    prop.hp -= dmg;
    if (prop.hp <= 0) {
      this.destroyCrate(prop, dir, false);
      return;
    }
    if (dmg > 4) {
      this.emitWood(point.x, point.y, dir, Math.min(7, 2 + dmg * 0.12));
      if (source !== 'explosion' && this.impactSoundTimer <= 0) {
        this.audio.impactWood();
        this.impactSoundTimer = 0.045;
      }
    }
  }

  private destroyCrate(prop: Prop, dir: { x: number; y: number } | null, quiet: boolean) {
    if (!prop.alive) return;
    prop.alive = false;
    this.bumpTrial('crates', 1);
    const pos = { x: prop.body.position.x, y: prop.body.position.y };
    if (this.grab?.body === prop.body) this.releaseGrab();
    Matter.Composite.remove(this.world, prop.body);
    this.crates = this.crates.filter((c) => c !== prop);
    this.emitWood(pos.x, pos.y, dir ?? { x: 0, y: -1 }, 20);
    this.emitDust(pos.x, pos.y, 8, '#bfa585');
    this.particles.add({ kind: 'ring', x: pos.x, y: pos.y, size: 68, color: 'rgba(214,173,120,0.9)', maxLife: 0.3 });
    if (quiet) this.audio.poof();
    else if (this.impactSoundTimer <= 0) {
      this.audio.impactWood();
      this.impactSoundTimer = 0.05;
    }
    this.emitStats();
  }

  private damageBarrel(
    prop: Prop,
    dmg: number,
    dir: { x: number; y: number },
    point: { x: number; y: number },
    source: DamageSource,
  ) {
    if (!prop.alive) return;
    Matter.Sleeping.set(prop.body, false);
    prop.hp -= dmg;
    this.spawnSparks(point.x, point.y, -dir.x, -dir.y, 4, '#ffd27a');
    if (source !== 'explosion' && this.impactSoundTimer <= 0) {
      this.audio.impactMetal();
      this.impactSoundTimer = 0.045;
    }
    if (prop.hp <= 0) this.explodeBarrel(prop);
  }

  private explodeBarrel(prop: Prop) {
    if (!prop.alive) return;
    prop.alive = false;
    this.bumpTrial('barrels', 1);
    const pos = { x: prop.body.position.x, y: prop.body.position.y };
    if (this.grab?.body === prop.body) this.releaseGrab();
    Matter.Composite.remove(this.world, prop.body);
    this.barrels = this.barrels.filter((b) => b !== prop);
    this.spawnSparks(pos.x, pos.y, 0, -1, 10, '#ffcf7a');
    this.emitDust(pos.x, pos.y, 6, '#a8a092');
    this.pendingExplosions.push({ x: pos.x, y: pos.y, radius: 178, power: 15.5, delay: 0.04 });
    this.emitStats();
  }

  private damageGlass(glass: GlassPane, dmg: number, point: { x: number; y: number }) {
    if (!glass.alive) return;
    glass.hp -= dmg;
    this.spawnSparks(point.x, point.y, 0, -1, 3, '#c8f2ff');
    if (glass.hp <= 0) {
      this.shatterGlass(glass);
      return;
    }
    if (this.impactSoundTimer <= 0) {
      this.audio.impactMetal();
      this.impactSoundTimer = 0.04;
    }
  }

  private shatterGlass(glass: GlassPane) {
    if (!glass.alive) return;
    glass.alive = false;
    this.bumpTrial('glass', 1);
    Matter.Composite.remove(this.world, glass.body);
    this.glassPanes = this.glassPanes.filter((g) => g !== glass);
    this.audio.glass();
    const top = glass.y - glass.h / 2;
    for (let i = 0; i < 28; i++) {
      this.particles.add({
        kind: 'glass',
        x: glass.x + rand(-glass.w / 2, glass.w / 2),
        y: top + Math.random() * glass.h,
        vx: rand(-260, 260),
        vy: rand(-240, 80),
        size: rand(2.2, 6.4),
        gravity: 980,
        drag: 0.25,
        vr: rand(-18, 18),
        maxLife: rand(1.4, 2.2),
        color: Math.random() < 0.5 ? 'rgba(170,232,248,0.72)' : 'rgba(210,246,255,0.65)',
      });
    }
    this.emitDust(glass.x, glass.y, 6, '#bfe6f2');
    for (let i = 0; i < 5; i++) {
      const sx = glass.x + rand(-glass.w / 2, glass.w / 2);
      const sy = glass.y + rand(-glass.h * 0.38, glass.h * 0.38);
      const size = rand(6, 11);
      const body = Matter.Bodies.polygon(sx, sy, 3, size, {
        density: 0.0007,
        friction: 0.42,
        frictionAir: 0.024,
        restitution: 0.22,
        label: 'shard',
      });
      const shard: Shard = { body, life: 4.5, maxLife: 4.5, size, seed: Math.random() * 100 };
      setMeta(body, { type: 'shard', shard });
      Matter.Body.setVelocity(body, { x: rand(-5, 5), y: rand(-5, -1.5) });
      Matter.Body.setAngularVelocity(body, rand(-0.3, 0.3));
      this.shards.push(shard);
      Matter.Composite.add(this.world, body);
    }
    this.emitStats();
  }

  private removeGrenade(g: Grenade, poof: boolean) {
    if (!this.grenades.includes(g)) return;
    const pos = { x: g.body.position.x, y: g.body.position.y };
    if (this.grab?.body === g.body) this.releaseGrab();
    this.grenades = this.grenades.filter((x) => x !== g);
    Matter.Composite.remove(this.world, g.body);
    if (poof) {
      this.emitDust(pos.x, pos.y, 6, '#c7bfb1');
      this.particles.add({ kind: 'ring', x: pos.x, y: pos.y, size: 30, color: 'rgba(220,214,196,1)', maxLife: 0.24 });
      this.audio.poof();
    }
    this.emitStats();
  }

  private removeShard(shard: Shard) {
    if (this.grab?.body === shard.body) this.releaseGrab();
    Matter.Composite.remove(this.world, shard.body);
    this.shards = this.shards.filter((s) => s !== shard);
  }

  private pickAttachedLimb(rd: Ragdoll, x: number, y: number): RagdollPart | null {
    let best: RagdollPart | null = null;
    let bestD = Infinity;
    for (const p of rd.parts) {
      if (p.detached) continue;
      if (p.kind !== 'upperArm' && p.kind !== 'lowerArm' && p.kind !== 'thigh' && p.kind !== 'shin') continue;
      const d = Math.hypot(p.body.position.x - x, p.body.position.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  private explodeAt(x: number, y: number, radius: number, power: number) {
    this.addShake(13);
    this.audio.explosion();
    this.triggerImpactFrame(x, y, clamp(power / 14, 0.9, 1.45));
    this.flashKick = Math.max(this.flashKick, clamp(power / 16, 0.4, 1));
    this.scareAt(x, y, radius * 2.1, power);

    // Visual effects.
    this.particles.add({ kind: 'flash', x, y, size: radius * 0.72, maxLife: 0.2 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 1.02, color: 'rgba(255,214,140,1)', maxLife: 0.42 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 0.62, color: 'rgba(255,246,214,1)', maxLife: 0.24 });
    for (let i = 0; i < 22; i++) {
      const a = Math.random() * TAU;
      const sp = rand(40, radius * 1.15);
      this.spawnFlameParticle(x + Math.cos(a) * rand(0, 18), y + Math.sin(a) * rand(0, 18), Math.cos(a) * sp, Math.sin(a) * sp - rand(40, 120), rand(10, 26), rand(0.38, 0.8));
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU;
      const sp = rand(15, radius * 0.42);
      this.particles.add({
        kind: 'smoke',
        x: x + Math.cos(a) * rand(0, 12),
        y: y + Math.sin(a) * rand(0, 12),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 30,
        size: rand(10, 23),
        gravity: -28,
        drag: 1.1,
        maxLife: rand(0.8, 1.6),
        color: Math.random() < 0.5 ? '#282726' : '#3a3532',
      });
    }
    this.spawnSparks(x, y, 0, -1, 26, '#ffcf7a');
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * TAU;
      const sp = rand(100, 400);
      this.particles.add({
        kind: 'ember',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 80,
        size: rand(1.4, 3.2),
        gravity: 200,
        drag: 0.7,
        maxLife: rand(0.5, 1.1),
        color: Math.random() < 0.5 ? '#ffb347' : '#ff7a36',
      });
    }
    const floorY = this.surfaceBelow(x, y);
    this.emitDust(x, Math.min(FLOOR_Y - 4, y + 10), 14, '#9c958a');
    this.addScorchDecal(x, floorY + 3, clamp(48 + radius * 0.24, 48, 94));

    // Impulse to nearby dynamic bodies.
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 26) continue;
      const falloff = Math.max(0, 1 - Math.max(0, d - 12) / radius);
      if (falloff <= 0) continue;
      const ux = d > 0.01 ? dx / d : rand(-0.5, 0.5);
      const uy = d > 0.01 ? dy / d : -1;
      const meta = getMeta(body);
      const massFactor = meta?.type === 'part' ? Math.min(1.5, 3.4 / Math.max(0.5, body.mass)) : 0.9;
      Matter.Sleeping.set(body, false);
      const dv = power * falloff * massFactor;
      Matter.Body.setVelocity(body, {
        x: body.velocity.x + ux * dv,
        y: body.velocity.y + uy * dv - dv * 0.22,
      });
      Matter.Body.setAngularVelocity(body, body.angularVelocity + rand(-0.3, 0.3) * falloff);
    }

    // Ragdoll damage.
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest) continue;
      const edgeDist = Math.max(0, nd - 14);
      if (edgeDist > radius) continue;
      const falloff = Math.max(0.12, 1 - edgeDist / radius);
      const dirOut =
        nd > 0.01
          ? { x: (nearest.body.position.x - x) / nd, y: (nearest.body.position.y - y) / nd }
          : { x: 0, y: -1 };
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 108 * falloff + 10, nearest.body.position, dirOut, 'explosion');
      if (this.settings.gore && falloff > 0.62 && !rd.alive) {
        const head = rd.parts.find((p) => p.kind === 'head' && !p.detached);
        if (head) this.shatterHead(rd, head, dirOut, 110 * falloff + 40);
      }
      if (this.settings.gore && falloff > 0.55) {
        const extra = this.pickAttachedLimb(rd, x, y);
        if (extra) this.severLimb(extra, dirOut);
      }
    }

    // Crates.
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const d = Math.hypot(crate.body.position.x - x, crate.body.position.y - y);
      if (d > radius + 34) continue;
      const falloff = Math.max(0.1, 1 - d / (radius + 34));
      const dir = d > 0.01 ? { x: (crate.body.position.x - x) / d, y: (crate.body.position.y - y) / d } : { x: 0, y: -1 };
      this.damageCrate(crate, 125 * falloff, dir, { x: crate.body.position.x, y: crate.body.position.y }, 'explosion');
    }

    // Other barrels chain-react.
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const d = Math.hypot(barrel.body.position.x - x, barrel.body.position.y - y);
      if (d > radius + 22) continue;
      const falloff = Math.max(0.15, 1 - d / (radius + 22));
      barrel.hp -= 130 * falloff;
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }

    // Glass and grenades.
    for (const glass of [...this.glassPanes]) {
      if (!glass.alive) continue;
      const d = Math.hypot(glass.x - x, glass.y - y);
      if (d < radius + Math.max(glass.w, glass.h) * 0.5) this.shatterGlass(glass);
    }
    for (const g of [...this.grenades]) {
      const d = Math.hypot(g.body.position.x - x, g.body.position.y - y);
      if (d < radius + 20) g.fuse = Math.min(g.fuse, 0.12 + 0.22 * Math.max(0, 1 - d / radius));
    }
    this.emitStats();
  }

  // -------------------------------------------------------------------------
  // Effects & small helpers
  // -------------------------------------------------------------------------

  /**
   * Starts a short freeze-frame with a comic burst at the hit point. Only one
   * frame plays at a time; a short cooldown keeps rapid hits from chaining.
   */
  private triggerImpactFrame(x: number, y: number, power = 1) {
    if (!this.settings.impactFrames) return;
    if (this.impactCooldown > 0) return;
    const p = clamp(power, 0.6, 1.6);
    this.impactCooldown = 0.26;
    this.hitstop = Math.max(this.hitstop, 0.055 + 0.045 * p);
    const duration = 0.15 + 0.085 * p;
    this.impactFrame = {
      x: clamp(x, 10, WORLD_W - 10),
      y: clamp(y, 10, WORLD_H - 10),
      timer: duration,
      duration,
      power: p,
      seed: Math.random() * 100,
      word:
        p >= 1.3
          ? pickRandom(['KRAKOOM!', 'BOOM!', 'KABOOM!'])
          : p >= 1.05
            ? pickRandom(['KRACK!', 'WHAM!', 'CRUNCH!'])
            : p >= 0.85
              ? pickRandom(['POW!', 'BAM!', 'THWACK!'])
              : null,
    };
  }

  private surfaceBelow(x: number, y: number): number {
    let best = FLOOR_Y;
    for (const p of MAPS[this.mapId].platforms) {
      if (x >= p.left && x <= p.right && y <= p.top) best = Math.min(best, p.top);
    }
    return best;
  }

  private surfaceCross(x: number, y: number, nx: number, ny: number, r: number): number | null {
    if (nx >= 0 && nx <= WORLD_W && ny + r >= FLOOR_Y && y + r <= FLOOR_Y + 3) return FLOOR_Y;
    for (const p of MAPS[this.mapId].platforms) {
      if (nx >= p.left - 2 && nx <= p.right + 12 && ny + r >= p.top && y + r <= p.top + 2) return p.top;
    }
    return null;
  }

  private addFloorSplat(x: number, y: number, size: number) {
    if (!this.settings.gore) return;
    const fx = clamp(x, CHAMBER.left + 10, CHAMBER.right - 10);
    const surface = this.surfaceBelow(fx, y);
    this.addBloodSplat(fx + rand(-18, 18), surface + 3, size, rand(-120, 120), 100);
  }

  private addBloodSplat(x: number, y: number, size: number, vx: number, _vy: number) {
    if (!this.settings.gore) return;
    if (x < -20 || x > WORLD_W + 20) return;
    this.decalDirty = true;
    this.hasDecals = true;
    const c = this.bloodCtx;
    const cx = clamp(x, CHAMBER.left + 5, CHAMBER.right - 5);
    const cy = clamp(y, CHAMBER.top + 6, FLOOR_Y + 7);
    const r = clamp(size * 1.1, 1.8, 8.5);
    const dir = vx >= 0 ? 1 : -1;
    if (cy > FLOOR_Y - 90 && r >= 2.3 && this.bloodPools.length < 70) {
      const last = this.bloodPools[this.bloodPools.length - 1];
      if (!last || Math.hypot(last.x - cx, last.y - cy) > r * 1.4) {
        this.bloodPools.push({ x: cx, y: Math.min(FLOOR_Y + 6, cy), r: r * rand(0.9, 1.25), cap: r * rand(2.3, 4.1), seed: Math.random() * 100 });
      } else {
        last.cap = Math.min(r * 5.5, last.cap + r * 0.45);
      }
    }
    c.save();
    c.fillStyle = 'rgba(122,9,16,0.82)';
    c.beginPath();
    c.ellipse(cx, cy, r * 1.35, r * 0.55, 0, 0, TAU);
    c.fill();
    c.fillStyle = 'rgba(170,17,25,0.5)';
    c.beginPath();
    c.ellipse(cx - r * 0.2, cy - r * 0.1, r * 0.8, r * 0.3, 0, 0, TAU);
    c.fill();
    const n = 2 + Math.floor(r * 0.5);
    for (let i = 0; i < n; i++) {
      const off = r * rand(1.2, 2.7);
      const ox = cx + dir * off + rand(-r * 0.4, r * 0.4);
      const oy = cy + rand(-r * 0.5, r * 0.5);
      c.fillStyle = `rgba(122,9,16,${rand(0.5, 0.8).toFixed(2)})`;
      c.beginPath();
      c.arc(ox, oy, r * rand(0.12, 0.36), 0, TAU);
      c.fill();
    }
    c.restore();
  }

  private addScorchDecal(x: number, y: number, r: number) {
    this.decalDirty = true;
    this.hasDecals = true;
    const c = this.scorchCtx;
    const cx = clamp(x, 24, WORLD_W - 24);
    const cy = clamp(y, 40, FLOOR_Y + 8);
    c.save();
    const g = c.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(8,7,7,0.72)');
    g.addColorStop(0.55, 'rgba(10,8,7,0.42)');
    g.addColorStop(1, 'rgba(10,8,7,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, cy, r * 1.25, r * 0.55, 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(8,7,7,0.34)';
    c.lineWidth = 3;
    c.lineCap = 'round';
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * TAU;
      const r1 = r * rand(0.2, 0.5);
      const r2 = r * rand(0.62, 1.15);
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r1 * 1.2, cy + Math.sin(a) * r1 * 0.5);
      c.lineTo(cx + Math.cos(a) * r2 * 1.2, cy + Math.sin(a) * r2 * 0.5);
      c.stroke();
    }
    c.restore();
  }

  private addHoleDecal(x: number, y: number) {
    this.decalDirty = true;
    this.hasDecals = true;
    const c = this.scorchCtx;
    c.save();
    c.fillStyle = 'rgba(6,8,11,0.62)';
    c.beginPath();
    c.arc(x, y, 2.6, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(205,220,240,0.22)';
    c.lineWidth = 1.2;
    c.beginPath();
    c.arc(x, y, 4.3, 0, TAU);
    c.stroke();
    c.restore();
  }

  private emitDust(x: number, y: number, count: number, color = '#b9b1a3') {
    const n = Math.max(1, Math.round(count * this.fxScale()));
    for (let i = 0; i < n; i++) {
      this.particles.add({
        kind: 'dust',
        x: x + rand(-8, 8),
        y: y + rand(-8, 8),
        vx: rand(-45, 45),
        vy: rand(-45, 10),
        size: rand(3, 7),
        gravity: -6,
        drag: 2.2,
        maxLife: rand(0.35, 0.75),
        color,
      });
    }
  }

  private spawnSparks(x: number, y: number, dx: number, dy: number, count: number, color: string) {
    const n = Math.max(1, Math.round(count * this.fxScale()));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = rand(140, 520);
      this.particles.add({
        kind: 'spark',
        x: x + rand(-3, 3),
        y: y + rand(-3, 3),
        vx: dx * rand(80, 320) + Math.cos(a) * sp * 0.6,
        vy: dy * rand(80, 320) + Math.sin(a) * sp * 0.6 - 60,
        size: rand(1.2, 2.4),
        gravity: 620,
        drag: 0.5,
        maxLife: rand(0.15, 0.32),
        color,
      });
    }
  }

  private emitWood(x: number, y: number, dir: { x: number; y: number }, count: number) {
    const base = Math.hypot(dir.x, dir.y) > 0.01 ? Math.atan2(dir.y, dir.x) : -Math.PI / 2;
    const colors = ['#8a5a2f', '#6f4523', '#a87340', '#5c3a1f'];
    const nPieces = Math.max(1, Math.round(count * this.fxScale()));
    for (let i = 0; i < nPieces; i++) {
      const a = base + rand(-1.15, 1.15);
      const sp = rand(90, 430);
      this.particles.add({
        kind: 'wood',
        x: x + rand(-8, 8),
        y: y + rand(-8, 8),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 70,
        size: rand(2.6, 6.2),
        gravity: 1000,
        drag: 0.25,
        vr: rand(-14, 14),
        maxLife: rand(1.0, 1.7),
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  private spawnFlameParticle(x: number, y: number, vx: number, vy: number, size: number, life: number) {
    this.particles.add({
      kind: 'fire',
      x,
      y,
      vx,
      vy,
      size,
      maxLife: life,
    });
  }

  /** Sprays dark oil and sparks from robot chassis damage. */
  private emitOil(x: number, y: number, dir: { x: number; y: number }, intensity: number) {
    if (!this.settings.gore) return;
    const dirMag = Math.hypot(dir.x, dir.y);
    const baseAng = dirMag > 0.01 ? Math.atan2(dir.y, dir.x) : -Math.PI / 2;
    const n = Math.max(2, Math.round(clamp(intensity, 2, 24) * this.fxScale()));
    for (let i = 0; i < n; i++) {
      const a = baseAng + rand(-1.0, 1.0);
      const sp = 80 + Math.random() * intensity * 22;
      this.particles.add({
        kind: 'oil',
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(a) * sp + dir.x * 40,
        vy: Math.sin(a) * sp + dir.y * 40 - 20,
        size: rand(1.5, 4.0),
        gravity: 980,
        drag: 0.2,
        maxLife: 2.2,
        color: Math.random() < 0.5 ? '#2a2116' : '#3d3020',
      });
    }
  }

  /** Pops a head apart: skull and brain pieces fly out as physical gibs. */
  private shatterHead(rd: Ragdoll, part: RagdollPart, dir: { x: number; y: number }, power: number) {
    if (!this.settings.gore || part.detached) return;
    const robot = isRobotKind(rd.kind);
    const robotHead = robot || rd.kind === 'cyborg';
    const c = rd.constraints.get('neck');
    if (c) {
      Matter.Composite.remove(this.world, c);
      rd.constraints.delete('neck');
    }
    if (this.grab?.body === part.body) this.releaseGrab();
    const b = part.body;
    const hx = b.position.x;
    const hy = b.position.y;
    Matter.Composite.remove(this.world, b);
    part.detached = true;
    rd.parts = rd.parts.filter((p) => p !== part);
    const dirMag = Math.hypot(dir.x, dir.y);
    const ux = dirMag > 0.01 ? dir.x / dirMag : rand(-0.4, 0.4);
    const uy = dirMag > 0.01 ? dir.y / dirMag : -1;
    const push = clamp(power * 0.17, 3.2, 12);
    const kinds: GibKind[] = robotHead
      ? ['gear', 'plate', 'bolt', 'gear', 'plate', 'bolt', 'gear', 'bolt']
      : ['skull', 'brain', 'meat', 'brain', 'eye', 'meat', 'eye', 'meat'];
    this.spawnGibs(hx, hy, { x: ux, y: uy }, push, kinds);
    if (robotHead) {
      this.spawnSparks(hx, hy, -ux, -uy, 32, '#ffd27a');
      this.emitOil(hx, hy, { x: ux, y: uy }, 24);
    } else {
      // Heavy spray toward the impact direction plus a wide fine mist.
      this.bloodBurst(hx, hy, { x: ux, y: uy }, 44, 1.5, 4);
      for (let i = 0; i < 22; i++) {
        const a = Math.atan2(uy, ux) + rand(-0.95, 0.95);
        const sp = rand(220, 760);
        this.particles.add({
          kind: 'blood',
          x: hx + rand(-5, 5),
          y: hy + rand(-5, 5),
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - rand(20, 180),
          size: rand(1.3, 4.2),
          gravity: 980,
          drag: 0.16,
          maxLife: 2.4,
          color: Math.random() < 0.35 ? '#8c0d15' : '#b81820',
        });
      }
      rd.bleed = Math.min(18, rd.bleed + 5);
      rd.spurt = 3.4;
      rd.bloodiness = 1;
      this.addFloorSplat(hx, hy, 10);
      this.bumpTrial('heads', 1);
    }
    this.killRagdoll(rd, robotHead ? 'Head popped' : 'Head blown off');
    this.addShake(7);
    this.audio.headPop();
  }

  /** Adds physical gib bodies (skull, brain, meat, eye, gear, plate, bolt) to the world. */
  private spawnGibs(x: number, y: number, dir: { x: number; y: number }, power: number, kinds: GibKind[]) {
    const dirAng = Math.atan2(dir.y, dir.x);
    const n = Math.max(2, Math.round(kinds.length * Math.max(0.6, this.fxScale())));
    for (let i = 0; i < n; i++) {
      const kind = kinds[i % kinds.length];
      const size =
        kind === 'skull'
          ? 10.5
          : kind === 'brain'
            ? 8
            : kind === 'meat'
              ? 5.5
              : kind === 'eye'
                ? 4
                : kind === 'gear'
                  ? 6.4
                  : kind === 'plate'
                    ? 7.2
                    : 3.6;
      const a = dirAng + rand(-0.8, 0.8);
      const sp = power * rand(0.5, 1.2) + rand(1.2, 3.2);
      const gx = x + rand(-4, 4);
      const gy = y + rand(-4, 4);
      const body =
        kind === 'skull'
          ? Matter.Bodies.circle(gx, gy, size * 0.85, {
              density: 0.0014,
              friction: 0.5,
              frictionAir: 0.012,
              restitution: 0.24,
              label: 'gib',
            })
          : Matter.Bodies.polygon(gx, gy, kind === 'bolt' || kind === 'eye' ? 6 : 5, size * 0.85, {
              density: 0.0012,
              friction: 0.5,
              frictionAir: 0.012,
              restitution: 0.28,
              label: 'gib',
            });
      const gib: Gib = {
        body,
        kind,
        size,
        life: 18,
        maxLife: 18,
        seed: Math.random() * 100,
        color: kind === 'brain' ? '#d98a94' : kind === 'skull' ? '#e8e0cc' : kind === 'meat' ? '#a3141c' : '#8f9fb2',
      };
      setMeta(body, { type: 'gib', gib });
      Matter.Body.setVelocity(body, {
        x: Math.cos(a) * sp + dir.x * power * 0.45,
        y: Math.sin(a) * sp + dir.y * power * 0.45 - rand(1.4, 4.6),
      });
      Matter.Body.setAngularVelocity(body, rand(-0.5, 0.5));
      this.gibs.push(gib);
      Matter.Composite.add(this.world, body);
    }
    while (this.gibs.length > 60) {
      const old = this.gibs.shift()!;
      Matter.Composite.remove(this.world, old.body);
    }
  }

  private updateGibs(dt: number) {
    if (!this.gibs.length) return;
    let changed = false;
    for (const g of [...this.gibs]) {
      g.life -= dt;
      if (g.life > 0) continue;
      changed = true;
      if (this.grab?.body === g.body) this.releaseGrab();
      Matter.Composite.remove(this.world, g.body);
      this.gibs = this.gibs.filter((x) => x !== g);
    }
    void changed;
  }

  /** Blood pools spread slowly across the floor after splats land. */
  private updateBloodPools(dt: number) {
    if (!this.bloodPools.length || !this.settings.gore) return;
    const c = this.bloodCtx;
    let grew = false;
    c.save();
    for (const p of this.bloodPools) {
      if (p.r >= p.cap - 0.25) continue;
      grew = true;
      p.r = Math.min(p.cap, p.r + dt * (5 + (p.cap - p.r) * 2.4));
      const wob = Math.sin(p.seed + p.r * 0.2) * 0.14;
      c.fillStyle = 'rgba(104,7,13,0.46)';
      c.beginPath();
      c.ellipse(p.x, p.y, p.r * 1.35, p.r * 0.42, 0, 0, TAU);
      c.fill();
      c.fillStyle = 'rgba(146,13,20,0.3)';
      c.beginPath();
      c.ellipse(p.x + wob * p.r, p.y - 0.8, p.r * 0.82, p.r * 0.22, 0, 0, TAU);
      c.fill();
    }
    c.restore();
    if (grew) {
      this.decalDirty = true;
      this.hasDecals = true;
    }
  }

  private bloodBurst(
    x: number,
    y: number,
    dir: { x: number; y: number },
    intensity: number,
    spread: number,
    chunks: number,
  ) {
    if (!this.settings.gore) {
      this.emitDust(x, y, clamp(intensity * 0.25, 2, 10), '#c9c1b5');
      return;
    }
    const dirMag = Math.hypot(dir.x, dir.y);
    const baseAng = dirMag > 0.01 ? Math.atan2(dir.y, dir.x) : -Math.PI / 2;
    const n = Math.max(2, Math.round(clamp(intensity, 2, 30) * 1.3 * this.fxScale()));
    for (let i = 0; i < n; i++) {
      const a = baseAng + rand(-spread * 1.15, spread * 1.15);
      const sp = 90 + Math.random() * intensity * 27;
      this.particles.add({
        kind: 'blood',
        x: x + rand(-5, 5),
        y: y + rand(-5, 5),
        vx: Math.cos(a) * sp + dir.x * 50,
        vy: Math.sin(a) * sp + dir.y * 50 - 20,
        size: rand(1.3, 5.0),
        gravity: 950,
        drag: 0.22,
        maxLife: 2.9,
        color: Math.random() < 0.3 ? '#8c0d15' : Math.random() < 0.65 ? '#b3161e' : '#c92129',
      });
    }
    const mists = Math.max(1, Math.round(clamp(2 + intensity * 0.12, 2, 6) * this.fxScale()));
    for (let i = 0; i < mists; i++) {
      this.particles.add({
        kind: 'mist',
        x: x + rand(-6, 6),
        y: y + rand(-6, 6),
        vx: dir.x * rand(40, 130) + rand(-60, 60),
        vy: dir.y * rand(30, 80) - 20 + rand(-40, 40),
        size: rand(4, 10),
        drag: 2.4,
        maxLife: rand(0.35, 0.7),
        color: '#a3171f',
      });
    }
    const nChunks = Math.round(chunks * this.fxScale());
    for (let i = 0; i < nChunks; i++) {
      const a = baseAng + rand(-spread, spread);
      const sp = rand(140, 340);
      this.particles.add({
        kind: 'chunk',
        x: x + rand(-4, 4),
        y: y + rand(-4, 4),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        size: rand(3, 6),
        gravity: 1000,
        drag: 0.12,
        vr: rand(-20, 20),
        maxLife: 2.8,
        color: '#8e0f18',
      });
    }
  }

  private applyImpulse(body: Matter.Body, dx: number, dy: number, mag: number, point: { x: number; y: number }) {
    if (body.isStatic) return;
    Matter.Sleeping.set(body, false);
    const inv = 1 / Math.max(0.5, body.mass);
    Matter.Body.setVelocity(body, {
      x: body.velocity.x + dx * mag * inv,
      y: body.velocity.y + dy * mag * inv,
    });
    const rx = point.x - body.position.x;
    const ry = point.y - body.position.y;
    const torque = rx * (dy * mag) - ry * (dx * mag);
    const inertia = body.inertia || 1;
    const dw = clamp((torque / inertia) * 0.8, -0.35, 0.35);
    Matter.Body.setAngularVelocity(body, body.angularVelocity + dw);
  }

  // -------------------------------------------------------------------------
  // Simulation loop
  // -------------------------------------------------------------------------

  private loop = (now: number) => {
    if (!this.running) return;
    const rawDt = Math.max(0, now - this.lastTime);
    const dtMs = Math.min(50, rawDt);
    this.lastTime = now;
    if (!this.paused) {
      const dtSec = dtMs / 1000;
      // Trial times and Lockdown timers use real seconds, so slow motion and impact frames do not add time.
      if (this.trialDef && !this.trialComplete) this.trialElapsed += dtSec;
      if (this.lockdownActive) this.updateLockdown(dtSec);
      if (this.raidEnabled) this.updateRaidClock(dtSec);
      if (this.impactCooldown > 0) this.impactCooldown = Math.max(0, this.impactCooldown - dtSec);
      if (this.impactFrame) {
        this.impactFrame.timer -= dtSec;
        if (this.impactFrame.timer <= 0) this.impactFrame = null;
      }
      if (this.hitstop > 0) {
        // Impact frame: hold the simulation still while the picture is on screen.
        this.hitstop = Math.max(0, this.hitstop - dtSec);
      } else {
        this.accumulator += dtMs * (this.slowmo ? SLOWMO_SCALE : 1);
        // Never chase more than a couple of steps while frames are already
        // late: a long frame that then runs four physics ticks only extends
        // the stall it was reacting to.
        const maxSteps = this.framePressure > 0.5 ? 2 : 4;
        let steps = 0;
        while (this.accumulator >= STEP && steps < maxSteps) {
          this.tick(STEP / 1000);
          this.accumulator -= STEP;
          steps++;
        }
        if (steps === maxSteps) this.accumulator = 0;
      }
      this.trackFrame(rawDt);
      this.emitCareerIfDue(now);
      this.render();
    } else {
      this.accumulator = 0;
      // Paused frames only redraw after an input, resize or setting change.
      if (this.pausedDirty) {
        this.pausedDirty = false;
        this.render();
      }
    }
    requestAnimationFrame(this.loop);
  };

  /** Measures frame time, reports the FPS meter and lets Auto graphics pick a lighter step. */
  private trackFrame(rawDt: number) {
    // Menus, modals and the intro add their own cost, so they do not count toward Auto graphics.
    const blocked = document.body.classList.contains('ui-blocking');
    if (rawDt <= 0 || rawDt > 250 || document.hidden || blocked) {
      this.fpsWindowTime = 0;
      this.fpsWindowFrames = 0;
      return;
    }
    if (this.settings.quality === 'auto' && this.qualityWarmup > 0) {
      this.qualityWarmup = Math.max(0, this.qualityWarmup - rawDt / 1000);
    }
    // Pressure reacts within a few frames, so an effect burst is damped while
    // it happens instead of after a 1.5 s average finally notices it.
    const load = Math.max(0, Math.min(1, (rawDt - 18) / 22));
    this.framePressure = Math.max(0, Math.min(1, this.framePressure + (load - this.framePressure) * 0.18));
    if (this.frameRing.length < 90) this.frameRing.push(rawDt);
    else {
      this.frameRing[this.frameRingAt % 90] = rawDt;
      this.frameRingAt++;
    }
    this.fpsWindowTime += rawDt;
    this.fpsWindowFrames++;
    if (this.fpsWindowTime < 500) return;
    const avg = this.fpsWindowTime / this.fpsWindowFrames;
    this.fpsWindowTime = 0;
    this.fpsWindowFrames = 0;
    this.callbacks.onFps?.(Math.round(1000 / avg));
    if (this.settings.quality === 'auto' && this.qualityWarmup <= 0) this.autoTune(avg, this.frameP90());
  }

  /** 90th percentile frame time over the recent window, in ms. */
  private frameP90(): number {
    const n = this.frameRing.length;
    if (n < 20) return 0;
    const sorted = this.frameRing.slice().sort((a, b) => a - b);
    return sorted[Math.min(n - 1, Math.floor(n * 0.9))];
  }

  /**
   * Auto graphics: step down after a short slow spell, recover only after a
   * long fast spell. A bad 90th percentile counts as a slow spell even when
   * the average looks fine, which is the shape of an effect burst.
   */
  private autoTune(avgMs: number, p90Ms = 0) {
    if (avgMs > AUTO_SLOW_MS || p90Ms > 30) {
      this.autoBad += 0.5;
      this.autoGood = 0;
    } else if (avgMs < AUTO_FAST_MS) {
      this.autoGood += 0.5;
      this.autoBad = Math.max(0, this.autoBad - 0.2);
    } else {
      this.autoBad = Math.max(0, this.autoBad - 0.15);
      this.autoGood = Math.max(0, this.autoGood - 0.25);
    }
    if (this.autoBad >= AUTO_STEP_DOWN_SEC && this.autoStep < AUTO_STEPS.length - 1) {
      this.autoStep++;
      this.autoBad = 0;
      this.autoGood = 0;
      this.qualityWarmup = 0.7;
      this.applyQuality();
    } else if (this.autoGood >= AUTO_STEP_UP_SEC && this.autoStep > 0) {
      this.autoStep--;
      this.autoBad = 0;
      this.autoGood = 0;
      this.qualityWarmup = 0.7;
      this.applyQuality();
    }
  }

  private tick(dt: number) {
    this.time += dt;
    this.updateTimers(dt);
    this.updateAim();

    const tool = this.tool;
    // Minigun barrels spin up while the trigger is held.
    if (tool.id === 'minigun') {
      if (this.primaryDown) this.spin = Math.min(1, this.spin + dt / 0.55);
      else this.spin = Math.max(0, this.spin - dt * 2.2);
    } else {
      this.spin = Math.max(0, this.spin - dt * 3.5);
    }

    if (this.primaryDown) {
      if (tool.id === 'minigun' && tool.gun) {
        if (this.fireCooldown <= 0 && this.spin > 0.2) {
          this.fireGun(tool, tool.gun);
          this.fireCooldown = tool.gun.cooldown * (1.9 - 0.9 * this.spin);
        }
      } else if (tool.id === 'railgun' && tool.gun) {
        this.tickRailgun(dt, tool, tool.gun);
      } else if (tool.id === 'rocket' && tool.gun) {
        if (this.fireCooldown <= 0) this.launchRocket(tool, tool.gun);
      } else if (tool.id === 'tesla' && tool.gun) {
        if (this.fireCooldown <= 0) this.fireTesla(tool, tool.gun);
      } else if (tool.id === 'plasma') {
        if (this.fireCooldown <= 0) this.firePlasma(tool);
      } else if (tool.gun) {
        if (this.fireCooldown <= 0) this.fireGun(tool, tool.gun);
      } else {
        switch (tool.id) {
          case 'heal':
            this.tickHeal(dt);
            break;
          case 'erase':
            if (this.eraseTimer <= 0) {
              this.eraseTimer = 0.065;
              this.eraseAtCursor();
            }
            break;
          case 'flame':
            this.tickFlame(dt);
            break;
          case 'freeze':
            this.tickFreeze(dt);
            break;
          case 'vortex':
            this.tickVortex(dt);
            break;
          case 'repulsor':
            this.tickRepulsor(dt);
            break;
          case 'ripper':
            this.tickRipper(dt);
            break;
          case 'skylance':
            this.tickSkyLance(dt);
            break;
          case 'acid':
            this.tickAcid(dt);
            break;
          default:
            break;
        }
      }
    } else {
      this.freezeBeam = null;
      this.healTarget = null;
      this.charge = Math.max(0, this.charge - dt * 6);
      this.lanceFiring = false;
      this.lanceCharge = 0;
    }

    this.updateRaid(dt);
    this.updateRagdolls(dt);
    this.updateChatter(dt);
    this.updateProps(dt);
    this.updateGrenades(dt);
    this.updatePendingExplosions(dt);
    this.updateShards(dt);
    this.updateRockets(dt);
    this.updateClusters(dt);
    this.updateStrikes(dt);
    this.updateSingularities(dt);
    this.updatePlasmaShots(dt);
    this.updateSawblades(dt);
    this.updateTurrets(dt);
    this.updateBoomerangs(dt);
    this.updateSwarms(dt);
    this.updateGibs(dt);
    this.updateBloodPools(dt);
    if (this.grab) this.updateGrab();

    this.updateParticles(dt);
    this.updateEffects(dt);
    this.updateRagdollPose(dt);

    this.applyFreezeDamping(true);
    Matter.Engine.update(this.engine, STEP);
    this.applyFreezeDamping(false);
    this.applyDeadDamping();
    this.enforceBounds();
    this.updateHazards(dt);
    this.updateTrial();

    this.updateHover();
  }

  private updateTimers(dt: number) {
    this.fireCooldown = Math.max(0, this.fireCooldown - dt);
    this.chargeSound = Math.max(0, this.chargeSound - dt);
    this.eraseTimer = Math.max(0, this.eraseTimer - dt);
    this.bounceSoundTimer = Math.max(0, this.bounceSoundTimer - dt);
    this.impactSoundTimer = Math.max(0, this.impactSoundTimer - dt);
    this.flameSoundTimer = Math.max(0, this.flameSoundTimer - dt);
    this.freezeSoundTimer = Math.max(0, this.freezeSoundTimer - dt);
    this.healSoundTimer = Math.max(0, this.healSoundTimer - dt);
    this.vortexSoundTimer = Math.max(0, this.vortexSoundTimer - dt);
    this.mineSoundTimer = Math.max(0, this.mineSoundTimer - dt);
    this.hitMarker = Math.max(0, this.hitMarker - dt);
    this.crosshairKick = Math.max(0, this.crosshairKick - dt * 6);
    this.muzzleFlash = Math.max(0, this.muzzleFlash - dt);
    this.muzzleGlow = Math.max(0, this.muzzleGlow - dt * 5.5);
    this.recoil = Math.max(0, this.recoil - dt * 7);
    this.flashKick = Math.max(0, this.flashKick - dt * 3.4);

    if (this.shake > 0.05) {
      this.shake = Math.max(0, this.shake - dt * (18 + this.shake * 2.2));
      this.shakeX = rand(-1, 1) * this.shake * 0.55;
      this.shakeY = rand(-1, 1) * this.shake * 0.55;
      if (this.shake <= 0.05) {
        this.shake = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
    } else if (this.shakeX !== 0 || this.shakeY !== 0) {
      this.shake = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }
  }

  private updateRagdolls(dt: number) {
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      if (rd.hurtTimer > 0) rd.hurtTimer = Math.max(0, rd.hurtTimer - dt);
      if (rd.impactCooldown > 0) rd.impactCooldown = Math.max(0, rd.impactCooldown - dt);
      if (rd.frozen > 0) rd.frozen = Math.max(0, rd.frozen - dt * 0.32);
      if (rd.stagger > 0) rd.stagger = Math.max(0, rd.stagger - dt);
      if (rd.shock > 0) {
        rd.shock = Math.max(0, rd.shock - dt);
        if (Math.random() < dt * 26) {
          const part = this.randomAttachedPart(rd);
          if (part) {
            this.particles.add({
              kind: 'spark',
              x: part.body.position.x + rand(-12, 12),
              y: part.body.position.y + rand(-16, 16),
              vx: rand(-180, 180),
              vy: rand(-180, 90),
              size: rand(0.8, 1.7),
              gravity: 160,
              drag: 0.6,
              maxLife: rand(0.08, 0.2),
              color: '#a8e6ff',
            });
          }
        }
      }
      if (!rd.alive) rd.deadTime += dt;
      if (!rd.alive && rd.reviveAt > 0 && this.time >= rd.reviveAt) this.reviveRevenant(rd);
      if (rd.downTimer > 0) rd.downTimer = Math.max(0, rd.downTimer - dt);
      if (rd.panic > 0) rd.panic = Math.max(0, rd.panic - dt);
      if (rd.panic <= 0) rd.dread = 0;
      if (rd.witness > 0) rd.witness = Math.max(0, rd.witness - dt);
      if (rd.flinch > 0) rd.flinch = Math.max(0, rd.flinch - dt * 1.7);
      // Panic is contagious: a screaming dummy sets off neighbors after a short beat.
      if (rd.panicSpread > 0) {
        rd.panicSpread = Math.max(0, rd.panicSpread - dt);
        if (rd.alive && rd.panic > 0.5) {
          const a = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
          if (a) {
            for (const other of this.subjects) {
              if (other === rd || other.removed || !other.alive || other.panic >= 0.6) continue;
              const b = other.parts.find((p) => p.kind === 'torso' && !p.detached);
              if (!b) continue;
              const d = Math.hypot(a.body.position.x - b.body.position.x, a.body.position.y - b.body.position.y);
              if (d < 200) {
                this.alertDummy(other, rd.fearX || a.body.position.x, rd.fearY || a.body.position.y, 1.5 + 1.5 * rd.dread, rd.dread > 0.5, 0.5);
                other.panicSpread = Math.min(other.panicSpread, 0.5);
              }
            }
          }
        }
      }
      if (rd.attackCooldown > 0) rd.attackCooldown = Math.max(0, rd.attackCooldown - dt);
      if (rd.voiceCooldown > 0) rd.voiceCooldown = Math.max(0, rd.voiceCooldown - dt);
      if (rd.chatTimer > 0) rd.chatTimer = Math.max(0, rd.chatTimer - dt);
      if (rd.speech) {
        rd.speech.life -= dt;
        if (rd.speech.life <= 0) {
          rd.speech = null;
          rd.talkWithId = 0;
        }
      }

      if (rd.burn > 0) {
        if (rd.frozen > 0.3) {
          rd.burn = Math.max(0, rd.burn - dt * 2.4);
        } else {
          rd.burn = Math.max(0, rd.burn - dt);
          rd.char = Math.min(1, rd.char + dt * 0.095);
          if (rd.alive) {
            rd.health = Math.max(0, rd.health - dt * 9.5);
            if (rd.health <= 0) this.killRagdoll(rd, 'Burned');
          }
          if (rd.alive && rd.voiceCooldown <= 0 && Math.random() < dt * 0.75) {
            this.speak(rd, pickRandom(BURN_LINES));
          }
          if (Math.random() < dt * 17) {
            const part = this.randomAttachedPart(rd);
            if (part) {
              const a = Math.random() * TAU;
              const off = Math.random() * 11;
              this.spawnFlameParticle(
                part.body.position.x + Math.cos(a) * off,
                part.body.position.y + Math.sin(a) * off,
                rand(-25, 25),
                rand(-70, -25),
                rand(7, 15),
                rand(0.3, 0.55),
              );
              if (Math.random() < 0.3) {
                this.particles.add({
                  kind: 'ember',
                  x: part.body.position.x + rand(-10, 10),
                  y: part.body.position.y + rand(-10, 10),
                  vx: rand(-40, 40),
                  vy: rand(-90, -30),
                  size: rand(1.2, 2.4),
                  gravity: -50,
                  drag: 0.6,
                  maxLife: rand(0.4, 0.8),
                  color: '#ffb347',
                });
              }
            }
          }
        }
      }

      // Acid corrosion: lingering damage. Robots corrode faster.
      if (rd.acid > 0) {
        rd.acid = Math.max(0, rd.acid - dt);
        if (rd.frozen > 0.3) {
          rd.acid = 0;
        } else {
          if (rd.alive) {
            const dps = isRobotKind(rd.kind) ? 22 : 12;
            rd.health = Math.max(0, rd.health - dt * dps);
            rd.hurtTimer = Math.max(rd.hurtTimer, 0.1);
            rd.bloodiness = Math.min(1, rd.bloodiness + dt * 0.14);
          }
          if (Math.random() < dt * 20) {
            const part = this.randomAttachedPart(rd);
            if (part) {
              this.particles.add({
                kind: 'acid',
                x: part.body.position.x + rand(-10, 10),
                y: part.body.position.y + rand(-14, 14),
                vx: rand(-40, 40),
                vy: rand(-80, -15),
                size: rand(2, 4.6),
                gravity: 320,
                drag: 0.5,
                maxLife: rand(0.35, 0.8),
                color: Math.random() < 0.5 ? '#8ee04a' : '#b6f26a',
              });
              if (Math.random() < 0.35) {
                this.particles.add({
                  kind: 'smoke',
                  x: part.body.position.x + rand(-8, 8),
                  y: part.body.position.y,
                  vx: rand(-15, 15),
                  vy: rand(-45, -15),
                  size: rand(5, 9),
                  gravity: -30,
                  drag: 1.2,
                  maxLife: rand(0.4, 0.8),
                  color: '#7fae5a',
                });
              }
            }
          }
          if (rd.alive && Math.random() < dt * 0.5) {
            this.speak(rd, pickRandom(isRobotKind(rd.kind) ? ROBOT_ACID_LINES : ACID_LINES));
          }
          if (rd.alive && rd.health <= 0) {
            this.bumpTrial('acid', 1);
            this.killRagdoll(rd, 'Dissolved in acid');
          }
        }
      }

      // Blood fountain from a severed neck.
      if (rd.spurt > 0 && this.settings.gore) {
        rd.spurt = Math.max(0, rd.spurt - dt);
        const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
        if (torso && !isRobotKind(rd.kind)) {
          const off = -32 * rd.scale;
          const nx = torso.body.position.x - Math.sin(torso.body.angle) * off;
          const ny = torso.body.position.y + Math.cos(torso.body.angle) * off;
          const strength = clamp(rd.spurt / 3.4, 0.25, 1);
          const drops = Math.random() < dt * 48 * strength * this.fxScale() ? 1 + Math.floor(Math.random() * 2) : 0;
          for (let i = 0; i < drops; i++) {
            this.particles.add({
              kind: 'blood',
              x: nx + rand(-2, 2),
              y: ny + rand(-2, 2),
              vx: torso.body.velocity.x * 4 + rand(-90, 90),
              vy: -rand(150, 370) * (0.5 + strength * 0.6),
              size: rand(1.6, 3.8),
              gravity: 950,
              drag: 0.1,
              maxLife: 2.4,
              color: Math.random() < 0.4 ? '#8c0d15' : '#b81820',
            });
          }
          if (Math.random() < dt * 14 * strength) {
            this.particles.add({
              kind: 'mist',
              x: nx,
              y: ny,
              vx: rand(-45, 45),
              vy: -rand(30, 90),
              size: rand(4, 9),
              drag: 2.2,
              maxLife: rand(0.3, 0.6),
              color: '#a3171f',
            });
          }
        }
      }

      // Damaged robots throw the odd spark and smoke puff while still standing.
      if (isRobotKind(rd.kind) && rd.alive && rd.hurtTimer > 0 && Math.random() < dt * 16) {
        const part = this.randomAttachedPart(rd);
        if (part) {
          this.spawnSparks(part.body.position.x, part.body.position.y, rand(-0.6, 0.6), -0.6, 1, '#ffd27a');
        }
      }

      if (this.settings.gore && rd.bleed > 0.02 && !isRobotKind(rd.kind)) {
        rd.bleed = Math.max(0, rd.bleed - dt * (0.2 + rd.bleed * 0.05));
        rd.bleedAcc += dt * rd.bleed * 2.7 * this.fxScale();
        while (rd.bleedAcc >= 1) {
          rd.bleedAcc -= 1;
          const part = this.pickBleedPart(rd);
          if (!part) {
            rd.bleed = 0;
            rd.bleedAcc = 0;
            break;
          }
          const pos = part.body.position;
          const a = Math.random() * TAU;
          const off = rand(3, 9);
          this.particles.add({
            kind: 'blood',
            x: pos.x + Math.cos(a) * off,
            y: pos.y + Math.sin(a) * off,
            vx: rand(-25, 25) + part.body.velocity.x * 8,
            vy: rand(20, 80),
            size: rand(1.5, 3.1),
            gravity: 950,
            drag: 0.15,
            maxLife: 2.6,
            color: '#b0151d',
          });
        }
      } else if (!this.settings.gore) {
        rd.bleed = 0;
        rd.bleedAcc = 0;
      }
    }
  }

  /** Start a speech bubble for a subject. Returns false when the subject cannot talk yet. */
  private speak(rd: Ragdoll, text: string, partner: Ragdoll | null = null, force = false): boolean {
    if (rd.removed || !rd.alive) return false;
    if (!force && rd.voiceCooldown > 0) return false;
    const dur = clamp(1.7 + text.length * 0.036, 2.0, 3.5);
    rd.speech = { text, life: dur, maxLife: dur };
    rd.voiceCooldown = dur + 0.5;
    rd.talkWithId = partner ? partner.id : 0;
    if (partner && !partner.removed) partner.talkWithId = rd.id;
    const syllables = clamp(Math.round(text.replace(/[^a-zA-Z ]/g, '').length / 3.2), 2, 7);
    const pitchK =
      rd.kind === 'titan'
        ? 0.45
        : rd.kind === 'big'
          ? 0.6
          : rd.kind === 'mech'
            ? 0.5
            : rd.kind === 'robot'
              ? 0.72
              : rd.kind === 'drone'
                ? 1.55
                : rd.kind === 'cyborg'
                  ? 0.88
                  : rd.kind === 'bomber'
                    ? 0.82
                    : rd.kind === 'police'
                      ? 0.9
                      : rd.kind === 'hostile'
                        ? 1.2
                        : rd.kind === 'ninja'
                          ? 1.38
                          : 1;
    this.audio.voice((150 + ((rd.id * 53) % 95)) * pitchK, syllables);
    return true;
  }

  private grabRagdoll(): Ragdoll | null {
    if (!this.grab) return null;
    const m = getMeta(this.grab.body);
    return m?.type === 'part' ? m.part.ragdoll : null;
  }

  /** Pair up nearby standing subjects for short chats and fire delayed replies. */
  private updateChatter(dt: number) {
    for (let i = this.pendingSpeech.length - 1; i >= 0; i--) {
      const ps = this.pendingSpeech[i];
      ps.delay -= dt;
      if (ps.delay <= 0) {
        this.pendingSpeech.splice(i, 1);
        const ok = this.speak(ps.rd, ps.text, ps.partner, true);
        if (!ok && ps.partner && ps.partner.alive) ps.partner.talkWithId = 0;
      }
    }
    // Pair scans are O(n^2): five times a second is plenty for casual chat.
    this.chatterTimer -= dt;
    if (this.chatterTimer > 0) return;
    this.chatterTimer = 0.2;
    const heldRd = this.grabRagdoll();
    for (const rd of this.subjects) {
      if (rd.removed || !rd.alive || rd.speech || rd.chatTimer > 0) continue;
      if (rd.balance < 0.999 || rd.downTimer > 0 || rd.stagger > 0 || heldRd === rd) continue;
      rd.chatTimer = rand(4.5, 9.5);
      if (rd.voiceCooldown > 0) continue;
      const myTorso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
      if (!myTorso) continue;
      let mate: Ragdoll | null = null;
      let bestD = 560;
      for (const other of this.subjects) {
        if (other === rd || other.removed || !other.alive || other.speech || heldRd === other) continue;
        if (other.balance < 0.999 || other.downTimer > 0 || other.stagger > 0 || other.voiceCooldown > 0) continue;
        const ot = other.parts.find((p) => p.kind === 'torso' && !p.detached);
        if (!ot) continue;
        const d = Math.hypot(
          ot.body.position.x - myTorso.body.position.x,
          ot.body.position.y - myTorso.body.position.y,
        );
        if (d < bestD) {
          bestD = d;
          mate = other;
        }
      }
      if (!mate) {
        // Police and hostile dummies sometimes mutter a line of their own.
        if ((rd.kind === 'police' || rd.kind === 'hostile') && Math.random() < 0.35) {
          this.speak(rd, pickRandom(rd.kind === 'police' ? POLICE_LINES : HOSTILE_LINES));
        } else if (isRobotKind(rd.kind) && Math.random() < 0.32) {
          this.speak(rd, pickRandom(ROBOT_MUTTER));
        }
        continue;
      }
      const [lineA, lineB] = pickRandom(CHAT_LINES);
      if (!this.speak(rd, lineA, mate, true)) continue;
      const delay = clamp(0.85 + lineA.length * 0.04, 1.1, 2.4);
      this.pendingSpeech.push({ rd: mate, text: lineB, delay, partner: rd });
      mate.voiceCooldown = Math.max(mate.voiceCooldown, delay + 0.4);
      mate.chatTimer = Math.max(mate.chatTimer, 5);
    }
  }

  private applyFreezeDamping(pre: boolean) {
    for (const rd of this.subjects) {
      if (rd.frozen <= 0) continue;
      const k = pre ? 0.82 : rd.frozen > 1.2 ? 0.14 : rd.frozen > 0.5 ? 0.42 : 0.8;
      for (const part of rd.parts) {
        const b = part.body;
        if (b.isStatic || b.isSleeping) continue;
        Matter.Body.setVelocity(b, { x: b.velocity.x * k, y: b.velocity.y * k });
        Matter.Body.setAngularVelocity(b, b.angularVelocity * k);
      }
    }
  }

  /** Dead ragdolls go limp: extra damping stops spinning heads and jitter in piles. */
  private applyDeadDamping() {
    for (const rd of this.subjects) {
      if (rd.alive || rd.removed) continue;
      const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
      for (const part of rd.parts) {
        if (part.detached) continue;
        const b = part.body;
        if (b.isStatic || b.isSleeping) continue;
        const av = b.angularVelocity;
        if (part.kind === 'head') {
          // Keep the head facing the same way as the torso instead of spinning on its neck pin.
          const target = torso ? torso.body.angle : 0;
          const diff = Math.atan2(Math.sin(target - b.angle), Math.cos(target - b.angle));
          Matter.Body.setAngularVelocity(b, clamp(av * 0.78 + diff * 0.04, -0.2, 0.2));
        } else {
          Matter.Body.setAngularVelocity(b, clamp(av * 0.9, -0.35, 0.35));
        }
        const sp = Math.hypot(b.velocity.x, b.velocity.y);
        if (sp > 28) {
          const k = 28 / sp;
          Matter.Body.setVelocity(b, { x: b.velocity.x * k, y: b.velocity.y * k });
        }
      }
    }
  }

  private updateProps(dt: number) {
    for (const crate of [...this.crates]) {
      if (!crate.alive || crate.burn <= 0) continue;
      crate.burn = Math.max(0, crate.burn - dt);
      crate.char = Math.min(1, crate.char + dt * 0.15);
      crate.hp -= dt * 15;
      if (Math.random() < dt * 18) {
        const a = Math.random() * TAU;
        const rr = rand(2, 25);
        this.spawnFlameParticle(
          crate.body.position.x + Math.cos(a) * rr,
          crate.body.position.y + Math.sin(a) * rr,
          rand(-25, 25),
          rand(-60, -25),
          rand(8, 15),
          rand(0.3, 0.55),
        );
        if (Math.random() < 0.3) {
          this.particles.add({
            kind: 'ember',
            x: crate.body.position.x + rand(-20, 20),
            y: crate.body.position.y + rand(-20, 20),
            vx: rand(-40, 40),
            vy: rand(-80, -20),
            size: rand(1.2, 2.2),
            gravity: -40,
            drag: 0.6,
            maxLife: rand(0.4, 0.7),
            color: '#ffb347',
          });
        }
      }
      if (crate.hp <= 0) this.destroyCrate(crate, { x: 0, y: -1 }, false);
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive || barrel.burn <= 0) continue;
      barrel.burn = Math.max(0, barrel.burn - dt);
      barrel.char = Math.min(1, barrel.char + dt * 0.12);
      barrel.hp -= dt * 17;
      if (Math.random() < dt * 18) {
        const a = Math.random() * TAU;
        const rr = rand(2, 24);
        this.spawnFlameParticle(
          barrel.body.position.x + Math.cos(a) * rr,
          barrel.body.position.y + Math.sin(a) * rr,
          rand(-25, 25),
          rand(-65, -25),
          rand(8, 15),
          rand(0.3, 0.55),
        );
      }
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }
  }

  private updateGrenades(dt: number) {
    for (const g of [...this.grenades]) {
      if (g.mine) {
        // A nearby explosion sets fuse below 500 and blows the mine early.
        if (g.fuse < 500) {
          g.fuse -= dt;
          if (g.fuse <= 0) this.detonateGrenade(g);
          continue;
        }
        if ((g.arm ?? 0) > 0) {
          g.arm = Math.max(0, (g.arm ?? 0) - dt);
          if (g.arm <= 0) {
            this.audio.mineArm();
            const p = g.body.position;
            this.particles.add({ kind: 'ring', x: p.x, y: p.y, size: 34, color: 'rgba(255,120,90,1)', maxLife: 0.28 });
          }
          continue;
        }
        if (this.mineTriggered(g)) {
          this.detonateGrenade(g);
          continue;
        }
        if (this.mineSoundTimer <= 0) {
          this.audio.mineBeep();
          this.mineSoundTimer = 0.85;
        }
        continue;
      }
      g.fuse -= dt;
      if (g.fuse <= 0) this.detonateGrenade(g);
    }
  }

  private detonateGrenade(g: Grenade) {
    const pos = { x: g.body.position.x, y: g.body.position.y };
    const radius = g.radius ?? 166;
    const power = g.power ?? 13.5;
    // Every mine that goes off counts, including chain reactions and slag.
    if (g.mine) this.bumpTrial('mines', 1);
    this.removeGrenade(g, false);
    if (g.cryo) {
      this.cryoBlast(pos.x, pos.y, radius);
      return;
    }
    if (g.emp) {
      this.empBlast(pos.x, pos.y, radius);
      return;
    }
    this.explodeAt(pos.x, pos.y, radius, power);
  }

  /** Frost burst from a Cryo Bomb: freezes dummies, puts out fire, ices the floor. */
  private cryoBlast(x: number, y: number, radius: number) {
    this.audio.cryoBurst();
    this.addShake(8);
    this.particles.add({ kind: 'flash', x, y, size: radius * 0.7, color: 'rgba(190,240,255,1)', maxLife: 0.22 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 1.05, color: 'rgba(170,235,255,1)', maxLife: 0.5 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 0.6, color: 'rgba(240,252,255,1)', maxLife: 0.3 });
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU;
      const sp = rand(50, radius * 1.05);
      this.particles.add({
        kind: i % 3 === 0 ? 'mist' : 'ember',
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(10, 70),
        size: rand(3, 9),
        gravity: i % 3 === 0 ? -20 : 260,
        drag: i % 3 === 0 ? 1.6 : 0.5,
        maxLife: rand(0.5, 1.1),
        color: i % 3 === 0 ? '#b8ecff' : Math.random() < 0.5 ? '#e8faff' : '#8fdcff',
      });
    }
    this.addFrostPatch(x, this.surfaceBelow(x, y) + 3, clamp(90 + radius * 0.3, 90, 190));
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 26) continue;
      const falloff = Math.max(0, 1 - Math.max(0, d - 12) / radius);
      if (falloff <= 0) continue;
      const ux = d > 0.01 ? dx / d : rand(-0.5, 0.5);
      const uy = d > 0.01 ? dy / d : -1;
      const meta = getMeta(body);
      const massFactor = meta?.type === 'part' ? Math.min(1.5, 3.4 / Math.max(0.5, body.mass)) : 0.8;
      Matter.Sleeping.set(body, false);
      const dv = 7.5 * falloff * massFactor;
      Matter.Body.setVelocity(body, { x: body.velocity.x + ux * dv, y: body.velocity.y + uy * dv - dv * 0.2 });
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest) continue;
      const edgeDist = Math.max(0, nd - 14);
      if (edgeDist > radius) continue;
      const falloff = Math.max(0.15, 1 - edgeDist / radius);
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 28 * falloff, nearest.body.position, { x: 0, y: -1 }, 'impact');
      rd.frozen = Math.max(rd.frozen, 2.0 + 2.2 * falloff);
      rd.burn = 0;
      rd.acid = 0;
    }
  }

  /** Pulse burst from an EMP Charge: stuns dummies, wrecks robots and shoves loose objects. */
  private empBlast(x: number, y: number, radius: number) {
    this.audio.tesla();
    this.addShake(9);
    this.particles.add({ kind: 'flash', x, y, size: radius * 0.75, color: 'rgba(255,238,170,1)', maxLife: 0.22 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 1.05, color: 'rgba(255,226,122,1)', maxLife: 0.5 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 0.62, color: 'rgba(170,230,255,1)', maxLife: 0.34 });
    for (let i = 0; i < 34; i++) {
      const a = Math.random() * TAU;
      const sp = rand(70, radius * 1.15);
      this.particles.add({
        kind: i % 3 === 0 ? 'spark' : 'ember',
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - rand(0, 40),
        size: rand(1.5, 3.4),
        gravity: 90,
        drag: 0.8,
        maxLife: rand(0.25, 0.6),
        color: i % 2 === 0 ? '#ffe27a' : '#9fe6ff',
      });
    }
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 24) continue;
      const falloff = Math.max(0, 1 - Math.max(0, d - 12) / radius);
      if (falloff <= 0) continue;
      const ux = d > 0.01 ? dx / d : rand(-0.5, 0.5);
      const uy = d > 0.01 ? dy / d : -1;
      const meta = getMeta(body);
      const massFactor = meta?.type === 'part' ? Math.min(1.5, 3.4 / Math.max(0.5, body.mass)) : 0.8;
      Matter.Sleeping.set(body, false);
      const dv = 6.5 * falloff * massFactor;
      Matter.Body.setVelocity(body, { x: body.velocity.x + ux * dv, y: body.velocity.y + uy * dv - dv * 0.15 });
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest) continue;
      const edgeDist = Math.max(0, nd - 14);
      if (edgeDist > radius) continue;
      const falloff = Math.max(0.15, 1 - edgeDist / radius);
      const robot = isRobotKind(rd.kind) || rd.kind === 'cyborg';
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, (robot ? 95 : 34) * falloff, nearest.body.position, { x: 0, y: -1 }, 'shock');
      rd.shock = Math.max(rd.shock, (robot ? 2.2 : 1.4) * falloff);
      rd.frozen = Math.max(0, rd.frozen - 1.5);
    }
  }

  /** True when a dummy part, crate or barrel lies inside a mine's trigger radius. */
  private mineTriggered(mine: Grenade): boolean {
    const mx = mine.body.position.x;
    const my = mine.body.position.y;
    for (const rd of this.subjects) {
      if (rd.removed) continue;
      for (const part of rd.parts) {
        if (part.detached) continue;
        if (Math.hypot(part.body.position.x - mx, part.body.position.y - my) < 58) return true;
      }
    }
    for (const crate of this.crates) {
      if (crate.alive && Math.hypot(crate.body.position.x - mx, crate.body.position.y - my) < 62) return true;
    }
    for (const barrel of this.barrels) {
      if (barrel.alive && Math.hypot(barrel.body.position.x - mx, barrel.body.position.y - my) < 60) return true;
    }
    return false;
  }

  private updatePendingExplosions(dt: number) {
    for (let i = this.pendingExplosions.length - 1; i >= 0; i--) {
      const e = this.pendingExplosions[i];
      e.delay -= dt;
      if (e.delay <= 0) {
        this.pendingExplosions.splice(i, 1);
        this.explodeAt(e.x, e.y, e.radius, e.power);
      }
    }
  }

  private updateShards(dt: number) {
    for (const shard of [...this.shards]) {
      shard.life -= dt;
      if (shard.life <= 0 || shard.body.position.y > WORLD_H + 80) this.removeShard(shard);
    }
  }

  private supportAt(x: number, y: number): { y: number; left: number; right: number } {
    let best: { y: number; left: number; right: number } = { y: FLOOR_Y, left: CHAMBER.left, right: CHAMBER.right };
    for (const p of MAPS[this.mapId].platforms) {
      if (x >= p.left && x <= p.right && y <= p.top && p.top < best.y) {
        best = { y: p.top, left: p.left, right: p.right };
      }
    }
    return best;
  }

  /** True when two dummies stand on the same deck at the same height. */
  private onSameDeck(a: Ragdoll, b: Ragdoll): boolean {
    if (Math.abs(a.rootY - b.rootY) > 12) return false;
    const sup = this.supportAt(a.rootX, a.rootY - 6);
    if (Math.abs(sup.y - a.rootY) > 12) return false;
    const pad = 26 * Math.max(a.scale, b.scale);
    return b.rootX >= sup.left - pad && b.rootX <= sup.right + pad;
  }

  /**
   * Clamps a get-up root point so it keeps a safe gap from other dummies on the
   * same deck. Two dummies that fell in a pile stand up side by side, not on top
   * of each other.
   */
  private resolveRootX(rd: Ragdoll, x: number, lo: number, hi: number): number {
    let nx = clamp(x, lo, hi);
    for (let pass = 0; pass < 4; pass++) {
      let moved = false;
      for (const other of this.subjects) {
        if (other === rd || other.removed || !other.alive) continue;
        if (Math.abs(other.rootY - rd.rootY) > 12) continue;
        const gap = 28 * (rd.scale + other.scale) + 4;
        const dx = nx - other.rootX;
        if (Math.abs(dx) < gap) {
          const dir = dx === 0 ? (rd.id % 2 === 0 ? 1 : -1) : dx > 0 ? 1 : -1;
          nx = clamp(other.rootX + dir * gap, lo, hi);
          moved = true;
        }
      }
      if (!moved) break;
    }
    return nx;
  }

  /**
   * Moves a dummy's root point by at most maxStep in dir. Stops at deck edges,
   * the optional goal, crates, barrels, glass and other standing dummies, so a
   * dummy never walks into a wall, a prop or another dummy.
   */
  private advanceRoot(
    rd: Ragdoll,
    dir: -1 | 1,
    maxStep: number,
    lo: number,
    hi: number,
    goal: number | null = null,
  ): number {
    const from = rd.rootX;
    if (maxStep <= 0) return from;
    const want = from + dir * maxStep;
    let limit = dir > 0 ? hi : lo;
    if (goal !== null) limit = dir > 0 ? Math.min(limit, goal) : Math.max(limit, goal);
    const myHalf = 16 * rd.scale;
    const chestTop = rd.rootY - 172 * rd.scale;
    const chestBottom = rd.rootY - 8 * rd.scale;
    const block = (edge: number) => {
      // Ignore obstacles that are already behind the dummy.
      if (dir > 0 ? edge < from - 2 : edge > from + 2) return;
      if (dir > 0) limit = Math.min(limit, Math.max(edge, from));
      else limit = Math.max(limit, Math.min(edge, from));
    };
    for (const c of this.crates) {
      if (!c.alive) continue;
      if (c.body.bounds.max.y < chestTop || c.body.bounds.min.y > chestBottom) continue;
      block(dir > 0 ? c.body.bounds.min.x - myHalf : c.body.bounds.max.x + myHalf);
    }
    for (const b of this.barrels) {
      if (!b.alive) continue;
      if (b.body.bounds.max.y < chestTop || b.body.bounds.min.y > chestBottom) continue;
      block(dir > 0 ? b.body.bounds.min.x - myHalf : b.body.bounds.max.x + myHalf);
    }
    for (const g of this.glassPanes) {
      if (!g.alive) continue;
      const gy0 = g.y - g.h / 2;
      const gy1 = g.y + g.h / 2;
      if (gy1 < chestTop || gy0 > chestBottom) continue;
      block(dir > 0 ? g.x - g.w / 2 - myHalf : g.x + g.w / 2 + myHalf);
    }
    for (const other of this.subjects) {
      if (other === rd || other.removed || !other.alive) continue;
      if (other.balance < 0.5 && other.downTimer <= 0) continue;
      if (!this.onSameDeck(rd, other)) continue;
      const gap = 28 * (rd.scale + other.scale) + 4;
      block(dir > 0 ? other.rootX - gap : other.rootX + gap);
    }
    const next = dir > 0 ? Math.min(want, limit) : Math.max(want, limit);
    return clamp(next, lo, hi);
  }

  /**
   * True when another living subject is still lying or rising in this standing
   * spot. In a pile only the subject on top gets up first; the others stay limp
   * and try again shortly.
   */
  private riseBlocked(rd: Ragdoll, x: number, supY: number, sc: number): boolean {
    const left = x - 24 * sc;
    const right = x + 24 * sc;
    const top = supY - 180 * sc;
    const bottom = supY - 12;
    const mine = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
    const myY = mine ? mine.body.position.y : supY;
    for (const other of this.subjects) {
      if (other === rd || other.removed || !other.alive) continue;
      let hit = false;
      for (const part of other.parts) {
        if (part.detached) continue;
        const b = part.body.bounds;
        if (b.max.x < left || b.min.x > right || b.max.y < top || b.min.y > bottom) continue;
        hit = true;
        break;
      }
      if (!hit) continue;
      // Someone already up or getting up on this deck keeps the spot until they walk away.
      if (other.balance > 0.001) {
        if (Math.abs(other.rootY - supY) <= 12) return true;
        continue;
      }
      // Both still limp: the higher subject (smaller y) rises first. Same height: lower id.
      const theirs = other.parts.find((p) => p.kind === 'torso' && !p.detached);
      const oy = theirs ? theirs.body.position.y : supY;
      if (oy < myY - 5) return true;
      if (Math.abs(oy - myY) <= 5 && other.id < rd.id) return true;
    }
    return false;
  }

  /**
   * Standing controller. Living subjects keep their feet under them with a soft
   * pose servo. Hits, grabs, freezing and death turn the controller off, so they
   * go limp first and get back up when they recover.
   */
  private updateRagdollPose(dt: number) {
    let heldRd: Ragdoll | null = null;
    if (this.grab) {
      const gm = getMeta(this.grab.body);
      if (gm?.type === 'part') heldRd = gm.part.ragdoll;
    }
    for (const rd of this.subjects) {
      if (rd.removed) continue;
      const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
      const pelvis = rd.parts.find((p) => p.kind === 'pelvis' && !p.detached);
      if (!torso || !pelvis) {
        rd.balance = 0;
        continue;
      }
      const held = heldRd === rd;
      const def = DUMMY_TYPE_BY_ID[rd.kind];
      const sc = rd.scale;
      let can = rd.alive && rd.frozen < 0.35 && rd.stagger <= 0 && rd.downTimer <= 0 && !held;
      if (can) {
        const hipX = pelvis.body.position.x;
        const hipY = pelvis.body.position.y;
        const sup = this.supportAt(hipX, hipY + 10);
        if (rd.balance <= 0.001) {
          const speed = Math.hypot(torso.body.velocity.x, torso.body.velocity.y);
          // Wait until the body has settled near a surface before it gets up.
          if (hipY > sup.y - 175 * sc && hipY < sup.y + 70 * sc && speed < 10) {
            rd.rootY = sup.y;
            const { lo, hi } = this.deckLimits(sup, sc);
            const spotX = clamp(hipX, lo, hi);
            rd.rootX = this.resolveRootX(rd, spotX, lo, hi);
            if (this.riseBlocked(rd, spotX, sup.y, sc)) {
              // Another living subject is still piled on this spot: stay limp and retry shortly.
              rd.downTimer = Math.max(rd.downTimer, 0.4 + (rd.id % 5) * 0.05);
              can = false;
            } else {
              rd.walkDir = 0;
              rd.walkGoal = null;
              rd.blockedTimer = 0;
              rd.walkAmt = 0;
            }
          } else {
            can = false;
          }
        }
      }
      const t = this.time;
      const ph = rd.standPhase;
      if (can) {
        // Get up slowly. Low health makes it take even longer.
        const dur =
          (2.7 + (1 - clamp(rd.health / rd.maxHealth, 0, 1)) * 1.9) *
          (rd.kind === 'titan' ? 1.35 : rd.kind === 'big' ? 1.15 : 1);
        rd.balance = Math.min(1, rd.balance + dt / dur);
      } else {
        rd.balance = Math.max(0, rd.balance - dt * 6);
        rd.walkDir = 0;
        rd.walkGoal = null;
      }

      // Walking and dummy behavior: only subjects that are fully standing move.
      const standing = can && rd.balance >= 0.999;
      if (standing) {
        const sup = this.supportAt(rd.rootX, rd.rootY - 6);
        const lo = (sup.y === FLOOR_Y ? CHAMBER.left + 34 : sup.left + 26) + 10 * (sc - 1);
        const hi = (sup.y === FLOOR_Y ? CHAMBER.right - 34 : sup.right - 26) - 10 * (sc - 1);
        rd.walkTimer -= dt;

        if (rd.faction) {
          this.updateRaidAgent(rd, dt, torso, lo, hi, def);
        } else {
        // Hostile dummies pick fights. Police dummies break them up.
        let chase: Ragdoll | null = null;
        if (rd.kind === 'hostile' || rd.kind === 'police') {
          let bestD = 760;
          let fallback: Ragdoll | null = null;
          let fallbackD = 420;
          for (const other of this.subjects) {
            if (other === rd || other.removed || !other.alive) continue;
            if (other.balance < 0.6 || other.downTimer > 0) continue;
            if (!this.onSameDeck(rd, other)) continue;
            const d = Math.abs(other.rootX - rd.rootX);
            if (rd.kind === 'police') {
              if (other.kind === 'hostile' && d < bestD) {
                bestD = d;
                chase = other;
              }
            } else if (other.kind !== 'hostile') {
              if (d < bestD) {
                bestD = d;
                chase = other;
              }
            } else if (d < fallbackD) {
              fallbackD = d;
              fallback = other;
            }
          }
          if (!chase) chase = fallback;
        }

        if (chase) {
          rd.walkGoal = null;
          const dx = chase.rootX - rd.rootX;
          const d = Math.abs(dx);
          const reach = 46 * (sc + chase.scale) * 0.5 + 16;
          if (rd.voiceCooldown <= 0 && Math.random() < dt * 0.9) {
            this.speak(rd, pickRandom(rd.kind === 'police' ? POLICE_LINES : HOSTILE_LINES));
          }
          if (d <= reach) {
            rd.walkDir = 0;
            rd.blockedTimer = Math.max(rd.blockedTimer, 0.12);
            rd.walkTimer = rand(0.3, 0.6);
            if (rd.attackCooldown <= 0) this.dummyShove(rd, chase);
          } else {
            const dir: -1 | 1 = dx >= 0 ? 1 : -1;
            // Stop at the edge, at props or at a safe gap from the target.
            const probe = this.advanceRoot(rd, dir, 8, lo, hi);
            if (dir > 0 ? probe > rd.rootX + 0.05 : probe < rd.rootX - 0.05) {
              rd.walkDir = dir;
              rd.blockedTimer = 0;
              rd.walkTimer = 0.4;
            } else {
              rd.walkDir = 0;
              rd.blockedTimer += dt;
              rd.walkTimer = Math.max(rd.walkTimer, 0.35);
            }
          }
        } else {
          // Stroll toward a goal point. Goals are picked on the same deck and
          // never past a wall, prop or another dummy, so nobody grinds in place.
          if (rd.walkGoal !== null) {
            if (Math.abs(rd.walkGoal - rd.rootX) <= 2.5) {
              rd.walkGoal = null;
              rd.walkDir = 0;
            } else {
              const dir: -1 | 1 = rd.walkGoal > rd.rootX ? 1 : -1;
              rd.walkDir = dir;
            }
          }
          if (rd.walkGoal === null) {
            rd.walkDir = 0;
            if (rd.walkTimer <= 0) {
              const roll = Math.random();
              const idleMul = rd.kind === 'titan' ? 2 : rd.kind === 'big' ? 1.5 : 1;
              if (roll < 0.42 || hi - lo < 70) {
                rd.walkTimer = rand(1.6, 3.8) * idleMul;
              } else {
                const dir: -1 | 1 = roll < 0.71 ? -1 : 1;
                let goal: number | null = null;
                // Sometimes amble toward another standing dummy on the same deck.
                if (Math.random() < 0.5) {
                  let mate: Ragdoll | null = null;
                  let bestD = 560;
                  for (const other of this.subjects) {
                    if (other === rd || other.removed || !other.alive) continue;
                    if (other.balance < 0.999) continue;
                    if (!this.onSameDeck(rd, other)) continue;
                    const d = Math.abs(other.rootX - rd.rootX);
                    if (d > 70 && d < bestD) {
                      bestD = d;
                      mate = other;
                    }
                  }
                  if (mate) {
                    const gap = 28 * (sc + mate.scale) + 12;
                    goal = mate.rootX + (mate.rootX > rd.rootX ? -gap : gap);
                  }
                }
                if (goal === null) {
                  const room = dir > 0 ? hi - rd.rootX : rd.rootX - lo;
                  if (room > 26) {
                    const minStep = Math.min(room, 64);
                    const maxStep = Math.max(minStep, Math.min(room, rand(200, 460)));
                    goal = rd.rootX + dir * rand(minStep, maxStep);
                  }
                }
                if (goal !== null) {
                  goal = clamp(goal, lo, hi);
                  const gdir: -1 | 1 = goal > rd.rootX ? 1 : -1;
                  // Shorten the goal so the path stays clear of obstacles.
                  const safe = this.advanceRoot(rd, gdir, Math.abs(goal - rd.rootX), lo, hi);
                  const reachable = gdir > 0 ? safe - rd.rootX : rd.rootX - safe;
                  if (reachable > 22) {
                    rd.walkGoal = safe;
                    rd.walkDir = gdir;
                    rd.blockedTimer = 0;
                    rd.walkTimer = rand(2.2, 4.4) * idleMul;
                  } else {
                    // Nothing but a wall, crate or neighbor ahead. Rest a moment.
                    rd.blockedTimer += 0.4;
                    rd.walkTimer = rand(0.7, 1.6) * idleMul;
                  }
                } else {
                  rd.blockedTimer += 0.3;
                  rd.walkTimer = rand(0.9, 1.8) * idleMul;
                }
              }
            }
          }
        }

        if (rd.walkDir !== 0) {
          const chasing = !!chase;
          const speed = 46 * def.speedMul * (chasing ? 1.35 : 1) * (rd.burn > 0 ? 1.55 : 1) * (rd.panic > 0 ? 1.85 : 1);
          const goal = chasing ? null : rd.walkGoal;
          const nextX = this.advanceRoot(rd, rd.walkDir, speed * dt, lo, hi, goal);
          const moved = rd.walkDir > 0 ? nextX - rd.rootX : rd.rootX - nextX;
          if (moved < 0.05) {
            // Blocked by something ahead: wait instead of pushing into it.
            rd.walkDir = 0;
            rd.walkGoal = null;
            rd.blockedTimer += dt + 0.2;
            rd.walkTimer =
              Math.min(2.2, 0.35 + rd.blockedTimer * 0.45) * (rd.kind === 'titan' ? 1.6 : rd.kind === 'big' ? 1.3 : 1);
          } else {
            rd.rootX = nextX;
            rd.blockedTimer = Math.max(0, rd.blockedTimer - dt * 1.5);
            rd.walkAmt = Math.min(1, rd.walkAmt + dt * 3.2);
            rd.walkPhase += (dt * (rd.burn > 0 ? 10.5 : 6.8) * (chasing ? 1.25 : 1)) / Math.sqrt(sc);
            if (!chasing && goal !== null && Math.abs(goal - rd.rootX) <= 1.5) {
              rd.walkGoal = null;
              rd.walkDir = 0;
              rd.walkTimer = rand(1.2, 2.8) * (rd.kind === 'titan' ? 2 : rd.kind === 'big' ? 1.5 : 1);
            }
          }
        } else {
          rd.walkAmt = Math.max(0, rd.walkAmt - dt * 4);
        }

        }

        // Anchor follow: when the torso is pushed away from its root point
        // (wall, prop or another dummy), drift the root toward the torso in
        // small safe steps. The dummy steps back instead of clipping or grinding.
        const lag = torso.body.position.x - rd.rootX;
        const maxLag = 9 * sc;
        if (Math.abs(lag) > maxLag) {
          const dir: -1 | 1 = lag > 0 ? 1 : -1;
          const nextX = this.advanceRoot(rd, dir, 1.7, lo, hi);
          const moved = dir > 0 ? nextX - rd.rootX : rd.rootX - nextX;
          if (moved > 0.01) rd.rootX = nextX;
        }
      } else {
        rd.walkDir = 0;
        rd.walkGoal = null;
        rd.walkAmt = Math.max(0, rd.walkAmt - dt * 4);
      }

      if (rd.balance <= 0.002) continue;

      const b = rd.balance;
      const panic = rd.burn > 0 || rd.panic > 0 ? 1 : 0;
      const dread = clamp(rd.dread, 0, 1);
      const flinch = clamp(rd.flinch, 0, 1);
      const witness = clamp(rd.witness / 1.6, 0, 1);
      // Get-up blend: 0 = kneeling on the floor, 1 = standing tall.
      const rise = b >= 1 ? 1 : clamp((b - 0.08) / 0.92, 0, 1);
      const e = rise * rise * (3 - 2 * rise);
      const stride = Math.sin(rd.walkPhase) * rd.walkAmt;
      const strideB = Math.sin(rd.walkPhase + Math.PI) * rd.walkAmt;
      const gait = rd.walkAmt;
      const sway =
        (Math.sin(t * 1.25 + ph) * 1.5 + (panic ? Math.sin(t * 16 + ph) * 2.6 : 0)) * (0.4 + 0.6 * e) +
        (1 - e) * Math.sin(t * 2.4 + ph) * 3.4 +
        Math.sin(t * 36 + ph) * 1.3 * flinch * e +
        Math.sin(t * 29 + ph * 1.7) * 1.6 * dread * e;
      const bob =
        Math.sin(t * 1.8 + ph * 1.4) * 0.45 - Math.abs(Math.sin(rd.walkPhase)) * 2.2 * gait + (1 - e) * 1.2 + Math.abs(Math.sin(t * 15 + ph)) * 2.4 * dread * e;
      const lean =
        Math.sin(t * 0.85 + ph * 0.7) * 0.012 +
        (panic ? Math.sin(t * 18 + ph) * 0.035 : 0) +
        stride * 0.03 -
        (1 - e) * 0.12 +
        Math.sin(t * 31 + ph) * 0.022 * flinch + (witness > 0 ? Math.sin(t * 2.6 + ph) * 0.03 : 0);

      // Look at the chat partner while talking, otherwise glance at the cursor.
      let lookAtX: number | null = null;
      let lookAtY: number | null = null;
      if (rd.talkWithId) {
        const other = this.subjects.find((s) => s.id === rd.talkWithId && !s.removed);
        const ot = other?.parts.find((p) => p.kind === 'torso' && !p.detached);
        if (ot) {
          lookAtX = ot.body.position.x;
          lookAtY = ot.body.position.y - 34;
        }
      }
      if (lookAtX === null && rd.alive && this.mouse.inside) {
        lookAtX = this.mouse.wx;
        lookAtY = this.mouse.wy;
      }
      let lookX = 0;
      let lookAng = 0;
      if (lookAtX !== null && lookAtY !== null) {
        const dxm = lookAtX - (rd.rootX + sway);
        const dym = lookAtY - (rd.rootY - 161);
        lookX = clamp(dxm * 0.016, -4.5, 4.5) * e;
        lookAng = clamp(dxm * 0.0009, -0.1, 0.1) * clamp(1 - Math.abs(dym) / 560, 0.2, 1) * e;
      }

      for (const part of rd.parts) {
        if (part.detached) continue;
        const body = part.body;
        const pose = POSE[part.name];
        if (!pose) continue;
        const downPose = DOWN[part.name];
        const wk = pose[2];
        const ak = pose[3];
        let sx = pose[0];
        let sy = pose[1] + bob * 0.4;
        let targetAngle = lean;
        if (part.kind === 'upperArm' || part.kind === 'lowerArm') {
          const side = part.side;
          const swing = side < 0 ? stride : strideB;
          sx +=
            Math.sin(t * 1.1 + ph + (side > 0 ? 0.7 : 0)) * 2.2 +
            (panic ? side * Math.sin(t * 21 + ph) * 7 : 0) -
            swing * (part.kind === 'upperArm' ? 5 : 8) * gait;
          targetAngle +=
            side * 0.06 +
            Math.sin(t * 1.1 + ph + side) * 0.03 -
            swing * (part.kind === 'upperArm' ? 0.26 : 0.18) * gait;
          // Dread: arms fly up over the head. Flinch: arms shield the face. Witness: hands to head.
          sx += side * (9 * dread + 3 * witness - 5 * flinch) * (part.kind === 'lowerArm' ? 1.5 : 1);
          sy += (-24 * dread - 22 * witness - 15 * flinch) * (part.kind === 'lowerArm' ? 1.25 : 1);
          targetAngle += side * (0.85 * dread + 0.7 * witness + 0.5 * flinch) * (part.kind === 'lowerArm' ? 1.35 : 1);
        } else if (part.kind === 'thigh' || part.kind === 'shin') {
          const side = part.side;
          const legStride = side < 0 ? stride : strideB;
          const lift = Math.max(0, legStride);
          if (part.kind === 'thigh') {
            sx += legStride * 6 * gait;
            sy -= lift * 3 * gait;
            targetAngle += legStride * 0.3 * gait;
          } else {
            sx += legStride * 11 * gait;
            sy -= lift * 9 * gait;
            targetAngle += legStride * 0.22 * gait;
          }
        } else if (part.kind === 'head') {
          sx += lookX + Math.sin(t * 19 + ph) * 1.7 * witness;
          targetAngle += lookAng + Math.sin(t * 22 + ph) * 0.13 * witness;
        }
        // Ease from the kneeling get-up pose into the standing pose.
        const dx0 = downPose ? downPose[0] : sx;
        const dy0 = downPose ? downPose[1] : sy;
        const da0 = downPose ? downPose[4] : 0;
        const ox = dx0 + (sx - dx0) * e;
        const oy = dy0 + (sy - dy0) * e;
        const gx = rd.rootX + (sway + ox) * sc;
        const gy = rd.rootY + oy * sc;
        const ang = da0 + (targetAngle - da0) * e;
        Matter.Sleeping.set(body, false);
        const ex = gx - body.position.x;
        const ey = gy - body.position.y;
        const wb = b * wk;
        const damp = 1 - b * 0.45;
        let nvx = body.velocity.x * damp + clamp(ex * 0.2 * wb, -4.6, 4.6);
        let nvy = body.velocity.y * damp + clamp(ey * 0.24 * wb, -7, 7);
        nvx = clamp(nvx, -18, 18);
        nvy = clamp(nvy, -18, 18);
        Matter.Body.setVelocity(body, { x: nvx, y: nvy });

        let aerr = ang - body.angle;
        aerr = Math.atan2(Math.sin(aerr), Math.cos(aerr));
        let nw = body.angularVelocity * (1 - b * 0.5) + clamp(aerr, -1.1, 1.1) * 0.2 * wb * ak;
        nw = clamp(nw, -0.32, 0.32);
        Matter.Body.setAngularVelocity(body, nw);
      }
    }
  }

  /** Fast grab: the held part (and the dummy's core) follows the cursor at once, while limbs hang and swing on their joints. */
  private updateGrab() {
    if (!this.grab) return;
    const grab = this.grab;
    const body = grab.body;
    const meta = getMeta(body);
    if (meta?.type === 'part') {
      const rd = meta.part.ragdoll;
      rd.stagger = Math.max(rd.stagger, 0.32);
      rd.downTimer = Math.max(rd.downTimer, 0.25);
      rd.balance = 0;
      rd.walkDir = 0;
      rd.walkGoal = null;
      rd.walkAmt = 0;
      rd.talkWithId = 0;
      if (rd.alive) rd.panic = Math.max(rd.panic, 0.14);
    }
    const roomL = CHAMBER.left + 16;
    const roomR = CHAMBER.right - 16;
    const roomT = CHAMBER.top + 16;
    const roomB = CHAMBER.bottom - 12;
    let tx = clamp(this.mouse.wx, roomL, roomR);
    let ty = clamp(this.mouse.wy, roomT, roomB);
    if (grab.carried) {
      // Move the cursor target so every carried part stays inside the room.
      tx = clamp(tx, roomL - grab.minX, roomR - grab.maxX);
      ty = clamp(ty, roomT - grab.minY, roomB - grab.maxY);
      const MAXV = 30;
      for (const item of grab.carried) {
        const part = item.part;
        if (part.detached || part.ragdoll.removed) continue;
        const b = part.body;
        Matter.Sleeping.set(b, false);
        const ex = tx + item.offX - b.position.x;
        const ey = ty + item.offY - b.position.y;
        const core = part.kind === 'torso' || part.kind === 'pelvis';
        if (b === body) {
          // The part in your hand follows the cursor at once.
          let dvx = ex * 0.85;
          let dvy = ey * 0.85;
          const sp = Math.hypot(dvx, dvy);
          if (sp > MAXV) {
            dvx = (dvx / sp) * MAXV;
            dvy = (dvy / sp) * MAXV;
          }
          Matter.Body.setVelocity(b, {
            x: clamp(b.velocity.x + (dvx - b.velocity.x) * 0.9, -34, 34),
            y: clamp(b.velocity.y + (dvy - b.velocity.y) * 0.9, -34, 34),
          });
          // Calm wild spin only. The angle stays free, so the dummy can turn in your hand.
          Matter.Body.setAngularVelocity(b, clamp(b.angularVelocity * 0.85, -1.2, 1.2));
        } else if (core) {
          // The torso and hips follow with a light pull, so the body does not trail far behind.
          const d = Math.hypot(ex, ey);
          const slack = 30;
          if (d > slack) {
            const pull = Math.min((d - slack) * 0.18, 10);
            Matter.Body.setVelocity(b, {
              x: clamp(b.velocity.x + (ex / d) * pull, -38, 38),
              y: clamp(b.velocity.y + (ey / d) * pull, -38, 38),
            });
          }
          Matter.Body.setAngularVelocity(b, clamp(b.angularVelocity * 0.94, -2, 2));
        } else {
          // Arms, legs and head stay loose and swing on their joints.
          const sp = Math.hypot(b.velocity.x, b.velocity.y);
          if (sp > 34) {
            Matter.Body.setVelocity(b, { x: (b.velocity.x / sp) * 34, y: (b.velocity.y / sp) * 34 });
          }
          if (Math.abs(b.angularVelocity) > 2.5) {
            Matter.Body.setAngularVelocity(b, clamp(b.angularVelocity * 0.8, -2.5, 2.5));
          }
        }
      }
      return;
    }
    Matter.Sleeping.set(body, false);
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    const rx = grab.localX * c - grab.localY * s;
    const ry = grab.localX * s + grab.localY * c;
    const ax = body.position.x + rx;
    const ay = body.position.y + ry;
    const MAXV = 24;
    let dvx = (tx - ax) * 0.8;
    let dvy = (ty - ay) * 0.8;
    const sp = Math.hypot(dvx, dvy);
    if (sp > MAXV) {
      dvx = (dvx / sp) * MAXV;
      dvy = (dvy / sp) * MAXV;
    }
    const w = body.angularVelocity;
    const avx = body.velocity.x - w * ry;
    const avy = body.velocity.y + w * rx;
    const gain = 0.9;
    const nvx = clamp(body.velocity.x + (dvx - avx) * gain, -30, 30);
    const nvy = clamp(body.velocity.y + (dvy - avy) * gain, -30, 30);
    Matter.Body.setVelocity(body, { x: nvx, y: nvy });
    Matter.Body.setAngularVelocity(body, body.angularVelocity * 0.8);
  }

  /** A hostile or police dummy shoves another dummy. */
  private dummyShove(attacker: Ragdoll, target: Ragdoll) {
    if (attacker.removed || target.removed || !attacker.alive || !target.alive) return;
    attacker.attackCooldown = attacker.kind === 'police' ? 1.45 : 1.15;
    const tp = target.parts.find((p) => p.kind === 'torso' && !p.detached) ?? target.parts.find((p) => !p.detached);
    if (!tp) return;
    const at =
      attacker.parts.find((p) => p.kind === 'upperArm' && p.side === 1 && !p.detached) ??
      attacker.parts.find((p) => !p.detached);
    const ax = at ? at.body.position.x : attacker.rootX;
    const dx = Math.sign(tp.body.position.x - ax) || 1;
    const point = { x: tp.body.position.x, y: tp.body.position.y };
    const dir = { x: dx, y: -0.25 };
    // Police vests soak up hostile shoves, so officers are not stun-locked.
    const vsPolice = attacker.kind === 'hostile' && target.kind === 'police';
    const resist = target.kind === 'titan' ? 0.22 : target.kind === 'big' ? 0.5 : vsPolice ? 0.45 : 1;
    for (const p of target.parts) {
      if (p.detached) continue;
      Matter.Sleeping.set(p.body, false);
      const mag = (p.kind === 'torso' || p.kind === 'pelvis' ? 21 : 8) * resist * attacker.scale;
      this.applyImpulse(p.body, dx, -0.3, mag, point);
    }
    const dmg = (attacker.kind === 'police' ? 8 : 9) * attacker.scale * (vsPolice ? 0.45 : 1);
    const prevBalance = target.balance;
    this.damageRagdoll(target, tp, dmg, point, dir, 'impact');
    if (vsPolice && target.alive) {
      // The vest keeps the officer on their feet, so the fight is not one-sided.
      target.balance = prevBalance;
      target.stagger = 0;
      target.downTimer = 0;
    }
    this.speak(target, pickRandom(HURT_LINES), null, true);
    this.speak(attacker, pickRandom(attacker.kind === 'police' ? POLICE_SHOVE_LINES : HOSTILE_SHOVE_LINES), null, true);
    this.audio.impactFlesh();
    this.particles.add({
      kind: 'ring',
      x: point.x - dx * 12,
      y: point.y,
      size: 40 * attacker.scale,
      color: 'rgba(255,236,200,1)',
      maxLife: 0.2,
    });
    this.particles.add({ kind: 'flash', x: point.x - dx * 10, y: point.y, size: 22 * attacker.scale, maxLife: 0.1 });
    this.emitDust(point.x - dx * 10, point.y, 3, '#d8d0c2');
    this.addShake(1.4);
    this.triggerImpactFrame(point.x, point.y, 0.8);
  }

  /** Hard limit: no dynamic body may leave the Bay 07 chamber. */
  private enforceBounds() {
    const L = CHAMBER.left + 0.5;
    const R = CHAMBER.right - 0.5;
    const T = CHAMBER.top + 0.5;
    // The floor is 100px thick, so normal contact needs no help. This is only a
    // fail-safe for bodies driven more than 40px into it.
    const B = CHAMBER.bottom + 40;
    for (const body of this.world.bodies) {
      if (body.isStatic) continue;
      const meta = getMeta(body);
      if (!meta) continue;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (const v of body.vertices) {
        if (v.x < minX) minX = v.x;
        if (v.x > maxX) maxX = v.x;
        if (v.y < minY) minY = v.y;
        if (v.y > maxY) maxY = v.y;
      }
      let dx = 0;
      let dy = 0;
      if (minX < L) dx = L - minX;
      else if (maxX > R) dx = R - maxX;
      if (minY < T) dy = T - minY;
      else if (maxY > B) dy = CHAMBER.bottom - maxY;
      if (dx === 0 && dy === 0) continue;
      Matter.Sleeping.set(body, false);
      Matter.Body.setPosition(body, { x: body.position.x + dx, y: body.position.y + dy });
      let vx = body.velocity.x;
      let vy = body.velocity.y;
      if (dx > 0 && vx < 0) vx = -vx * 0.22;
      else if (dx < 0 && vx > 0) vx = -vx * 0.22;
      if (dy > 0 && vy < 0) vy = -vy * 0.22;
      else if (dy < 0 && vy > 0) vy = -vy * 0.22;
      if (dx !== 0) vy *= 0.94;
      if (dy !== 0) vx *= 0.94;
      Matter.Body.setVelocity(body, { x: vx, y: vy });
    }
  }

  private updateRockets(dt: number) {
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.age += dt;
      r.life -= dt;
      const prevX = r.x;
      const prevY = r.y;
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.angle = Math.atan2(r.vy, r.vx);
      const dirX = Math.cos(r.angle);
      const dirY = Math.sin(r.angle);
      // Exhaust flame and smoke trail.
      r.trailAcc += dt;
      while (r.trailAcc >= 0.01) {
        r.trailAcc -= 0.01;
        if (Math.random() < 0.75) {
          this.particles.add({
            kind: 'smoke',
            x: r.x - dirX * 18 + rand(-2.5, 2.5),
            y: r.y - dirY * 18 + rand(-2.5, 2.5),
            vx: -dirX * rand(22, 60) + rand(-14, 14),
            vy: -dirY * rand(22, 60) - rand(10, 30),
            size: rand(4.2, 8.2),
            gravity: -24,
            drag: 1.5,
            maxLife: rand(0.5, 0.95),
            color: Math.random() < 0.5 ? '#8d8880' : '#66625d',
          });
        }
        if (Math.random() < 0.5) {
          this.spawnFlameParticle(
            r.x - dirX * 15 + rand(-1.6, 1.6),
            r.y - dirY * 15 + rand(-1.6, 1.6),
            -dirX * rand(70, 140) + rand(-30, 30),
            -dirY * rand(70, 140) + rand(-30, 30) - 14,
            rand(4.2, 7),
            rand(0.11, 0.22),
          );
        }
        if (Math.random() < 0.22) {
          this.particles.add({
            kind: 'ember',
            x: r.x - dirX * 12 + rand(-2, 2),
            y: r.y - dirY * 12 + rand(-2, 2),
            vx: -dirX * rand(80, 180) + rand(-50, 50),
            vy: -dirY * rand(80, 180) + rand(-50, 50),
            size: rand(1.1, 2.1),
            gravity: 140,
            drag: 0.6,
            maxLife: rand(0.25, 0.5),
            color: '#ffb347',
          });
        }
      }
      // Ray from the old position to the new one so fast rockets never skip a target.
      const dx = r.x - prevX;
      const dy = r.y - prevY;
      const dist = Math.hypot(dx, dy);
      let exploded = false;
      if (dist > 0.001) {
        const ux = dx / dist;
        const uy = dy / dist;
        const hits = this.collectRayHits(prevX, prevY, ux, uy, dist + 2);
        if (hits.length) {
          const h = hits[0];
          this.explodeAt(h.x, h.y, 190, 16.5);
          exploded = true;
        }
      }
      const hitWall =
        r.x < CHAMBER.left + 10 || r.x > CHAMBER.right - 10 || r.y < CHAMBER.top + 10 || r.y > CHAMBER.bottom - 6;
      if (!exploded && (hitWall || r.life <= 0)) {
        const ex = clamp(r.x, CHAMBER.left + 12, CHAMBER.right - 12);
        const ey = clamp(r.y, CHAMBER.top + 12, CHAMBER.bottom - 8);
        this.explodeAt(ex, ey, 190, 16.5);
        exploded = true;
      }
      if (exploded) this.rockets.splice(i, 1);
    }
  }

  /** Lobbed Cluster Bomb shell: arcs through the air and bursts on first contact. */
  private launchCluster() {
    this.updateAim();
    const muzzle = this.getMuzzle();
    const speed = 780;
    const ang = this.aimAngle + rand(-0.03, 0.03);
    this.clusterShells.push({
      x: muzzle.x + Math.cos(ang) * 10,
      y: muzzle.y + Math.sin(ang) * 10,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 60,
      angle: ang,
      age: 0,
      seed: Math.random() * 100,
    });
    this.fireCooldown = 1.3;
    this.recoil = 1;
    this.crosshairKick = 1.3;
    this.muzzleFlash = 0.09;
    this.muzzleGlow = 1;
    this.addShake(4);
    this.audio.clusterLaunch();
    this.particles.add({
      kind: 'flash',
      x: muzzle.x + this.aimDir.x * 6,
      y: muzzle.y + this.aimDir.y * 6,
      size: 52,
      maxLife: 0.09,
    });
    for (let i = 0; i < 7; i++) {
      const a = this.aimAngle + Math.PI + rand(-0.5, 0.5);
      const sp = rand(50, 220);
      this.particles.add({
        kind: 'smoke',
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        size: rand(6, 12),
        gravity: -26,
        drag: 1.6,
        maxLife: rand(0.4, 0.8),
        color: Math.random() < 0.5 ? '#3a3836' : '#57524d',
      });
    }
    this.spawnSparks(muzzle.x, muzzle.y, -this.aimDir.x, -this.aimDir.y, 6, '#ffc27a');
  }

  /** First point where the segment enters a deck box, or null. */
  private segmentDeckHit(x1: number, y1: number, x2: number, y2: number, p: MapPlatform): { x: number; y: number } | null {
    const minX = p.left - 2;
    const maxX = p.right + 2;
    const minY = p.top - 2;
    const maxY = p.top + p.thick + 2;
    let t0 = 0;
    let t1 = 1;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const clip = (p0: number, q0: number): boolean => {
      if (Math.abs(p0) < 1e-9) return q0 >= 0;
      const r = q0 / p0;
      if (p0 < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
      return true;
    };
    if (!clip(-dx, x1 - minX)) return null;
    if (!clip(dx, maxX - x1)) return null;
    if (!clip(-dy, y1 - minY)) return null;
    if (!clip(dy, maxY - y1)) return null;
    if (t0 > t1) return null;
    return { x: x1 + dx * t0, y: y1 + dy * t0 };
  }

  private updateClusters(dt: number) {
    for (let i = this.clusterShells.length - 1; i >= 0; i--) {
      const c = this.clusterShells[i];
      const prevX = c.x;
      const prevY = c.y;
      c.age += dt;
      c.vy += 560 * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.angle = Math.atan2(c.vy, c.vx);
      // Smoke trail.
      if (Math.random() < dt * 46) {
        this.particles.add({
          kind: 'smoke',
          x: c.x - c.vx * 0.012 + rand(-2, 2),
          y: c.y - c.vy * 0.012 + rand(-2, 2),
          vx: rand(-14, 14),
          vy: rand(-26, -6),
          size: rand(3.5, 6.5),
          gravity: -24,
          drag: 1.4,
          maxLife: rand(0.35, 0.7),
          color: Math.random() < 0.5 ? '#8d8880' : '#66625d',
        });
      }
      let hit: { x: number; y: number } | null = null;
      const dx = c.x - prevX;
      const dy = c.y - prevY;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001) {
        const hits = this.collectRayHits(prevX, prevY, dx / dist, dy / dist, dist + 2);
        if (hits.length) hit = { x: hits[0].x, y: hits[0].y };
        if (!hit) {
          // Decks are skipped by ray hits (shots pass the catwalks), so test them here.
          for (const p of MAPS[this.mapId].platforms) {
            const d = this.segmentDeckHit(prevX, prevY, c.x, c.y, p);
            if (d) {
              hit = d;
              break;
            }
          }
        }
      }
      if (!hit && (c.x < CHAMBER.left + 8 || c.x > CHAMBER.right - 8 || c.y < CHAMBER.top + 10 || c.y > CHAMBER.bottom - 4)) {
        hit = {
          x: clamp(c.x, CHAMBER.left + 12, CHAMBER.right - 12),
          y: clamp(c.y, CHAMBER.top + 12, CHAMBER.bottom - 8),
        };
      }
      if (!hit && c.age > 3.2) {
        hit = { x: clamp(c.x, CHAMBER.left + 12, CHAMBER.right - 12), y: clamp(c.y, CHAMBER.top + 12, CHAMBER.bottom - 8) };
      }
      if (hit) {
        this.clusterShells.splice(i, 1);
        this.burstCluster(hit.x, hit.y, c.vx, c.vy);
      }
    }
  }

  /** Splits a Cluster Bomb shell into five small bomblets that scatter and pop. */
  private burstCluster(x: number, y: number, vx: number, vy: number) {
    this.audio.clusterPop();
    this.addShake(5);
    this.particles.add({ kind: 'flash', x, y, size: 86, maxLife: 0.16 });
    this.particles.add({ kind: 'ring', x, y, size: 118, color: 'rgba(255,214,150,1)', maxLife: 0.28 });
    this.particles.add({ kind: 'ring', x, y, size: 70, color: 'rgba(255,244,214,1)', maxLife: 0.2 });
    this.spawnSparks(x, y, 0, -1, 14, '#ffcf7a');
    this.emitDust(x, y, 6, '#9c958a');
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const d = Math.hypot(dx, dy);
      if (d > 150 || d < 0.01) continue;
      const falloff = 1 - d / 150;
      Matter.Sleeping.set(body, false);
      Matter.Body.setVelocity(body, {
        x: body.velocity.x + (dx / d) * 3.6 * falloff,
        y: body.velocity.y + (dy / d) * 3.6 * falloff - 2.2 * falloff,
      });
    }
    const speed = Math.hypot(vx, vy) || 420;
    const baseAng = Math.atan2(vy, vx);
    const count = 5;
    for (let i = 0; i < count; i++) {
      const ang = baseAng + (i - (count - 1) / 2) * 0.34 + rand(-0.1, 0.1);
      const sp = speed * rand(0.28, 0.62) + 70;
      const bx = clamp(x + rand(-8, 8), CHAMBER.left + 16, CHAMBER.right - 16);
      const by = clamp(y + rand(-8, 8), CHAMBER.top + 16, CHAMBER.bottom - 20);
      const body = Matter.Bodies.circle(bx, by, 7, {
        density: 0.0014,
        friction: 0.35,
        frictionAir: 0.012,
        restitution: 0.42,
        label: 'grenade',
      });
      const fuse = 0.55 + i * 0.055 + rand(0, 0.04);
      const grenade: Grenade = {
        body,
        fuse,
        fuseMax: fuse,
        seed: Math.random() * 100,
        radius: 126,
        power: 10.5,
        mini: true,
      };
      setMeta(body, { type: 'grenade', grenade });
      Matter.Body.setVelocity(body, {
        x: Math.cos(ang) * sp,
        y: Math.sin(ang) * sp - rand(90, 170),
      });
      Matter.Body.setAngularVelocity(body, rand(-0.3, 0.3));
      this.grenades.push(grenade);
      Matter.Composite.add(this.world, body);
    }
    this.triggerImpactFrame(x, y, 1.25);
    this.emitStats();
  }

  private updateEffects(dt: number) {
    for (const tr of this.tracers) tr.life -= dt;
    this.tracers = this.tracers.filter((tr) => tr.life > 0);
    for (const s of this.slashes) s.life -= dt;
    this.slashes = this.slashes.filter((s) => s.life > 0);
    for (const b of this.bolts) b.life -= dt;
    this.bolts = this.bolts.filter((b) => b.life > 0);
  }

  private updateParticles(dt: number) {
    const list = this.particles.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.removeAt(i);
        continue;
      }
      if (p.kind === 'ring' || p.kind === 'flash') continue;
      if (p.kind === 'fire') {
        p.vx += rand(-55, 55) * dt;
        p.vy -= 125 * dt;
        p.vx *= Math.max(0, 1 - 1.7 * dt);
        p.vy *= Math.max(0, 1 - 0.7 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        continue;
      }
      p.vy += p.gravity * dt;
      if (p.drag > 0) {
        const f = Math.max(0, 1 - p.drag * dt);
        p.vx *= f;
        p.vy *= f;
      }
      const nx = p.x + p.vx * dt;
      const ny = p.y + p.vy * dt;
      if (p.kind === 'blood' || p.kind === 'chunk' || p.kind === 'oil' || p.kind === 'acid') {
        const surf = this.surfaceCross(p.x, p.y, nx, ny, p.size * 0.35);
        if (surf !== null) {
          if (this.settings.gore) {
            if (p.kind === 'blood' || p.kind === 'chunk') {
              this.addBloodSplat(nx, surf + 3, p.kind === 'chunk' ? p.size * 1.5 : p.size, p.vx, p.vy);
            } else if (p.kind === 'oil') {
              this.addScorchDecal(nx, surf + 3, clamp(p.size * 2.4, 5, 13));
            }
          }
          list.splice(i, 1);
          continue;
        }
      } else if (p.kind === 'shell') {
        const surf = this.surfaceCross(p.x, p.y, nx, ny, 1.5);
        if (surf !== null) {
          p.x = nx;
          p.y = surf - 1;
          p.vy = -p.vy * 0.34;
          p.vx *= 0.62;
          p.vr *= 0.55;
          if (Math.abs(p.vy) < 0.8) {
            p.vy = 0;
            p.gravity = 0;
            p.vx *= 0.7;
            p.vr = 0;
          }
          p.rot += p.vr * dt;
          continue;
        }
      } else if (p.kind === 'glass' || p.kind === 'wood') {
        const surf = this.surfaceCross(p.x, p.y, nx, ny, 1.5);
        if (surf !== null) {
          p.x = nx;
          p.y = surf - 1;
          p.vy = -p.vy * 0.22;
          p.vx *= 0.55;
          p.vr *= 0.5;
          p.rot += p.vr * dt;
          continue;
        }
      }
      p.x = nx;
      p.y = ny;
      p.rot += p.vr * dt;
      if (p.x < -60) {
        p.x = -60;
        p.vx = Math.abs(p.vx) * 0.3;
      }
      if (p.x > WORLD_W + 60) {
        p.x = WORLD_W + 60;
        p.vx = -Math.abs(p.vx) * 0.3;
      }
      if (p.y > WORLD_H + 100) list.splice(i, 1);
    }
  }

  private updateHover() {
    const blocking = document.body.classList.contains('ui-blocking');
    this.hoverBody = null;
    if (!blocking && !this.primaryDown && this.mouse.inside) {
      this.hoverBody = this.bodyAt(
        { x: this.mouse.wx, y: this.mouse.wy },
        this.tool.id === 'erase',
        this.tool.id === 'grab' ? GRAB_TOLERANCE : 0,
      );
    }
    // X-ray: scan the subject under the cursor, or the one being dragged.
    if (!this.settings.xray) {
      this.xrayRd = null;
      this.xrayAlpha = 0;
      return;
    }
    let target: Ragdoll | null = null;
    if (!blocking && this.mouse.inside) {
      // Keep scanning while a tool is in use: the dragged body, else whatever is under the cursor.
      const body: Matter.Body | null = this.grab
        ? this.grab.body
        : (this.hoverBody ?? this.bodyAt({ x: this.mouse.wx, y: this.mouse.wy }, false));
      const m = body ? getMeta(body) : undefined;
      if (m?.type === 'part' && !m.part.ragdoll.removed) target = m.part.ragdoll;
    }
    if (target) {
      if (this.xrayRd && this.xrayRd !== target) this.xrayAlpha = Math.min(this.xrayAlpha, 0.2);
      this.xrayRd = target;
      this.xrayAlpha = Math.min(1, this.xrayAlpha + 0.12);
    } else if (this.xrayRd) {
      this.xrayAlpha = Math.max(0, this.xrayAlpha - 0.1);
      if (this.xrayAlpha <= 0) this.xrayRd = null;
    }
  }

  // -------------------------------------------------------------------------
  // Collisions, raycasting & firearms
  // -------------------------------------------------------------------------

  private handleCollisions = (evt: Matter.IEventCollision<Matter.Engine>) => {
    for (const pair of evt.pairs) {
      const a = pair.bodyA;
      const b = pair.bodyB;
      const ma = getMeta(a);
      const mb = getMeta(b);
      if (!ma || !mb) continue;
      const rel = Math.hypot(a.velocity.x - b.velocity.x, a.velocity.y - b.velocity.y);
      const supports = (pair.collision as unknown as { supports?: Array<{ x: number; y: number }> }).supports;
      const sp = supports && supports[0] ? supports[0] : { x: (a.position.x + b.position.x) / 2, y: (a.position.y + b.position.y) / 2 };
      const sides: Array<[Matter.Body, Meta, Meta]> = [
        [a, ma, mb],
        [b, mb, ma],
      ];

      // Ragdoll parts take fall / slam damage.
      for (const [self, sm, om] of sides) {
        if (sm.type !== 'part') continue;
        const part = sm.part;
        const rd = part.ragdoll;
        if (part.detached || rd.removed || rd.impactCooldown > 0) continue;
        if (om.type === 'shard' || rel < 13) continue;
        const speed = Math.hypot(self.velocity.x, self.velocity.y) || 1;
        const dir = { x: self.velocity.x / speed, y: self.velocity.y / speed };
        const dmg = Math.min(40, (rel - 12) * 1.7);
        if (dmg < 1.2) continue;
        rd.impactCooldown = 0.24;
        this.damageRagdoll(rd, part, dmg, { x: sp.x, y: sp.y }, dir, 'impact');
      }

      // Thrown bodies smash through static glass.
      for (const [_self, sm, _om] of sides) {
        if (sm.type === 'glass' && sm.glass.alive && rel > 8) {
          this.damageGlass(sm.glass, (rel - 6) * 2.8, { x: sp.x, y: sp.y });
        }
      }

      // Crates and barrels take crash damage.
      for (const [self, sm, _om] of sides) {
        if (sm.type !== 'prop' || !sm.prop.alive || rel < 13) continue;
        const speed = Math.hypot(self.velocity.x, self.velocity.y) || 1;
        const dir = { x: self.velocity.x / speed, y: self.velocity.y / speed };
        const dmg = Math.min(26, (rel - 11) * 1.9);
        if (sm.prop.kind === 'crate') this.damageCrate(sm.prop, dmg, dir, { x: sp.x, y: sp.y }, 'impact');
        else this.damageBarrel(sm.prop, dmg * 1.2, dir, { x: sp.x, y: sp.y }, 'impact');
      }

      if ((ma.type === 'grenade' || mb.type === 'grenade') && rel > 5 && this.bounceSoundTimer <= 0) {
        this.audio.bounce();
        this.bounceSoundTimer = 0.12;
      }
    }
  };

  private updateAim() {
    const dx = this.mouse.wx - ARM_PIVOT.x;
    const dy = this.mouse.wy - ARM_PIVOT.y;
    if (dx * dx + dy * dy > 49) this.aimAngle = Math.atan2(dy, dx);
    this.aimDir.x = Math.cos(this.aimAngle);
    this.aimDir.y = Math.sin(this.aimAngle);
  }

  private getMuzzle() {
    const len = (ARM_LENGTHS[this.tool.id] ?? 46) - this.recoil * 6;
    return { x: ARM_PIVOT.x + this.aimDir.x * len, y: ARM_PIVOT.y + this.aimDir.y * len };
  }

  private collectRayHits(ox: number, oy: number, dx: number, dy: number, range: number): RayHit[] {
    const hits: RayHit[] = [];
    for (const body of this.world.bodies) {
      if ((body as unknown as { isSensor?: boolean }).isSensor) continue;
      // Catwalks are open steel frames: shots and beams pass them so subjects on
      // the platforms stay reachable from the weapon arm below.
      const meta = getMeta(body);
      if (meta && meta.type === 'static' && meta.staticKind === 'platform') continue;
      const t = rayBody(ox, oy, dx, dy, body);
      if (t !== null && t >= 0 && t <= range) {
        hits.push({ body, t, x: ox + dx * t, y: oy + dy * t });
      }
    }
    hits.sort((a, b) => a.t - b.t);
    return hits;
  }

  private fireGun(tool: ToolDef, gun: GunSpec) {
    this.updateAim();
    const muzzle = this.getMuzzle();
    const baseAng = this.aimAngle;
    for (let i = 0; i < gun.pellets; i++) {
      const ang = baseAng + rand(-gun.spread, gun.spread);
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      const hits = this.collectRayHits(muzzle.x, muzzle.y, dx, dy, gun.range);
      let endT = gun.range;
      if (gun.pierce > 0) {
        let processed = 0;
        for (const hit of hits) {
          if (processed >= gun.pierce) {
            endT = hit.t;
            break;
          }
          this.applyBulletImpact(hit, gun, dx, dy);
          processed++;
          const hm = getMeta(hit.body);
          if (hit.body.isStatic && hm?.type !== 'glass') {
            endT = hit.t;
            break;
          }
        }
      } else {
        const hit = hits[0];
        if (hit) {
          endT = hit.t;
          this.applyBulletImpact(hit, gun, dx, dy);
        }
      }
      const life = gun.pierce > 0 ? 0.22 : 0.085;
      this.tracers.push({
        x1: muzzle.x + dx * 10,
        y1: muzzle.y + dy * 10,
        x2: muzzle.x + dx * endT,
        y2: muzzle.y + dy * endT,
        life,
        maxLife: life,
        width: gun.tracerWidth,
        color: gun.tracerColor,
      });
    }

    this.fireCooldown = gun.cooldown;
    this.recoil = 1;
    this.crosshairKick = 1;
    this.muzzleFlash = 0.07;
    this.addShake(gun.shake);
    switch (tool.id) {
      case 'revolver':
        this.audio.revolver();
        break;
      case 'smg':
        this.audio.smg();
        break;
      case 'shotgun':
        this.audio.shotgun();
        break;
      case 'sniper':
        this.audio.sniper();
        break;
      case 'minigun':
        this.audio.minigun();
        break;
      case 'golden':
        this.audio.sniper();
        break;
      default:
        break;
    }
    if (tool.id === 'golden') this.bumpTrial('golden', 1);

    const flashSize =
      tool.id === 'shotgun' ? 46 : tool.id === 'sniper' ? 40 : tool.id === 'smg' ? 24 : tool.id === 'minigun' ? 19 : 34;
    this.particles.add({
      kind: 'flash',
      x: muzzle.x + this.aimDir.x * 8,
      y: muzzle.y + this.aimDir.y * 8,
      size: flashSize,
      maxLife: 0.07,
    });
    for (let i = 0; i < (gun.pellets > 1 ? 9 : 5); i++) {
      const a = baseAng + rand(-0.35, 0.35);
      const sp = rand(260, 700);
      this.particles.add({
        kind: 'spark',
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rand(1.2, 2.2),
        gravity: 350,
        drag: 0.6,
        maxLife: rand(0.08, 0.18),
        color: gun.tracerColor,
      });
    }
    this.particles.add({
      kind: 'smoke',
      x: muzzle.x + this.aimDir.x * 10,
      y: muzzle.y + this.aimDir.y * 10,
      vx: this.aimDir.x * 70 + rand(-15, 15),
      vy: this.aimDir.y * 70 - 15,
      size: rand(4, 7),
      gravity: -18,
      drag: 1.6,
      maxLife: rand(0.35, 0.55),
      color: '#8f8a82',
    });
    const perpX = -this.aimDir.y;
    const perpY = this.aimDir.x;
    const side = perpY >= 0 ? 1 : -1;
    this.particles.add({
      kind: 'shell',
      x: ARM_PIVOT.x + this.aimDir.x * 18,
      y: ARM_PIVOT.y + this.aimDir.y * 18,
      vx: perpX * side * rand(110, 170) + rand(-20, 20),
      vy: perpY * side * rand(80, 130) - 70 - Math.random() * 40,
      size: 2.6,
      gravity: 950,
      drag: 0.08,
      vr: side * rand(8, 16),
      maxLife: 3.2,
      color: '#d8a742',
      bounce: true,
    });
  }

  private tickRailgun(dt: number, _tool: ToolDef, gun: GunSpec) {
    if (this.fireCooldown > 0) {
      this.charge = Math.max(0, this.charge - dt * 5);
      return;
    }
    this.charge = Math.min(1, this.charge + dt / 0.42);
    this.muzzleGlow = Math.max(this.muzzleGlow, 0.25 + this.charge * 0.65);
    if (this.chargeSound <= 0) {
      this.chargeSound = 0.085;
      this.audio.railCharge(this.charge);
    }
    // Sparks get pulled toward the muzzle while the coils load.
    if (Math.random() < dt * 34) {
      const muzzle = this.getMuzzle();
      const a = Math.random() * TAU;
      const d = rand(16, 34);
      this.particles.add({
        kind: 'spark',
        x: muzzle.x + Math.cos(a) * d,
        y: muzzle.y + Math.sin(a) * d,
        vx: -Math.cos(a) * rand(120, 220),
        vy: -Math.sin(a) * rand(120, 220),
        size: rand(0.8, 1.6),
        gravity: 0,
        drag: 0.2,
        maxLife: 0.12,
        color: '#9fe2ff',
      });
    }
    if (this.charge >= 1) this.fireRailgun(gun);
  }

  private fireRailgun(gun: GunSpec) {
    this.updateAim();
    const muzzle = this.getMuzzle();
    const dx = this.aimDir.x;
    const dy = this.aimDir.y;
    this.charge = 0;
    this.fireCooldown = gun.cooldown;
    this.recoil = 1;
    this.crosshairKick = 1.5;
    this.muzzleFlash = 0.11;
    this.muzzleGlow = 1;
    this.addShake(gun.shake);
    this.audio.railgunFire();
    this.particles.add({ kind: 'flash', x: muzzle.x + dx * 8, y: muzzle.y + dy * 8, size: 74, maxLife: 0.12 });
    this.particles.add({
      kind: 'ring',
      x: muzzle.x + dx * 10,
      y: muzzle.y + dy * 10,
      size: 96,
      color: 'rgba(150,226,255,1)',
      maxLife: 0.3,
    });
    for (let i = 0; i < 10; i++) {
      const a = this.aimAngle + (i % 2 === 0 ? 0.5 : Math.PI) + rand(-0.55, 0.55);
      const sp = rand(140, 520);
      this.particles.add({
        kind: 'spark',
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        size: rand(1, 2),
        gravity: 260,
        drag: 0.8,
        maxLife: rand(0.12, 0.28),
        color: '#a8e4ff',
      });
    }
    const hits = this.collectRayHits(muzzle.x, muzzle.y, dx, dy, gun.range);
    let endT = gun.range;
    let processed = 0;
    for (const hit of hits) {
      if (processed >= 14) {
        endT = hit.t;
        break;
      }
      processed++;
      this.applyBulletImpact(hit, gun, dx, dy);
      if (hit.body.isStatic && getMeta(hit.body)?.type !== 'glass') {
        endT = hit.t;
        break;
      }
    }
    const ex = muzzle.x + dx * endT;
    const ey = muzzle.y + dy * endT;
    this.tracers.push({
      x1: muzzle.x + dx * 14,
      y1: muzzle.y + dy * 14,
      x2: ex,
      y2: ey,
      life: 0.42,
      maxLife: 0.42,
      width: gun.tracerWidth,
      color: gun.tracerColor,
      beam: true,
    });
    this.particles.add({ kind: 'flash', x: ex, y: ey, size: 46, maxLife: 0.16 });
    this.particles.add({ kind: 'ring', x: ex, y: ey, size: 54, color: 'rgba(170,232,255,1)', maxLife: 0.26 });
    this.spawnSparks(ex, ey, -dx, -dy, 10, '#a8e4ff');
    this.hitMarker = 0.2;
  }

  private launchRocket(_tool: ToolDef, gun: GunSpec) {
    this.updateAim();
    const muzzle = this.getMuzzle();
    const speed = 1020;
    const ox = muzzle.x + this.aimDir.x * 8;
    const oy = muzzle.y + this.aimDir.y * 8;
    this.rockets.push({
      x: ox,
      y: oy,
      vx: this.aimDir.x * speed,
      vy: this.aimDir.y * speed,
      angle: this.aimAngle,
      life: 3.2,
      age: 0,
      trailAcc: 0,
      seed: Math.random() * 100,
    });
    this.fireCooldown = gun.cooldown;
    this.recoil = 1;
    this.crosshairKick = 1.4;
    this.muzzleFlash = 0.09;
    this.addShake(gun.shake);
    this.audio.rocketLaunch();
    this.particles.add({
      kind: 'flash',
      x: muzzle.x + this.aimDir.x * 6,
      y: muzzle.y + this.aimDir.y * 6,
      size: 58,
      maxLife: 0.09,
    });
    // Back blast smoke and sparks.
    for (let i = 0; i < 9; i++) {
      const a = this.aimAngle + Math.PI + rand(-0.55, 0.55);
      const sp = rand(60, 260);
      this.particles.add({
        kind: 'smoke',
        x: muzzle.x,
        y: muzzle.y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 20,
        size: rand(8, 15),
        gravity: -28,
        drag: 1.5,
        maxLife: rand(0.5, 0.9),
        color: Math.random() < 0.5 ? '#3a3836' : '#57524d',
      });
    }
    this.spawnSparks(muzzle.x, muzzle.y, -this.aimDir.x, -this.aimDir.y, 8, '#ffc27a');
  }

  private fireTesla(_tool: ToolDef, gun: GunSpec) {
    this.updateAim();
    const muzzle = this.getMuzzle();
    const dx = this.aimDir.x;
    const dy = this.aimDir.y;
    this.fireCooldown = gun.cooldown;
    this.recoil = 0.5;
    this.crosshairKick = 1.1;
    this.muzzleFlash = 0.06;
    this.muzzleGlow = 1;
    this.addShake(gun.shake);
    this.audio.tesla();

    type Target = { body: Matter.Body; x: number; y: number };
    const hits = this.collectRayHits(muzzle.x, muzzle.y, dx, dy, gun.range);
    const firstHit = hits.find((h) => {
      const m = getMeta(h.body);
      return !!m && m.type !== 'static' && m.type !== 'glass' && m.type !== 'shard';
    });
    let firstTarget: Target | null = null;
    if (firstHit) {
      firstTarget = { body: firstHit.body, x: firstHit.x, y: firstHit.y };
    } else {
      // Forgiving aim: if the cursor sits near a target, start the arc there.
      let bd = 66;
      for (const body of this.world.bodies) {
        if (body.isStatic) continue;
        const m = getMeta(body);
        if (!m || m.type === 'static' || m.type === 'shard' || m.type === 'glass') continue;
        const d = Math.hypot(body.position.x - this.mouse.wx, body.position.y - this.mouse.wy);
        if (d < bd) {
          bd = d;
          firstTarget = { body, x: body.position.x, y: body.position.y };
        }
      }
    }

    const targets: Target[] = [];
    const seen = new Set<Matter.Body>();
    if (firstTarget) {
      targets.push(firstTarget);
      seen.add(firstTarget.body);
      let curX = firstTarget.x;
      let curY = firstTarget.y;
      for (let jump = 0; jump < gun.pierce; jump++) {
        let next: Target | null = null;
        let nd = 195;
        for (const body of this.world.bodies) {
          if (body.isStatic || seen.has(body)) continue;
          const m = getMeta(body);
          if (!m || m.type === 'static' || m.type === 'shard') continue;
          const d = Math.hypot(body.position.x - curX, body.position.y - curY);
          const maxD = m.type === 'prop' ? nd * 0.82 : nd;
          if (d < maxD && d > 4) {
            nd = d;
            next = { body, x: body.position.x, y: body.position.y };
          }
        }
        if (!next) break;
        targets.push(next);
        seen.add(next.body);
        curX = next.x;
        curY = next.y;
      }
    }

    const makeArc = (x1: number, y1: number, x2: number, y2: number, jitter: number) => {
      const dist = Math.hypot(x2 - x1, y2 - y1);
      const n = Math.max(4, Math.min(14, Math.round(dist / 26)));
      const pts = [{ x: x1, y: y1 }];
      const nx = -(y2 - y1) / (dist || 1);
      const ny = (x2 - x1) / (dist || 1);
      for (let i = 1; i < n; i++) {
        const k = i / n;
        const off = rand(-1, 1) * jitter * Math.sin(k * Math.PI);
        pts.push({ x: x1 + (x2 - x1) * k + nx * off, y: y1 + (y2 - y1) * k + ny * off });
      }
      pts.push({ x: x2, y: y2 });
      return pts;
    };

    const cursorDist = Math.hypot(this.mouse.wx - muzzle.x, this.mouse.wy - muzzle.y);
    const aimLen = firstTarget ? 0 : clamp(cursorDist, 70, gun.range);
    const endX = firstTarget ? firstTarget.x : muzzle.x + dx * aimLen;
    const endY = firstTarget ? firstTarget.y : muzzle.y + dy * aimLen;
    this.bolts.push({ points: makeArc(muzzle.x, muzzle.y, endX, endY, 12), life: 0.18, maxLife: 0.18, width: 2.9, seed: Math.random() * 100 });
    let prevX = endX;
    let prevY = endY;
    for (let i = 1; i < targets.length; i++) {
      const tg = targets[i];
      this.bolts.push({ points: makeArc(prevX, prevY, tg.x, tg.y, 10), life: 0.2, maxLife: 0.2, width: 2.4, seed: Math.random() * 100 });
      prevX = tg.x;
      prevY = tg.y;
    }

    for (const tg of targets) {
      const m = getMeta(tg.body);
      if (!m) continue;
      const dir = { x: dx, y: dy };
      if (m.type === 'part') {
        const part = m.part;
        const rd = part.ragdoll;
        Matter.Sleeping.set(tg.body, false);
        this.applyImpulse(tg.body, dx, -0.4, gun.impulse, { x: tg.x, y: tg.y });
        this.damageRagdoll(rd, part, gun.damage, { x: tg.x, y: tg.y }, dir, 'shock');
        rd.stagger = Math.max(rd.stagger, 0.5);
        rd.balance = 0;
        for (const p of rd.parts) {
          if (!p.detached) Matter.Sleeping.set(p.body, false);
        }
      } else if (m.type === 'prop') {
        this.applyImpulse(tg.body, dx, -0.4, gun.impulse, { x: tg.x, y: tg.y });
        if (m.prop.kind === 'crate') this.damageCrate(m.prop, gun.damage, dir, { x: tg.x, y: tg.y }, 'shock');
        else this.damageBarrel(m.prop, gun.damage * 0.7, dir, { x: tg.x, y: tg.y }, 'shock');
      } else if (m.type === 'grenade') {
        this.applyImpulse(tg.body, dx, -0.4, gun.impulse, { x: tg.x, y: tg.y });
      } else if (m.type === 'glass') {
        this.damageGlass(m.glass, gun.damage * 0.5, { x: tg.x, y: tg.y });
      }
      this.spawnSparks(tg.x, tg.y, 0, -1, 7, '#b6ecff');
      this.particles.add({ kind: 'ring', x: tg.x, y: tg.y, size: 34, color: 'rgba(160,230,255,0.95)', maxLife: 0.22 });
    }
    if (targets.length) this.hitMarker = 0.14;
    this.spawnSparks(muzzle.x, muzzle.y, dx, dy, 6, '#c5efff');
  }

  private applyBulletImpact(hit: RayHit, gun: GunSpec, dx: number, dy: number) {
    const meta = getMeta(hit.body);
    if (!meta) return;
    let dmg = gun.damage;
    if (gun.falloff) {
      const [full, minAt, minMul] = gun.falloff;
      const k = clamp((hit.t - full) / Math.max(1, minAt - full), 0, 1);
      dmg *= 1 + (minMul - 1) * k;
    }
    const dir = { x: dx, y: dy };
    const point = { x: hit.x, y: hit.y };
    switch (meta.type) {
      case 'part': {
        const part = meta.part;
        this.applyImpulse(part.body, dx, dy, gun.impulse, point);
        if (part.detached) {
          if (this.settings.gore) this.bloodBurst(point.x, point.y, dir, 4, 0.9, 0);
          else this.emitDust(point.x, point.y, 3, '#c9c1b5');
          if (this.impactSoundTimer <= 0) {
            this.audio.impactFlesh();
            this.impactSoundTimer = 0.045;
          }
          break;
        }
        this.damageRagdoll(part.ragdoll, part, dmg, point, dir, 'bullet');
        this.hitMarker = 0.16;
        break;
      }
      case 'prop': {
        this.applyImpulse(hit.body, dx, dy, gun.impulse, point);
        if (meta.prop.kind === 'crate') this.damageCrate(meta.prop, dmg, dir, point, 'bullet');
        else this.damageBarrel(meta.prop, dmg, dir, point, 'bullet');
        this.hitMarker = 0.1;
        break;
      }
      case 'glass':
        this.damageGlass(meta.glass, dmg, point);
        this.hitMarker = 0.08;
        break;
      case 'grenade':
        this.applyImpulse(hit.body, dx, dy, gun.impulse * 0.6, point);
        this.hitMarker = 0.08;
        break;
      case 'shard':
        this.applyImpulse(hit.body, dx, dy, gun.impulse * 0.25, point);
        break;
      case 'gib':
        this.applyImpulse(hit.body, dx, dy, gun.impulse * 0.4, point);
        if (meta.gib.kind === 'brain' || meta.gib.kind === 'meat' || meta.gib.kind === 'eye' || meta.gib.kind === 'skull') {
          if (this.settings.gore) this.bloodBurst(point.x, point.y, dir, 5, 1, 0);
        } else {
          this.spawnSparks(point.x, point.y, -dx, -dy, 4, '#ffd27a');
        }
        break;
      case 'static': {
        this.spawnSparks(point.x, point.y, -dx, -dy, 5, '#ffd27a');
        this.emitDust(point.x, point.y, 2, '#aab4c2');
        this.addHoleDecal(point.x, point.y);
        if (this.impactSoundTimer <= 0) {
          this.audio.impactMetal();
          this.impactSoundTimer = 0.04;
        }
        break;
      }
    }
  }

  private pickBleedPart(rd: Ragdoll): RagdollPart | null {
    const attached = rd.parts.filter((p) => !p.detached);
    if (!attached.length) return null;
    const big = attached.filter((p) => p.kind === 'torso' || p.kind === 'pelvis' || p.kind === 'head');
    if (big.length && Math.random() < 0.72) return big[Math.floor(Math.random() * big.length)];
    return attached[Math.floor(Math.random() * attached.length)];
  }

  private randomAttachedPart(rd: Ragdoll): RagdollPart | null {
    const attached = rd.parts.filter((p) => !p.detached);
    if (!attached.length) return null;
    return attached[Math.floor(Math.random() * attached.length)];
  }

  // -------------------------------------------------------------------------
  // Tool actions
  // -------------------------------------------------------------------------

  private onPrimaryDown() {
    if (this.paused) return;
    this.audio.unlock();
    this.updateAim();
    const p = { x: this.mouse.wx, y: this.mouse.wy };
    const tool = this.tool;
    if (tool.id === 'grab') {
      const body = this.bodyAt(p, false, GRAB_TOLERANCE);
      if (body) this.startGrab(body, p);
      return;
    }
    if (tool.id === 'spawn') {
      this.spawnFromCursor();
      return;
    }
    if (tool.id === 'sword') {
      if (this.fireCooldown <= 0) this.swordDrag = { x1: p.x, y1: p.y, x2: p.x, y2: p.y, down: true };
      return;
    }
    if (tool.id === 'hammer') {
      if (this.fireCooldown <= 0) this.doSledge(p);
      return;
    }
    if (tool.id === 'punch') {
      if (this.fireCooldown <= 0) this.doPunch(p);
      return;
    }
    if (tool.id === 'godfists') {
      if (this.fireCooldown <= 0) this.doGodFists(p);
      return;
    }
    if (tool.id === 'singularity') {
      if (this.fireCooldown <= 0) this.castSingularity(p);
      return;
    }
    if (tool.id === 'clone') {
      if (this.fireCooldown <= 0) this.tryClone(p);
      return;
    }
    if (tool.id === 'mine') {
      if (this.fireCooldown <= 0) this.dropMine(p);
      return;
    }
    if (tool.id === 'meteor') {
      if (this.fireCooldown <= 0) this.callOrbitalStrike(p);
      return;
    }
    if (tool.id === 'grenade') {
      if (this.fireCooldown <= 0) this.dropGrenade(p);
      return;
    }
    if (tool.id === 'cluster') {
      if (this.fireCooldown <= 0) this.launchCluster();
      return;
    }
    if (tool.id === 'launcher') {
      if (this.fireCooldown <= 0) this.fireLauncher();
      return;
    }
    if (tool.id === 'sawblade') {
      if (this.fireCooldown <= 0) this.launchSawblade();
      return;
    }
    if (tool.id === 'sonic') {
      if (this.fireCooldown <= 0) this.fireSonic();
      return;
    }
    if (tool.id === 'cryobomb') {
      if (this.fireCooldown <= 0) this.launchCryoBomb();
      return;
    }
    if (tool.id === 'emp') {
      if (this.fireCooldown <= 0) this.launchEmp();
      return;
    }
    if (tool.id === 'skylance') {
      this.primaryDown = true;
      return;
    }
    if (tool.id === 'sentry') {
      if (this.fireCooldown <= 0) this.deploySentry(p);
      return;
    }
    if (tool.id === 'boomerang') {
      if (this.fireCooldown <= 0) this.launchBoomerang();
      return;
    }
    if (tool.id === 'swarm') {
      if (this.fireCooldown <= 0) this.launchSwarm();
      return;
    }
    this.primaryDown = true;
    if (tool.gun && this.fireCooldown <= 0) {
      if (tool.id === 'rocket') this.launchRocket(tool, tool.gun);
      else if (tool.id === 'tesla') this.fireTesla(tool, tool.gun);
      else if (tool.id === 'minigun') this.spin = Math.max(this.spin, 0.1);
      else if (tool.id !== 'railgun') this.fireGun(tool, tool.gun);
      // Railgun charges while the button is held (see tickRailgun).
    } else if (tool.id === 'erase') this.eraseTimer = 0;
  }

  private onPrimaryUp() {
    if (this.tool.id === 'skylance') {
      this.lanceFiring = false;
      this.lanceCharge = 0;
    }
    if (this.swordDrag && this.swordDrag.down) {
      this.swordDrag.down = false;
      this.swordDrag.x2 = this.mouse.wx;
      this.swordDrag.y2 = this.mouse.wy;
      const drag = this.swordDrag;
      this.swordDrag = null;
      this.executeSlash(drag);
    }
    this.primaryDown = false;
    this.releaseGrab(true);
    this.healTarget = null;
    if (this.tool.id !== 'freeze') this.freezeBeam = null;
  }

  private cancelPrimary() {
    this.swordDrag = null;
    this.lanceFiring = false;
    this.lanceCharge = 0;
    this.primaryDown = false;
    this.healTarget = null;
    this.freezeBeam = null;
    this.releaseGrab();
  }

  private bodyAt(point: { x: number; y: number }, allowGlass = false, tolerance = 0): Matter.Body | null {
    const hits = Matter.Query.point(this.world.bodies, point);
    let fallback: Matter.Body | null = null;
    for (let i = hits.length - 1; i >= 0; i--) {
      const body = hits[i];
      const meta = getMeta(body);
      if (!meta || meta.type === 'static') continue;
      if (meta.type === 'glass') {
        if (allowGlass) return body;
        continue;
      }
      if (body.isStatic) continue;
      if (meta.type === 'shard') {
        if (!fallback) fallback = body;
        continue;
      }
      return body;
    }
    if (fallback) return fallback;
    if (tolerance > 0) return this.nearestBody(point, allowGlass, tolerance);
    return null;
  }

  /**
   * Nearest grabbable body within a tolerance, measured from the body bounds.
   * Matter.Query.point only hits a body when the cursor is inside it, which
   * makes thin limbs and small props hard to grab with a mouse or a thumb.
   */
  private nearestBody(point: { x: number; y: number }, allowGlass: boolean, tolerance: number): Matter.Body | null {
    let best: Matter.Body | null = null;
    let bestD = tolerance * tolerance;
    for (const body of this.world.bodies) {
      const meta = getMeta(body);
      if (!meta || meta.type === 'static' || body.isStatic) continue;
      if (meta.type === 'glass' && !allowGlass) continue;
      if (meta.type === 'shard') continue;
      const b = body.bounds;
      const dx = point.x < b.min.x ? b.min.x - point.x : point.x > b.max.x ? point.x - b.max.x : 0;
      const dy = point.y < b.min.y ? b.min.y - point.y : point.y > b.max.y ? point.y - b.max.y : 0;
      const d2 = dx * dx + dy * dy;
      if (d2 <= bestD) {
        bestD = d2;
        best = body;
      }
    }
    return best;
  }

  private startGrab(body: Matter.Body, p: { x: number; y: number }) {
    this.releaseGrab();
    Matter.Sleeping.set(body, false);
    // Remember the grabbed point in the body's local frame.
    const cos = Math.cos(-body.angle);
    const sin = Math.sin(-body.angle);
    const dx = p.x - body.position.x;
    const dy = p.y - body.position.y;
    const meta = getMeta(body);
    let carried: Array<{ part: RagdollPart; offX: number; offY: number; angle: number }> | null = null;
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    if (meta?.type === 'part') {
      // Remember where each part starts relative to the cursor. Only the core
      // and the grabbed part follow it; the other parts hang loose on their joints.
      carried = [];
      for (const part of meta.part.ragdoll.parts) {
        if (part.detached) continue;
        const offX = part.body.position.x - p.x;
        const offY = part.body.position.y - p.y;
        carried.push({ part, offX, offY, angle: part.body.angle });
        Matter.Sleeping.set(part.body, false);
        minX = Math.min(minX, offX);
        maxX = Math.max(maxX, offX);
        minY = Math.min(minY, offY);
        maxY = Math.max(maxY, offY);
      }
    }
    this.grab = { body, localX: dx * cos - dy * sin, localY: dx * sin + dy * cos, carried, minX, maxX, minY, maxY };
    if (meta?.type === 'part') {
      const rd = meta.part.ragdoll;
      rd.balance = 0;
      rd.stagger = Math.max(rd.stagger, 0.35);
      rd.walkDir = 0;
      rd.walkAmt = 0;
      rd.talkWithId = 0;
      if (rd.alive) {
        rd.panic = 0.2;
        this.speak(rd, pickRandom(GRAB_LINES), null, true);
      }
    }
  }

  private releaseGrab(fling = false) {
    if (!this.grab) return;
    const grab = this.grab;
    this.grab = null;
    if (!fling) return;
    // A fast cursor flick on release throws the object.
    const pv = this.pointerVel;
    const fresh = performance.now() - pv.movedAt <= 140;
    let tvx = fresh ? (pv.vx * STEP) / 1000 : 0;
    let tvy = fresh ? (pv.vy * STEP) / 1000 : 0;
    const sp = Math.hypot(tvx, tvy);
    if (sp < 1.5) return;
    const MAXV = 34;
    if (sp > MAXV) {
      tvx = (tvx / sp) * MAXV;
      tvy = (tvy / sp) * MAXV;
    }
    if (grab.carried) {
      // Throw the dummy as one piece. The spin depends on where it was held.
      const rx = grab.body.position.x - this.mouse.wx;
      const ry = grab.body.position.y - this.mouse.wy;
      const omega = clamp((rx * tvy - ry * tvx) / 9000, -0.28, 0.28);
      for (const item of grab.carried) {
        const part = item.part;
        if (part.detached || part.ragdoll.removed) continue;
        const b = part.body;
        const ox = b.position.x - this.mouse.wx;
        const oy = b.position.y - this.mouse.wy;
        Matter.Sleeping.set(b, false);
        Matter.Body.setVelocity(b, {
          x: clamp(tvx - omega * oy, -42, 42),
          y: clamp(tvy + omega * ox, -42, 42),
        });
        Matter.Body.setAngularVelocity(b, omega);
      }
      return;
    }
    Matter.Sleeping.set(grab.body, false);
    Matter.Body.setVelocity(grab.body, { x: tvx, y: tvy });
  }

  /** Feet limits for a dummy standing on the deck with the given support. */
  private deckLimits(sup: { y: number; left: number; right: number }, sc: number): { lo: number; hi: number } {
    const lo = (sup.y === FLOOR_Y ? CHAMBER.left + 34 : sup.left + 26) + 10 * (sc - 1);
    const hi = (sup.y === FLOOR_Y ? CHAMBER.right - 34 : sup.right - 26) - 10 * (sc - 1);
    return { lo, hi: Math.max(lo, hi) };
  }

  /** True when a dummy landing at x would sit inside another ragdoll, a prop or glass. */
  private spawnBlocked(x: number, surfaceY: number, sc: number): boolean {
    const left = x - 30 * sc;
    const right = x + 30 * sc;
    const top = surfaceY - 190 * sc;
    const bottom = surfaceY + 6;
    const hit = (minX: number, minY: number, maxX: number, maxY: number) =>
      maxX > left && minX < right && maxY > top && minY < bottom;
    for (const rd of this.subjects) {
      if (rd.removed) continue;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const b = part.body.bounds;
        if (hit(b.min.x, b.min.y, b.max.x, b.max.y)) return true;
      }
    }
    for (const c of this.crates) {
      if (!c.alive) continue;
      const b = c.body.bounds;
      if (hit(b.min.x, b.min.y, b.max.x, b.max.y)) return true;
    }
    for (const b of this.barrels) {
      if (!b.alive) continue;
      const bb = b.body.bounds;
      if (hit(bb.min.x, bb.min.y, bb.max.x, bb.max.y)) return true;
    }
    for (const g of this.glassPanes) {
      if (!g.alive) continue;
      if (hit(g.x - g.w / 2, g.y - g.h / 2, g.x + g.w / 2, g.y + g.h / 2)) return true;
    }
    return false;
  }

  /** Nearest free landing spot to desiredX on the deck under feetY. */
  private freeSpawnX(desiredX: number, feetY: number, sc: number): number {
    const sup = this.supportAt(desiredX, feetY);
    const deck = this.deckLimits(sup, sc);
    let minX = Math.max(deck.lo, 88);
    let maxX = Math.min(deck.hi, WORLD_W - 88);
    if (minX > maxX) {
      minX = deck.lo;
      maxX = deck.hi;
    }
    const base = clamp(desiredX, minX, maxX);
    if (!this.spawnBlocked(base, sup.y, sc)) return base;
    const step = 60 * sc + 8;
    for (let i = 1; i <= 14; i++) {
      const right = base + step * i;
      if (right <= maxX && !this.spawnBlocked(right, sup.y, sc)) return right;
      const left = base - step * i;
      if (left >= minX && !this.spawnBlocked(left, sup.y, sc)) return left;
    }
    return base;
  }

  /** Where a spawned dummy's feet land: at the cursor, snapped to a surface, in the nearest free spot. */
  private spawnPoint(p: { x: number; y: number }): { x: number; y: number } {
    const x0 = clamp(p.x, 88, WORLD_W - 88);
    let y = clamp(p.y, 200, FLOOR_Y);
    const sup = this.supportAt(x0, y);
    if (sup.y >= y - 2 && sup.y - y < 90) y = sup.y;
    const def = DUMMY_TYPE_BY_ID[this.spawnKind] ?? DUMMY_TYPE_BY_ID.normal;
    return { x: this.freeSpawnX(x0, y, def.scale), y };
  }

  private spawnFromCursor() {
    const pt = this.spawnPoint({ x: this.mouse.wx, y: this.mouse.wy });
    this.spawnSubject(pt.x, pt.y, undefined, false, this.spawnKind);
  }

  /** Icy floor patch left by a Cryo Bomb. */
  private addFrostPatch(x: number, y: number, r: number) {
    this.decalDirty = true;
    this.hasDecals = true;
    const c = this.scorchCtx;
    const cx = clamp(x, CHAMBER.left + 20, CHAMBER.right - 20);
    const cy = clamp(y, CHAMBER.top + 20, FLOOR_Y + 6);
    c.save();
    const g = c.createRadialGradient(cx, cy, 2, cx, cy, r);
    g.addColorStop(0, 'rgba(210,244,255,0.5)');
    g.addColorStop(0.6, 'rgba(160,225,250,0.28)');
    g.addColorStop(1, 'rgba(150,220,250,0)');
    c.fillStyle = g;
    c.beginPath();
    c.ellipse(cx, cy, r * 1.2, r * 0.42, 0, 0, TAU);
    c.fill();
    c.strokeStyle = 'rgba(225,248,255,0.4)';
    c.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + 0.4;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * r * 0.15, cy + Math.sin(a) * r * 0.06);
      c.lineTo(cx + Math.cos(a) * r * 0.85, cy + Math.sin(a) * r * 0.3);
      c.stroke();
    }
    c.restore();
  }

  // -------------------------------------------------------------------------
  // Mega update tools: plasma, launcher, ripper, sawblade, sonic, cryo, acid
  // -------------------------------------------------------------------------

  private firePlasma(_tool: ToolDef) {
    this.updateAim();
    this.fireCooldown = 0.3;
    this.recoil = 0.6;
    this.crosshairKick = 0.7;
    this.muzzleFlash = 0.07;
    this.muzzleGlow = 1;
    this.addShake(1.6);
    const m = this.getMuzzle();
    const a = this.aimAngle + rand(-0.02, 0.02);
    const speed = 1550;
    this.plasmaShots.push({
      x: m.x + Math.cos(a) * 10,
      y: m.y + Math.sin(a) * 10,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: 1.4,
      seed: Math.random() * 100,
    });
    this.audio.plasma();
    this.bumpTrial('plasma', 1);
    this.spawnSparks(m.x, m.y, this.aimDir.x, this.aimDir.y, 4, '#d9c2ff');
    if (this.plasmaShots.length > 5) this.plasmaShots.shift();
  }

  private plasmaBurst(x: number, y: number, vx: number, vy: number) {
    const dirMag = Math.hypot(vx, vy) || 1;
    const dir = { x: vx / dirMag, y: vy / dirMag };
    const radius = 92;
    this.addShake(4);
    this.particles.add({ kind: 'flash', x, y, size: 70, maxLife: 0.16 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 1.15, color: 'rgba(196,150,255,1)', maxLife: 0.32 });
    this.particles.add({ kind: 'ring', x, y, size: radius * 0.6, color: 'rgba(240,228,255,1)', maxLife: 0.2 });
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * TAU;
      const sp = rand(60, 420);
      this.particles.add({
        kind: 'ember',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 60,
        size: rand(1.6, 3.8),
        gravity: 120,
        drag: 0.8,
        maxLife: rand(0.3, 0.7),
        color: Math.random() < 0.5 ? '#c79bff' : '#f0d8ff',
      });
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest || nd > radius + 16) continue;
      const falloff = Math.max(0.2, 1 - nd / (radius + 16));
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 72 * falloff + 8, nearest.body.position, dir, 'explosion');
      if (!rd.removed && rd.alive) rd.burn = Math.max(rd.burn, 1.8 * falloff + 0.6);
    }
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const d = Math.hypot(crate.body.position.x - x, crate.body.position.y - y);
      if (d > radius + 24) continue;
      this.damageCrate(crate, 78 * Math.max(0.2, 1 - d / (radius + 24)), dir, { x: crate.body.position.x, y: crate.body.position.y }, 'explosion');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const d = Math.hypot(barrel.body.position.x - x, barrel.body.position.y - y);
      if (d > radius + 20) continue;
      barrel.hp -= 82 * Math.max(0.2, 1 - d / (radius + 20));
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }
    this.addScorchDecal(x, this.surfaceBelow(x, y) + 3, 30);
  }

  private updatePlasmaShots(dt: number) {
    if (!this.plasmaShots.length) return;
    const map = MAPS[this.mapId];
    for (let i = this.plasmaShots.length - 1; i >= 0; i--) {
      const s = this.plasmaShots[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.plasmaShots.splice(i, 1);
        continue;
      }
      const nx = s.x + s.vx * dt;
      const ny = s.y + s.vy * dt;
      // Tail sparks.
      if (Math.random() < dt * 60) {
        this.particles.add({
          kind: 'ember',
          x: s.x + rand(-3, 3),
          y: s.y + rand(-3, 3),
          vx: rand(-40, 40),
          vy: rand(-40, 40),
          size: rand(1.2, 2.6),
          gravity: 0,
          drag: 1.5,
          maxLife: rand(0.14, 0.3),
          color: Math.random() < 0.5 ? '#c79bff' : '#f0d8ff',
        });
      }
      let hit = false;
      if (nx < CHAMBER.left + 6 || nx > CHAMBER.right - 6 || ny < CHAMBER.top + 6 || ny > FLOOR_Y - 2) hit = true;
      if (!hit) {
        for (const p of map.platforms) {
          if (nx >= p.left && nx <= p.right && ny >= p.top - 2 && ny <= p.top + 14) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const rd of this.subjects) {
          if (rd.removed) continue;
          for (const part of rd.parts) {
            if (part.detached) continue;
            if (Math.hypot(part.body.position.x - nx, part.body.position.y - ny) < 21 * rd.scale) {
              hit = true;
              break;
            }
          }
          if (hit) break;
        }
      }
      if (!hit) {
        for (const crate of this.crates) {
          if (!crate.alive) continue;
          const b = crate.body.bounds;
          if (nx >= b.min.x && nx <= b.max.x && ny >= b.min.y && ny <= b.max.y) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const barrel of this.barrels) {
          if (!barrel.alive) continue;
          const b = barrel.body.bounds;
          if (nx >= b.min.x && nx <= b.max.x && ny >= b.min.y && ny <= b.max.y) {
            hit = true;
            break;
          }
        }
      }
      if (!hit) {
        for (const glass of this.glassPanes) {
          if (!glass.alive) continue;
          if (Math.abs(nx - glass.x) <= glass.w / 2 && Math.abs(ny - glass.y) <= glass.h / 2) {
            hit = true;
            break;
          }
        }
      }
      if (hit) {
        this.plasmaBurst(clamp(nx, CHAMBER.left + 6, CHAMBER.right - 6), clamp(ny, CHAMBER.top + 6, FLOOR_Y - 2), s.vx, s.vy);
        this.plasmaShots.splice(i, 1);
        continue;
      }
      s.x = nx;
      s.y = ny;
    }
  }

  private drawPlasmaShots(ctx: CanvasRenderingContext2D) {
    if (!this.plasmaShots.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.plasmaShots) {
      const pulse = 0.85 + 0.15 * Math.sin(this.time * 40 + s.seed);
      const ang = Math.atan2(s.vy, s.vx);
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(ang);
      const g = ctx.createRadialGradient(0, 0, 1, 0, 0, 26 * pulse);
      g.addColorStop(0, 'rgba(255,250,255,0.95)');
      g.addColorStop(0.3, 'rgba(200,150,255,0.8)');
      g.addColorStop(1, 'rgba(120,70,220,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, 0, 27 * pulse, 12 * pulse, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,246,255,0.95)';
      ctx.beginPath();
      ctx.ellipse(2, 0, 9, 4, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private fireLauncher() {
    this.updateAim();
    this.fireCooldown = 0.85;
    this.recoil = 0.85;
    this.crosshairKick = 1.1;
    this.muzzleFlash = 0.08;
    this.muzzleGlow = 1;
    this.addShake(4.5);
    const m = this.getMuzzle();
    const a = this.aimAngle;
    const body = Matter.Bodies.circle(m.x + Math.cos(a) * 16, m.y + Math.sin(a) * 16, 7.5, {
      density: 0.0016,
      friction: 0.42,
      frictionAir: 0.006,
      restitution: 0.38,
      label: 'grenade',
    });
    const grenade: Grenade = { body, fuse: 1.45, fuseMax: 1.45, seed: Math.random() * 100, radius: 172, power: 14.5 };
    setMeta(body, { type: 'grenade', grenade });
    Matter.Body.setVelocity(body, { x: Math.cos(a) * 19, y: Math.sin(a) * 19 });
    Matter.Body.setAngularVelocity(body, rand(-0.25, 0.25));
    this.grenades.push(grenade);
    Matter.Composite.add(this.world, body);
    this.audio.launcher();
    this.particles.add({ kind: 'flash', x: m.x + Math.cos(a) * 8, y: m.y + Math.sin(a) * 8, size: 44, maxLife: 0.08 });
    this.spawnSparks(m.x, m.y, -this.aimDir.x, -this.aimDir.y, 7, '#ffb04a');
  }

  private launchCryoBomb() {
    this.updateAim();
    this.fireCooldown = 0.95;
    this.recoil = 0.8;
    this.crosshairKick = 0.9;
    this.muzzleFlash = 0.07;
    this.muzzleGlow = 1;
    this.addShake(3.5);
    const m = this.getMuzzle();
    const a = this.aimAngle;
    const body = Matter.Bodies.circle(m.x + Math.cos(a) * 14, m.y + Math.sin(a) * 14, 9, {
      density: 0.0018,
      friction: 0.5,
      frictionAir: 0.008,
      restitution: 0.3,
      label: 'grenade',
    });
    const grenade: Grenade = { body, fuse: 1.25, fuseMax: 1.25, seed: Math.random() * 100, radius: 230, power: 0, cryo: true };
    setMeta(body, { type: 'grenade', grenade });
    Matter.Body.setVelocity(body, { x: Math.cos(a) * 13, y: Math.sin(a) * 13 - 2 });
    Matter.Body.setAngularVelocity(body, rand(-0.3, 0.3));
    this.grenades.push(grenade);
    Matter.Composite.add(this.world, body);
    this.audio.cryoBurst();
    this.spawnSparks(m.x, m.y, this.aimDir.x, this.aimDir.y, 6, '#bff0ff');
  }

  /** Throws an EMP Charge: a pulse bomb that bursts into an electric blast. */
  private launchEmp() {
    this.updateAim();
    this.fireCooldown = 0.95;
    this.recoil = 0.8;
    this.crosshairKick = 0.9;
    this.muzzleFlash = 0.07;
    this.muzzleGlow = 1;
    this.addShake(3.5);
    const m = this.getMuzzle();
    const a = this.aimAngle;
    const body = Matter.Bodies.circle(m.x + Math.cos(a) * 14, m.y + Math.sin(a) * 14, 9, {
      density: 0.0018,
      friction: 0.5,
      frictionAir: 0.008,
      restitution: 0.3,
      label: 'grenade',
    });
    const grenade: Grenade = { body, fuse: 1.15, fuseMax: 1.15, seed: Math.random() * 100, radius: 260, power: 0, emp: true };
    setMeta(body, { type: 'grenade', grenade });
    Matter.Body.setVelocity(body, { x: Math.cos(a) * 14, y: Math.sin(a) * 14 - 2 });
    Matter.Body.setAngularVelocity(body, rand(-0.3, 0.3));
    this.grenades.push(grenade);
    Matter.Composite.add(this.world, body);
    this.audio.launcher();
    this.bumpTrial('emp', 1);
    this.spawnSparks(m.x, m.y, this.aimDir.x, this.aimDir.y, 6, '#ffe27a');
  }

  private launchSawblade() {
    this.updateAim();
    this.fireCooldown = 0.55;
    this.recoil = 1;
    this.crosshairKick = 1.2;
    this.muzzleFlash = 0.08;
    this.muzzleGlow = 1;
    this.addShake(4);
    const m = this.getMuzzle();
    const a = this.aimAngle;
    const speed = 22;
    this.sawblades.push({
      x: m.x + Math.cos(a) * 18,
      y: m.y + Math.sin(a) * 18,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      spin: 0,
      life: 4.2,
      seed: Math.random() * 100,
      hit: new Map(),
    });
    this.audio.saw();
    this.bumpTrial('sawblades', 1);
    if (this.sawblades.length > 5) this.sawblades.shift();
  }

  private updateSawblades(dt: number) {
    if (!this.sawblades.length) return;
    const map = MAPS[this.mapId];
    for (let i = this.sawblades.length - 1; i >= 0; i--) {
      const s = this.sawblades[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sawblades.splice(i, 1);
        this.spawnSparks(s.x, s.y, 0, -1, 5, '#d8e6f2');
        continue;
      }
      const speed = Math.hypot(s.vx, s.vy);
      const px = s.x;
      const py = s.y;
      s.x += s.vx * dt * 60;
      s.y += s.vy * dt * 60;
      s.spin += dt * 26;
      // Walls, ceiling and floor.
      if (s.x < CHAMBER.left + 16) {
        s.x = CHAMBER.left + 16;
        s.vx = Math.abs(s.vx);
        this.spawnSparks(s.x, s.y, 1, 0, 5, '#ffe2b0');
      } else if (s.x > CHAMBER.right - 16) {
        s.x = CHAMBER.right - 16;
        s.vx = -Math.abs(s.vx);
        this.spawnSparks(s.x, s.y, -1, 0, 5, '#ffe2b0');
      }
      if (s.y < CHAMBER.top + 16) {
        s.y = CHAMBER.top + 16;
        s.vy = Math.abs(s.vy);
        this.spawnSparks(s.x, s.y, 0, 1, 5, '#ffe2b0');
      }
      if (s.y > FLOOR_Y - 14) {
        s.y = FLOOR_Y - 14;
        s.vy = -Math.abs(s.vy) * 0.82;
        s.vx *= 0.9;
        this.spawnSparks(s.x, FLOOR_Y - 6, 0, -1, 4, '#ffe2b0');
      }
      // Deck tops.
      for (const p of map.platforms) {
        if (s.x >= p.left && s.x <= p.right && s.y >= p.top - 14 && py <= p.top + 2 && s.vy > 0) {
          s.y = p.top - 14;
          s.vy = -Math.abs(s.vy) * 0.85;
          this.spawnSparks(s.x, s.y + 8, 0, -1, 4, '#ffe2b0');
        }
      }
      // Dust trail.
      if (Math.random() < dt * 34) {
        this.particles.add({
          kind: 'spark',
          x: s.x + rand(-10, 10),
          y: s.y + rand(-10, 10),
          vx: rand(-60, 60),
          vy: rand(-60, 60),
          size: rand(0.8, 1.6),
          gravity: 120,
          drag: 0.6,
          maxLife: rand(0.08, 0.18),
          color: '#dfeaf4',
        });
      }
      const ux = speed > 0.01 ? s.vx / speed : 1;
      const uy = speed > 0.01 ? s.vy / speed : 0;
      let dead = false;
      // Cut through dummies.
      for (const rd of this.subjects) {
        if (rd.removed) continue;
        const last = s.hit.get(rd.id) ?? -1;
        if (this.time < last) continue;
        for (const part of rd.parts) {
          if (part.detached) continue;
          if (Math.hypot(part.body.position.x - s.x, part.body.position.y - s.y) > 21 * rd.scale + 16) continue;
          s.hit.set(rd.id, this.time + 0.4);
          const ang = Math.atan2(part.body.position.y - s.y, part.body.position.x - s.x);
          this.wakeRagdoll(rd);
          this.damageRagdoll(rd, part, 46, part.body.position, { x: Math.cos(ang), y: Math.sin(ang) }, 'sword');
          this.spawnSparks(s.x, s.y, ux, uy, 6, '#ffe2b0');
          break;
        }
      }
      // Props and glass.
      for (const crate of [...this.crates]) {
        if (!crate.alive) continue;
        const b = crate.body.bounds;
        if (s.x >= b.min.x - 6 && s.x <= b.max.x + 6 && s.y >= b.min.y - 6 && s.y <= b.max.y + 6) {
          this.damageCrate(crate, 70, { x: ux, y: uy }, { x: s.x, y: s.y }, 'sword');
          s.vx *= 0.8;
          s.vy *= 0.8;
        }
      }
      for (const barrel of [...this.barrels]) {
        if (!barrel.alive) continue;
        const b = barrel.body.bounds;
        if (s.x >= b.min.x - 6 && s.x <= b.max.x + 6 && s.y >= b.min.y - 6 && s.y <= b.max.y + 6) {
          this.damageBarrel(barrel, 70, { x: ux, y: uy }, { x: s.x, y: s.y }, 'sword');
          s.vx *= 0.8;
          s.vy *= 0.8;
        }
      }
      for (const glass of [...this.glassPanes]) {
        if (!glass.alive) continue;
        if (Math.abs(s.x - glass.x) <= glass.w / 2 + 6 && Math.abs(s.y - glass.y) <= glass.h / 2 + 6) {
          this.damageGlass(glass, 80, { x: s.x, y: s.y });
        }
      }
      if (dead) this.sawblades.splice(i, 1);
    }
  }

  private drawSawblades(ctx: CanvasRenderingContext2D) {
    for (const s of this.sawblades) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.spin);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath();
      ctx.arc(2.5, 3.5, 21, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#c6d3e0';
      ctx.beginPath();
      for (let k = 0; k < 20; k++) {
        const a = (k / 20) * TAU;
        const rr = k % 2 === 0 ? 21 : 15.5;
        if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,14,20,0.9)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 13);
      g.addColorStop(0, '#8b9cb0');
      g.addColorStop(1, '#3b495c');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffb04a';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,14,20,0.6)';
      ctx.lineWidth = 1.2;
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 5, Math.sin(a) * 5);
        ctx.lineTo(Math.cos(a) * 11, Math.sin(a) * 11);
        ctx.stroke();
      }
      ctx.restore();
      // Motion blur ring.
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = '#e6f0f8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 19, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  // -------------------------------------------------------------------------
  // Special weapons: Sky Lance, Sentry Turret, Boomerang, Swarm Pod
  // -------------------------------------------------------------------------

  /** Sky Lance: hold to charge, then a heavy beam falls from the sky on the cursor. */
  private tickSkyLance(dt: number) {
    this.lanceSound = Math.max(0, this.lanceSound - dt);
    if (!this.lanceFiring) {
      this.lanceCharge = Math.min(1, this.lanceCharge + dt / 0.42);
      this.recoil = Math.max(this.recoil, 0.15);
      if (this.lanceCharge >= 1) {
        this.lanceFiring = true;
        this.lanceTick = 0;
        this.audio.orbitalCall();
        this.addShake(5);
      }
      return;
    }
    const x = this.lanceX();
    const y = this.lanceY(x);
    this.recoil = Math.max(this.recoil, 0.5);
    this.lanceTick -= dt;
    if (this.lanceSound <= 0) {
      this.lanceSound = 0.2;
      this.audio.tesla();
      this.addShake(1.8);
    }
    for (let i = 0; i < 2; i++) {
      this.particles.add({
        kind: 'ember',
        x: x + rand(-10, 10),
        y: rand(y - 60, y),
        vx: rand(-90, 90),
        vy: rand(-260, -80),
        size: rand(1.4, 3),
        gravity: 260,
        drag: 0.4,
        maxLife: rand(0.25, 0.5),
        color: Math.random() < 0.5 ? '#ffe08a' : '#ffb347',
      });
    }
    if (Math.random() < dt * 30) {
      this.particles.add({
        kind: 'fire',
        x: x + rand(-34, 34),
        y: y - rand(0, 16),
        vx: rand(-40, 40),
        vy: rand(-110, -30),
        size: rand(8, 18),
        gravity: -60,
        drag: 0.9,
        maxLife: rand(0.3, 0.6),
        color: '#ffb347',
      });
    }
    if (this.lanceTick > 0) return;
    this.lanceTick = 0.085;
    const R = 66;
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest || nd > R + 20) continue;
      const k = clamp(1 - Math.max(0, nd - 16) / R, 0.25, 1);
      const dir = { x: nd > 0.01 ? (nearest.body.position.x - x) / nd : 0, y: -1 };
      this.wakeRagdoll(rd);
      if (rd.alive) {
        rd.burn = Math.max(rd.burn, 1.6 + 1.4 * k);
        if (rd.panic < 1) this.alertDummy(rd, x, y, 2.2, true, 0.9);
      }
      this.damageRagdoll(rd, nearest, 24 * k, nearest.body.position, dir, 'fire');
      for (const p of rd.parts) {
        if (p.detached) continue;
        const d = Math.hypot(p.body.position.x - x, p.body.position.y - y);
        if (d > R + 50) continue;
        Matter.Sleeping.set(p.body, false);
        const f = clamp(1 - d / (R + 50), 0, 1);
        Matter.Body.setVelocity(p.body, {
          x: p.body.velocity.x + (p.body.position.x - x) * 0.02 * f + rand(-1.5, 1.5),
          y: p.body.velocity.y - 2.2 * f,
        });
      }
    }
    for (const crate of this.crates) {
      if (!crate.alive) continue;
      const d = Math.hypot(crate.body.position.x - x, crate.body.position.y - y);
      if (d > R + 24) continue;
      const k = clamp(1 - d / (R + 24), 0.15, 1);
      this.damageCrate(crate, 44 * k, { x: 0, y: -1 }, { x: crate.body.position.x, y: crate.body.position.y }, 'explosion');
      Matter.Body.setVelocity(crate.body, { x: crate.body.velocity.x + rand(-2, 2), y: crate.body.velocity.y - 2.6 * k });
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const d = Math.hypot(barrel.body.position.x - x, barrel.body.position.y - y);
      if (d > R + 20) continue;
      barrel.hp -= 34 * clamp(1 - d / (R + 20), 0.2, 1);
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }
    for (const glass of [...this.glassPanes]) {
      if (!glass.alive) continue;
      if (Math.abs(glass.x - x) < R && y > glass.y - glass.h / 2 && y < glass.y + glass.h / 2 + 40) this.shatterGlass(glass);
    }
    for (const g of [...this.grenades]) {
      if (Math.hypot(g.body.position.x - x, g.body.position.y - y) < R) g.fuse = Math.min(g.fuse, 0.1);
    }
    this.addScorchDecal(x, y + 2, rand(22, 38));
    this.particles.add({ kind: 'ring', x, y, size: R * 0.9, color: 'rgba(255,224,150,1)', maxLife: 0.18 });
  }

  private lanceX(): number {
    return clamp(this.mouse.wx, CHAMBER.left + 20, CHAMBER.right - 20);
  }

  private lanceY(x: number): number {
    return Math.min(this.surfaceBelow(x, this.mouse.wy), Math.max(this.mouse.wy, 0));
  }

  /** Boomerang: a tri-blade thrown forward that curves and flies back to the arm. */
  private launchBoomerang() {
    this.updateAim();
    this.fireCooldown = 0.74;
    this.recoil = 0.9;
    this.crosshairKick = 1.1;
    this.muzzleFlash = 0.07;
    this.muzzleGlow = 1;
    this.addShake(3);
    const m = this.getMuzzle();
    const a = this.aimAngle;
    const speed = 25;
    this.boomerangs.push({
      x: m.x + Math.cos(a) * 14,
      y: m.y + Math.sin(a) * 14,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      spin: 0,
      state: 'out',
      age: 0,
      hit: new Map(),
      seed: Math.random() * 100,
    });
    this.audio.whoosh();
    this.spawnSparks(m.x, m.y, this.aimDir.x, this.aimDir.y, 5, '#ffb347');
  }

  private updateBoomerangs(dt: number) {
    for (let i = this.boomerangs.length - 1; i >= 0; i--) {
      const b = this.boomerangs[i];
      b.age += dt;
      b.spin += dt * 26;
      const sp = Math.hypot(b.vx, b.vy) || 1;
      const dir = { x: b.vx / sp, y: b.vy / sp };
      if (b.state === 'out') {
        b.vx *= 1 - 2.1 * dt;
        b.vy *= 1 - 1.35 * dt;
        b.vy += 150 * dt;
        if (b.age > 0.34) b.state = 'back';
      } else {
        const tx = ARM_PIVOT.x;
        const ty = ARM_PIVOT.y - 30;
        const dx = tx - b.x;
        const dy = ty - b.y;
        const d = Math.hypot(dx, dy) || 1;
        b.vx += ((dx / d) * 30 - b.vx) * Math.min(1, dt * 6);
        b.vy += ((dy / d) * 30 - b.vy) * Math.min(1, dt * 6);
        if (d < 34 || b.age > 2.6) {
          this.boomerangs.splice(i, 1);
          this.spawnSparks(b.x, b.y, 0, -1, 10, '#ffcf7a');
          this.hitMarker = 0.08;
          continue;
        }
      }
      b.x += b.vx * dt * 60;
      b.y += b.vy * dt * 60;
      if (b.x < CHAMBER.left + 8 || b.x > CHAMBER.right - 8) {
        b.vx *= -0.7;
        b.x = clamp(b.x, CHAMBER.left + 8, CHAMBER.right - 8);
      }
      if (b.y < 40) {
        b.vy = Math.abs(b.vy) * 0.5;
        b.y = 40;
      }
      if (b.y > FLOOR_Y - 8) {
        b.vy = -Math.abs(b.vy) * 0.45;
        b.y = FLOOR_Y - 8;
      }
      if (Math.random() < dt * 40) {
        this.particles.add({
          kind: 'spark',
          x: b.x + rand(-10, 10),
          y: b.y + rand(-10, 10),
          vx: rand(-40, 40),
          vy: rand(-40, 40),
          size: rand(0.8, 1.6),
          drag: 1.2,
          maxLife: rand(0.12, 0.26),
          color: '#ffcf7a',
        });
      }
      const hitR = 34;
      for (const rd of [...this.subjects]) {
        if (rd.removed) continue;
        if (this.time - (b.hit.get(rd.id) ?? -10) < 0.32) continue;
        let nearest: RagdollPart | null = null;
        let nd = Infinity;
        for (const part of rd.parts) {
          if (part.detached) continue;
          const d = Math.hypot(part.body.position.x - b.x, part.body.position.y - b.y);
          if (d < nd) {
            nd = d;
            nearest = part;
          }
        }
        if (!nearest || nd > hitR) continue;
        b.hit.set(rd.id, this.time);
        this.wakeRagdoll(rd);
        this.damageRagdoll(rd, nearest, 36, nearest.body.position, dir, 'sword');
        Matter.Sleeping.set(nearest.body, false);
        Matter.Body.setVelocity(nearest.body, {
          x: nearest.body.velocity.x + dir.x * 3.5,
          y: nearest.body.velocity.y + dir.y * 3.5 - 1.5,
        });
        this.hitMarker = 0.12;
        this.triggerImpactFrame(b.x, b.y, 0.75);
        this.spawnSparks(b.x, b.y, -dir.x, -dir.y, 8, '#ffd27a');
        this.audio.impactFlesh();
      }
      for (let ci = 0; ci < this.crates.length; ci++) {
        const crate = this.crates[ci];
        if (!crate.alive) continue;
        if (Math.hypot(crate.body.position.x - b.x, crate.body.position.y - b.y) > hitR + 10) continue;
        const key = -1000 - ci;
        if (this.time - (b.hit.get(key) ?? -10) < 0.32) continue;
        b.hit.set(key, this.time);
        this.damageCrate(crate, 40, dir, { x: b.x, y: b.y }, 'sword');
        this.audio.impactWood();
      }
      for (const glass of [...this.glassPanes]) {
        if (glass.alive && Math.abs(glass.x - b.x) < 30 && b.y > glass.y - glass.h / 2 && b.y < glass.y + glass.h / 2) this.shatterGlass(glass);
      }
    }
  }

  /** Sentry Turret: deploys a small auto-turret on the surface under the cursor. */
  private deploySentry(p: { x: number; y: number }) {
    this.updateAim();
    this.fireCooldown = 0.5;
    this.recoil = 0.7;
    this.muzzleFlash = 0.06;
    this.muzzleGlow = 0.8;
    this.audio.launcher();
    const x = clamp(p.x, CHAMBER.left + 30, CHAMBER.right - 30);
    const y = this.surfaceBelow(x, p.y);
    if (this.turrets.length >= 3) this.turrets.shift();
    this.turrets.push({
      x,
      y,
      angle: -Math.PI / 2,
      life: 14,
      maxLife: 14,
      cooldown: 0.3,
      recoil: 0,
      flash: 0,
      targetId: 0,
      age: 0,
      seed: Math.random() * 100,
    });
    this.particles.add({ kind: 'ring', x, y: y - 6, size: 34, color: 'rgba(127,240,212,1)', maxLife: 0.3 });
    this.spawnSparks(x, y - 8, 0, -1, 8, '#7ff0d4');
  }

  private updateTurrets(dt: number) {
    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const t = this.turrets[i];
      t.age += dt;
      t.life -= dt;
      t.cooldown -= dt;
      t.recoil = Math.max(0, t.recoil - dt * 6);
      t.flash = Math.max(0, t.flash - dt);
      if (t.life <= 0) {
        this.turrets.splice(i, 1);
        this.emitDust(t.x, t.y - 14, 8, '#9c958a');
        this.spawnSparks(t.x, t.y - 20, 0, -1, 8, '#7ff0d4');
        continue;
      }
      let target: Ragdoll | null = null;
      let best = 760;
      for (const rd of this.subjects) {
        if (rd.removed || !rd.alive) continue;
        const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
        if (!torso) continue;
        const d = Math.hypot(torso.body.position.x - t.x, torso.body.position.y - (t.y - 30));
        if (d < best) {
          best = d;
          target = rd;
        }
      }
      const muzzle = { x: t.x + Math.cos(t.angle) * 28, y: t.y - 30 + Math.sin(t.angle) * 28 };
      if (target) {
        t.targetId = target.id;
        const aim = target.parts.find((p) => p.kind === 'torso' && !p.detached) ?? target.parts.find((p) => !p.detached);
        if (aim) {
          const want = Math.atan2(aim.body.position.y - (t.y - 30), aim.body.position.x - t.x);
          let diff = want - t.angle;
          diff = Math.atan2(Math.sin(diff), Math.cos(diff));
          t.angle += clamp(diff, -9 * dt, 9 * dt);
          if (t.cooldown <= 0 && Math.abs(diff) < 0.35) {
            t.cooldown = 0.24;
            t.recoil = 1;
            t.flash = 0.06;
            const part = this.randomAttachedPart(target) ?? aim;
            const px = part.body.position.x + rand(-6, 6);
            const py = part.body.position.y + rand(-8, 8);
            const dir = { x: Math.cos(t.angle), y: Math.sin(t.angle) };
            this.tracers.push({ x1: muzzle.x, y1: muzzle.y, x2: px, y2: py, life: 0.08, maxLife: 0.08, width: 1.8, color: '#9ff7e0' });
            this.spawnSparks(muzzle.x, muzzle.y, dir.x, dir.y, 3, '#9ff7e0');
            this.wakeRagdoll(target);
            this.damageRagdoll(target, part, 12, { x: px, y: py }, dir, 'bullet');
            this.audio.smg();
            if (target.alive && target.panic < 0.5) {
              this.alertDummy(target, t.x, t.y - 20, 1.6, false, 0.6);
              if (target.voiceCooldown <= 0) this.speak(target, pickRandom(TURRET_LINES));
            }
          }
        }
      } else {
        t.targetId = 0;
        t.angle += Math.sin(t.age * 1.6) * dt * 1.2;
      }
    }
  }

  /** Swarm Pod: launches a fan of homing micro-missiles. */
  private launchSwarm() {
    this.updateAim();
    this.fireCooldown = 1.55;
    this.recoil = 1.4;
    this.crosshairKick = 1.4;
    this.muzzleFlash = 0.09;
    this.muzzleGlow = 1;
    this.addShake(5);
    const m = this.getMuzzle();
    const a = this.aimAngle;
    const count = 9;
    for (let i = 0; i < count; i++) {
      const ang = a + (i - (count - 1) / 2) * 0.13 + rand(-0.03, 0.03);
      const sp = rand(12, 17);
      this.swarms.push({
        x: m.x + Math.cos(ang) * 16,
        y: m.y + Math.sin(ang) * 16,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        angle: ang,
        life: rand(2.4, 3.0),
        targetId: 0,
        retarget: 0,
        trailAcc: 0,
        seed: Math.random() * 100,
      });
    }
    this.audio.rocketLaunch();
    this.spawnSparks(m.x, m.y, this.aimDir.x, this.aimDir.y, 14, '#ff9a5c');
    this.particles.add({ kind: 'ring', x: m.x, y: m.y, size: 34, color: 'rgba(255,150,100,1)', maxLife: 0.22 });
  }

  private updateSwarms(dt: number) {
    for (let i = this.swarms.length - 1; i >= 0; i--) {
      const s = this.swarms[i];
      s.life -= dt;
      s.retarget -= dt;
      let target: Ragdoll | null = s.targetId ? this.subjects.find((r) => r.id === s.targetId && !r.removed && r.alive) ?? null : null;
      if (!target && s.retarget <= 0) {
        s.retarget = 0.22;
        let best = 1100;
        for (const rd of this.subjects) {
          if (rd.removed || !rd.alive) continue;
          const torso = rd.parts.find((p) => p.kind === 'torso' && !p.detached);
          if (!torso) continue;
          const d = Math.hypot(torso.body.position.x - s.x, torso.body.position.y - s.y);
          if (d < best) {
            best = d;
            target = rd;
          }
        }
        if (target) s.targetId = target.id;
      }
      const speed = Math.min(22, Math.hypot(s.vx, s.vy) + 26 * dt);
      if (target) {
        const part = target.parts.find((p) => p.kind === 'torso' && !p.detached) ?? target.parts.find((p) => !p.detached);
        if (part) {
          const want = Math.atan2(part.body.position.y - 8 - s.y, part.body.position.x - s.x);
          let cur = Math.atan2(s.vy, s.vx);
          const diff = Math.atan2(Math.sin(want - cur), Math.cos(want - cur));
          cur += clamp(diff, -5.2 * dt, 5.2 * dt);
          s.vx = Math.cos(cur) * speed;
          s.vy = Math.sin(cur) * speed;
          s.angle = cur;
        }
      } else {
        s.vy += 4 * dt;
        s.angle = Math.atan2(s.vy, s.vx);
      }
      s.x += s.vx * dt * 60;
      s.y += s.vy * dt * 60;
      s.trailAcc += dt;
      if (s.trailAcc > 0.022) {
        s.trailAcc = 0;
        this.particles.add({
          kind: 'smoke',
          x: s.x - Math.cos(s.angle) * 10,
          y: s.y - Math.sin(s.angle) * 10,
          vx: rand(-8, 8),
          vy: rand(-16, 4),
          size: rand(4, 7),
          gravity: -20,
          drag: 1.4,
          maxLife: rand(0.3, 0.55),
          color: Math.random() < 0.5 ? '#5a5350' : '#ffb37a',
        });
      }
      let boom = s.life <= 0 || s.y > FLOOR_Y - 6 || s.x < CHAMBER.left + 8 || s.x > CHAMBER.right - 8 || s.y < 30;
      let hitPart: RagdollPart | null = null;
      let hitRd: Ragdoll | null = null;
      if (!boom) {
        for (const rd of this.subjects) {
          if (rd.removed) continue;
          for (const part of rd.parts) {
            if (part.detached) continue;
            if (Math.hypot(part.body.position.x - s.x, part.body.position.y - s.y) < 24) {
              boom = true;
              hitPart = part;
              hitRd = rd;
              break;
            }
          }
          if (boom) break;
        }
      }
      if (!boom) {
        for (const crate of this.crates) {
          if (crate.alive && Math.hypot(crate.body.position.x - s.x, crate.body.position.y - s.y) < 26) {
            boom = true;
            break;
          }
        }
      }
      if (boom) {
        this.swarms.splice(i, 1);
        this.swarmBlast(s.x, s.y, hitRd, hitPart);
      }
    }
  }

  private swarmBlast(x: number, y: number, hitRd: Ragdoll | null, hitPart: RagdollPart | null) {
    const radius = 78;
    this.addShake(2.6);
    this.audio.explosion();
    this.particles.add({ kind: 'flash', x, y, size: radius * 0.7, maxLife: 0.16 });
    this.particles.add({ kind: 'ring', x, y, size: radius, color: 'rgba(255,190,120,1)', maxLife: 0.3 });
    for (let i = 0; i < 6; i++) {
      const a2 = Math.random() * TAU;
      const sp = rand(30, radius * 1.1);
      this.spawnFlameParticle(x, y, Math.cos(a2) * sp, Math.sin(a2) * sp - 40, rand(8, 16), rand(0.25, 0.5));
    }
    this.spawnSparks(x, y, 0, -1, 10, '#ffcf7a');
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - x;
      const dy = body.position.y - y;
      const d = Math.hypot(dx, dy);
      if (d > radius + 20) continue;
      const f = Math.max(0, 1 - Math.max(0, d - 10) / radius);
      if (f <= 0) continue;
      const meta = getMeta(body);
      const mf = meta?.type === 'part' ? Math.min(1.4, 3.2 / Math.max(0.5, body.mass)) : 0.8;
      Matter.Sleeping.set(body, false);
      Matter.Body.setVelocity(body, {
        x: body.velocity.x + (d > 0.01 ? dx / d : 0) * 9 * f * mf,
        y: body.velocity.y + (d > 0.01 ? dy / d : -1) * 9 * f * mf - 2 * f,
      });
    }
    if (hitRd && hitPart) {
      this.wakeRagdoll(hitRd);
      this.damageRagdoll(hitRd, hitPart, 40, hitPart.body.position, { x: 0, y: -0.6 }, 'explosion');
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed || rd === hitRd) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest || nd > radius) continue;
      const f = clamp(1 - nd / radius, 0.25, 1);
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 26 * f, nearest.body.position, { x: 0, y: -1 }, 'explosion');
    }
    for (const crate of this.crates) {
      if (!crate.alive) continue;
      const d = Math.hypot(crate.body.position.x - x, crate.body.position.y - y);
      if (d > radius + 20) continue;
      this.damageCrate(crate, 38 * clamp(1 - d / (radius + 20), 0.2, 1), { x: 0, y: -1 }, { x: crate.body.position.x, y: crate.body.position.y }, 'explosion');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const d = Math.hypot(barrel.body.position.x - x, barrel.body.position.y - y);
      if (d > radius + 16) continue;
      barrel.hp -= 34;
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }
    this.emitStats();
  }

  private fireSonic() {
    this.updateAim();
    this.fireCooldown = 0.95;
    this.recoil = 0.95;
    this.crosshairKick = 1.3;
    this.muzzleFlash = 0.09;
    this.muzzleGlow = 1;
    this.addShake(7.5);
    const m = this.getMuzzle();
    const ax = this.aimDir.x;
    const ay = this.aimDir.y;
    const range = 440;
    const half = 0.5;
    const tanHalf = Math.tan(half);
    this.audio.sonic();
    this.bumpTrial('sonic', 1);
    // Ring bursts along the cone.
    for (let i = 1; i <= 4; i++) {
      const d = (i / 4) * range * 0.78;
      this.particles.add({
        kind: 'ring',
        x: m.x + ax * d,
        y: m.y + ay * d,
        size: 40 + d * 0.42,
        color: 'rgba(159,216,255,0.9)',
        maxLife: 0.22 + i * 0.05,
      });
    }
    for (let i = 0; i < 26; i++) {
      const a = this.aimAngle + rand(-half, half);
      const d = rand(30, range);
      this.particles.add({
        kind: 'spark',
        x: m.x + Math.cos(a) * d * 0.5,
        y: m.y + Math.sin(a) * d * 0.5,
        vx: Math.cos(a) * rand(300, 700),
        vy: Math.sin(a) * rand(300, 700),
        size: rand(1.2, 2.6),
        gravity: 0,
        drag: 1.2,
        maxLife: rand(0.12, 0.28),
        color: '#bfe4ff',
      });
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let bestPart: RagdollPart | null = null;
      let bestFall = 0;
      const seen = new Set<RagdollPart>();
      for (const part of rd.parts) {
        if (part.detached || seen.has(part)) continue;
        seen.add(part);
        const vx = part.body.position.x - m.x;
        const vy = part.body.position.y - m.y;
        const proj = vx * ax + vy * ay;
        if (proj < -10 || proj > range + 20) continue;
        const perp = Math.abs(vx * ay - vy * ax);
        const reach = 15 + Math.max(0, proj) * tanHalf;
        if (perp > reach) continue;
        const fall = Math.max(0.3, 1 - Math.max(0, proj) / range);
        if (fall > bestFall) {
          bestFall = fall;
          bestPart = part;
        }
      }
      if (!bestPart) continue;
      const pp = bestPart.body.position;
      const len = Math.hypot(pp.x - m.x, pp.y - m.y) || 1;
      const dir = { x: (pp.x - m.x) / len, y: (pp.y - m.y) / len };
      this.wakeRagdoll(rd);
      const robot = isRobotKind(rd.kind);
      this.damageRagdoll(rd, bestPart, 30 * bestFall * (robot ? 1.25 : 1), { x: pp.x, y: pp.y }, dir, 'impact');
      if (rd.removed) continue;
      const push = 8.5 * bestFall;
      for (const part of rd.parts) {
        if (part.detached) continue;
        Matter.Sleeping.set(part.body, false);
        Matter.Body.setVelocity(part.body, {
          x: part.body.velocity.x + ax * push + rand(-0.6, 0.6),
          y: part.body.velocity.y + ay * push - rand(1.2, 2.6),
        });
      }
      rd.shock = Math.max(rd.shock, robot ? 1.9 : 1.1);
      rd.stagger = Math.max(rd.stagger, 0.9);
      rd.balance = 0;
      rd.downTimer = Math.max(rd.downTimer, robot ? 1.8 : 1.1);
      rd.walkDir = 0;
      rd.walkGoal = null;
      rd.walkAmt = 0;
    }
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const vx = crate.body.position.x - m.x;
      const vy = crate.body.position.y - m.y;
      const proj = vx * ax + vy * ay;
      if (proj < -10 || proj > range || Math.abs(vx * ay - vy * ax) > 22 + proj * tanHalf) continue;
      const dir = { x: ax, y: ay };
      this.damageCrate(crate, 46, dir, { x: crate.body.position.x, y: crate.body.position.y }, 'impact');
      Matter.Body.setVelocity(crate.body, { x: crate.body.velocity.x + ax * 7, y: crate.body.velocity.y + ay * 7 - 1.5 });
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const vx = barrel.body.position.x - m.x;
      const vy = barrel.body.position.y - m.y;
      const proj = vx * ax + vy * ay;
      if (proj < -10 || proj > range || Math.abs(vx * ay - vy * ax) > 22 + proj * tanHalf) continue;
      this.damageBarrel(barrel, 36, { x: ax, y: ay }, { x: barrel.body.position.x, y: barrel.body.position.y }, 'impact');
      Matter.Body.setVelocity(barrel.body, { x: barrel.body.velocity.x + ax * 6, y: barrel.body.velocity.y + ay * 6 - 1.2 });
    }
  }

  private tickRipper(dt: number) {
    this.muzzleGlow = 1;
    this.crosshairKick = Math.max(this.crosshairKick, 0.2);
    this.ripperSoundTimer -= dt;
    if (this.ripperSoundTimer <= 0) {
      this.ripperSoundTimer = 0.26;
      this.audio.ripper();
    }
    const cx = clamp(this.mouse.wx, CHAMBER.left + 12, CHAMBER.right - 12);
    const cy = clamp(this.mouse.wy, CHAMBER.top + 12, FLOOR_Y - 10);
    const R = 58;
    if (Math.random() < dt * 70) {
      const a = Math.random() * TAU;
      const d = rand(10, 52);
      this.particles.add({
        kind: 'spark',
        x: cx + Math.cos(a) * d * 0.5,
        y: cy + Math.sin(a) * d * 0.5,
        vx: Math.cos(a + 1.2) * rand(160, 420),
        vy: Math.sin(a + 1.2) * rand(160, 420) - 40,
        size: rand(1.0, 2.2),
        gravity: 300,
        drag: 0.6,
        maxLife: rand(0.1, 0.24),
        color: Math.random() < 0.5 ? '#ffe2b0' : '#ffb04a',
      });
    }
    this.ripperAcc += dt;
    if (this.ripperAcc < 0.1) return;
    const step = this.ripperAcc;
    this.ripperAcc = 0;
    this.addShake(1.2);
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - cx, part.body.position.y - cy);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest || nd > R + 14) continue;
      const pp = nearest.body.position;
      const ang = Math.atan2(pp.y - cy, pp.x - cx);
      const dx = nd > 1 ? (pp.x - cx) / nd : this.aimDir.x;
      const dy = nd > 1 ? (pp.y - cy) / nd : this.aimDir.y;
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 62 * step, { x: clamp(pp.x, cx - 20, cx + 20), y: clamp(pp.y, cy - 20, cy + 20) }, { x: dx, y: dy }, 'sword');
      if (!rd.removed) {
        Matter.Body.setVelocity(nearest.body, {
          x: nearest.body.velocity.x + Math.cos(ang) * 0.5 + rand(-0.9, 0.9),
          y: nearest.body.velocity.y + Math.sin(ang) * 0.5 + rand(-0.9, 0.9) - 0.4,
        });
      }
    }
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      if (Math.hypot(crate.body.position.x - cx, crate.body.position.y - cy) > R + 26) continue;
      this.damageCrate(crate, 75 * step, this.aimDir, { x: cx, y: cy }, 'sword');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      if (Math.hypot(barrel.body.position.x - cx, barrel.body.position.y - cy) > R + 22) continue;
      barrel.hp -= 80 * step;
      if (Math.random() < step * 24) this.spawnSparks(barrel.body.position.x, barrel.body.position.y, rand(-0.5, 0.5), -0.6, 2, '#ffd27a');
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }
    for (const glass of [...this.glassPanes]) {
      if (!glass.alive) continue;
      if (Math.abs(glass.x - cx) <= glass.w / 2 + 20 && Math.abs(glass.y - cy) <= glass.h / 2 + 20) {
        this.damageGlass(glass, 90 * step, { x: cx, y: cy });
      }
    }
  }

  private tickAcid(dt: number) {
    this.muzzleGlow = 1;
    const m = this.getMuzzle();
    const ax = this.aimDir.x;
    const ay = this.aimDir.y;
    const range = clamp(Math.hypot(this.mouse.wx - m.x, this.mouse.wy - m.y), 180, 480);
    const half = 0.24;
    const tanHalf = Math.tan(half);
    this.acidSoundTimer -= dt;
    if (this.acidSoundTimer <= 0) {
      this.acidSoundTimer = 0.3;
      this.audio.acid();
    }
    const fx = this.fxScale();
    let drops = dt * 62 * fx;
    while (drops >= 1) {
      drops -= 1;
      const a = this.aimAngle + rand(-half * 0.75, half * 0.75);
      const sp = rand(520, 900) * (range / 480);
      this.particles.add({
        kind: 'acid',
        x: m.x + ax * 8 + rand(-4, 4),
        y: m.y + ay * 8 + rand(-4, 4),
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp + rand(-20, 40),
        size: rand(2.2, 4.8),
        gravity: 380,
        drag: 0.9,
        maxLife: rand(0.34, 0.56),
        color: Math.random() < 0.4 ? '#a8ee5e' : Math.random() < 0.75 ? '#7fd63e' : '#c8ff8a',
      });
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const vx = part.body.position.x - m.x;
        const vy = part.body.position.y - m.y;
        const proj = vx * ax + vy * ay;
        if (proj < 6 || proj > range + 20) continue;
        const perp = Math.abs(vx * ay - vy * ax);
        if (perp > 26 + proj * tanHalf) continue;
        rd.acid = Math.max(rd.acid, 4.6);
        this.wakeRagdoll(rd);
        break;
      }
    }
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const vx = crate.body.position.x - m.x;
      const vy = crate.body.position.y - m.y;
      const proj = vx * ax + vy * ay;
      if (proj < 6 || proj > range + 20 || Math.abs(vx * ay - vy * ax) > 30 + proj * tanHalf) continue;
      this.damageCrate(crate, 46 * dt, { x: ax, y: ay }, { x: crate.body.position.x, y: crate.body.position.y }, 'acid');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const vx = barrel.body.position.x - m.x;
      const vy = barrel.body.position.y - m.y;
      const proj = vx * ax + vy * ay;
      if (proj < 6 || proj > range + 20 || Math.abs(vx * ay - vy * ax) > 28 + proj * tanHalf) continue;
      barrel.hp -= 52 * dt;
      if (Math.random() < dt * 18) {
        this.particles.add({
          kind: 'acid',
          x: barrel.body.position.x + rand(-10, 10),
          y: barrel.body.position.y + rand(-12, 12),
          vx: rand(-30, 30),
          vy: rand(-70, -20),
          size: rand(2, 4.4),
          gravity: 300,
          drag: 0.5,
          maxLife: rand(0.3, 0.6),
          color: '#8ee04a',
        });
      }
      if (barrel.hp <= 0) this.explodeBarrel(barrel);
    }
  }

  /** Draws physical gibs (skull, brain, meat, eye, gear, plate, bolt). */
  private drawGibs(ctx: CanvasRenderingContext2D) {
    for (const g of this.gibs) {
      const b = g.body;
      const fade = clamp(g.life / 2.5, 0, 1);
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(b.position.x, b.position.y);
      ctx.rotate(b.angle);
      if (g.kind === 'skull') {
        const sz = 9;
        ctx.fillStyle = '#e8e0cc';
        ctx.strokeStyle = 'rgba(52,44,34,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(-1, -1, sz, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e8e0cc';
        ctx.beginPath();
        ctx.ellipse(2, 5.5, 5.4, 5, 0.2, 0, TAU);
        ctx.fill();
        ctx.stroke();
        // Eye sockets and nose.
        ctx.fillStyle = '#2a211c';
        ctx.beginPath();
        ctx.ellipse(-4.4, -1.6, 2.6, 3.2, 0.15, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(1.6, -2.4, 2.4, 3, -0.15, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-1.4, 1.4);
        ctx.lineTo(0.8, 1.6);
        ctx.lineTo(-0.4, 3.8);
        ctx.closePath();
        ctx.fill();
        // Teeth.
        ctx.strokeStyle = 'rgba(52,44,34,0.7)';
        ctx.lineWidth = 1.1;
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.moveTo(0.6 + k * 2.6, 7.4);
          ctx.lineTo(0.6 + k * 2.6, 10.4);
          ctx.stroke();
        }
        // Crack and blood smear.
        ctx.strokeStyle = 'rgba(60,44,36,0.7)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(3, -8);
        ctx.lineTo(5, -4);
        ctx.lineTo(3.6, -1);
        ctx.stroke();
        ctx.fillStyle = 'rgba(140,14,20,0.65)';
        ctx.beginPath();
        ctx.ellipse(5.4, 7.4, 3.2, 2.2, 0.2, 0, TAU);
        ctx.fill();
      } else if (g.kind === 'brain') {
        const pulse = 0.94 + 0.06 * Math.sin(this.time * 9 + g.seed);
        ctx.fillStyle = '#d98a94';
        ctx.strokeStyle = 'rgba(84,24,34,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(0, 0, 8.4 * pulse, 6.6, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(122,40,54,0.85)';
        ctx.lineWidth = 1.3;
        for (let k = 0; k < 3; k++) {
          ctx.beginPath();
          ctx.moveTo(-6 + k * 1.6, -2.4 + k * 2.2);
          ctx.quadraticCurveTo(-1, -4.4 + k * 2.4, 2.4, -2 + k * 2.2);
          ctx.quadraticCurveTo(4.6, -0.6 + k * 2.2, 6.4, -2.2 + k * 2);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(255,214,220,0.5)';
        ctx.beginPath();
        ctx.ellipse(-2.4, -3.2, 2.6, 1.4, -0.4, 0, TAU);
        ctx.fill();
      } else if (g.kind === 'meat') {
        ctx.fillStyle = Math.floor(g.seed * 7) % 2 === 0 ? '#9a121a' : '#b41820';
        ctx.strokeStyle = 'rgba(60,8,12,0.8)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(-5.4, -2.4);
        ctx.quadraticCurveTo(-2, -6.4, 3.4, -4);
        ctx.quadraticCurveTo(6.4, 0, 3, 4.6);
        ctx.quadraticCurveTo(-2.4, 6, -5.6, 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(236,150,150,0.5)';
        ctx.beginPath();
        ctx.ellipse(-1.6, -2, 2, 1, 0.3, 0, TAU);
        ctx.fill();
      } else if (g.kind === 'eye') {
        ctx.fillStyle = '#f2efe8';
        ctx.strokeStyle = 'rgba(70,40,40,0.8)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(0, 0, 4.6, 0, TAU);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#5d8fb4';
        ctx.beginPath();
        ctx.arc(0.6, 0.2, 2.3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#14181e';
        ctx.beginPath();
        ctx.arc(0.6, 0.2, 1.1, 0, TAU);
        ctx.fill();
        ctx.strokeStyle = 'rgba(160,20,28,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-3.4, 2.6);
        ctx.quadraticCurveTo(-6.4, 5.4, -4.4, 7.6);
        ctx.stroke();
      } else if (g.kind === 'gear') {
        const teeth = 8;
        ctx.fillStyle = '#9aabbd';
        ctx.strokeStyle = 'rgba(10,14,20,0.85)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let k = 0; k < teeth * 2; k++) {
          const a = (k / (teeth * 2)) * TAU;
          const rr = k % 2 === 0 ? 7.8 : 5.8;
          if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#2c3746';
        ctx.beginPath();
        ctx.arc(0, 0, 2.8, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffb04a';
        ctx.beginPath();
        ctx.arc(0, 0, 1.2, 0, TAU);
        ctx.fill();
      } else if (g.kind === 'plate') {
        ctx.fillStyle = '#7f90a4';
        ctx.strokeStyle = 'rgba(10,14,20,0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-7, -5);
        ctx.lineTo(4.4, -6.4);
        ctx.lineTo(7.4, -1);
        ctx.lineTo(5.4, 5.6);
        ctx.lineTo(-4, 6.2);
        ctx.lineTo(-7.6, 1.4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#d9a227';
        ctx.fillRect(-5.6, 1.2, 8, 2.2);
        ctx.fillStyle = 'rgba(10,14,20,0.65)';
        for (const [rx, ry] of [[-4, -2.6], [3.6, -3.4], [3, 3.4]] as Array<[number, number]>) {
          ctx.beginPath();
          ctx.arc(rx, ry, 1.1, 0, TAU);
          ctx.fill();
        }
      } else {
        // Bolt.
        ctx.fillStyle = '#b3c1d1';
        ctx.strokeStyle = 'rgba(10,14,20,0.85)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TAU;
          if (k === 0) ctx.moveTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6);
          else ctx.lineTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e2630';
        ctx.beginPath();
        ctx.arc(0, 0, 1.8, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private tickFlame(dt: number) {
    const muzzle = this.getMuzzle();
    const px = muzzle.x;
    const py = muzzle.y;
    const ax = this.aimAngle;
    // Size the jet so the flames reach the cursor (within a sensible range).
    const reach = clamp(Math.hypot(this.mouse.wx - px, this.mouse.wy - py), 190, 560);
    const jetLife = clamp(reach / 700, 0.28, 0.8);
    const jetSpeed = reach / jetLife;
    this.muzzleGlow = 1;
    for (let i = 0; i < 3; i++) {
      const ang = ax + rand(-0.22, 0.22);
      const speed = jetSpeed * rand(0.84, 1.14);
      const start = rand(6, 18);
      this.spawnFlameParticle(
        px + this.aimDir.x * start + rand(-4, 4),
        py + this.aimDir.y * start + rand(-4, 4),
        Math.cos(ang) * speed + this.aimDir.x * 40,
        Math.sin(ang) * speed - 14 + this.aimDir.y * 40,
        rand(7, 14),
        jetLife * rand(0.9, 1.08),
      );
    }
    if (Math.random() < 0.24) {
      this.particles.add({
        kind: 'smoke',
        x: px + this.aimDir.x * rand(80, 180),
        y: py + this.aimDir.y * rand(60, 150) - 12,
        vx: rand(-20, 20) + this.aimDir.x * 35,
        vy: -30 - Math.random() * 35,
        size: rand(6, 11),
        gravity: -25,
        drag: 1.2,
        maxLife: rand(0.6, 1.0),
        color: '#2e2b2b',
      });
    }
    if (Math.random() < 0.4) {
      const ang = ax + rand(-0.3, 0.3);
      const sp = rand(180, 480);
      this.particles.add({
        kind: 'ember',
        x: px,
        y: py,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - 40,
        size: rand(1.2, 2.4),
        gravity: -60,
        drag: 0.5,
        maxLife: rand(0.4, 0.8),
        color: '#ffb347',
      });
    }

    const range = reach + 30;
    const half = 0.24;
    const inCone = (x: number, y: number, extra: number): boolean => {
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy);
      if (d > range + extra) return false;
      let ad = Math.atan2(dy, dx) - ax;
      ad = Math.atan2(Math.sin(ad), Math.cos(ad));
      return Math.abs(ad) <= half + Math.atan2(extra, Math.max(40, d));
    };

    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let touched = false;
      for (const part of rd.parts) {
        if (part.detached) continue;
        if (inCone(part.body.position.x, part.body.position.y, 14)) {
          touched = true;
          break;
        }
      }
      if (!touched) continue;
      if (rd.frozen > 0.25) rd.frozen = Math.max(0, rd.frozen - dt * 1.8);
      else {
        if (rd.burn <= 0.05) this.bumpUniqueTrial('ignite', rd);
        rd.burn = Math.max(rd.burn, 3.1);
      }
    }
    for (const crate of [...this.crates]) {
      if (crate.alive && inCone(crate.body.position.x, crate.body.position.y, 26)) crate.burn = Math.max(crate.burn, 3.1);
    }
    for (const barrel of [...this.barrels]) {
      if (barrel.alive && inCone(barrel.body.position.x, barrel.body.position.y, 26)) barrel.burn = Math.max(barrel.burn, 3.1);
    }
    if (this.flameSoundTimer <= 0) {
      this.audio.flame();
      this.flameSoundTimer = rand(0.09, 0.15);
    }
    this.crosshairKick = Math.max(this.crosshairKick, 0.2);
  }

  private tickFreeze(dt: number) {
    this.muzzleGlow = 1;
    const muzzle = this.getMuzzle();
    const dx = this.aimDir.x;
    const dy = this.aimDir.y;
    const range = 560;
    const hits = this.collectRayHits(muzzle.x, muzzle.y, dx, dy, range);
    const endT = hits.length ? hits[0].t : range;
    const ex = muzzle.x + dx * endT;
    const ey = muzzle.y + dy * endT;
    this.freezeBeam = { x1: muzzle.x, y1: muzzle.y, x2: ex, y2: ey };

    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let touched = false;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const vx = part.body.position.x - muzzle.x;
        const vy = part.body.position.y - muzzle.y;
        const proj = vx * dx + vy * dy;
        if (proj < -12 || proj > endT + 18) continue;
        const perp = Math.abs(vx * dy - vy * dx);
        const reach = Math.max(PART_SHAPE[part.kind].w, PART_SHAPE[part.kind].h) * 0.5 + 16;
        if (perp <= reach) {
          touched = true;
          break;
        }
      }
      if (!touched) continue;
      const before = rd.frozen;
      rd.frozen = Math.min(3.0, rd.frozen + dt * 2.6);
      rd.burn = 0;
      if (before < 1.5 && rd.frozen >= 1.5) {
        this.audio.freeze(true);
        this.bumpUniqueTrial('freeze', rd);
      }
      if (Math.random() < 0.6) {
        const part = this.randomAttachedPart(rd);
        if (part) {
          this.particles.add({
            kind: 'ice',
            x: part.body.position.x + rand(-12, 12),
            y: part.body.position.y + rand(-12, 12),
            vx: rand(-35, 35),
            vy: rand(-45, 5),
            size: rand(2.2, 4.6),
            gravity: 60,
            drag: 0.5,
            vr: rand(-3, 3),
            maxLife: rand(0.3, 0.55),
            color: '#c9f2ff',
          });
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      this.particles.add({
        kind: 'ice',
        x: ex + rand(-8, 8),
        y: ey + rand(-8, 8),
        vx: rand(-70, 70) - dx * 30,
        vy: rand(-80, 20) - dy * 30,
        size: rand(2, 4.5),
        gravity: 80,
        drag: 0.6,
        vr: rand(-5, 5),
        maxLife: rand(0.25, 0.45),
        color: '#bff0ff',
      });
    }
    if (this.freezeSoundTimer <= 0) {
      this.audio.freeze(false);
      this.freezeSoundTimer = rand(0.12, 0.2);
    }
    this.crosshairKick = Math.max(this.crosshairKick, 0.15);
  }

  private tickHeal(dt: number) {
    const px = this.mouse.wx;
    const py = this.mouse.wy;
    let best: Ragdoll | null = null;
    let bestD = Infinity;
    let bestPart: RagdollPart | null = null;
    for (const rd of this.subjects) {
      if (rd.removed) continue;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - px, part.body.position.y - py);
        if (d < bestD) {
          bestD = d;
          best = rd;
          bestPart = part;
        }
      }
    }
    if (!best || bestD > 150) {
      this.healTarget = null;
      return;
    }
    this.healTarget = best;
    // A subject with no head cannot be revived.
    const hasHead = best.parts.some((p) => p.kind === 'head' && !p.detached);
    const wasAlive = best.alive;
    if (wasAlive || hasHead) {
      best.alive = true;
      best.deadTime = 0;
    }
    best.health = Math.min(best.maxHealth, best.health + 85 * dt);
    best.burn = Math.max(0, best.burn - dt * 9);
    best.frozen = Math.max(0, best.frozen - dt * 5);
    best.bleed = Math.max(0, best.bleed - dt * 10);
    best.bleedAcc = 0;
    best.acid = 0;
    best.spurt = 0;
    best.hurtTimer = Math.max(0, best.hurtTimer - dt * 4);
    for (const part of best.parts) {
      if (!part.detached) part.hp = Math.min(part.maxHp, part.hp + 55 * dt);
    }
    this.wakeRagdoll(best);
    if (!wasAlive && best.alive) {
      this.bumpTrial('revives', 1);
      best.stagger = Math.max(best.stagger, 0.3);
      best.balance = 0;
      best.downTimer = 0;
      this.speak(best, pickRandom(REVIVE_LINES), null, true);
      this.particles.add({
        kind: 'ring',
        x: bestPart?.body.position.x ?? px,
        y: bestPart?.body.position.y ?? py,
        size: 88,
        color: 'rgba(120,244,184,1)',
        maxLife: 0.45,
      });
    }
    if (Math.random() < dt * 26) {
      const part = this.randomAttachedPart(best);
      if (part) {
        this.particles.add({
          kind: 'heal',
          x: part.body.position.x + rand(-20, 20),
          y: part.body.position.y + rand(-14, 24),
          vx: rand(-10, 10),
          vy: rand(-50, -24),
          size: rand(2.2, 3.8),
          gravity: -60,
          drag: 0.8,
          vr: rand(-0.6, 0.6),
          maxLife: rand(0.45, 0.8),
          color: '#7df0bd',
        });
      }
    }
    if (this.healSoundTimer <= 0) {
      this.audio.heal();
      this.healSoundTimer = 0.24;
    }
    this.emitStats();
  }

  private tickVortex(dt: number) {
    const cx = clamp(this.mouse.wx, CHAMBER.left + 28, CHAMBER.right - 28);
    const cy = clamp(this.mouse.wy, CHAMBER.top + 28, FLOOR_Y - 22);
    const R = 360;
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = cx - body.position.x;
      const dy = cy - body.position.y;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const strength = Math.min(1, 0.28 + 0.72 * (1 - d / R));
      const ux = d > 0.01 ? dx / d : 0;
      const uy = d > 0.01 ? dy / d : -1;
      const tx = -uy;
      const ty = ux;
      if (body.isSleeping) Matter.Sleeping.set(body, false);
      const v = body.velocity;
      if (d < 44) {
        Matter.Body.setVelocity(body, { x: v.x * 0.96 + tx * 0.85 * strength, y: v.y * 0.96 + ty * 0.85 * strength - 0.1 });
      } else {
        const pull = 0.55 * strength;
        const swirl = 0.2 * strength;
        Matter.Body.setVelocity(body, {
          x: v.x * 0.94 + ux * pull + tx * swirl,
          y: v.y * 0.94 + uy * pull + ty * swirl - 0.16 * strength,
        });
      }
      Matter.Body.setAngularVelocity(body, body.angularVelocity * 0.97 + rand(-0.012, 0.012));
    }
    if (Math.random() < dt * 36) {
      const a = Math.random() * TAU;
      const r = rand(90, 190);
      this.particles.add({
        kind: 'ember',
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: -Math.sin(a) * rand(90, 160) - Math.cos(a) * 45,
        vy: Math.cos(a) * rand(90, 160) - Math.sin(a) * 45 - 20,
        size: rand(1.2, 2.4),
        gravity: 0,
        drag: 0.5,
        maxLife: rand(0.4, 0.8),
        color: Math.random() < 0.5 ? '#c5a6ff' : '#8f7bff',
      });
    }
    if (this.vortexSoundTimer <= 0) {
      this.audio.whoosh();
      this.vortexSoundTimer = 0.55;
    }
    this.crosshairKick = Math.max(this.crosshairKick, 0.2);
  }

  /** Repulsor: a steady outward push that scatters everything near the cursor. */
  private tickRepulsor(dt: number) {
    const cx = clamp(this.mouse.wx, CHAMBER.left + 28, CHAMBER.right - 28);
    const cy = clamp(this.mouse.wy, CHAMBER.top + 28, FLOOR_Y - 22);
    const R = 380;
    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - cx;
      const dy = body.position.y - cy;
      const d = Math.hypot(dx, dy);
      if (d > R) continue;
      const strength = Math.min(1, 0.3 + 0.7 * (1 - d / R));
      const ux = d > 0.01 ? dx / d : 0;
      const uy = d > 0.01 ? dy / d : -1;
      if (body.isSleeping) Matter.Sleeping.set(body, false);
      const v = body.velocity;
      const push = 0.62 * strength;
      Matter.Body.setVelocity(body, {
        x: v.x * 0.96 + ux * push,
        y: v.y * 0.96 + uy * push - 0.1 * strength,
      });
      Matter.Body.setAngularVelocity(body, body.angularVelocity * 0.97 + rand(-0.012, 0.012));
    }
    if (Math.random() < dt * 34) {
      const a = Math.random() * TAU;
      const r = rand(40, 150);
      this.particles.add({
        kind: 'ember',
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
        vx: Math.cos(a) * rand(140, 260),
        vy: Math.sin(a) * rand(140, 260),
        size: rand(1.2, 2.4),
        gravity: 0,
        drag: 0.6,
        maxLife: rand(0.3, 0.6),
        color: Math.random() < 0.5 ? '#ffc4d8' : '#ff86ac',
      });
    }
    if (this.vortexSoundTimer <= 0) {
      this.audio.whoosh();
      this.vortexSoundTimer = 0.55;
    }
    this.repulsorPulse -= dt;
    if (this.repulsorPulse <= 0) {
      this.bumpTrial('repulsor', 1);
      this.repulsorPulse = 0.6;
    }
    this.crosshairKick = Math.max(this.crosshairKick, 0.2);
  }

  private removePropSilently(prop: Prop) {
    if (!prop.alive) return;
    prop.alive = false;
    const pos = { x: prop.body.position.x, y: prop.body.position.y };
    if (this.grab?.body === prop.body) this.releaseGrab();
    Matter.Composite.remove(this.world, prop.body);
    if (prop.kind === 'crate') {
      this.crates = this.crates.filter((c) => c !== prop);
      this.emitWood(pos.x, pos.y, { x: 0, y: -1 }, 10);
    } else {
      this.barrels = this.barrels.filter((b) => b !== prop);
      this.spawnSparks(pos.x, pos.y, 0, -1, 6, '#ffcf7a');
    }
    this.emitDust(pos.x, pos.y, 8, prop.kind === 'crate' ? '#bfa585' : '#b3a79a');
    this.particles.add({ kind: 'ring', x: pos.x, y: pos.y, size: 54, color: 'rgba(220,208,196,1)', maxLife: 0.28 });
    this.audio.poof();
    this.emitStats();
  }

  private eraseAtCursor() {
    const body = this.bodyAt({ x: this.mouse.wx, y: this.mouse.wy }, true);
    if (!body) return;
    const meta = getMeta(body);
    if (!meta) return;
    switch (meta.type) {
      case 'part': {
        const rd = meta.part.ragdoll;
        const pos = { x: meta.part.body.position.x, y: meta.part.body.position.y };
        this.particles.add({ kind: 'ring', x: pos.x, y: pos.y, size: 42, color: 'rgba(255,140,120,1)', maxLife: 0.28 });
        this.removeRagdoll(rd, true);
        break;
      }
      case 'prop':
        this.removePropSilently(meta.prop);
        break;
      case 'glass':
        this.shatterGlass(meta.glass);
        break;
      case 'grenade':
        this.removeGrenade(meta.grenade, true);
        break;
      case 'gib': {
        const gb = meta.gib;
        if (this.grab?.body === gb.body) this.releaseGrab();
        this.particles.add({ kind: 'ring', x: gb.body.position.x, y: gb.body.position.y, size: 26, color: 'rgba(255,170,150,1)', maxLife: 0.22 });
        this.emitDust(gb.body.position.x, gb.body.position.y, 3, '#c9b8a8');
        Matter.Composite.remove(this.world, gb.body);
        this.gibs = this.gibs.filter((x) => x !== gb);
        break;
      }
      case 'shard': {
        const px = body.position.x;
        const py = body.position.y;
        this.removeShard(meta.shard);
        this.emitDust(px, py, 2, '#cfeaf2');
        break;
      }
      default:
        break;
    }
  }

  private dropGrenade(p: { x: number; y: number }) {
    this.fireCooldown = 0.3;
    this.crosshairKick = 0.7;
    const x = clamp(p.x, 30, WORLD_W - 30);
    const y = clamp(p.y, 40, FLOOR_Y - 16);
    const body = Matter.Bodies.circle(x, y, 11, {
      density: 0.0018,
      friction: 0.4,
      frictionAir: 0.008,
      restitution: 0.45,
      label: 'grenade',
    });
    const grenade: Grenade = { body, fuse: 2.0, fuseMax: 2.0, seed: Math.random() * 100 };
    setMeta(body, { type: 'grenade', grenade });
    Matter.Body.setVelocity(body, { x: rand(-1, 1), y: -1.2 });
    Matter.Body.setAngularVelocity(body, rand(-0.15, 0.15));
    this.grenades.push(grenade);
    Matter.Composite.add(this.world, body);
    this.audio.grenadeDrop();
    this.emitDust(x, y, 4, '#c7bfb1');
    this.particles.add({ kind: 'ring', x, y, size: 30, color: 'rgba(214,214,190,1)', maxLife: 0.25 });
    this.emitStats();
  }

  /** Clone Ray: copies the dummy under the cursor onto the same deck. */
  private tryClone(p: { x: number; y: number }) {
    const body = this.bodyAt(p, false);
    const meta = body ? getMeta(body) : undefined;
    if (!meta || meta.type !== 'part') return;
    const rd = meta.part.ragdoll;
    if (rd.removed) return;
    const def = DUMMY_TYPE_BY_ID[rd.kind] ?? DUMMY_TYPE_BY_ID.normal;
    const sc = def.scale;
    const src = meta.part.body.position;
    const sx = clamp(src.x, CHAMBER.left + 40, CHAMBER.right - 40);
    const sup = this.supportAt(sx, src.y - 8);
    const gap = 58 * sc + 18;
    const pad = 24 + 18 * sc;
    let cx = sx + gap;
    let feetY = sup.y;
    if (sup.y === FLOOR_Y) {
      const lo = CHAMBER.left + pad;
      const hi = CHAMBER.right - pad;
      if (sx + gap > hi) cx = sx - gap;
      cx = clamp(cx, lo, hi);
    } else if (sx + gap <= sup.right - pad) {
      cx = sx + gap;
    } else if (sx - gap >= sup.left + pad) {
      cx = sx - gap;
    } else {
      // Not enough room on this deck: put the copy on the floor below.
      feetY = FLOOR_Y;
      cx = clamp(cx, CHAMBER.left + pad, CHAMBER.right - pad);
    }
    const muzzle = this.getMuzzle();
    // spawnSubject moves the copy to a free spot when this one is taken.
    const copy = this.spawnSubject(cx, feetY, undefined, false, rd.kind, rd.palette);
    this.fireCooldown = 0.55;
    this.recoil = 0.65;
    this.crosshairKick = 0.9;
    this.muzzleFlash = 0.07;
    this.muzzleGlow = 1;
    this.audio.cloneRay();
    const tx = copy.rootX;
    const ty = feetY - 70 * sc;
    const life = 0.24;
    this.tracers.push({
      x1: muzzle.x,
      y1: muzzle.y,
      x2: tx,
      y2: ty,
      life,
      maxLife: life,
      width: 3.6,
      color: '#74f0d2',
      beam: true,
    });
    this.particles.add({ kind: 'ring', x: tx, y: ty, size: 76 * sc, color: 'rgba(120,244,214,1)', maxLife: 0.36 });
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU;
      const r = rand(20, 50) * sc;
      this.particles.add({
        kind: 'heal',
        x: tx + Math.cos(a) * r,
        y: ty + Math.sin(a) * r * 1.2,
        vx: rand(-30, 30),
        vy: rand(-90, -40),
        size: rand(2.2, 3.8),
        gravity: -50,
        drag: 0.8,
        vr: rand(-2, 2),
        maxLife: rand(0.35, 0.7),
        color: '#7ff0d4',
      });
    }
    this.hitMarker = 0.12;
    this.bumpTrial('clones', 1);
  }

  /** Mines: drops a proximity mine that arms after a short delay. */
  private dropMine(p: { x: number; y: number }) {
    this.fireCooldown = 0.55;
    this.recoil = 0.75;
    this.crosshairKick = 0.9;
    const x = clamp(p.x, 28, WORLD_W - 28);
    const y = clamp(p.y, CHAMBER.top + 28, FLOOR_Y - 14);
    const body = Matter.Bodies.circle(x, y, 10, {
      density: 0.0024,
      friction: 0.86,
      frictionStatic: 0.92,
      frictionAir: 0.02,
      restitution: 0.12,
      label: 'mine',
    });
    const mine: Grenade = {
      body,
      fuse: 999,
      fuseMax: 999,
      seed: Math.random() * 100,
      radius: 150,
      power: 13.5,
      mine: true,
      arm: 0.8,
    };
    setMeta(body, { type: 'grenade', grenade: mine });
    Matter.Body.setVelocity(body, { x: rand(-0.6, 0.6), y: -0.5 });
    this.grenades.push(mine);
    Matter.Composite.add(this.world, body);
    this.audio.mineDrop();
    this.emitDust(x, y + 6, 4, '#c7bfb1');
    this.particles.add({ kind: 'ring', x, y, size: 28, color: 'rgba(255,150,120,1)', maxLife: 0.24 });
    this.emitStats();
  }

  /** Orbital Strike: marks a spot, then calls a meteor after a short delay. */
  private callOrbitalStrike(p: { x: number; y: number }) {
    this.fireCooldown = 1.5;
    this.recoil = 1;
    this.crosshairKick = 1.5;
    this.muzzleFlash = 0.08;
    this.muzzleGlow = 1;
    const x = clamp(p.x, CHAMBER.left + 28, CHAMBER.right - 28);
    const y = clamp(p.y, CHAMBER.top + 34, FLOOR_Y - 8);
    this.strikes.push({ x, y, timer: 0.95, total: 0.95, seed: Math.random() * 100 });
    this.audio.orbitalCall();
    const muzzle = this.getMuzzle();
    this.particles.add({ kind: 'flash', x: muzzle.x + this.aimDir.x * 8, y: muzzle.y + this.aimDir.y * 8, size: 50, maxLife: 0.09 });
    this.particles.add({ kind: 'ring', x, y, size: 46, color: 'rgba(255,196,110,1)', maxLife: 0.3 });
    this.spawnSparks(muzzle.x, muzzle.y, this.aimDir.x, this.aimDir.y, 6, '#ffcf8a');
  }

  private updateStrikes(dt: number) {
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      s.timer -= dt;
      if (Math.random() < dt * 22) {
        this.particles.add({
          kind: 'ember',
          x: s.x + rand(-24, 24),
          y: s.y + rand(-8, 10),
          vx: rand(-18, 18),
          vy: rand(-90, -40),
          size: rand(1.2, 2.4),
          gravity: -30,
          drag: 0.6,
          maxLife: rand(0.3, 0.6),
          color: '#ffb347',
        });
      }
      if (s.timer <= 0) {
        this.strikes.splice(i, 1);
        this.meteorImpact(s);
      }
    }
  }

  private meteorImpact(s: MeteorStrike) {
    // A meteor always gets its own full comic impact frame.
    this.impactCooldown = 0;
    this.triggerImpactFrame(s.x, s.y, 1.6);
    this.addShake(24);
    this.audio.orbitalHit();
    this.bumpTrial('meteors', 1);
    this.particles.add({ kind: 'flash', x: s.x, y: s.y, size: 280, maxLife: 0.24 });
    this.particles.add({ kind: 'ring', x: s.x, y: s.y, size: 330, color: 'rgba(255,190,110,1)', maxLife: 0.55 });
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * TAU;
      const sp = rand(120, 560);
      this.spawnFlameParticle(
        s.x + rand(-14, 14),
        s.y + rand(-14, 14),
        Math.cos(a) * sp,
        Math.sin(a) * sp - rand(40, 160),
        rand(14, 32),
        rand(0.45, 0.95),
      );
    }
    this.explodeAt(s.x, s.y, 255, 22);
    const floorY = this.surfaceBelow(s.x, s.y);
    this.addScorchDecal(s.x, floorY + 4, 132);
  }

  /** Map hazards: Foundry 09 slag and flame vents, Cryo Vault freezing vents. */
  private updateHazards(dt: number) {
    const hz = MAPS[this.mapId].hazards;
    if (!hz) return;
    const fx = this.fxScale();
    const slag = hz.slag ?? [];
    if (hz.shock?.length || hz.sludge?.length) this.updateShockSludge(dt, fx);
    const vents = hz.vents ?? [];
    if (hz.cryoVents?.length) this.updateCryoVents(dt, hz.cryoVents, fx);
    for (const strip of slag) {
      for (const rd of [...this.subjects]) {
        if (rd.removed) continue;
        let hitPart: RagdollPart | null = null;
        for (const part of rd.parts) {
          if (part.detached) continue;
          const b = part.body.bounds;
          if (b.max.y >= FLOOR_Y - 6 && b.max.x >= strip.left - 8 && b.min.x <= strip.right + 8) {
            hitPart = part;
            break;
          }
        }
        if (!hitPart) continue;
        rd.burn = Math.max(rd.burn, 1.6);
        rd.char = Math.min(1, rd.char + dt * 0.25);
        if (rd.alive) {
          rd.health = Math.max(0, rd.health - dt * 22);
          if (rd.health <= 0) this.killRagdoll(rd, 'Melted in slag');
        }
        if (Math.random() < dt * 22 * fx) {
          const cx = clamp(hitPart.body.position.x, strip.left + 6, strip.right - 6);
          this.spawnFlameParticle(cx + rand(-10, 10), FLOOR_Y - 8, rand(-18, 18), rand(-100, -40), rand(8, 16), rand(0.3, 0.55));
        }
      }
      for (const crate of [...this.crates]) {
        if (!crate.alive) continue;
        const b = crate.body.bounds;
        if (b.max.y >= FLOOR_Y - 6 && b.max.x >= strip.left && b.min.x <= strip.right) crate.burn = Math.max(crate.burn, 1.1);
      }
      for (const barrel of [...this.barrels]) {
        if (!barrel.alive) continue;
        const b = barrel.body.bounds;
        if (b.max.y >= FLOOR_Y - 6 && b.max.x >= strip.left && b.min.x <= strip.right) barrel.burn = Math.max(barrel.burn, 1.1);
      }
      for (const g of [...this.grenades]) {
        const p = g.body.position;
        if (p.y >= FLOOR_Y - 26 && p.x >= strip.left && p.x <= strip.right && (!g.mine || (g.arm ?? 0) <= 0)) {
          g.fuse = Math.min(g.fuse, 0.3);
        }
      }
    }

    const period = 6;
    const active = 0.85;
    const warnStart = period - 1.15;
    for (let i = 0; i < vents.length; i++) {
      const vx = vents[i];
      const cyc = (this.time + i * 2.1) % period;
      if (cyc < active) {
        if (Math.random() < dt * 60 * fx) {
          for (let k = 0; k < 2; k++) {
            this.spawnFlameParticle(
              vx + rand(-16, 16),
              FLOOR_Y - rand(4, 30),
              rand(-30, 30),
              rand(-620, -360),
              rand(12, 24),
              rand(0.28, 0.5),
            );
          }
        }
        for (const body of [...this.world.bodies]) {
          if (body.isStatic) continue;
          const meta = getMeta(body);
          if (!meta || meta.type === 'shard' || meta.type === 'glass') continue;
          if (Math.abs(body.position.x - vx) > 34 || body.position.y < FLOOR_Y - 340 || body.position.y > FLOOR_Y + 30) continue;
          Matter.Sleeping.set(body, false);
          if (meta.type === 'part') {
            const rd = meta.part.ragdoll;
            if (rd.frozen > 0.4) continue;
            if (body.velocity.y > -10.5) {
              Matter.Body.setVelocity(body, {
                x: body.velocity.x + (body.position.x >= vx ? 1 : -1) * rand(0.5, 2.2) + rand(-0.8, 0.8),
                y: rand(-15.5, -11),
              });
            }
            rd.burn = Math.max(rd.burn, 1.4);
            rd.balance = 0;
            rd.stagger = Math.max(rd.stagger, 0.35);
            rd.walkDir = 0;
            rd.walkGoal = null;
            rd.walkAmt = 0;
          } else if (meta.type === 'prop') {
            if (body.velocity.y > -9.5) {
              Matter.Body.setVelocity(body, { x: body.velocity.x + rand(-1.4, 1.4), y: rand(-13.5, -9.5) });
            }
            meta.prop.burn = Math.max(meta.prop.burn, 1.2);
          } else if (meta.type === 'grenade') {
            if (body.velocity.y > -8) {
              Matter.Body.setVelocity(body, { x: body.velocity.x + rand(-1.2, 1.2), y: rand(-12, -8) });
            }
          }
        }
      } else if (cyc > warnStart) {
        if (Math.random() < dt * 26 * fx) {
          this.particles.add({
            kind: 'ember',
            x: vx + rand(-16, 16),
            y: FLOOR_Y - 4,
            vx: rand(-24, 24),
            vy: rand(-150, -50),
            size: rand(1.2, 2.4),
            gravity: 120,
            drag: 0.4,
            maxLife: rand(0.3, 0.6),
            color: '#ffb347',
          });
        }
      }
    }
  }

  /** Assembly 01 shock grates and Toxic Sump 13 sludge strips. */
  private updateShockSludge(dt: number, fx: number) {
    const hz = MAPS[this.mapId].hazards;
    if (!hz) return;
    const shock = hz.shock ?? [];
    for (let i = 0; i < shock.length; i++) {
      const s = shock[i];
      const cyc = (this.time + i * 1.4) % SHOCK_PERIOD;
      if (cyc < SHOCK_ACTIVE) {
        if (Math.random() < dt * 46 * fx) {
          const sx = rand(s.left, s.right);
          this.particles.add({
            kind: 'spark',
            x: sx,
            y: FLOOR_Y - rand(2, 14),
            vx: rand(-160, 160),
            vy: rand(-280, -60),
            size: rand(1.0, 2.0),
            gravity: 240,
            drag: 0.5,
            maxLife: rand(0.1, 0.26),
            color: Math.random() < 0.5 ? '#a8e6ff' : '#eaf9ff',
          });
        }
        for (const rd of [...this.subjects]) {
          if (rd.removed) continue;
          let hitPart: RagdollPart | null = null;
          for (const part of rd.parts) {
            if (part.detached) continue;
            const b = part.body.bounds;
            if (b.max.y >= FLOOR_Y - 6 && b.max.x >= s.left - 6 && b.min.x <= s.right + 6) {
              hitPart = part;
              break;
            }
          }
          if (!hitPart) continue;
          rd.shock = Math.max(rd.shock, 0.5);
          rd.balance = 0;
          rd.stagger = Math.max(rd.stagger, 0.35);
          rd.walkDir = 0;
          rd.walkGoal = null;
          rd.walkAmt = 0;
          rd.downTimer = Math.max(rd.downTimer, 0.45);
          if (rd.alive) {
            rd.health = Math.max(0, rd.health - dt * 10);
            if (rd.health <= 0) this.killRagdoll(rd, 'Electrocuted');
          }
        }
        for (const crate of [...this.crates]) {
          if (!crate.alive) continue;
          const b = crate.body.bounds;
          if (b.max.y >= FLOOR_Y - 6 && b.max.x >= s.left && b.min.x <= s.right) {
            this.damageCrate(crate, 46 * dt, { x: 0, y: -1 }, { x: clamp(crate.body.position.x, s.left, s.right), y: FLOOR_Y - 4 }, 'shock');
          }
        }
      } else if (cyc > SHOCK_PERIOD - 0.9 && Math.random() < dt * 14 * fx) {
        const sx = Math.random() < 0.5 ? s.left + 6 : s.right - 6;
        this.particles.add({
          kind: 'spark',
          x: sx,
          y: FLOOR_Y - 6,
          vx: rand(-30, 30),
          vy: rand(-70, -20),
          size: rand(0.9, 1.6),
          gravity: 160,
          drag: 0.7,
          maxLife: rand(0.12, 0.25),
          color: '#9fdcff',
        });
      }
    }
    const sludge = hz.sludge ?? [];
    for (const s of sludge) {
      if (Math.random() < dt * 12 * fx) {
        this.particles.add({
          kind: 'acid',
          x: rand(s.left + 6, s.right - 6),
          y: FLOOR_Y - 3,
          vx: rand(-12, 12),
          vy: rand(-90, -35),
          size: rand(2.4, 5),
          gravity: 260,
          drag: 0.5,
          maxLife: rand(0.35, 0.7),
          color: Math.random() < 0.5 ? '#8ee04a' : '#b6f26a',
        });
      }
      for (const rd of [...this.subjects]) {
        if (rd.removed) continue;
        for (const part of rd.parts) {
          if (part.detached) continue;
          const b = part.body.bounds;
          if (b.max.y >= FLOOR_Y - 6 && b.max.x >= s.left - 4 && b.min.x <= s.right + 4) {
            rd.acid = Math.max(rd.acid, 1.8);
            break;
          }
        }
      }
      for (const crate of [...this.crates]) {
        if (!crate.alive) continue;
        const b = crate.body.bounds;
        if (b.max.y >= FLOOR_Y - 6 && b.max.x >= s.left && b.min.x <= s.right) {
          this.damageCrate(crate, 42 * dt, { x: 0, y: -1 }, { x: clamp(crate.body.position.x, s.left, s.right), y: FLOOR_Y - 4 }, 'acid');
        }
      }
      for (const barrel of [...this.barrels]) {
        if (!barrel.alive) continue;
        const p = barrel.body.position;
        if (p.y >= FLOOR_Y - 50 && p.x >= s.left && p.x <= s.right) {
          barrel.hp -= 40 * dt;
          if (barrel.hp <= 0) this.explodeBarrel(barrel);
        }
      }
    }
  }

  /** Cryo Vault vents: warning glow, then freezing mist that slows and ices nearby subjects. */
  private updateCryoVents(dt: number, vents: number[], fx: number) {
    const warnStart = CRYO_PERIOD - 1.3;
    for (let i = 0; i < vents.length; i++) {
      const vx = vents[i];
      const cyc = (this.time + i * 2.4) % CRYO_PERIOD;
      if (cyc < CRYO_ACTIVE) {
        if (Math.random() < dt * 34 * fx) {
          this.particles.add({
            kind: 'mist',
            x: vx + rand(-28, 28),
            y: FLOOR_Y - rand(10, 110),
            vx: rand(-18, 18),
            vy: rand(-150, -60),
            size: rand(10, 20),
            gravity: -30,
            drag: 0.4,
            maxLife: rand(0.5, 0.9),
            color: '#c9f1ff',
          });
        }
        if (Math.random() < dt * 42 * fx) {
          this.particles.add({
            kind: 'ice',
            x: vx + rand(-26, 26),
            y: FLOOR_Y - rand(8, 150),
            vx: rand(-40, 40),
            vy: rand(-230, -90),
            size: rand(1.6, 3.6),
            gravity: 90,
            drag: 0.5,
            vr: rand(-4, 4),
            maxLife: rand(0.35, 0.65),
            color: '#d8f5ff',
          });
        }
        for (const rd of this.subjects) {
          if (rd.removed || !rd.alive) continue;
          let inMist = false;
          for (const part of rd.parts) {
            if (part.detached) continue;
            const b = part.body.bounds;
            if (b.max.x >= vx - 46 && b.min.x <= vx + 46 && b.max.y >= FLOOR_Y - 320) {
              inMist = true;
              break;
            }
          }
          if (!inMist) continue;
          const before = rd.frozen;
          rd.frozen = Math.min(3.0, rd.frozen + dt * 2.2);
          rd.burn = 0;
          if (before < 1.5 && rd.frozen >= 1.5) {
            this.audio.freeze(true);
            this.bumpUniqueTrial('freeze', rd);
            if (rd.voiceCooldown <= 0 && Math.random() < 0.45) this.speak(rd, pickRandom(CRYO_TOPS));
          }
          if (Math.random() < dt * 8 * fx) {
            const part = this.randomAttachedPart(rd);
            if (part) {
              this.particles.add({
                kind: 'ice',
                x: part.body.position.x + rand(-10, 10),
                y: part.body.position.y + rand(-10, 10),
                vx: rand(-30, 30),
                vy: rand(-60, -10),
                size: rand(2, 4),
                gravity: 70,
                drag: 0.5,
                vr: rand(-3, 3),
                maxLife: rand(0.3, 0.5),
                color: '#c9f2ff',
              });
            }
          }
        }
      } else if (cyc > warnStart) {
        const wk = (cyc - warnStart) / (CRYO_PERIOD - warnStart);
        if (Math.random() < dt * 14 * fx * wk) {
          this.particles.add({
            kind: 'ice',
            x: vx + rand(-22, 22),
            y: FLOOR_Y - rand(2, 14),
            vx: rand(-20, 20),
            vy: rand(-90, -30),
            size: rand(1.4, 2.8),
            gravity: 80,
            drag: 0.4,
            vr: rand(-4, 4),
            maxLife: rand(0.3, 0.55),
            color: '#d8f5ff',
          });
        }
      }
    }
  }

  private doSledge(p: { x: number; y: number }) {
    this.fireCooldown = 0.44;
    this.recoil = 1;
    this.crosshairKick = 1.6;
    this.muzzleFlash = 0.07;
    this.audio.hammer();
    this.addShake(9);
    this.triggerImpactFrame(p.x, p.y, 1.15);
    const R = 92;
    this.particles.add({ kind: 'ring', x: p.x, y: p.y, size: R * 1.05, color: 'rgba(255,214,150,1)', maxLife: 0.3 });
    this.particles.add({ kind: 'ring', x: p.x, y: p.y, size: R * 0.6, color: 'rgba(255,244,214,1)', maxLife: 0.2 });
    this.particles.add({ kind: 'flash', x: p.x, y: p.y, size: 62, maxLife: 0.12 });
    this.emitDust(p.x, p.y, 9, '#c7bfb1');
    this.spawnSparks(p.x, p.y, 0, -1, 10, '#ffd27a');

    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - p.x;
      const dy = body.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R + 46) continue;
      const falloff = Math.max(0.25, 1 - d / (R + 46));
      const ux = d > 0.01 ? dx / d : 0;
      const uy = d > 0.01 ? dy / d : -1;
      Matter.Sleeping.set(body, false);
      Matter.Body.setVelocity(body, {
        x: body.velocity.x + ux * 9 * falloff,
        y: body.velocity.y + uy * 9 * falloff - 5.5 * falloff,
      });
      Matter.Body.setAngularVelocity(body, body.angularVelocity + rand(-0.22, 0.22));
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - p.x, part.body.position.y - p.y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest || nd > R + 24) continue;
      const falloff = clamp(1 - Math.max(0, nd - 16) / R, 0.4, 1);
      const dir =
        nd > 0.01
          ? { x: (nearest.body.position.x - p.x) / nd, y: (nearest.body.position.y - p.y) / nd }
          : { x: 0, y: -1 };
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 62 * falloff, nearest.body.position, dir, 'hammer');
      this.hitMarker = 0.16;
    }
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const dx = crate.body.position.x - p.x;
      const dy = crate.body.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R + 34) continue;
      const dir = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: -1 };
      this.damageCrate(crate, 82, dir, { x: crate.body.position.x, y: crate.body.position.y }, 'hammer');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const dx = barrel.body.position.x - p.x;
      const dy = barrel.body.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R + 32) continue;
      const dir = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: -1 };
      this.damageBarrel(barrel, 62, dir, { x: barrel.body.position.x, y: barrel.body.position.y }, 'hammer');
    }
    for (const glass of [...this.glassPanes]) {
      if (!glass.alive) continue;
      const d = Math.hypot(glass.x - p.x, glass.y - p.y);
      if (d <= R + glass.h * 0.5) this.shatterGlass(glass);
    }
  }

  private doPunch(p: { x: number; y: number }) {
    this.fireCooldown = 0.2;
    this.recoil = 0.9;
    this.crosshairKick = 1.2;
    this.muzzleFlash = 0.06;
    this.audio.punch();
    this.addShake(3);
    const R = 68;
    this.particles.add({ kind: 'ring', x: p.x, y: p.y, size: R, color: 'rgba(255,236,200,1)', maxLife: 0.2 });
    this.particles.add({ kind: 'flash', x: p.x, y: p.y, size: 40, maxLife: 0.1 });
    this.emitDust(p.x, p.y, 5, '#c7bfb1');
    let hitAny = false;

    for (const body of [...this.world.bodies]) {
      if (body.isStatic) continue;
      const dx = body.position.x - p.x;
      const dy = body.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R + 40) continue;
      const falloff = Math.max(0.25, 1 - d / (R + 40));
      const ux = d > 0.01 ? dx / d : 0;
      const uy = d > 0.01 ? dy / d : -1;
      // Heavier bodies (big dummies, crates) take less of the shove.
      const massK = clamp(Math.sqrt(4 / Math.max(0.5, body.mass)), 0.5, 1.25);
      const push = 7.5 * falloff * massK;
      Matter.Sleeping.set(body, false);
      Matter.Body.setVelocity(body, {
        x: body.velocity.x + ux * push,
        y: body.velocity.y + uy * push - 4.2 * falloff * massK,
      });
      Matter.Body.setAngularVelocity(body, body.angularVelocity + rand(-0.2, 0.2));
    }
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - p.x, part.body.position.y - p.y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      const core = nearest ? Math.max(0, nd - 14 * rd.scale) : Infinity;
      if (!nearest || core > R) continue;
      const falloff = clamp(1 - core / R, 0.35, 1);
      const dir =
        nd > 0.01
          ? { x: (nearest.body.position.x - p.x) / nd, y: (nearest.body.position.y - p.y) / nd }
          : { x: 0, y: -1 };
      this.wakeRagdoll(rd);
      this.damageRagdoll(rd, nearest, 9 * falloff, nearest.body.position, dir, 'impact');
      if (rd.alive && !rd.speech) this.speak(rd, pickRandom(PUNCH_LINES));
      this.hitMarker = 0.14;
      hitAny = true;
    }
    if (hitAny) this.triggerImpactFrame(p.x, p.y, 0.95);
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const dx = crate.body.position.x - p.x;
      const dy = crate.body.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R + 30) continue;
      const dir = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: -1 };
      this.damageCrate(crate, 26, dir, { x: crate.body.position.x, y: crate.body.position.y }, 'hammer');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const dx = barrel.body.position.x - p.x;
      const dy = barrel.body.position.y - p.y;
      const d = Math.hypot(dx, dy);
      if (d > R + 28) continue;
      const dir = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: -1 };
      this.damageBarrel(barrel, 18, dir, { x: barrel.body.position.x, y: barrel.body.position.y }, 'hammer');
    }
    for (const glass of [...this.glassPanes]) {
      if (!glass.alive) continue;
      const d = Math.hypot(glass.x - p.x, glass.y - p.y);
      if (d <= R + glass.h * 0.5) this.shatterGlass(glass);
    }
  }

  /** God Fists: a huge golden shockwave punch that launches dummies away. */
  private doGodFists(p: { x: number; y: number }) {
    this.fireCooldown = 0.7;
    this.recoil = 1.4;
    this.crosshairKick = 2;
    this.muzzleFlash = 0.09;
    this.muzzleGlow = 1;
    this.audio.explosion();
    this.addShake(17);
    this.bumpTrial('godfists', 1);
    const x = clamp(p.x, CHAMBER.left + 20, CHAMBER.right - 20);
    const y = clamp(p.y, CHAMBER.top + 20, FLOOR_Y - 8);
    this.impactCooldown = 0;
    this.triggerImpactFrame(x, y, 1.55);
    this.particles.add({ kind: 'flash', x, y, size: 190, maxLife: 0.2 });
    this.particles.add({ kind: 'ring', x, y, size: 360, color: 'rgba(255,224,130,1)', maxLife: 0.46 });
    this.particles.add({ kind: 'ring', x, y, size: 210, color: 'rgba(255,250,220,1)', maxLife: 0.28 });
    this.emitDust(x, y, 16, '#d9c8a4');
    this.spawnSparks(x, y, 0, -1, 22, '#ffe08a');
    // White-hot blast for physics, props and chain reactions.
    this.explodeAt(x, y, 250, 34);
    // Extra one-punch damage and a long golden launch for ragdolls in range.
    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let nearest: RagdollPart | null = null;
      let nd = Infinity;
      for (const part of rd.parts) {
        if (part.detached) continue;
        const d = Math.hypot(part.body.position.x - x, part.body.position.y - y);
        if (d < nd) {
          nd = d;
          nearest = part;
        }
      }
      if (!nearest) continue;
      const core = Math.max(0, nd - 16 * rd.scale);
      if (core > 430) continue;
      const falloff = clamp(1 - core / 430, 0.15, 1);
      const dir = nd > 0.01 ? { x: (nearest.body.position.x - x) / nd, y: (nearest.body.position.y - y) / nd } : { x: 0, y: -1 };
      this.wakeRagdoll(rd);
      if (rd.alive) {
        this.damageRagdoll(rd, nearest, 105 * falloff + 10, nearest.body.position, dir, 'impact');
        if (rd.alive && !rd.speech) this.speak(rd, pickRandom(PUNCH_LINES));
      }
      for (const part of rd.parts) {
        if (part.detached) continue;
        const body = part.body;
        const massK = clamp(Math.sqrt(3 / Math.max(0.5, body.mass)), 0.55, 1.2);
        Matter.Sleeping.set(body, false);
        Matter.Body.setVelocity(body, {
          x: body.velocity.x + dir.x * 24 * falloff * massK,
          y: body.velocity.y + dir.y * 24 * falloff * massK - 7 * falloff * massK,
        });
      }
    }
    this.hitMarker = 0.2;
  }

  /** Singularity: drops a black hole orb that pulls targets in, then implodes. */
  private castSingularity(p: { x: number; y: number }) {
    this.fireCooldown = 1.15;
    this.recoil = 0.8;
    this.crosshairKick = 1.4;
    this.muzzleGlow = 1;
    this.audio.whoosh();
    const x = clamp(p.x, CHAMBER.left + 70, CHAMBER.right - 70);
    const y = clamp(p.y, CHAMBER.top + 70, FLOOR_Y - 50);
    this.singularities.push({ x, y, timer: 2.3, total: 2.3, seed: Math.random() * 100 });
    this.bumpTrial('singularities', 1);
    this.particles.add({ kind: 'ring', x, y, size: 130, color: 'rgba(190,155,255,1)', maxLife: 0.36 });
    this.particles.add({ kind: 'flash', x, y, size: 72, maxLife: 0.18 });
    const muzzle = this.getMuzzle();
    this.particles.add({ kind: 'flash', x: muzzle.x + this.aimDir.x * 8, y: muzzle.y + this.aimDir.y * 8, size: 42, maxLife: 0.09 });
  }

  private updateSingularities(dt: number) {
    for (let i = this.singularities.length - 1; i >= 0; i--) {
      const s = this.singularities[i];
      s.timer -= dt;
      const pull = 480;
      // Drag loose bodies toward the core.
      for (const body of [...this.world.bodies]) {
        if (body.isStatic) continue;
        const dx = s.x - body.position.x;
        const dy = s.y - body.position.y;
        const d = Math.hypot(dx, dy);
        if (d > pull || d < 10) continue;
        const falloff = 1 - d / pull;
        const ux = dx / d;
        const uy = dy / d;
        const dv = (9 + 24 * falloff) * dt;
        Matter.Sleeping.set(body, false);
        Matter.Body.setVelocity(body, {
          x: clamp(body.velocity.x + ux * dv, -30, 30),
          y: clamp(body.velocity.y + uy * dv - 1.4 * falloff * dt, -30, 30),
        });
        Matter.Body.setAngularVelocity(body, body.angularVelocity + rand(-0.25, 0.25) * falloff);
      }
      // Crush ragdolls that get close to the core.
      for (const rd of [...this.subjects]) {
        if (rd.removed) continue;
        let nearest: RagdollPart | null = null;
        let nd = Infinity;
        for (const part of rd.parts) {
          if (part.detached) continue;
          const d = Math.hypot(part.body.position.x - s.x, part.body.position.y - s.y);
          if (d < nd) {
            nd = d;
            nearest = part;
          }
        }
        if (!nearest || nd > pull) continue;
        const falloff = 1 - nd / pull;
        const dir = nd > 0.01 ? { x: (nearest.body.position.x - s.x) / nd, y: (nearest.body.position.y - s.y) / nd } : { x: 0, y: -1 };
        this.damageRagdoll(rd, nearest, 30 * falloff * dt, nearest.body.position, dir, 'shock');
      }
      // Swirling violet wind.
      if (Math.random() < dt * 34) {
        const a = Math.random() * TAU;
        const rad = rand(54, 190);
        const px = s.x + Math.cos(a) * rad;
        const py = s.y + Math.sin(a) * rad;
        this.particles.add({
          kind: 'ring',
          x: px,
          y: py,
          vx: -Math.sin(a) * rand(70, 150) - Math.cos(a) * 60,
          vy: Math.cos(a) * rand(70, 150) - Math.sin(a) * 60,
          size: rand(10, 24),
          gravity: 0,
          drag: 0.4,
          maxLife: rand(0.25, 0.5),
          color: Math.random() < 0.5 ? 'rgba(190,155,255,0.85)' : 'rgba(120,90,230,0.8)',
        });
      }
      if (s.timer <= 0) {
        this.singularities.splice(i, 1);
        this.particles.add({ kind: 'ring', x: s.x, y: s.y, size: 330, color: 'rgba(196,160,255,1)', maxLife: 0.5 });
        this.explodeAt(s.x, s.y, 220, 21);
      }
    }
  }

  private drawSingularities(ctx: CanvasRenderingContext2D) {
    for (const s of this.singularities) {
      const k = clamp(1 - s.timer / s.total, 0, 1);
      const R = 46 + 10 * Math.sin(this.time * 7 + s.seed);
      ctx.save();
      ctx.translate(s.x, s.y);
      // Outer violet glow.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 2.5);
      glow.addColorStop(0, `rgba(170,130,255,${0.5 + 0.2 * k})`);
      glow.addColorStop(0.45, `rgba(110,80,230,${0.24 + 0.12 * k})`);
      glow.addColorStop(1, 'rgba(40,20,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, R * 2.5, 0, TAU);
      ctx.fill();
      // Spinning accretion arcs.
      for (let i = 0; i < 3; i++) {
        const rr = R * (1.25 + i * 0.34);
        const a0 = this.time * (2.6 + i * 0.9) + i * 2.1 + s.seed;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(220,195,255,0.8)' : 'rgba(140,110,255,0.75)';
        ctx.lineWidth = 3.2 - i * 0.6;
        ctx.beginPath();
        ctx.arc(0, 0, rr, a0, a0 + 1.3 + i * 0.3);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, rr, a0 + Math.PI, a0 + Math.PI + 1.1 + i * 0.25);
        ctx.stroke();
      }
      ctx.restore();
      // Dark core with a bright rim.
      ctx.fillStyle = '#06040e';
      ctx.beginPath();
      ctx.arc(0, 0, R, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(225,205,255,0.95)';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,110,255,0.6)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, R + 5, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  private executeSlash(drag: SwordDrag) {
    let { x1, y1, x2, y2 } = drag;
    let len = Math.hypot(x2 - x1, y2 - y1);
    this.slashFlip = !this.slashFlip;
    const flip = this.slashFlip ? 1 : -1;
    if (len < 26) {
      const cx = (x1 + x2) / 2;
      const cy = (y1 + y2) / 2;
      const ang = flip > 0 ? -0.62 : Math.PI + 0.62;
      const dx = Math.cos(ang) * 78;
      const dy = Math.sin(ang) * 78;
      x1 = cx - dx;
      y1 = cy - dy;
      x2 = cx + dx;
      y2 = cy + dy;
      len = 156;
    }
    const dirX = (x2 - x1) / len;
    const dirY = (y2 - y1) / len;
    const dir = { x: dirX, y: dirY };
    const nx = -dirY;
    const ny = dirX;
    const bulge = Math.min(64, len * 0.08) * flip;
    this.slashes.push({
      x1,
      y1,
      cx: (x1 + x2) / 2 + nx * bulge,
      cy: (y1 + y2) / 2 + ny * bulge,
      x2,
      y2,
      life: 0.27,
      maxLife: 0.27,
    });
    this.addShake(4);
    this.audio.whoosh();
    this.fireCooldown = 0.26;
    this.crosshairKick = 1.2;
    let hitAny = false;
    let hitX = (x1 + x2) / 2;
    let hitY = (y1 + y2) / 2;

    for (const rd of [...this.subjects]) {
      if (rd.removed) continue;
      let best: RagdollPart | null = null;
      let bestD = Infinity;
      let bp = { x: 0, y: 0 };
      for (const part of rd.parts) {
        if (part.detached) continue;
        const res = closestOnSegment(part.body.position.x, part.body.position.y, x1, y1, x2, y2);
        const d = Math.hypot(part.body.position.x - res.x, part.body.position.y - res.y);
        const reach = Math.max(PART_SHAPE[part.kind].w, PART_SHAPE[part.kind].h) * 0.5 + 24;
        if (d <= reach && d < bestD) {
          bestD = d;
          best = part;
          bp = { x: res.x, y: res.y };
        }
      }
      if (!best) continue;
      this.wakeRagdoll(rd);
      for (const part of rd.parts) {
        if (part.detached) continue;
        Matter.Body.setVelocity(part.body, {
          x: part.body.velocity.x + dirX * 2.6,
          y: part.body.velocity.y + dirY * 2.6 - 1.2,
        });
      }
      this.damageRagdoll(rd, best, 78, bp, dir, 'sword');
      this.hitMarker = 0.16;
      hitAny = true;
      hitX = bp.x;
      hitY = bp.y;
    }
    if (hitAny) this.triggerImpactFrame(hitX, hitY, 1.05);
    for (const crate of [...this.crates]) {
      if (!crate.alive) continue;
      const res = closestOnSegment(crate.body.position.x, crate.body.position.y, x1, y1, x2, y2);
      const d = Math.hypot(crate.body.position.x - res.x, crate.body.position.y - res.y);
      if (d > 56) continue;
      Matter.Sleeping.set(crate.body, false);
      Matter.Body.setVelocity(crate.body, {
        x: crate.body.velocity.x + dirX * 4.2,
        y: crate.body.velocity.y + dirY * 4.2 - 1.8,
      });
      this.damageCrate(crate, 72, dir, { x: res.x, y: res.y }, 'sword');
    }
    for (const barrel of [...this.barrels]) {
      if (!barrel.alive) continue;
      const res = closestOnSegment(barrel.body.position.x, barrel.body.position.y, x1, y1, x2, y2);
      const d = Math.hypot(barrel.body.position.x - res.x, barrel.body.position.y - res.y);
      if (d > 54) continue;
      Matter.Sleeping.set(barrel.body, false);
      Matter.Body.setVelocity(barrel.body, {
        x: barrel.body.velocity.x + dirX * 4.6,
        y: barrel.body.velocity.y + dirY * 4.6 - 2,
      });
      this.damageBarrel(barrel, 46, dir, { x: res.x, y: res.y }, 'sword');
    }
    for (const glass of [...this.glassPanes]) {
      if (!glass.alive) continue;
      let hit = false;
      const steps = Math.max(2, Math.ceil(len / 14));
      for (let i = 0; i <= steps && !hit; i++) {
        const px = x1 + ((x2 - x1) * i) / steps;
        const py = y1 + ((y2 - y1) * i) / steps;
        if (Math.abs(px - glass.x) <= glass.w * 0.5 + 18 && Math.abs(py - glass.y) <= glass.h * 0.5 + 14) hit = true;
      }
      if (hit) this.shatterGlass(glass);
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  /** Off-screen lookup sprite for contact shadows. One drawImage replaces a gradient per object. */
  private buildShadowSprite(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 31);
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.42)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    return c;
  }

  /** Rebuilds the cached backdrop layer when the view, chamber or quality changes. */
  private ensureSceneCache() {
    const { w, h, dpr } = this.view;
    const cw = Math.max(1, Math.round(w * dpr));
    const ch = Math.max(1, Math.round(h * dpr));
    const key = `${cw}x${ch}|${this.cam.x.toFixed(2)}|${this.cam.y.toFixed(2)}|${this.cam.zoom.toFixed(3)}|${this.mapId}|${this.backdropRes}`;
    if (!this.sceneDirty && key === this.sceneCacheKey && this.sceneCache.width === cw && this.sceneCache.height === ch) return;
    const cache = this.sceneCache;
    if (cache.width !== cw) cache.width = cw;
    if (cache.height !== ch) cache.height = ch;
    const g = this.sceneCacheCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const bg = g.createLinearGradient(0, 0, 0, ch);
    bg.addColorStop(0, '#0b1017');
    bg.addColorStop(1, '#05070b');
    g.fillStyle = bg;
    g.fillRect(0, 0, cw, ch);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save();
    g.translate(this.originX, this.originY);
    g.scale(this.scale, this.scale);
    g.translate(-this.cam.x, -this.cam.y);
    g.drawImage(this.backdrop, 0, 0, WORLD_W, WORLD_H);
    g.restore();
    this.sceneCacheKey = key;
    this.sceneDirty = false;
  }

  /** Rebuilds the floor-decals layer only when blood or scorch marks change. */
  private ensureDecalCache() {
    if (!this.hasDecals) return;
    const { w, h, dpr } = this.view;
    const cw = Math.max(1, Math.round(w * dpr));
    const ch = Math.max(1, Math.round(h * dpr));
    const key = `${cw}x${ch}|${this.cam.x.toFixed(2)}|${this.cam.y.toFixed(2)}|${this.cam.zoom.toFixed(3)}|${this.settings.gore ? 1 : 0}`;
    if (!this.decalDirty && key === this.decalCacheKey && this.decalCache.width === cw && this.decalCache.height === ch) return;
    const cache = this.decalCache;
    if (cache.width !== cw) cache.width = cw;
    if (cache.height !== ch) cache.height = ch;
    const g = this.decalCacheCtx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cw, ch);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save();
    g.translate(this.originX, this.originY);
    g.scale(this.scale, this.scale);
    g.translate(-this.cam.x, -this.cam.y);
    g.drawImage(this.scorchCanvas, 0, 0, WORLD_W, WORLD_H);
    if (this.settings.gore) g.drawImage(this.bloodCanvas, 0, 0, WORLD_W, WORLD_H);
    g.restore();
    this.decalCacheKey = key;
    this.decalDirty = false;
  }

  private render() {
    this.updateAim();
    // Hover scan also follows the cursor while the simulation is paused.
    if (this.paused) this.updateHover();
    this.ensureSceneCache();
    this.ensureDecalCache();
    const ctx = this.ctx;
    const { dpr } = this.view;

    // Blit the cached layers 1:1 in device pixels. No backdrop scaling on normal frames.
    const shakePxX = Math.round(this.shakeX * this.scale * dpr);
    const shakePxY = Math.round(this.shakeY * this.scale * dpr);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (shakePxX === 0 && shakePxY === 0) {
      ctx.drawImage(this.sceneCache, 0, 0);
    } else {
      ctx.fillStyle = '#06090f';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.drawImage(this.sceneCache, shakePxX, shakePxY);
    }
    if (this.hasDecals) ctx.drawImage(this.decalCache, shakePxX, shakePxY);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.save();
    ctx.translate(this.originX + this.shakeX * this.scale, this.originY + this.shakeY * this.scale);
    ctx.scale(this.scale, this.scale);
    ctx.translate(-this.cam.x, -this.cam.y);

    this.drawRaidDoor(ctx);
    this.drawHazards(ctx, false);
    this.drawCryoHazards(ctx, false);
    this.drawShockSludge(ctx, false);
    if (this.effectiveQuality() !== 'low') this.drawContactShadows(ctx);

    for (const glass of this.glassPanes) drawGlassPane(ctx, glass);
    for (const shard of this.shards) drawShard(ctx, shard);
    for (const barrel of this.barrels) drawBarrel(ctx, barrel);
    for (const crate of this.crates) drawCrate(ctx, crate);
    for (const g of this.grenades) drawGrenade(ctx, g, this.time);
    for (const rd of this.subjects) drawRagdoll(ctx, rd, this.settings.gore, this.time);
    this.drawGibs(ctx);
    if (this.xrayRd && this.settings.xray) drawRagdollXray(ctx, this.xrayRd, this.time, this.xrayAlpha);
    this.drawSingularities(ctx);

    drawParticles(ctx, this.particles.list);
    this.drawRockets(ctx);
    this.drawPlasmaShots(ctx);
    this.drawSawblades(ctx);
    this.drawTurrets(ctx);
    this.drawBoomerangs(ctx);
    this.drawSwarms(ctx);
    this.drawClusterShells(ctx);
    this.drawSlashes(ctx);
    this.drawStrikes(ctx);
    this.drawHazards(ctx, true);
    this.drawCryoHazards(ctx, true);
    this.drawShockSludge(ctx, true);
    this.drawWorldOverlays(ctx);
    this.drawSkyLance(ctx);
    this.drawBolts(ctx);

    const armState: ArmState = {
      aimAngle: this.aimAngle,
      recoil: this.recoil,
      muzzleFlash: this.muzzleFlash,
      muzzleGlow: this.muzzleGlow,
      active: (this.primaryDown || (this.swordDrag?.down ?? false)) && !this.paused,
      spin: this.spin,
      charge: this.charge,
    };
    drawArm(ctx, this.tool, armState, this.time);
    this.drawRaidArmFx(ctx);
    this.drawTracers(ctx);
    ctx.restore();

    this.drawReticle(ctx);
    if (this.xrayRd && this.settings.xray) this.drawXrayHud(ctx);
    this.drawEmotes(ctx);
    this.drawSpeechBubbles(ctx);
    if (this.impactFrame && this.settings.impactFrames) this.drawImpactFrame(ctx);
    this.render3D();
  }

  /** Opens the Bay 07 door onto a red-lit corridor while a raid is running. */
  private drawRaidDoor(ctx: CanvasRenderingContext2D) {
    const open = this.raidDoor;
    if (open <= 0.001 || this.mapId !== 'bay07') return;
    const { x, y, w, h } = RAID_DOOR;
    const fx = x - 16;
    const fy = y - 22;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 11);

    // Light spilling from the doorway onto the bay floor.
    ctx.save();
    const spill = ctx.createRadialGradient(x + w / 2, y + h - 10, 10, x + w / 2, y + h - 10, 240);
    spill.addColorStop(0, `rgba(255,96,54,${(0.3 * open).toFixed(3)})`);
    spill.addColorStop(0.45, `rgba(255,70,40,${(0.11 * open).toFixed(3)})`);
    spill.addColorStop(1, 'rgba(255,60,30,0)');
    ctx.fillStyle = spill;
    ctx.fillRect(x - 230, y + h - 190, w + 460, 230);
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();

    // Dark corridor behind the door, lit red from inside.
    const inside = ctx.createLinearGradient(0, y, 0, y + h);
    inside.addColorStop(0, '#05070b');
    inside.addColorStop(0.55, '#141018');
    inside.addColorStop(1, '#3a120c');
    ctx.fillStyle = inside;
    ctx.fillRect(x, y, w, h);
    const glow = ctx.createRadialGradient(x + w / 2, y + 34, 4, x + w / 2, y + 34, 150);
    glow.addColorStop(0, `rgba(255,88,52,${(0.36 + 0.16 * pulse).toFixed(3)})`);
    glow.addColorStop(0.5, 'rgba(190,40,26,0.12)');
    glow.addColorStop(1, 'rgba(120,20,14,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,140,100,0.14)';
    ctx.lineWidth = 2;
    for (const k of [0.3, 0.7]) {
      ctx.beginPath();
      ctx.moveTo(x + w * k, y + 70);
      ctx.lineTo(x + w * (0.5 + (k - 0.5) * 1.8), y + h);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(x, y + 64);
    ctx.lineTo(x + w, y + 64);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,80,46,${(0.16 + 0.1 * pulse).toFixed(3)})`;
    ctx.fillRect(x, y + h - 18, w, 18);

    // Two door leaves slide into the frame.
    const leafW = w / 2;
    const slide = open * (leafW + 2);
    const drawLeaf = (left: boolean) => {
      const lx = left ? x - slide : x + leafW + slide;
      ctx.save();
      ctx.beginPath();
      ctx.rect(lx, y, leafW, h);
      ctx.clip();
      const g = ctx.createLinearGradient(0, y, 0, y + h);
      g.addColorStop(0, '#1d2734');
      g.addColorStop(0.55, '#243140');
      g.addColorStop(1, '#141c26');
      ctx.fillStyle = g;
      ctx.fillRect(lx, y, leafW, h);
      for (let i = 0; i < 4; i++) {
        const ry = y + 20 + i * 66;
        const px = lx + (left ? 12 : 10);
        ctx.fillStyle = 'rgba(8,12,18,0.5)';
        ctx.fillRect(px, ry, leafW - 22, 44);
        ctx.strokeStyle = 'rgba(150,180,210,0.11)';
        ctx.lineWidth = 1;
        ctx.strokeRect(px + 0.5, ry + 0.5, leafW - 23, 43);
      }
      // Hazard strip at the bottom of the leaf.
      ctx.save();
      ctx.beginPath();
      ctx.rect(lx, y + h - 46, leafW, 24);
      ctx.clip();
      ctx.fillStyle = '#e8b21f';
      ctx.fillRect(lx, y + h - 46, leafW, 24);
      ctx.fillStyle = '#16191f';
      for (let sx = lx - 30; sx < lx + leafW + 30; sx += 22) {
        ctx.beginPath();
        ctx.moveTo(sx, y + h - 22);
        ctx.lineTo(sx + 11, y + h - 22);
        ctx.lineTo(sx + 23, y + h - 46);
        ctx.lineTo(sx + 12, y + h - 46);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      // Bright inner edge.
      ctx.fillStyle = 'rgba(190,214,240,0.24)';
      ctx.fillRect(left ? lx + leafW - 3 : lx, y, 3, h);
      // Stenciled digits move with the leaves.
      ctx.fillStyle = 'rgba(225,235,245,0.24)';
      ctx.font = '800 54px "Barlow Condensed", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(left ? '0' : '7', lx + leafW / 2, y + 168);
      ctx.restore();
    };
    drawLeaf(true);
    drawLeaf(false);

    // Seam glow while the leaves part.
    const seam = ctx.createLinearGradient(x + w / 2 - 24, 0, x + w / 2 + 24, 0);
    seam.addColorStop(0, 'rgba(255,90,50,0)');
    seam.addColorStop(0.5, `rgba(255,130,76,${(0.2 + 0.35 * open + 0.12 * pulse).toFixed(3)})`);
    seam.addColorStop(1, 'rgba(255,90,50,0)');
    ctx.fillStyle = seam;
    ctx.fillRect(x + w / 2 - 24, y, 48, h);
    ctx.restore();

    // Red rim around the open door.
    ctx.save();
    ctx.strokeStyle = `rgba(255,96,64,${(0.3 + 0.55 * pulse * open).toFixed(3)})`;
    ctx.lineWidth = 3;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3);
    // Pulsing alarm lamp above the frame.
    ctx.globalCompositeOperation = 'lighter';
    const beacon = ctx.createRadialGradient(x + w / 2, fy - 4, 2, x + w / 2, fy - 4, 90 + 40 * pulse);
    beacon.addColorStop(0, `rgba(255,90,60,${(0.3 + 0.32 * pulse).toFixed(3)})`);
    beacon.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = beacon;
    ctx.fillRect(x + w / 2 - 150, fy - 150, 300, 300);
    ctx.fillStyle = `rgba(255,205,185,${(0.55 + 0.4 * pulse).toFixed(3)})`;
    ctx.fillRect(fx + RAID_DOOR_W / 2 - 22, fy - 2, 44, 10);
    ctx.restore();
  }

  /** Flash and glow on the weapon arm while rogues hit it. */
  private drawRaidArmFx(ctx: CanvasRenderingContext2D) {
    const f = clamp(this.raidArmFlash / 0.24, 0, 1);
    const low = this.raidPhase !== 'idle' ? clamp(1 - this.raidArmHp / RAID_ARM_MAX, 0, 1) : 0;
    if (f <= 0.01 && low <= 0.25) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = f > 0.01 ? 0.4 * f + 0.12 * low : 0.1 * low * (0.6 + 0.4 * Math.sin(this.time * 18));
    const g = ctx.createRadialGradient(RAID_ARM_X, RAID_ARM_Y - 10, 2, RAID_ARM_X, RAID_ARM_Y - 10, 105);
    g.addColorStop(0, `rgba(255,180,110,${glow.toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,120,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(RAID_ARM_X - 115, RAID_ARM_Y - 125, 230, 230);
    ctx.restore();
  }

  /** Speech bubbles drawn in screen space so they stay readable at any zoom. */
  private drawSpeechBubbles(ctx: CanvasRenderingContext2D) {
    if (document.body.classList.contains('ui-blocking')) return;
    ctx.save();
    ctx.setTransform(this.view.dpr, 0, 0, this.view.dpr, 0, 0);
    for (const rd of this.subjects) {
      if (rd.removed || !rd.speech) continue;
      const bubble = rd.speech;
      const head = rd.parts.find((p) => p.kind === 'head' && !p.detached);
      if (!head) continue;
      const sc = this.worldToScreen(head.body.position.x, head.body.position.y);
      const hx = sc.x + this.shakeX * this.scale;
      const hy = sc.y + this.shakeY * this.scale;
      const age = bubble.maxLife - bubble.life;
      const pop = clamp(age / 0.14, 0, 1);
      const fade = clamp(bubble.life / 0.28, 0, 1);
      const alpha = Math.min(pop, fade);
      if (alpha <= 0.01) continue;
      const scale = 0.82 + 0.18 * (1 - Math.pow(1 - pop, 3));
      // Wrap the text to fit 210 px.
      ctx.font = '600 12.5px "Inter Variable", system-ui, sans-serif';
      const maxW = 210;
      const lines: string[] = [];
      let cur = '';
      for (const w of bubble.text.split(' ')) {
        const test = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      let tw = 0;
      for (const ln of lines) tw = Math.max(tw, ctx.measureText(ln).width);
      const lh = 16;
      const padX = 10;
      const padY = 7;
      const bw = tw + padX * 2;
      const bh = lines.length * lh + padY * 2;
      const scaledW = bw * scale;
      const scaledH = bh * scale;
      const anchorX = clamp(hx, scaledW / 2 + 8, Math.max(scaledW / 2 + 8, this.view.w - scaledW / 2 - 8));
      let centerY = hy - 20 - scaledH / 2;
      let below = false;
      if (centerY - scaledH / 2 < 62) {
        below = true;
        centerY = hy + 26 + scaledH / 2;
      }
      const dir = below ? -1 : 1;
      const tipX = (hx - anchorX) / scale;
      const tailX = clamp(tipX, -bw / 2 + 16, bw / 2 - 16);
      const tailLean = clamp(tipX - tailX, -6, 6) * 0.6;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(anchorX, centerY);
      ctx.scale(scale, scale);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      const fill = 'rgba(250, 251, 253, 0.97)';
      const stroke = 'rgba(10, 16, 24, 0.92)';
      // Tail first, then the bubble so the joint line is hidden.
      ctx.beginPath();
      ctx.moveTo(tailX - 6.5, dir * (bh / 2 - 2));
      ctx.lineTo(tailX + 6.5, dir * (bh / 2 - 2));
      ctx.lineTo(tailX + tailLean, dir * (bh / 2 + 9));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fill();
      ctx.restore();
      ctx.stroke();
      ctx.beginPath();
      roundRectPath(ctx, -bw / 2, -bh / 2, bw, bh, 9);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.35)';
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 3;
      ctx.fill();
      ctx.restore();
      ctx.stroke();
      // Text.
      ctx.fillStyle = '#141c26';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      lines.forEach((ln, i) => {
        ctx.fillText(ln, 0, -bh / 2 + padY + lh * (i + 0.5));
      });
      ctx.restore();
    }
    ctx.restore();
  }

  /** Scan brackets and a small readout around the X-rayed subject. */
  private drawXrayHud(ctx: CanvasRenderingContext2D) {
    if (!this.settings.xray) return;
    if (!this.xrayRd || this.xrayRd.removed || this.xrayAlpha <= 0.01) return;
    if (document.body.classList.contains('ui-blocking')) return;
    const rd = this.xrayRd;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of rd.parts) {
      if (p.detached) continue;
      const b = p.body.bounds;
      if (b.min.x < minX) minX = b.min.x;
      if (b.max.x > maxX) maxX = b.max.x;
      if (b.min.y < minY) minY = b.min.y;
      if (b.max.y > maxY) maxY = b.max.y;
    }
    if (!isFinite(minX)) return;
    const s1 = this.worldToScreen(minX, minY);
    const s2 = this.worldToScreen(maxX, maxY);
    const ox = this.shakeX * this.scale;
    const oy = this.shakeY * this.scale;
    const pad = 12;
    const rawX1 = s1.x + ox - pad;
    const rawY1 = s1.y + oy - pad;
    const rawX2 = s2.x + ox + pad;
    const rawY2 = s2.y + oy + pad;
    if (rawX2 < 8 || rawX1 > this.view.w - 8 || rawY2 < 8 || rawY1 > this.view.h - 8) return;
    const bx1 = clamp(rawX1, 6, this.view.w - 6);
    const by1 = clamp(rawY1, 62, this.view.h - 6);
    const bx2 = clamp(rawX2, 6, this.view.w - 6);
    const by2 = clamp(rawY2, 62, this.view.h - 6);
    const a = this.xrayAlpha;
    const t = this.time;
    ctx.save();
    ctx.setTransform(this.view.dpr, 0, 0, this.view.dpr, 0, 0);
    ctx.globalAlpha = a;
    // Scan sweep line inside the box.
    if (bx2 - bx1 > 24 && by2 - by1 > 24) {
      const sweepY = by1 + ((t * 0.5 + rd.id * 0.17) % 1) * (by2 - by1);
      const sg = ctx.createLinearGradient(0, sweepY - 12, 0, sweepY + 12);
      sg.addColorStop(0, 'rgba(120, 235, 255, 0)');
      sg.addColorStop(0.5, 'rgba(140, 240, 255, 0.2)');
      sg.addColorStop(1, 'rgba(120, 235, 255, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(bx1, sweepY - 12, bx2 - bx1, 24);
      // Corner brackets.
      ctx.strokeStyle = 'rgba(140, 240, 255, 0.95)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = 'rgba(90, 210, 255, 0.85)';
      ctx.shadowBlur = 8;
      const L = 15;
      const corner = (x: number, y: number, sx: number, sy: number) => {
        ctx.beginPath();
        ctx.moveTo(x + sx * L, y);
        ctx.lineTo(x, y);
        ctx.lineTo(x, y + sy * L);
        ctx.stroke();
      };
      corner(bx1, by1, 1, 1);
      corner(bx2, by1, -1, 1);
      corner(bx1, by2, 1, -1);
      corner(bx2, by2, -1, -1);
      ctx.shadowBlur = 0;
    }
    // Readout chip.
    const kindLabel = rd.kind === 'normal' ? 'SUBJECT' : rd.kind === 'big' ? 'BIG DUMMY' : rd.kind.toUpperCase();
    const title = `X-RAY · ${kindLabel} ${String(rd.id).padStart(2, '0')}`;
    const down = rd.downTimer > 0 || rd.stagger > 0 || rd.balance < 1;
    const grabbed = this.grabRagdoll() === rd;
    const status = !rd.alive
      ? 'DECEASED'
      : grabbed
        ? 'GRABBED'
        : down
          ? 'DOWN'
          : rd.health < 35
            ? 'CRITICAL'
            : rd.health < 70
              ? 'INJURED'
              : 'STABLE';
    const statusColor = !rd.alive ? '#ff7b6e' : grabbed || down || rd.health < 70 ? '#ffc46a' : '#7df0bd';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '700 10px "Inter Variable", system-ui, sans-serif';
    const titleW = ctx.measureText(title).width;
    ctx.font = '600 9px "Inter Variable", system-ui, sans-serif';
    const statusW = ctx.measureText(status).width;
    const chipW = Math.max(156, titleW + 22, statusW + 92);
    const chipH = 34;
    const chipX = clamp(bx1, 6, this.view.w - chipW - 6);
    // Keep the readout clear of a speech bubble: move it under the subject when one is talking.
    const chipY =
      rd.speech && by2 + 8 + chipH <= this.view.h - 8
        ? by2 + 8
        : clamp(by1 - chipH - 8, 62, this.view.h - chipH - 8);
    ctx.beginPath();
    roundRectPath(ctx, chipX, chipY, chipW, chipH, 7);
    ctx.fillStyle = 'rgba(6, 17, 28, 0.86)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 232, 255, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(120, 232, 255, 0.9)';
    ctx.fillRect(chipX + 2.5, chipY + 6, 2.5, chipH - 12);
    ctx.font = '700 10px "Inter Variable", system-ui, sans-serif';
    ctx.fillStyle = '#bff3ff';
    ctx.fillText(title, chipX + 11, chipY + 11.5);
    ctx.font = '600 9px "Inter Variable", system-ui, sans-serif';
    ctx.fillStyle = statusColor;
    ctx.fillText(status, chipX + 11, chipY + 24.5);
    const barX = chipX + 19 + statusW;
    const barW = chipW - (barX - chipX) - 10;
    if (barW > 8) {
      ctx.beginPath();
      roundRectPath(ctx, barX, chipY + 22.5, barW, 4, 2);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fill();
      const hpK = rd.alive ? clamp(rd.health / rd.maxHealth, 0, 1) : 0;
      if (hpK > 0.02) {
        ctx.beginPath();
        roundRectPath(ctx, barX, chipY + 22.5, Math.max(3, barW * hpK), 4, 2);
        ctx.fillStyle = statusColor;
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Soft shadows under every object, placed on the surface below it. */
  private drawContactShadows(ctx: CanvasRenderingContext2D) {
    const blob = (cx: number, bottom: number, halfW: number) => {
      const sup = this.surfaceBelow(cx, bottom - 4);
      const gap = sup - bottom;
      if (gap < -6 || gap > 95) return;
      const k = clamp(1 - gap / 95, 0.16, 1);
      const rx = halfW * (1.2 - 0.25 * k);
      const ry = Math.max(5, halfW * 0.3);
      ctx.globalAlpha = 0.42 * k;
      ctx.drawImage(this.shadowSprite, cx - rx, sup + 2 - ry, rx * 2, ry * 2);
      ctx.globalAlpha = 1;
    };
    for (const rd of this.subjects) {
      let minX = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const p of rd.parts) {
        if (p.detached) continue;
        const b = p.body.bounds;
        if (b.min.x < minX) minX = b.min.x;
        if (b.max.x > maxX) maxX = b.max.x;
        if (b.max.y > maxY) maxY = b.max.y;
      }
      if (maxX > minX) blob((minX + maxX) / 2, maxY, clamp((maxX - minX) * 0.42, 16, 70));
    }
    for (const crate of this.crates) blob(crate.body.position.x, crate.body.bounds.max.y, 24);
    for (const barrel of this.barrels) blob(barrel.body.position.x, barrel.body.bounds.max.y, 18);
    for (const g of this.grenades) blob(g.body.position.x, g.body.bounds.max.y, 8);
  }

  private drawRockets(ctx: CanvasRenderingContext2D) {
    for (const r of this.rockets) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);
      const flick = 0.76 + 0.24 * Math.sin(this.time * 62 + r.seed);
      // Exhaust glow and flame cone.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const eg = ctx.createRadialGradient(-19, 0, 0, -19, 0, 27 * flick);
      eg.addColorStop(0, 'rgba(255,250,220,0.95)');
      eg.addColorStop(0.35, 'rgba(255,175,70,0.8)');
      eg.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(-19, 0, 27 * flick, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,196,90,0.9)';
      ctx.beginPath();
      ctx.moveTo(-13, -3.8);
      ctx.lineTo(-13, 3.8);
      ctx.lineTo(-30 - 8 * flick, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // Tail fins.
      ctx.fillStyle = '#c8552f';
      ctx.strokeStyle = 'rgba(40,10,6,0.85)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(-15, -5);
      ctx.lineTo(-20, -8.6);
      ctx.lineTo(-12, -5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-15, 5);
      ctx.lineTo(-20, 8.6);
      ctx.lineTo(-12, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Body.
      const bg = ctx.createLinearGradient(0, -5.5, 0, 5.5);
      bg.addColorStop(0, '#93a2b8');
      bg.addColorStop(0.45, '#46546a');
      bg.addColorStop(1, '#151c26');
      ctx.fillStyle = bg;
      roundRectPath(ctx, -15, -5.2, 25, 10.4, 3.4);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,12,0.9)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      // Warhead.
      const wg = ctx.createLinearGradient(0, -5.5, 0, 5.5);
      wg.addColorStop(0, '#ff8a63');
      wg.addColorStop(0.5, '#d8492c');
      wg.addColorStop(1, '#7c2114');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(9, -5.2);
      ctx.quadraticCurveTo(20, -3.4, 24, 0);
      ctx.quadraticCurveTo(20, 3.4, 9, 5.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,10,6,0.85)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // Amber band and highlight.
      ctx.fillStyle = '#f2a33a';
      roundRectPath(ctx, 2, -5.2, 3.2, 10.4, 1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      roundRectPath(ctx, -11, -3.4, 10, 1.5, 0.75);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawBolts(ctx: CanvasRenderingContext2D) {
    if (!this.bolts.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const b of this.bolts) {
      const k = clamp(b.life / b.maxLife, 0, 1);
      const pts = b.points;
      if (pts.length < 2) continue;
      for (let pass = 0; pass < 3; pass++) {
        const alpha = pass === 0 ? k * 0.3 : pass === 1 ? k * 0.8 : k * 0.95;
        const w = pass === 0 ? b.width * 3.8 : pass === 1 ? b.width * 1.5 : b.width * 0.62;
        ctx.strokeStyle = (pass === 0 ? 'rgba(70,150,255,' : pass === 1 ? 'rgba(150,226,255,' : 'rgba(244,252,255,') + alpha.toFixed(3) + ')';
        ctx.lineWidth = w;
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length - 1; i++) {
          const j = Math.sin(this.time * 74 + i * 2.3 + b.seed) * (pass === 0 ? 2.8 : 1.2);
          ctx.lineTo(pts[i].x + j, pts[i].y - j * 0.6);
        }
        const last = pts[pts.length - 1];
        ctx.lineTo(last.x, last.y);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawSlashes(ctx: CanvasRenderingContext2D) {
    for (const s of this.slashes) {
      const k = s.life / s.maxLife;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,214,160,${(k * 0.32).toFixed(3)})`;
      ctx.lineWidth = 4 + 14 * k;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x2, s.y2);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${(0.95 * k).toFixed(3)})`;
      ctx.lineWidth = 1.2 + 4.2 * k;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.quadraticCurveTo(s.cx, s.cy, s.x2, s.y2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.swordDrag && this.swordDrag.down) {
      const d = this.swordDrag;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = 'rgba(255,245,225,0.55)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([12, 9]);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(d.x1, d.y1);
      ctx.lineTo(d.x2, d.y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawTracers(ctx: CanvasRenderingContext2D) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const tr of this.tracers) {
      const k = clamp(tr.life / tr.maxLife, 0, 1);
      const a = clamp(k * 1.4, 0, 1);
      const seg = () => {
        ctx.beginPath();
        ctx.moveTo(tr.x1, tr.y1);
        ctx.lineTo(tr.x2, tr.y2);
        ctx.stroke();
      };
      if (tr.beam) {
        const w = tr.width * (0.55 + k * 0.65);
        ctx.globalAlpha = a * 0.22;
        ctx.strokeStyle = tr.color;
        ctx.lineWidth = w * 4.2;
        seg();
        ctx.globalAlpha = a * 0.55;
        ctx.lineWidth = w * 1.7;
        seg();
        ctx.globalAlpha = a;
        ctx.strokeStyle = '#f4fdff';
        ctx.lineWidth = w * 0.75;
        seg();
        // Bright flash at the muzzle end of the beam.
        const hg = ctx.createRadialGradient(tr.x1, tr.y1, 0, tr.x1, tr.y1, 36);
        hg.addColorStop(0, `rgba(232,249,255,${(a * 0.9).toFixed(3)})`);
        hg.addColorStop(0.4, `rgba(120,210,255,${(a * 0.45).toFixed(3)})`);
        hg.addColorStop(1, 'rgba(80,170,255,0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = hg;
        ctx.beginPath();
        ctx.arc(tr.x1, tr.y1, 36, 0, TAU);
        ctx.fill();
        continue;
      }
      ctx.globalAlpha = a * 0.24;
      ctx.strokeStyle = tr.color;
      ctx.lineWidth = tr.width * 3.1;
      seg();
      ctx.globalAlpha = a * 0.58;
      ctx.lineWidth = tr.width * 1.45;
      seg();
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#fff7e8';
      ctx.lineWidth = tr.width;
      seg();
    }
    ctx.restore();
  }

  private drawBodyHighlight(ctx: CanvasRenderingContext2D, body: Matter.Body, color: string) {
    const b = body.bounds;
    const cx = (b.min.x + b.max.x) / 2;
    const cy = (b.min.y + b.max.y) / 2;
    const rx = (b.max.x - b.min.x) / 2 + 9;
    const ry = (b.max.y - b.min.y) / 2 + 9;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -this.time * 18;
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  private drawVortexFx(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, active: boolean) {
    const t = this.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const rad = 28 + i * 25;
      const dir = i % 2 === 0 ? 1 : -1;
      const start = t * (active ? 2.8 : 0.7) * dir + i * 1.7;
      const span = 1.15 + 0.22 * Math.sin(t * 2 + i);
      ctx.strokeStyle = `rgba(182,148,255,${((active ? 0.5 : 0.2) * (1 - i / 7)).toFixed(3)})`;
      ctx.lineWidth = active ? 4.6 - i * 0.5 : 2.4;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, start, start + span);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
    g.addColorStop(0, `rgba(190,152,255,${active ? 0.32 : 0.1})`);
    g.addColorStop(1, 'rgba(110,80,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 46, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(184,156,255,0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 16]);
      ctx.lineDashOffset = -t * 30;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 360, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawRepulsorFx(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, active: boolean) {
    const t = this.time;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const k = (t * (active ? 1.4 : 0.5) + i / 4) % 1;
      const rad = 24 + k * 336;
      ctx.strokeStyle = `rgba(255,150,190,${((1 - k) * (active ? 0.5 : 0.16)).toFixed(3)})`;
      ctx.lineWidth = active ? 4.4 - k * 3 : 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, TAU);
      ctx.stroke();
    }
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 46);
    g.addColorStop(0, `rgba(255,170,200,${active ? 0.34 : 0.1})`);
    g.addColorStop(1, 'rgba(255,90,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 46, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,160,196,0.16)';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 16]);
      ctx.lineDashOffset = t * 30;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 380, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawSpawnGhost(ctx: CanvasRenderingContext2D, p: { x: number; y: number }) {
    const def = DUMMY_TYPE_BY_ID[this.spawnKind];
    const sc = def.scale;
    const pt = this.spawnPoint(p);
    const tx = pt.x;
    const ty = pt.y - FEET_OFFSET * sc;
    ctx.save();
    ctx.strokeStyle = def.tint;
    ctx.fillStyle = def.tint;
    ctx.globalAlpha = 0.65;
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    const box = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      const rr2 = Math.min(r, w / 2, h / 2);
      const left = x - w / 2;
      const top = y - h / 2;
      ctx.moveTo(left + rr2, top);
      ctx.lineTo(left + w - rr2, top);
      ctx.quadraticCurveTo(left + w, top, left + w, top + rr2);
      ctx.lineTo(left + w, top + h - rr2);
      ctx.quadraticCurveTo(left + w, top + h, left + w - rr2, top + h);
      ctx.lineTo(left + rr2, top + h);
      ctx.quadraticCurveTo(left, top + h, left, top + h - rr2);
      ctx.lineTo(left, top + rr2);
      ctx.quadraticCurveTo(left, top, left + rr2, top);
      ctx.closePath();
      ctx.globalAlpha = 0.12;
      ctx.fill();
      ctx.globalAlpha = 0.65;
      ctx.stroke();
    };
    ctx.beginPath();
    ctx.arc(tx, ty - 46 * sc, 17.5 * sc, 0, TAU);
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.globalAlpha = 0.65;
    ctx.stroke();
    box(tx, ty, 34 * sc, 58 * sc, 10 * sc);
    box(tx, ty + 35 * sc, 32 * sc, 20 * sc, 7 * sc);
    for (const s of [-1, 1]) {
      box(tx + s * 23 * sc, ty - 5 * sc, 12.5 * sc, 36 * sc, 6 * sc);
      box(tx + s * 23 * sc, ty + 29 * sc, 11 * sc, 34 * sc, 5.5 * sc);
      box(tx + s * 9 * sc, ty + 57 * sc, 15 * sc, 42 * sc, 7 * sc);
      box(tx + s * 9 * sc, ty + 94 * sc, 13 * sc, 40 * sc, 6.5 * sc);
    }
    ctx.setLineDash([]);
    ctx.fillStyle = def.tint;
    ctx.globalAlpha = 0.95;
    ctx.font = '700 12px "Inter Variable", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`DROP ${def.name.toUpperCase()}`, tx, ty - 46 * sc - 26);
    ctx.restore();
  }

  /** Targeting markers, light shafts and the incoming meteors. */
  private drawStrikes(ctx: CanvasRenderingContext2D) {
    for (const s of this.strikes) {
      const k = clamp(1 - s.timer / s.total, 0, 1);
      const flick = 0.75 + 0.25 * Math.sin(this.time * 26 + s.seed);
      ctx.save();
      // Target marker on the ground.
      ctx.strokeStyle = `rgba(255,140,70,${(0.55 + 0.35 * flick).toFixed(3)})`;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([10, 8]);
      ctx.lineDashOffset = -this.time * 46;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 54 - k * 16, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 9, 0, TAU);
      ctx.moveTo(s.x - 26, s.y);
      ctx.lineTo(s.x - 13, s.y);
      ctx.moveTo(s.x + 13, s.y);
      ctx.lineTo(s.x + 26, s.y);
      ctx.moveTo(s.x, s.y - 26);
      ctx.lineTo(s.x, s.y - 13);
      ctx.moveTo(s.x, s.y + 13);
      ctx.lineTo(s.x, s.y + 26);
      ctx.stroke();
      // Countdown ring.
      ctx.strokeStyle = 'rgba(255,218,140,0.92)';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(s.x, s.y, 41, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
      // Light shaft that grows brighter as the meteor closes in.
      ctx.globalCompositeOperation = 'lighter';
      const beamA = 0.07 + k * 0.3;
      const beam = ctx.createLinearGradient(0, 22, 0, s.y);
      beam.addColorStop(0, 'rgba(255,150,70,0)');
      beam.addColorStop(0.6, `rgba(255,170,80,${(beamA * 0.5).toFixed(3)})`);
      beam.addColorStop(1, `rgba(255,222,150,${beamA.toFixed(3)})`);
      ctx.fillStyle = beam;
      const bw = 7 + 20 * k;
      ctx.beginPath();
      ctx.moveTo(s.x - 135, 22);
      ctx.lineTo(s.x + 135, 22);
      ctx.lineTo(s.x + bw, s.y);
      ctx.lineTo(s.x - bw, s.y);
      ctx.closePath();
      ctx.fill();

      // Meteor enters the scene in the last quarter second.
      const approach = 0.27;
      if (s.timer < approach) {
        const p = clamp(1 - s.timer / approach, 0, 1);
        const dirX = Math.cos(1.12);
        const dirY = Math.sin(1.12);
        const dist = 780 * (1 - p);
        const mx = s.x - dirX * dist;
        const my = s.y - dirY * dist;
        const r = 34;
        const trailLen = 400;
        const tg = ctx.createLinearGradient(mx, my, mx - dirX * trailLen, my - dirY * trailLen);
        tg.addColorStop(0, 'rgba(255,246,214,0.95)');
        tg.addColorStop(0.3, 'rgba(255,170,70,0.7)');
        tg.addColorStop(1, 'rgba(255,90,30,0)');
        ctx.strokeStyle = tg;
        ctx.lineCap = 'round';
        ctx.lineWidth = r * 1.5;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - dirX * trailLen, my - dirY * trailLen);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,250,230,0.9)';
        ctx.lineWidth = r * 0.55;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - dirX * trailLen * 0.62, my - dirY * trailLen * 0.62);
        ctx.stroke();
        // Fiery glow.
        const mg = ctx.createRadialGradient(mx, my, 4, mx, my, r * 2.6);
        mg.addColorStop(0, 'rgba(255,250,220,0.95)');
        mg.addColorStop(0.35, 'rgba(255,165,65,0.7)');
        mg.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.arc(mx, my, r * 2.6, 0, TAU);
        ctx.fill();
        // Rock body.
        ctx.globalCompositeOperation = 'source-over';
        ctx.save();
        ctx.translate(mx, my);
        ctx.rotate(this.time * 9 + s.seed);
        ctx.fillStyle = '#3e2a22';
        ctx.strokeStyle = '#1a0f0b';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU;
          const rr2 = r * (i % 2 === 0 ? 1.02 : 0.84) * (0.92 + 0.12 * Math.sin(i * 2.7 + s.seed));
          if (i === 0) ctx.moveTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
          else ctx.lineTo(Math.cos(a) * rr2, Math.sin(a) * rr2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Glowing cracks.
        ctx.strokeStyle = '#ffbe5c';
        ctx.lineWidth = 2.2;
        ctx.shadowColor = '#ff9a3a';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.moveTo(-r * 0.55, -r * 0.2);
        ctx.lineTo(-r * 0.12, r * 0.12);
        ctx.lineTo(r * 0.18, -r * 0.35);
        ctx.lineTo(r * 0.5, r * 0.2);
        ctx.moveTo(-r * 0.12, r * 0.12);
        ctx.lineTo(-r * 0.2, r * 0.55);
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
    }
  }

  /** Animated map hazards: Foundry 09 slag and flame vents. */
  private drawHazards(ctx: CanvasRenderingContext2D, front: boolean) {
    const hz = MAPS[this.mapId].hazards;
    if (!hz) return;
    const slag = hz.slag ?? [];
    const vents = hz.vents ?? [];
    if (!slag.length && !vents.length) return;
    const t = this.time;
    const period = 6;
    const active = 0.85;
    const warnStart = period - 1.15;
    if (!front) {
      for (const strip of slag) {
        const w = strip.right - strip.left;
        // Warm glow on the wall and floor above the channel.
        const glow = ctx.createLinearGradient(0, FLOOR_Y - 78, 0, FLOOR_Y);
        glow.addColorStop(0, 'rgba(255,120,30,0)');
        glow.addColorStop(1, 'rgba(255,120,30,0.22)');
        ctx.fillStyle = glow;
        ctx.fillRect(strip.left - 26, FLOOR_Y - 78, w + 52, 78);
        // Molten strip.
        ctx.save();
        ctx.beginPath();
        ctx.rect(strip.left, FLOOR_Y - 15, w, 17);
        ctx.clip();
        const g = ctx.createLinearGradient(0, FLOOR_Y - 15, 0, FLOOR_Y + 2);
        g.addColorStop(0, '#ffd15c');
        g.addColorStop(0.35, '#ff8a2a');
        g.addColorStop(0.75, '#d94317');
        g.addColorStop(1, '#7a1d0c');
        ctx.fillStyle = g;
        ctx.fillRect(strip.left, FLOOR_Y - 15, w, 17);
        // Bright rolling bubbles.
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 9; i++) {
          const bx = strip.left + ((((i * 137 + t * (i % 2 === 0 ? 26 : -18) + 400) % w) + w) % w);
          const by = FLOOR_Y - 3 - ((i * 5.3 + t * 11 + 100) % 10);
          const br = 2.2 + ((i * 3.1 + t * 2.2) % 4.2);
          ctx.fillStyle = `rgba(255,236,170,${(0.35 + 0.3 * Math.sin(t * 3 + i)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        // Dark crust islands drifting in the flow.
        ctx.save();
        ctx.fillStyle = 'rgba(60,20,12,0.55)';
        for (let i = 0; i < 4; i++) {
          const cx = strip.left + ((((i * 67 + t * 6 + 30) % (w - 30)) + (w - 30)) % (w - 30)) + 15;
          ctx.beginPath();
          ctx.ellipse(cx, FLOOR_Y - 7 + Math.sin(t + i) * 1.5, 9 + i * 2, 2.6, 0, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
        // Bright wavy rim.
        ctx.save();
        ctx.strokeStyle = 'rgba(255,226,150,0.78)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let x = strip.left; x <= strip.right; x += 10) {
          const y = FLOOR_Y - 14 + Math.sin(x * 0.07 + t * 3.4) * 1.6 + Math.sin(x * 0.13 - t * 2.1) * 0.8;
          if (x === strip.left) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
        // Channel rims.
        ctx.strokeStyle = 'rgba(255,160,80,0.36)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(strip.left - 8, FLOOR_Y - 20, 8, 22);
        ctx.strokeRect(strip.right, FLOOR_Y - 20, 8, 22);
      }
      // Vent base glows and warning rings.
      for (let i = 0; i < vents.length; i++) {
        const vx = vents[i];
        const cyc = (t + i * 2.1) % period;
        let intensity = 0.16;
        if (cyc < active) intensity = 1;
        else if (cyc > warnStart) {
          const wkWarn = (cyc - warnStart) / (period - warnStart);
          intensity = 0.3 + 0.5 * wkWarn + 0.18 * Math.sin(t * 30);
        }
        const vr = 52 + (cyc < active ? 16 * Math.sin(t * 24) : 0);
        const g = ctx.createRadialGradient(vx, FLOOR_Y - 4, 2, vx, FLOOR_Y - 4, vr);
        g.addColorStop(0, `rgba(255,190,90,${(0.5 * Math.max(0, intensity)).toFixed(3)})`);
        g.addColorStop(0.5, `rgba(255,110,40,${(0.22 * Math.max(0, intensity)).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,80,20,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(vx, FLOOR_Y - 4, vr, vr * 0.4, 0, 0, TAU);
        ctx.fill();
        if (cyc > warnStart) {
          const wk = (cyc - warnStart) / (period - warnStart);
          ctx.save();
          ctx.strokeStyle = `rgba(255,176,96,${(0.35 + 0.45 * wk).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = -t * 34;
          ctx.beginPath();
          ctx.ellipse(vx, FLOOR_Y - 5, 28 + (1 - wk) * 14, 8, 0, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      }
      return;
    }

    // Front pass: additive heat glow, vent warning flicker and live flame columns.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const strip of slag) {
      const g = ctx.createLinearGradient(0, FLOOR_Y - 64, 0, FLOOR_Y);
      g.addColorStop(0, 'rgba(255,110,30,0)');
      g.addColorStop(1, `rgba(255,130,40,${(0.14 + 0.04 * Math.sin(t * 3.2)).toFixed(3)})`);
      ctx.fillStyle = g;
      ctx.fillRect(strip.left - 10, FLOOR_Y - 64, strip.right - strip.left + 20, 64);
    }
    for (let i = 0; i < vents.length; i++) {
      const vx = vents[i];
      const cyc = (t + i * 2.1) % period;
      if (cyc < active) {
        const k = cyc / active;
        const fade = Math.sin(Math.min(1, k) * Math.PI) * 0.55 + 0.45;
        const reach = 330 * (0.72 + 0.28 * Math.min(1, k * 3));
        const sway = Math.sin(t * 21 + i * 2.2) * 9;
        const flameShape = (half: number, height: number, topW: number, fill: string | CanvasGradient) => {
          ctx.beginPath();
          ctx.moveTo(vx - half, FLOOR_Y + 2);
          ctx.bezierCurveTo(vx - half * 1.1, FLOOR_Y - height * 0.35, vx - topW + sway * 0.4, FLOOR_Y - height * 0.72, vx + sway, FLOOR_Y - height);
          ctx.bezierCurveTo(vx + topW + sway * 0.6, FLOOR_Y - height * 0.68, vx + half * 1.1, FLOOR_Y - height * 0.3, vx + half, FLOOR_Y + 2);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        };
        const gOuter = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y - reach);
        gOuter.addColorStop(0, `rgba(255,220,130,${(0.75 * fade).toFixed(3)})`);
        gOuter.addColorStop(0.28, `rgba(255,150,60,${(0.6 * fade).toFixed(3)})`);
        gOuter.addColorStop(0.7, `rgba(255,90,30,${(0.34 * fade).toFixed(3)})`);
        gOuter.addColorStop(1, 'rgba(255,60,20,0)');
        flameShape(26, reach, 22, gOuter);
        const gMid = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y - reach * 0.8);
        gMid.addColorStop(0, `rgba(255,250,225,${(0.85 * fade).toFixed(3)})`);
        gMid.addColorStop(0.4, `rgba(255,205,95,${(0.7 * fade).toFixed(3)})`);
        gMid.addColorStop(1, 'rgba(255,130,40,0)');
        flameShape(15, reach * 0.8, 12, gMid);
        const gCore = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y - reach * 0.5);
        gCore.addColorStop(0, `rgba(255,255,245,${(0.9 * fade).toFixed(3)})`);
        gCore.addColorStop(1, 'rgba(255,235,170,0)');
        flameShape(7, reach * 0.52, 5, gCore);
      } else if (cyc > warnStart) {
        const wk = (cyc - warnStart) / (period - warnStart);
        const pulse = 0.35 + 0.65 * wk + 0.2 * Math.sin(t * 26);
        const g = ctx.createRadialGradient(vx, FLOOR_Y - 6, 0, vx, FLOOR_Y - 6, 30 + 22 * wk);
        g.addColorStop(0, `rgba(255,190,100,${(Math.max(0, pulse) * 0.6).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255,90,30,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(vx, FLOOR_Y - 6, 34 + 26 * wk, 12 + 8 * wk, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Cryo Vault freezing vents: warning rings, then tall columns of icy mist. */
  private drawCryoHazards(ctx: CanvasRenderingContext2D, front: boolean) {
    const vents = MAPS[this.mapId].hazards?.cryoVents;
    if (!vents?.length) return;
    const t = this.time;
    const warnStart = CRYO_PERIOD - 1.3;
    if (!front) {
      for (let i = 0; i < vents.length; i++) {
        const vx = vents[i];
        const cyc = (t + i * 2.4) % CRYO_PERIOD;
        const active = cyc < CRYO_ACTIVE;
        const screenMult = active ? 1.25 : cyc > warnStart ? 0.8 : 0.5;
        const vr = 46 + (active ? 12 * Math.sin(t * 22) : 0);
        const g = ctx.createRadialGradient(vx, FLOOR_Y - 4, 2, vx, FLOOR_Y - 4, vr + 14);
        if (active) {
          g.addColorStop(0, `rgba(205,246,255,${(0.46 * screenMult).toFixed(3)})`);
          g.addColorStop(0.5, 'rgba(110,205,255,0.22)');
          g.addColorStop(1, 'rgba(80,170,250,0)');
        } else {
          g.addColorStop(0, `rgba(130,215,255,${(0.24 * screenMult).toFixed(3)})`);
          g.addColorStop(1, 'rgba(90,170,240,0)');
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(vx, FLOOR_Y - 4, vr + 14, (vr + 14) * 0.4, 0, 0, TAU);
        ctx.fill();
        if (cyc > warnStart) {
          const wk = (cyc - warnStart) / (CRYO_PERIOD - warnStart);
          ctx.save();
          ctx.strokeStyle = active
            ? `rgba(215,246,255,${(0.55 + 0.35 * Math.sin(t * 18)).toFixed(3)})`
            : `rgba(160,225,255,${(0.32 + 0.45 * wk).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.setLineDash([6, 6]);
          ctx.lineDashOffset = t * 26;
          ctx.beginPath();
          ctx.ellipse(vx, FLOOR_Y - 5, 30 + (1 - wk) * 14, 8.5, 0, 0, TAU);
          ctx.stroke();
          ctx.restore();
        }
      }
      return;
    }

    // Front pass: additive icy columns and cold haze.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < vents.length; i++) {
      const vx = vents[i];
      const cyc = (t + i * 2.4) % CRYO_PERIOD;
      if (cyc < CRYO_ACTIVE) {
        const k = cyc / CRYO_ACTIVE;
        const fade = Math.sin(Math.min(1, k) * Math.PI) * 0.45 + 0.55;
        const reach = 332 * (0.72 + 0.28 * Math.min(1, k * 3));
        const sway = Math.sin(t * 17 + i * 2.2) * 7;
        const plume = (half: number, height: number, topW: number, fill: string | CanvasGradient) => {
          ctx.beginPath();
          ctx.moveTo(vx - half, FLOOR_Y + 2);
          ctx.bezierCurveTo(vx - half * 1.25, FLOOR_Y - height * 0.3, vx - topW + sway * 0.5, FLOOR_Y - height * 0.7, vx + sway, FLOOR_Y - height);
          ctx.bezierCurveTo(vx + topW + sway * 0.6, FLOOR_Y - height * 0.66, vx + half * 1.2, FLOOR_Y - height * 0.28, vx + half, FLOOR_Y + 2);
          ctx.closePath();
          ctx.fillStyle = fill;
          ctx.fill();
        };
        const gOuter = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y - reach);
        gOuter.addColorStop(0, `rgba(140,210,255,${(0.5 * fade).toFixed(3)})`);
        gOuter.addColorStop(0.3, `rgba(90,165,250,${(0.32 * fade).toFixed(3)})`);
        gOuter.addColorStop(0.72, `rgba(70,130,240,${(0.16 * fade).toFixed(3)})`);
        gOuter.addColorStop(1, 'rgba(70,120,240,0)');
        plume(30, reach, 26, gOuter);
        const gMid = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y - reach * 0.82);
        gMid.addColorStop(0, `rgba(225,248,255,${(0.62 * fade).toFixed(3)})`);
        gMid.addColorStop(0.4, `rgba(150,222,255,${(0.4 * fade).toFixed(3)})`);
        gMid.addColorStop(1, 'rgba(100,180,250,0)');
        plume(17, reach * 0.82, 14, gMid);
        const gCore = ctx.createLinearGradient(0, FLOOR_Y, 0, FLOOR_Y - reach * 0.54);
        gCore.addColorStop(0, `rgba(255,255,255,${(0.82 * fade).toFixed(3)})`);
        gCore.addColorStop(1, 'rgba(210,244,255,0)');
        plume(8, reach * 0.54, 6, gCore);
      } else if (cyc > warnStart) {
        const wk = (cyc - warnStart) / (CRYO_PERIOD - warnStart);
        const pulse = 0.35 + 0.65 * wk + 0.18 * Math.sin(t * 24);
        const g = ctx.createRadialGradient(vx, FLOOR_Y - 6, 0, vx, FLOOR_Y - 6, 30 + 22 * wk);
        g.addColorStop(0, `rgba(150,225,255,${(Math.max(0, pulse) * 0.46).toFixed(3)})`);
        g.addColorStop(1, 'rgba(80,160,250,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(vx, FLOOR_Y - 6, 34 + 26 * wk, 12 + 8 * wk, 0, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  /** Shock grates (Assembly 01) and sludge strips (Sump 13): back pass = floor hardware, front pass = glow and arcs. */
  private drawShockSludge(ctx: CanvasRenderingContext2D, front: boolean) {
    const hz = MAPS[this.mapId].hazards;
    if (!hz) return;
    const shock = hz.shock ?? [];
    for (let i = 0; i < shock.length; i++) {
      const s = shock[i];
      const w = s.right - s.left;
      const cyc = (this.time + i * 1.4) % SHOCK_PERIOD;
      const active = cyc < SHOCK_ACTIVE;
      const warn = cyc > SHOCK_PERIOD - 0.9;
      if (!front) {
        ctx.save();
        ctx.fillStyle = '#232d3a';
        ctx.fillRect(s.left, FLOOR_Y - 4, w, 12);
        ctx.strokeStyle = 'rgba(8,12,18,0.85)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(s.left + 0.5, FLOOR_Y - 3.5, w - 1, 11);
        ctx.fillStyle = '#d9a227';
        for (let gx = s.left + 6; gx < s.right - 6; gx += 18) {
          ctx.fillRect(gx, FLOOR_Y - 2, 9, 8);
          ctx.fillStyle = 'rgba(10,14,20,0.55)';
          ctx.fillRect(gx + 4, FLOOR_Y - 2, 2, 8);
          ctx.fillStyle = '#d9a227';
        }
        ctx.fillStyle = '#374658';
        ctx.fillRect(s.left - 4, FLOOR_Y - 9, 8, 18);
        ctx.fillRect(s.right - 4, FLOOR_Y - 9, 8, 18);
        ctx.restore();
      } else if (active || warn) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const pulse = active ? 0.75 + 0.25 * Math.sin(this.time * 70) : 0.22 + 0.18 * Math.sin(this.time * 22);
        const g = ctx.createLinearGradient(0, FLOOR_Y - 34, 0, FLOOR_Y + 8);
        g.addColorStop(0, 'rgba(120,200,255,0)');
        g.addColorStop(1, `rgba(140,220,255,${(0.34 * pulse).toFixed(3)})`);
        ctx.fillStyle = g;
        ctx.fillRect(s.left - 8, FLOOR_Y - 34, w + 16, 42);
        if (active) {
          ctx.strokeStyle = `rgba(190,238,255,${(0.85 * pulse).toFixed(3)})`;
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          const arcs = Math.max(2, Math.round(w / 56));
          for (let k = 0; k < arcs; k++) {
            const x0 = s.left + 8 + ((k + 0.5) / arcs) * (w - 16);
            ctx.beginPath();
            ctx.moveTo(x0, FLOOR_Y - 4);
            const segs = 4;
            for (let q = 1; q <= segs; q++) {
              const yy = FLOOR_Y - 4 - (q / segs) * rand(12, 30);
              const xx = x0 + rand(-14, 14) * (1 - q / (segs + 1));
              ctx.lineTo(xx, yy);
            }
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
    const sludge = hz.sludge ?? [];
    const glow = 0.7 + 0.3 * Math.sin(this.time * 3.4);
    for (const s of sludge) {
      const w = s.right - s.left;
      if (!front) {
        ctx.save();
        ctx.fillStyle = '#1f3518';
        ctx.fillRect(s.left, FLOOR_Y - 5, w, 13);
        ctx.fillStyle = '#6fbf3a';
        ctx.fillRect(s.left + 3, FLOOR_Y - 4, w - 6, 5);
        ctx.fillStyle = 'rgba(190,255,120,0.55)';
        for (let bx = s.left + 14; bx < s.right - 10; bx += 34) {
          const ph = Math.sin(this.time * 2.6 + bx * 0.07);
          ctx.beginPath();
          ctx.ellipse(bx + ph * 5, FLOOR_Y - 1.5, 5 + ph * 1.5, 2.2, 0, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = '#2e2a22';
        ctx.fillRect(s.left - 3, FLOOR_Y - 8, 6, 16);
        ctx.fillRect(s.right - 3, FLOOR_Y - 8, 6, 16);
        ctx.restore();
      } else {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createLinearGradient(0, FLOOR_Y - 46, 0, FLOOR_Y + 8);
        g.addColorStop(0, 'rgba(120,220,70,0)');
        g.addColorStop(1, `rgba(130,235,80,${(0.3 * glow).toFixed(3)})`);
        ctx.fillStyle = g;
        ctx.fillRect(s.left, FLOOR_Y - 46, w, 54);
        ctx.restore();
      }
    }
  }

  private drawWorldOverlays(ctx: CanvasRenderingContext2D) {
    if (this.tool.id === 'ripper' && this.primaryDown && !this.paused) {
      const cx = clamp(this.mouse.wx, CHAMBER.left + 12, CHAMBER.right - 12);
      const cy = clamp(this.mouse.wy, CHAMBER.top + 12, FLOOR_Y - 10);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(this.time * 22);
      ctx.strokeStyle = 'rgba(255,190,120,0.55)';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, 58, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,232,200,0.85)';
      ctx.lineWidth = 3;
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
        ctx.lineTo(Math.cos(a + 0.18) * 56, Math.sin(a + 0.18) * 56);
        ctx.stroke();
      }
      ctx.restore();
    }
    const tool = this.tool;
    const p = { x: this.mouse.wx, y: this.mouse.wy };
    const blocking = document.body.classList.contains('ui-blocking');
    const showCursorFx = this.mouse.inside && !this.paused && !blocking;
    const muzzle = this.getMuzzle();

    if (showCursorFx || (this.primaryDown && (tool.id === 'vortex' || tool.id === 'repulsor'))) {
      if (tool.id === 'hammer') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,196,100,0.36)';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([9, 9]);
        ctx.lineDashOffset = -this.time * 22;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 92, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (tool.id === 'punch') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,214,150,0.4)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 7]);
        ctx.lineDashOffset = -this.time * 20;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 68, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (tool.id === 'vortex') this.drawVortexFx(ctx, p, this.primaryDown);
      if (tool.id === 'repulsor') this.drawRepulsorFx(ctx, p, this.primaryDown);
      if (tool.id === 'spawn' && showCursorFx) this.drawSpawnGhost(ctx, p);
      if (tool.id === 'meteor') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,170,95,0.28)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 12]);
        ctx.lineDashOffset = -this.time * 24;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 255, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (tool.id === 'mine') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,130,100,0.26)';
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 7]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 58, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      if (this.grab) {
        // Spring line: shows what is held and how far the cursor has pulled it.
        const gb = this.grab.body;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,198,105,0.55)';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 6]);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(gb.position.x, gb.position.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(255,214,150,0.95)';
        ctx.beginPath();
        ctx.arc(gb.position.x, gb.position.y, 3.4, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      if (showCursorFx && (tool.id === 'grab' || tool.id === 'erase') && this.hoverBody) {
        this.drawBodyHighlight(ctx, this.hoverBody, tool.id === 'erase' ? 'rgba(255,124,106,0.95)' : 'rgba(255,198,105,0.95)');
      }
      if (showCursorFx && tool.id === 'clone' && this.hoverBody && getMeta(this.hoverBody)?.type === 'part') {
        this.drawBodyHighlight(ctx, this.hoverBody, 'rgba(120,244,214,0.95)');
      }
      if (showCursorFx && (tool.gun || tool.id === 'cluster')) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.lineWidth = 2;
        ctx.setLineDash([2, 11]);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(muzzle.x + this.aimDir.x * 12, muzzle.y + this.aimDir.y * 12);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        ctx.restore();
      }
      if (showCursorFx && tool.id === 'railgun') {
        const ch = this.charge;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(130,220,255,${(0.18 + ch * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.4 + ch * 1.8;
        ctx.setLineDash([10, 8]);
        ctx.lineDashOffset = -this.time * 44;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(muzzle.x + this.aimDir.x * 12, muzzle.y + this.aimDir.y * 12);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();
        if (ch > 0.02) {
          const gx = muzzle.x + this.aimDir.x * 20;
          const gy = muzzle.y + this.aimDir.y * 20;
          const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 8 + 24 * ch);
          gg.addColorStop(0, `rgba(235,250,255,${(0.75 * ch).toFixed(3)})`);
          gg.addColorStop(0.4, `rgba(120,215,255,${(0.5 * ch).toFixed(3)})`);
          gg.addColorStop(1, 'rgba(70,150,255,0)');
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(gx, gy, 8 + 24 * ch, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    if (tool.id === 'freeze' && this.freezeBeam) {
      const b = this.freezeBeam;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(80,190,255,0.22)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(150,232,255,0.72)';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(246,253,255,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(b.x1, b.y1);
      ctx.lineTo(b.x2, b.y2);
      ctx.stroke();
      const eg = ctx.createRadialGradient(b.x2, b.y2, 0, b.x2, b.y2, 28);
      eg.addColorStop(0, 'rgba(214,247,255,0.85)');
      eg.addColorStop(1, 'rgba(90,200,255,0)');
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(b.x2, b.y2, 28, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    if (tool.id === 'heal' && this.primaryDown) {
      const healed = this.healTarget?.parts.find((part) => part.kind === 'torso' && !part.detached);
      const hx = healed ? healed.body.position.x : p.x;
      const hy = healed ? healed.body.position.y : p.y;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(80,230,160,0.2)';
      ctx.lineWidth = 16;
      ctx.beginPath();
      ctx.moveTo(muzzle.x, muzzle.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(125,242,186,0.7)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(muzzle.x, muzzle.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(244,255,248,0.95)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(muzzle.x, muzzle.y);
      ctx.lineTo(hx, hy);
      ctx.stroke();
      ctx.restore();
    }

    if (this.healTarget) {
      const torso = this.healTarget.parts.find((part) => part.kind === 'torso' && !part.detached);
      if (torso) this.drawBodyHighlight(ctx, torso.body, 'rgba(120,244,184,0.95)');
    }
  }

  private drawClusterShells(ctx: CanvasRenderingContext2D) {
    for (const c of this.clusterShells) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.angle);
      // Exhaust glow.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(-10, 0, 0, -10, 0, 20);
      glow.addColorStop(0, 'rgba(255,244,200,0.9)');
      glow.addColorStop(0.4, 'rgba(255,170,70,0.65)');
      glow.addColorStop(1, 'rgba(255,90,20,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(-10, 0, 20, 0, TAU);
      ctx.fill();
      ctx.restore();
      // Fat shell body.
      const bg = ctx.createLinearGradient(0, -6.5, 0, 6.5);
      bg.addColorStop(0, '#d6dde8');
      bg.addColorStop(0.45, '#5d6c82');
      bg.addColorStop(1, '#1a222d');
      ctx.fillStyle = bg;
      roundRectPath(ctx, -11, -6.2, 22, 12.4, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(5,8,12,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      // Orange warhead.
      const wg = ctx.createLinearGradient(0, -6, 0, 6);
      wg.addColorStop(0, '#ffe0a8');
      wg.addColorStop(0.5, '#f09a3a');
      wg.addColorStop(1, '#8a4512');
      ctx.fillStyle = wg;
      ctx.beginPath();
      ctx.moveTo(6, -6.2);
      ctx.quadraticCurveTo(15, -4.4, 19, 0);
      ctx.quadraticCurveTo(15, 4.4, 6, 6.2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(40,16,4,0.85)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // Band and cluster dots.
      ctx.fillStyle = '#1c2532';
      roundRectPath(ctx, -2, -6.2, 3.2, 12.4, 1);
      ctx.fill();
      ctx.fillStyle = '#ffcf7a';
      for (const fx of [2, 4.6]) {
        ctx.beginPath();
        ctx.arc(fx, 0, 1.15, 0, TAU);
        ctx.fill();
      }
      // Tail.
      ctx.fillStyle = '#b5552c';
      ctx.beginPath();
      ctx.moveTo(-11, -4);
      ctx.lineTo(-16, -6.6);
      ctx.lineTo(-16, 6.6);
      ctx.lineTo(-11, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /** Comic impact frame: white flash, radial speed lines and a burst star at the hit. */
  private drawImpactFrame(ctx: CanvasRenderingContext2D) {
    const f = this.impactFrame;
    if (!f) return;
    const { w, h, dpr } = this.view;
    const t = clamp(1 - f.timer / f.duration, 0, 1);
    const flash = clamp(1 - t / 0.32, 0, 1);
    const alpha = Math.min(clamp(t / 0.07, 0, 1), clamp((1 - t) / 0.42, 0, 1));
    if (alpha <= 0.005) return;
    const sc = this.worldToScreen(f.x, f.y);
    const cx = sc.x + this.shakeX * this.scale;
    const cy = sc.y + this.shakeY * this.scale;
    const rnd = (i: number) => {
      const v = Math.sin(f.seed * 12.9898 + i * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // White flash over the whole screen, plus red/cyan split bars for a punch.
    ctx.fillStyle = `rgba(255,252,240,${(0.5 * f.power * flash).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
    if (f.power >= 1.05 && flash > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(255,70,90,${(0.16 * f.power * flash).toFixed(3)})`;
      ctx.fillRect(0, 0, w * 0.5, h);
      ctx.fillStyle = `rgba(70,220,255,${(0.16 * f.power * flash).toFixed(3)})`;
      ctx.fillRect(w * 0.5, 0, w * 0.5, h);
      ctx.globalCompositeOperation = 'source-over';
    }
    // Vignette pulse around the edges.
    const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.32, cx, cy, Math.hypot(w, h) * 0.62);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, `rgba(4,6,10,${(0.42 * alpha * f.power).toFixed(3)})`);
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);

    // Manga speed lines around the hit point.
    ctx.lineCap = 'round';
    const maxR = Math.hypot(w, h) * 0.62;
    const innerR = (Math.min(w, h) * 0.32 + 90 * (1 - alpha)) * (0.9 + 0.1 * f.power);
    for (let i = 0; i < 26; i++) {
      const ang = (i / 26) * Math.PI * 2 + (rnd(i) - 0.5) * 0.18 + 0.08;
      const r0 = innerR * (0.82 + rnd(i + 40) * 0.5);
      const r1 = maxR * (1.05 + rnd(i + 80) * 0.25);
      ctx.strokeStyle =
        i % 2 === 0
          ? `rgba(8,10,14,${(0.62 * alpha).toFixed(3)})`
          : `rgba(255,250,235,${(0.52 * alpha).toFixed(3)})`;
      ctx.lineWidth = 1.6 + rnd(i + 7) * 5.2 * f.power;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
      ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
      ctx.stroke();
    }

    // Shock rings and halftone dots flying out from the burst.
    const ringP = clamp(t / 0.55, 0, 1);
    const ringR = (34 + 250 * f.power) * ringP;
    ctx.save();
    ctx.globalAlpha = alpha * (1 - ringP * 0.85);
    ctx.strokeStyle = '#fff4cc';
    ctx.lineWidth = (13 - 9 * ringP) * f.power;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = `rgba(255,170,80,${(0.7 * alpha * (1 - ringP)).toFixed(3)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(cx, cy, ringR * 1.18, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(20,23,29,0.85)';
    for (let i = 0; i < 22; i++) {
      const a = rnd(i + 120) * TAU;
      const rr2 = ringR * (0.86 + rnd(i + 140) * 0.24);
      const dr = (2 + rnd(i + 160) * 3.5) * (1 - ringP * 0.5) * f.power;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2, dr, 0, TAU);
      ctx.fill();
    }
    ctx.restore();

    // Comic burst star.
    const spikes = 12;
    const grow = 0.7 + 0.3 * (1 - Math.pow(1 - clamp(t / 0.16, 0, 1), 3));
    const R = (48 + 26 * f.power) * grow;
    const rot = rnd(3) * Math.PI;
    const star = (scale: number) => {
      ctx.beginPath();
      for (let i = 0; i < spikes * 2; i++) {
        const ang = rot + (i / (spikes * 2)) * Math.PI * 2;
        const rr = i % 2 === 0 ? scale * (0.86 + rnd(i + 11) * 0.22) : scale * (0.42 + rnd(i + 23) * 0.1);
        const px = cx + Math.cos(ang) * rr;
        const py = cy + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
    };
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'miter';
    star(R * 1.18);
    ctx.fillStyle = 'rgba(10,12,16,0.94)';
    ctx.fill();
    star(R);
    ctx.fillStyle = '#fff3c4';
    ctx.fill();
    star(R * 0.8);
    ctx.fillStyle = '#ffd166';
    ctx.fill();
    ctx.strokeStyle = '#14171d';
    ctx.lineWidth = 2 + 1.3 * f.power;
    star(R);
    ctx.stroke();
    ctx.strokeStyle = '#14171d';
    ctx.lineWidth = 2.4;
    star(R * 0.8);
    ctx.stroke();
    // Hot core dot.
    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.arc(cx, cy, R * 0.17, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Comic sound-effect word punched beside the burst on heavy hits.
    if (f.word) {
      const pop = clamp(t / 0.12, 0, 1);
      const back = 1 + 0.35 * (1 - pop) + 0.12 * Math.sin(t * 22);
      const wx = clamp(cx + R * 1.1 + 56, 96, w - 96);
      const wy = clamp(cy - R * 1.0 - 34, 58, h - 58);
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(-0.14 + Math.sin(f.seed) * 0.05);
      ctx.scale(back, back);
      ctx.transform(1, 0, -0.18, 1, 0, 0);
      ctx.font = '800 58px "Barlow Condensed", "Inter Variable", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#12151b';
      ctx.strokeText(f.word, 0, 0);
      ctx.fillStyle = '#14171d';
      ctx.fillText(f.word, 4, 4);
      ctx.fillStyle = '#ffe27a';
      ctx.fillText(f.word, 0, 0);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#fff7dc';
      ctx.strokeText(f.word, 0, 0);
      ctx.strokeStyle = 'rgba(20,23,29,0.9)';
      ctx.lineWidth = 4;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-124 - i * 26, -17 + i * 17);
        ctx.lineTo(-72 - i * 20, -17 + i * 17);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /** Sky Lance: charge designator, then a heavy pillar of light with a ground flare. */
  private drawSkyLance(ctx: CanvasRenderingContext2D) {
    if (this.lanceCharge <= 0.01 && !this.lanceFiring) return;
    const x = this.lanceX();
    const y = this.lanceY(x);
    ctx.save();
    if (!this.lanceFiring) {
      const k = this.lanceCharge;
      ctx.globalAlpha = 0.35 + 0.5 * k;
      ctx.strokeStyle = '#ffd36a';
      ctx.lineWidth = 1.5 + 2 * k;
      ctx.setLineDash([10, 9]);
      ctx.lineDashOffset = -this.time * 90;
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#ffe6a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 22 + 16 * k, this.time * 3, this.time * 3 + Math.PI * 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 8 + 8 * k, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,211,106,${0.3 + 0.6 * k})`;
      ctx.beginPath();
      ctx.arc(x, y, 4 + 5 * k, 0, TAU);
      ctx.fill();
      ctx.restore();
      return;
    }
    const flick = 0.88 + Math.sin(this.time * 47) * 0.06 + Math.sin(this.time * 83) * 0.05;
    ctx.globalCompositeOperation = 'lighter';
    const beam = (w: number, color: string, alpha: number) => {
      const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.32, color);
      g.addColorStop(0.5, color);
      g.addColorStop(0.68, color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = alpha;
      ctx.fillStyle = g;
      ctx.fillRect(x - w, -40, w * 2, y + 40);
    };
    beam(64 * flick, 'rgba(255,160,60,0.55)', 0.42);
    beam(30 * flick, 'rgba(255,214,120,0.9)', 0.8);
    beam(11 * flick, 'rgba(255,255,240,1)', 0.95);
    ctx.globalAlpha = 1;
    const flare = ctx.createRadialGradient(x, y, 2, x, y, 96 * flick);
    flare.addColorStop(0, 'rgba(255,255,240,0.95)');
    flare.addColorStop(0.3, 'rgba(255,214,120,0.7)');
    flare.addColorStop(0.65, 'rgba(255,140,50,0.28)');
    flare.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = flare;
    ctx.beginPath();
    ctx.ellipse(x, y, 96 * flick, 66 * flick, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,235,190,0.8)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const r = (i / 7) * TAU + this.time * 5;
      const rr2 = 26 + 12 * Math.sin(this.time * 13 + i);
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(r) * rr2, y + Math.sin(r) * (rr2 * 0.5));
      ctx.lineTo(x + Math.cos(r) * rr2 * 1.9, y + Math.sin(r) * rr2 * 0.9 - 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawTurrets(ctx: CanvasRenderingContext2D) {
    for (const t of this.turrets) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath();
      ctx.ellipse(0, 2, 24, 6, 0, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#2b3646';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(-16, 0);
      ctx.moveTo(0, -14);
      ctx.lineTo(16, 0);
      ctx.moveTo(0, -14);
      ctx.lineTo(0, 0);
      ctx.stroke();
      const dying = t.life < 2.5 && Math.sin(t.age * 24) > 0;
      ctx.fillStyle = dying ? '#7a3a3a' : '#33445a';
      ctx.beginPath();
      ctx.roundRect(-11, -30, 22, 18, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,10,16,0.9)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = '#7ff0d4';
      ctx.fillRect(-6, -24, 12, 3);
      ctx.translate(0, -30);
      ctx.rotate(t.angle);
      ctx.fillStyle = '#3d4e63';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, TAU);
      ctx.fill();
      ctx.stroke();
      const rec = t.recoil * 5;
      ctx.fillStyle = '#7d90a8';
      ctx.beginPath();
      ctx.roundRect(4 - rec, -4, 24, 8, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b8fff0';
      ctx.beginPath();
      ctx.arc(-1, 0, 3.2, 0, TAU);
      ctx.fill();
      if (t.flash > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(30 - rec, 0, 0, 30 - rec, 0, 22);
        fg.addColorStop(0, 'rgba(255,255,235,0.95)');
        fg.addColorStop(0.4, 'rgba(127,240,212,0.7)');
        fg.addColorStop(1, 'rgba(127,240,212,0)');
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(30 - rec, 0, 22, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      const k = clamp(t.life / t.maxLife, 0, 1);
      ctx.save();
      ctx.strokeStyle = 'rgba(127,240,212,0.75)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(t.x, t.y - 12, 26, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBoomerangs(ctx: CanvasRenderingContext2D) {
    for (const b of this.boomerangs) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.spin);
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 40);
      glow.addColorStop(0, 'rgba(255,180,90,0.5)');
      glow.addColorStop(1, 'rgba(255,140,50,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, 40, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 3; i++) {
        ctx.save();
        ctx.rotate((i / 3) * TAU);
        const bg = ctx.createLinearGradient(0, 0, 34, 0);
        bg.addColorStop(0, '#ffd27a');
        bg.addColorStop(0.6, '#f59a2e');
        bg.addColorStop(1, '#ffcf7a');
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.moveTo(6, -7);
        ctx.quadraticCurveTo(26, -16, 40, -4);
        ctx.quadraticCurveTo(28, 2, 34, 12);
        ctx.quadraticCurveTo(18, 8, 6, 7);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(40,20,6,0.85)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = '#2a1a0c';
      ctx.beginPath();
      ctx.arc(0, 0, 6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath();
      ctx.arc(0, 0, 2.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawSwarms(ctx: CanvasRenderingContext2D) {
    for (const s of this.swarms) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.angle);
      ctx.globalCompositeOperation = 'lighter';
      const tg = ctx.createRadialGradient(-10, 0, 0, -10, 0, 22);
      tg.addColorStop(0, 'rgba(255,170,90,0.8)');
      tg.addColorStop(1, 'rgba(255,120,50,0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(-10, 0, 22, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#e8eef5';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-6, -4.5);
      ctx.lineTo(-3, 0);
      ctx.lineTo(-6, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,20,14,0.9)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#ff7a3c';
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.lineTo(-13, -7);
      ctx.lineTo(-9, 0);
      ctx.lineTo(-13, 7);
      ctx.lineTo(-6, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  /** Comic emotes over heads: "!" for panic and sweat drops for a blast flinch. */
  private drawEmotes(ctx: CanvasRenderingContext2D) {
    if (document.body.classList.contains('ui-blocking')) return;
    ctx.save();
    ctx.setTransform(this.view.dpr, 0, 0, this.view.dpr, 0, 0);
    for (const rd of this.subjects) {
      if (rd.removed || !rd.alive) continue;
      const level = Math.max(rd.dread, rd.panic > 0 ? 0.55 : 0, rd.witness > 0 ? 0.7 : 0);
      if (level < 0.3) continue;
      const head = rd.parts.find((p) => p.kind === 'head' && !p.detached);
      if (!head) continue;
      const sc = this.worldToScreen(head.body.position.x, head.body.position.y);
      const x = sc.x + this.shakeX * this.scale + 20 * rd.scale;
      const topY = sc.y + this.shakeY * this.scale - 34 * rd.scale - Math.abs(Math.sin(this.time * 7 + rd.id)) * 5 * level;
      const size = (12 + 5 * level) * clamp(rd.scale, 0.8, 1.6);
      if (rd.flinch > 0.3) {
        ctx.fillStyle = `rgba(140,220,255,${(clamp(rd.flinch, 0, 1) * 0.9).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(x + 16, topY + 6);
        ctx.quadraticCurveTo(x + 22, topY + 15, x + 16, topY + 18);
        ctx.quadraticCurveTo(x + 10, topY + 15, x + 16, topY + 6);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(x, topY);
      ctx.rotate(0.16 * Math.sin(this.time * 9 + rd.id * 2));
      ctx.font = `800 ${Math.round(size + 12)}px "Barlow Condensed", "Inter Variable", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(10,8,10,0.92)';
      const text = level > 0.85 ? '!!' : '!';
      ctx.strokeText(text, 0, 0);
      ctx.fillStyle = level > 0.85 ? '#ff5f5f' : '#ffd166';
      ctx.fillText(text, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  private drawReticle(ctx: CanvasRenderingContext2D) {
    if (!this.mouse.inside || this.paused || document.body.classList.contains('ui-blocking')) return;
    const x = this.mouse.sx;
    const y = this.mouse.sy;
    if (x < 0 || y < 0 || x > this.view.w || y > this.view.h) return;
    const id = this.tool.id;
    const t = this.time;
    const accent: Record<string, string> = {
      heal: '#7cf0ba',
      erase: '#ff8d7a',
      freeze: '#93e9ff',
      flame: '#ffb45c',
      hammer: '#ffc46a',
      punch: '#ffcf8a',
      vortex: '#c8a8ff',
      repulsor: '#ffb0cc',
      emp: '#ffe27a',
      spawn: '#ffd590',
      grab: '#ffd590',
      minigun: '#ffd27a',
      railgun: '#8fdcff',
      rocket: '#ffae62',
      tesla: '#9fe6ff',
      cluster: '#ffc06b',
      clone: '#7ff0d4',
      mine: '#ff8d7a',
      meteor: '#ffb968',
    };
    const color = accent[id] ?? '#ffffff';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    const line = (ax: number, ay: number, bx: number, by: number) => {
      ctx.beginPath();
      ctx.moveTo(x + ax, y + ay);
      ctx.lineTo(x + bx, y + by);
      ctx.stroke();
    };

    if (id === 'heal') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.fillRect(x - 1.5, y - 5.5, 3, 11);
      ctx.fillRect(x - 5.5, y - 1.5, 11, 3);
    } else if (id === 'erase') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, 10, 0, TAU);
      ctx.stroke();
      line(-4, -4, 4, 4);
      line(4, -4, -4, 4);
    } else if (id === 'grab') {
      const hover = !!this.hoverBody;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, hover ? 11 : 8, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 1.8, 0, TAU);
      ctx.fill();
    } else if (id === 'spawn') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      line(0, -14, 0, -7);
      line(0, 7, 0, 14);
      line(-14, 0, -7, 0);
      line(7, 0, 14, 0);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 2.8, 0, TAU);
      ctx.fill();
    } else if (id === 'sword') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      line(-10, -10, -4, -4);
      line(10, -10, 4, -4);
      line(-10, 10, -4, 4);
      line(10, 10, 4, 4);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, TAU);
      ctx.fill();
    } else if (id === 'vortex') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 2; i++) {
        const a = t * 3.2 + i * Math.PI;
        ctx.beginPath();
        ctx.arc(x, y, 10, a, a + 1.9);
        ctx.stroke();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, TAU);
      ctx.fill();
    } else if (id === 'repulsor') {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + t * 0.8;
        line(Math.cos(a) * 12, Math.sin(a) * 12, Math.cos(a) * 16, Math.sin(a) * 16);
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 2, 0, TAU);
      ctx.fill();
    } else {
      const gap = 7 + this.crosshairKick * 6;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.1;
      line(0, -gap - 6, 0, -gap);
      line(0, gap, 0, gap + 6);
      line(-gap - 6, 0, -gap, 0);
      line(gap, 0, gap + 6, 0);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, TAU);
      ctx.fill();
      if (id === 'freeze') {
        ctx.strokeStyle = 'rgba(147,233,255,0.55)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, 15, 0, TAU);
        ctx.stroke();
      }
      if (this.fireCooldown > 0 && (this.tool.gun || id === 'cluster' || id === 'meteor' || id === 'clone')) {
        const maxCd = this.tool.gun ? this.tool.gun.cooldown : id === 'meteor' ? 1.5 : id === 'clone' ? 0.55 : 1.3;
        const k = clamp(1 - this.fireCooldown / maxCd, 0, 1);
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 18, -Math.PI / 2, -Math.PI / 2 + TAU * k);
        ctx.stroke();
      }
      if (id === 'railgun' && this.primaryDown && this.charge > 0.01 && this.fireCooldown <= 0) {
        ctx.strokeStyle = '#9fe4ff';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(x, y, 21, -Math.PI / 2, -Math.PI / 2 + TAU * this.charge);
        ctx.stroke();
      }
      if (id === 'minigun' && this.spin > 0.02) {
        const max = 0.2;
        ctx.strokeStyle = `rgba(255,204,120,${(0.35 + this.spin * 0.55).toFixed(3)})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const k = id === 'minigun' ? clamp(1 - this.fireCooldown / max, 0, 1) : 0;
        ctx.arc(x, y, 19, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(Math.max(k, this.spin > 0.6 ? 1 : this.spin), 0, 1));
        ctx.stroke();
      }
    }
    if (this.fireCooldown > 0 && (id === 'hammer' || id === 'sword' || id === 'grenade' || id === 'punch' || id === 'mine' || id === 'clone')) {
      const max = id === 'hammer' ? 0.44 : id === 'sword' ? 0.26 : id === 'punch' ? 0.2 : id === 'mine' ? 0.55 : id === 'clone' ? 0.55 : 0.3;
      const k = 1 - clamp(this.fireCooldown / max, 0, 1);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 16, -Math.PI / 2, -Math.PI / 2 + TAU * k);
      ctx.stroke();
    }
    if (this.hitMarker > 0) {
      const a = clamp(this.hitMarker / 0.16, 0, 1);
      ctx.globalAlpha = a;
      ctx.strokeStyle = '#ffd9a3';
      ctx.lineWidth = 2.4;
      line(-12, -12, -6, -6);
      line(12, -12, 6, -6);
      line(-12, 12, -6, 6);
      line(12, 12, 6, 6);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // -------------------------------------------------------------------------
  // Input
  // -------------------------------------------------------------------------

  private bindEvents() {
    window.addEventListener('resize', this.resize);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.canvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  private updateMouseFromEvent(e: MouseEvent) {
    const rect = this.canvas.getBoundingClientRect();
    this.mouse.sx = e.clientX - rect.left;
    this.mouse.sy = e.clientY - rect.top;
    const w = this.screenToWorld(this.mouse.sx, this.mouse.sy);
    this.mouse.wx = w.x;
    this.mouse.wy = w.y;
    // Track cursor speed for the fling on release.
    const now = performance.now();
    const pv = this.pointerVel;
    if (pv.lastT > 0) {
      const dtMs = now - pv.lastT;
      const mdx = w.x - pv.lastX;
      const mdy = w.y - pv.lastY;
      if ((mdx !== 0 || mdy !== 0) && dtMs >= 3 && dtMs <= 120) {
        const ivx = mdx / (dtMs / 1000);
        const ivy = mdy / (dtMs / 1000);
        pv.vx = pv.vx * 0.35 + ivx * 0.65;
        pv.vy = pv.vy * 0.35 + ivy * 0.65;
        pv.movedAt = now;
      } else if (dtMs > 120) {
        pv.vx = 0;
        pv.vy = 0;
      }
    }
    pv.lastX = w.x;
    pv.lastY = w.y;
    pv.lastT = now;
    if (this.paused) this.pausedDirty = true;
  }

  private onContextMenu = (e: Event) => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent) => {
    this.updateMouseFromEvent(e);
    // Start each press with no cursor speed, so only a fresh flick flings.
    this.pointerVel.vx = 0;
    this.pointerVel.vy = 0;
    this.pointerVel.movedAt = 0;
    this.pointerVel.lastT = 0;
    const panButton = e.button === 1 || e.button === 2 || (e.button === 0 && this.keys.space && e.pointerType !== 'touch');
    if (panButton) {
      e.preventDefault();
      // In 3D view the right button orbits the camera instead of panning.
      if (this.view3dOn && e.button === 2) {
        this.orbitDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
        return;
      }
      this.startPan(e);
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    this.audio.unlock();
    this.mouse.inside = true;
    if (this.paused || this.panning) return;
    this.onPrimaryDown();
  };

  private startPan(e: PointerEvent) {
    this.cancelPrimary();
    this.panning = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      camX: this.cam.x,
      camY: this.cam.y,
    };
    this.mouse.inside = false;
  }

  private onPointerMove = (e: PointerEvent) => {
    this.updateMouseFromEvent(e);
    if (this.orbitDrag && this.orbitDrag.id === e.pointerId) {
      const dx = e.clientX - this.orbitDrag.x;
      const dy = e.clientY - this.orbitDrag.y;
      this.orbitDrag.x = e.clientX;
      this.orbitDrag.y = e.clientY;
      this.view3d?.orbitBy(dx, dy);
      this.pausedDirty = true;
      return;
    }
    if (this.panning && e.pointerId === this.panning.pointerId) {
      const dx = e.clientX - this.panning.startX;
      const dy = e.clientY - this.panning.startY;
      this.cam.x = this.panning.camX - dx / this.scale;
      this.cam.y = this.panning.camY - dy / this.scale;
      this.clampCamera();
      if (this.paused) this.pausedDirty = true;
      this.emitCamera();
      this.mouse.inside = false;
      return;
    }
    this.mouse.inside = e.target === this.canvas;
    if (this.swordDrag && this.swordDrag.down) {
      this.swordDrag.x2 = this.mouse.wx;
      this.swordDrag.y2 = this.mouse.wy;
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    if (this.orbitDrag && this.orbitDrag.id === e.pointerId) {
      this.orbitDrag = null;
      return;
    }
    if (this.panning && e.pointerId === this.panning.pointerId) {
      this.panning = null;
      return;
    }
    if (e.button === 0 || e.pointerType === 'touch' || e.type === 'pointercancel') {
      if (e.type !== 'pointercancel') this.updateMouseFromEvent(e);
      // Touch has no hover: drop the pointer so the reticle, X-ray and ghost do not stick.
      if (e.pointerType === 'touch') this.mouse.inside = false;
      this.onPrimaryUp();
    }
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.updateMouseFromEvent(e);
    const factor = Math.exp(-e.deltaY * 0.0013);
    this.setZoom(this.cam.zoom * factor, this.mouse.sx, this.mouse.sy);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code !== 'Space') return;
    const target = e.target as HTMLElement | null;
    if (target && typeof target.closest === 'function' && target.closest('button, input, textarea, select, [role="dialog"], .intro, .modal, .popover')) return;
    if (document.body.classList.contains('ui-blocking')) return;
    e.preventDefault();
    this.keys.space = true;
  };

  private onKeyUp = (e: KeyboardEvent) => {
    if (e.code === 'Space') this.keys.space = false;
  };

  private onBlur = () => {
    this.keys.space = false;
    this.panning = null;
    this.orbitDrag = null;
    this.cancelPrimary();
  };
}
