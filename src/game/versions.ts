import type { MapId } from './maps';
import type { DummyKind } from './types';
import type { ToolId } from './tools';

export const CURRENT_VERSION = '6.000';

/**
 * Version rules for the Time Machine. Older builds are rebuilt from the update
 * log: each version limits tools, chambers, dummy types and extra features to
 * what that release had. No separate old binaries are stored.
 */
export interface VersionRules {
  /** 'latest' for the current build, or an older version string. */
  id: string;
  version: string;
  title: string;
  date: string;
  blurb: string;
  tools: ToolId[];
  maps: MapId[];
  dummies: DummyKind[];
  slowmo: boolean;
  music: boolean;
  impactFrames: boolean;
  xray: boolean;
  trials: boolean;
  badges: boolean;
  lockdown: boolean;
  special: boolean;
  /** Bay 07 raid event. */
  raid: boolean;
}

const BASE_TOOLS: ToolId[] = [
  'grab',
  'spawn',
  'heal',
  'erase',
  'revolver',
  'smg',
  'shotgun',
  'sniper',
  'flame',
  'freeze',
  'sword',
  'hammer',
  'grenade',
  'vortex',
];
const GUN_TOOLS: ToolId[] = [...BASE_TOOLS, 'minigun', 'railgun', 'rocket', 'tesla'];
const V1004_TOOLS: ToolId[] = [...GUN_TOOLS, 'punch'];
const V1005_TOOLS: ToolId[] = [...V1004_TOOLS, 'cluster'];
const V2000_TOOLS: ToolId[] = [...V1005_TOOLS, 'clone', 'mine', 'meteor'];
const SPECIAL_TOOLS: ToolId[] = ['godfists', 'golden', 'singularity'];
/** Tools and dummies of build 4.001 (before the 5.000 MEGA update). */
const V4001_TOOLS: ToolId[] = [...V2000_TOOLS, ...SPECIAL_TOOLS];
const MEGA_TOOLS: ToolId[] = ['plasma', 'launcher', 'ripper', 'sawblade', 'sonic', 'cryobomb', 'acid'];
const BREACH_TOOLS: ToolId[] = ['emp', 'repulsor'];
/** Special tools added to build 6.000 after the first pass: Sky Lance, Sentry Turret, Boomerang, Swarm Pod. */
const BREACH_SPECIAL_TOOLS: ToolId[] = ['skylance', 'sentry', 'boomerang', 'swarm'];
const V5000_TOOLS: ToolId[] = [...V4001_TOOLS, ...MEGA_TOOLS];
const LATEST_TOOLS: ToolId[] = [...V5000_TOOLS, ...BREACH_TOOLS, ...BREACH_SPECIAL_TOOLS];

const BASE_DUMMIES: DummyKind[] = ['normal'];
const V1004_DUMMIES: DummyKind[] = ['normal', 'police', 'hostile', 'big'];
const V2000_DUMMIES: DummyKind[] = [...V1004_DUMMIES, 'titan'];
const V4001_DUMMIES: DummyKind[] = [...V2000_DUMMIES, 'ninja', 'bomber'];
const V5000_DUMMIES: DummyKind[] = [...V4001_DUMMIES, 'robot', 'mech', 'drone', 'cyborg'];
const LATEST_DUMMIES: DummyKind[] = [...V5000_DUMMIES, 'revenant'];
const MAP3: MapId[] = ['bay07', 'reactor', 'foundry'];
const MAP4: MapId[] = [...MAP3, 'cryo'];
const MAP8: MapId[] = [...MAP4, 'assembly', 'sump', 'morgue', 'orbit'];
const MAP9: MapId[] = [...MAP8, 'containment'];

export const LATEST_RULES: VersionRules = {
  id: 'latest',
  version: CURRENT_VERSION,
  title: 'Latest build',
  date: 'December 20, 2026',
  blurb: 'CONTAINMENT BREAK 6.000: the Containment 06 breach ward and bigger chambers, four new special tools, the Repulsor and EMP Charge, the Revenant frame, a 3D view toggle, smarter dummies and the LIVE event. Everything in v5.000 and the grab hotfixes is still here.',
  tools: LATEST_TOOLS,
  maps: MAP9,
  dummies: LATEST_DUMMIES,
  slowmo: true,
  music: true,
  impactFrames: true,
  xray: true,
  trials: true,
  badges: true,
  lockdown: true,
  special: true,
  raid: true,
};

/** Oldest first. */
export const CLASSIC_VERSIONS: VersionRules[] = [
  {
    id: '1.00.0',
    version: '1.00.0',
    title: 'First build',
    date: 'Initial release',
    blurb: 'The first Ragdoll Lab: 14 tools, Bay 07 and Normal dummies. No slow motion and no spawn types.',
    tools: BASE_TOOLS,
    maps: ['bay07'],
    dummies: BASE_DUMMIES,
    slowmo: false,
    music: false,
    impactFrames: false,
    xray: false,
    trials: false,
    badges: false,
    lockdown: false,
    special: false,
    raid: false,
  },
  {
    id: '1.004',
    version: '1.004',
    title: 'Slow motion and Dummy Spawner',
    date: 'December 16, 2026',
    blurb: 'Adds Minigun, Railgun, Rocket, Tesla, Punch and the four original spawn types. Slow motion arrives here.',
    tools: V1004_TOOLS,
    maps: ['bay07'],
    dummies: V1004_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: false,
    xray: false,
    trials: false,
    badges: false,
    lockdown: false,
    special: false,
    raid: false,
  },
  {
    id: '1.005',
    version: '1.005',
    title: 'Cluster Bomb and Reactor Bay 12',
    date: 'December 16, 2026',
    blurb: 'Adds the Cluster Bomb, Reactor Bay 12 and impact frames.',
    tools: V1005_TOOLS,
    maps: ['bay07', 'reactor'],
    dummies: V1004_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: true,
    xray: false,
    trials: false,
    badges: false,
    lockdown: false,
    special: false,
    raid: false,
  },
  {
    id: '1.006',
    version: '1.006',
    title: 'Impact frames and X-ray switches',
    date: 'December 16, 2026',
    blurb: 'Same tools as v1.005, with switches for impact frames and the X-ray scan.',
    tools: V1005_TOOLS,
    maps: ['bay07', 'reactor'],
    dummies: V1004_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: true,
    xray: true,
    trials: false,
    badges: false,
    lockdown: false,
    special: false,
    raid: false,
  },
  {
    id: '2.000',
    version: '2.000',
    title: 'Lab Trials, Foundry 09 and Titan',
    date: 'December 16, 2026',
    blurb: 'Adds Foundry 09, Titan, Clone Ray, Mines, Orbital Strike and the nine Lab Trials.',
    tools: V2000_TOOLS,
    maps: MAP3,
    dummies: V2000_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: false,
    lockdown: false,
    special: false,
    raid: false,
  },
  {
    id: '2.001',
    version: '2.001',
    title: 'Badges and Trophy Room',
    date: 'December 16, 2026',
    blurb: 'Adds the first 15 badges, the Trophy Room tabs and a real-time trial clock.',
    tools: V2000_TOOLS,
    maps: MAP3,
    dummies: V2000_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: false,
    special: false,
    raid: false,
  },
  {
    id: '3.000',
    version: '3.000',
    title: 'Special items, Lockdown and 24 badges',
    date: 'December 16, 2026',
    blurb: 'Adds God Fists, Golden Gun, Singularity, Lockdown mode, Ninja and Bomber dummies, nine new badges and the Time Machine. 26 tools, 7 dummy types and 3 chambers. No Bay 07 raids yet.',
    tools: V4001_TOOLS,
    maps: MAP3,
    dummies: V4001_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: false,
  },
  {
    id: '3.001',
    version: '3.001',
    title: 'Dead dummy hotfix',
    date: 'December 16, 2026',
    blurb: 'A small hotfix: dead dummies settle calmly instead of crumpling into each other. Same tools, chambers and modes as v3.000.',
    tools: V4001_TOOLS,
    maps: MAP3,
    dummies: V4001_DUMMIES,
    slowmo: true,
    music: false,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: false,
  },
  {
    id: '3.002',
    version: '3.002',
    title: 'Calm background music',
    date: 'December 16, 2026',
    blurb: 'Adds a soft looping music track and the Calm music switch in Settings. Same tools, chambers and modes as v3.001.',
    tools: V4001_TOOLS,
    maps: MAP3,
    dummies: V4001_DUMMIES,
    slowmo: true,
    music: true,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: false,
  },
  {
    id: '3.003',
    version: '3.003',
    title: 'Bay 07 raids',
    date: 'December 16, 2026',
    blurb: 'Rogue test subjects storm out of door 07 and a special forces squad helps you defend the weapon arm. Adds the raid alert panel to Bay 07 sandbox play.',
    tools: V4001_TOOLS,
    maps: MAP3,
    dummies: V4001_DUMMIES,
    slowmo: true,
    music: true,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: true,
  },
  {
    id: '4.000',
    version: '4.000',
    title: 'The Frozen Vault',
    date: 'December 17, 2026',
    blurb: 'Adds the Cryo Vault chamber with freezing vents, Auto graphics and the live FPS meter. 26 tools, 7 dummy types and 4 chambers. No robot frames yet.',
    tools: V4001_TOOLS,
    maps: MAP4,
    dummies: V4001_DUMMIES,
    slowmo: true,
    music: true,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: true,
  },
  {
    id: '4.001',
    version: '4.001',
    title: 'Calm piles, rare raids and newer Time Machine builds',
    date: 'December 17, 2026',
    blurb: 'Ragdoll piles rise one at a time, new dummies land in free spots, Bay 07 raids are much rarer and the Time Machine adds builds v3.000 to v3.003. Same 26 tools, 7 dummy types and 4 chambers.',
    tools: V4001_TOOLS,
    maps: MAP4,
    dummies: V4001_DUMMIES,
    slowmo: true,
    music: true,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: true,
  },
  {
    id: '5.002',
    version: '5.002',
    title: 'MEGA update and grab hotfixes',
    date: 'December 18, 2026',
    blurb: 'The MEGA update plus grab hotfixes 5.001 and 5.002: 33 tools, 11 dummy types and 8 chambers, with a loose, fast grab that lets you fling dummies.',
    tools: V5000_TOOLS,
    maps: MAP8,
    dummies: V5000_DUMMIES,
    slowmo: true,
    music: true,
    impactFrames: true,
    xray: true,
    trials: true,
    badges: true,
    lockdown: true,
    special: true,
    raid: true,
  },
];

export const ALL_VERSIONS: VersionRules[] = [...CLASSIC_VERSIONS, LATEST_RULES];

export function getRules(id: string | null | undefined): VersionRules {
  if (!id || id === 'latest') return LATEST_RULES;
  return CLASSIC_VERSIONS.find((v) => v.id === id) ?? LATEST_RULES;
}

export function isClassic(id: string | null | undefined): boolean {
  return !!id && CLASSIC_VERSIONS.some((v) => v.id === id);
}

export function featureList(v: VersionRules): string[] {
  const out = [
    `${v.tools.length} tools`,
    `${v.dummies.length} dummy ${v.dummies.length === 1 ? 'type' : 'types'}`,
    `${v.maps.length} ${v.maps.length === 1 ? 'chamber' : 'chambers'}`,
  ];
  if (v.slowmo) out.push('Slow motion');
  if (v.music) out.push('Calm music');
  if (v.impactFrames) out.push('Impact frames');
  if (v.xray) out.push('X-ray');
  if (v.trials) out.push('Lab Trials');
  if (v.badges) out.push('Badges');
  if (v.lockdown) out.push('Lockdown mode');
  if (v.special) out.push('Special items');
  if (v.raid) out.push('Bay 07 raids');
  if (v.dummies.includes('robot')) out.push('Robots & head gore');
  return out;
}
