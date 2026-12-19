export type ToolId =
  | 'grab'
  | 'spawn'
  | 'clone'
  | 'heal'
  | 'erase'
  | 'revolver'
  | 'smg'
  | 'shotgun'
  | 'sniper'
  | 'minigun'
  | 'railgun'
  | 'rocket'
  | 'tesla'
  | 'flame'
  | 'freeze'
  | 'cluster'
  | 'mine'
  | 'meteor'
  | 'sword'
  | 'hammer'
  | 'punch'
  | 'grenade'
  | 'vortex'
  | 'godfists'
  | 'golden'
  | 'singularity'
  | 'plasma'
  | 'launcher'
  | 'ripper'
  | 'sawblade'
  | 'sonic'
  | 'cryobomb'
  | 'acid'
  | 'emp'
  | 'repulsor'
  | 'skylance'
  | 'sentry'
  | 'boomerang'
  | 'swarm';

export type ToolCategory = 'core' | 'weapons' | 'mayhem' | 'special';

export interface GunSpec {
  damage: number;
  cooldown: number;
  pellets: number;
  spread: number;
  range: number;
  impulse: number;
  pierce: number;
  shake: number;
  tracerWidth: number;
  tracerColor: string;
  /** [full damage until, min damage at, min multiplier] */
  falloff?: [number, number, number];
}

export interface ToolDef {
  id: ToolId;
  name: string;
  category: ToolCategory;
  icon: string;
  hotkey: string;
  hint: string;
  desc: string;
  /** Fires from the lab's weapon arm toward the cursor. */
  ranged?: boolean;
  gun?: GunSpec;
  /** Special items show a lock in the sidebar until this badge is earned. */
  unlockBadge?: string;
}

export const CATEGORY_LABELS: Record<ToolCategory, string> = {
  core: 'Items',
  weapons: 'Weapons',
  mayhem: 'Mayhem',
  special: 'Special',
};

export const GUN_SPECS: Partial<Record<ToolId, GunSpec>> = {
  revolver: {
    damage: 40,
    cooldown: 0.34,
    pellets: 1,
    spread: 0.012,
    range: 1500,
    impulse: 8.5,
    pierce: 0,
    shake: 4,
    tracerWidth: 2.6,
    tracerColor: '#ffd27a',
  },
  smg: {
    damage: 13,
    cooldown: 0.072,
    pellets: 1,
    spread: 0.072,
    range: 1300,
    impulse: 2.8,
    pierce: 0,
    shake: 1.4,
    tracerWidth: 1.6,
    tracerColor: '#ffe1a3',
  },
  shotgun: {
    damage: 15,
    cooldown: 0.82,
    pellets: 9,
    spread: 0.21,
    range: 900,
    impulse: 3.4,
    pierce: 0,
    shake: 8,
    tracerWidth: 1.5,
    tracerColor: '#ffc06b',
    falloff: [230, 760, 0.3],
  },
  sniper: {
    damage: 130,
    cooldown: 1.15,
    pellets: 1,
    spread: 0.002,
    range: 2400,
    impulse: 17,
    pierce: 4,
    shake: 10,
    tracerWidth: 3.4,
    tracerColor: '#9fe9ff',
  },
  minigun: {
    damage: 9,
    cooldown: 0.055,
    pellets: 1,
    spread: 0.09,
    range: 1300,
    impulse: 2.1,
    pierce: 0,
    shake: 1.1,
    tracerWidth: 1.5,
    tracerColor: '#ffd98a',
  },
  railgun: {
    damage: 95,
    cooldown: 1.25,
    pellets: 1,
    spread: 0,
    range: 2600,
    impulse: 20,
    pierce: 99,
    shake: 13,
    tracerWidth: 5.2,
    tracerColor: '#7fd8ff',
  },
  rocket: {
    damage: 0,
    cooldown: 1.0,
    pellets: 0,
    spread: 0,
    range: 2600,
    impulse: 0,
    pierce: 0,
    shake: 6,
    tracerWidth: 1,
    tracerColor: '#ffb060',
  },
  tesla: {
    damage: 20,
    cooldown: 0.26,
    pellets: 1,
    spread: 0,
    range: 760,
    impulse: 1.5,
    pierce: 3,
    shake: 2.6,
    tracerWidth: 2,
    tracerColor: '#9fe6ff',
  },
  golden: {
    damage: 260,
    cooldown: 0.55,
    pellets: 1,
    spread: 0.003,
    range: 2400,
    impulse: 26,
    pierce: 4,
    shake: 8,
    tracerWidth: 4.2,
    tracerColor: '#ffd76a',
  },
};

export const TOOLS: ToolDef[] = [
  {
    id: 'grab',
    name: 'Grab',
    category: 'core',
    icon: 'Hand',
    hotkey: '1',
    hint: 'Drag any object to move it. Release to throw.',
    desc: 'Grab ragdolls, crates and props with a springy grip.',
  },
  {
    id: 'spawn',
    name: 'Dummy Spawner',
    category: 'core',
    icon: 'PersonStanding',
    hotkey: '2',
    hint: 'Click to spawn the selected dummy. Drop them anywhere.',
    desc: 'Spawns any dummy type at your cursor.'
  },
  {
    id: 'clone',
    name: 'Clone Ray',
    category: 'core',
    icon: 'Copy',
    hotkey: 'C',
    hint: 'Click a dummy to grow a fresh copy on the same deck.',
    desc: 'Copies any dummy, including Titans. The copy starts at full health.',
  },
  {
    id: 'heal',
    name: 'Medkit',
    category: 'core',
    icon: 'HeartPulse',
    hotkey: '3',
    hint: 'Hold on a ragdoll to heal wounds and revive it.',
    desc: 'Healing beam. Restores health, revives the dead and stops bleeding.',
  },
  {
    id: 'erase',
    name: 'Eraser',
    category: 'core',
    icon: 'Eraser',
    hotkey: '4',
    hint: 'Click or drag over objects to remove them.',
    desc: 'Deletes ragdolls and props. Shatters static glass.',
  },
  {
    id: 'revolver',
    name: 'Revolver',
    category: 'weapons',
    icon: 'Crosshair',
    hotkey: '5',
    hint: 'Click to fire. Heavy damage, steady recoil.',
    desc: 'Six-shot hand cannon. Slow, accurate and brutal.',
    ranged: true,
    gun: GUN_SPECS.revolver,
  },
  {
    id: 'smg',
    name: 'SMG',
    category: 'weapons',
    icon: 'Zap',
    hotkey: '6',
    hint: 'Hold to spray. Fast fire, light damage per round.',
    desc: 'Rapid-fire machine pistol. Great for chewing through limbs.',
    ranged: true,
    gun: GUN_SPECS.smg,
  },
  {
    id: 'shotgun',
    name: 'Shotgun',
    category: 'weapons',
    icon: 'Target',
    hotkey: '7',
    hint: 'Click to blast a wide cone of pellets.',
    desc: 'Wide spread. Devastating up close, weak at range.',
    ranged: true,
    gun: GUN_SPECS.shotgun,
  },
  {
    id: 'sniper',
    name: 'Sniper',
    category: 'weapons',
    icon: 'ScanLine',
    hotkey: '8',
    hint: 'Click to fire a piercing round. Very slow.',
    desc: 'Anti-materiel rifle. Rounds punch through several targets.',
    ranged: true,
    gun: GUN_SPECS.sniper,
  },
  {
    id: 'minigun',
    name: 'Minigun',
    category: 'weapons',
    icon: 'Cog',
    hotkey: 'M',
    hint: 'Hold to spin up. Then it sprays bullets fast.',
    desc: 'Rotary cannon. Slow to start, then floods the room with lead.',
    ranged: true,
    gun: GUN_SPECS.minigun,
  },
  {
    id: 'railgun',
    name: 'Railgun',
    category: 'weapons',
    icon: 'Bolt',
    hotkey: 'L',
    hint: 'Hold to charge. At full charge it fires a piercing beam.',
    desc: 'Magnetic cannon. The beam goes through every target in a line.',
    ranged: true,
    gun: GUN_SPECS.railgun,
  },
  {
    id: 'rocket',
    name: 'Rocket',
    category: 'weapons',
    icon: 'Rocket',
    hotkey: 'R',
    hint: 'Click to launch an explosive rocket.',
    desc: 'Rocket launcher. Huge blast radius and heavy knockback.',
    ranged: true,
    gun: GUN_SPECS.rocket,
  },
  {
    id: 'tesla',
    name: 'Tesla Coil',
    category: 'weapons',
    icon: 'PlugZap',
    hotkey: 'T',
    hint: 'Hold to arc lightning that jumps between targets.',
    desc: 'Chain lightning. Jumps from target to target and stuns ragdolls.',
    ranged: true,
    gun: GUN_SPECS.tesla,
  },
  {
    id: 'flame',
    name: 'Flamethrower',
    category: 'weapons',
    icon: 'Flame',
    hotkey: '9',
    hint: 'Hold to spray fire. Burning targets take damage over time.',
    desc: 'Ignites ragdolls, crates and barrels. Freeze stops the burn.',
    ranged: true,
  },
  {
    id: 'freeze',
    name: 'Freeze Ray',
    category: 'weapons',
    icon: 'Snowflake',
    hotkey: 'F',
    hint: 'Hold the beam on a target to freeze it solid.',
    desc: 'Freezes ragdolls in place and puts out fire. Frozen targets are brittle.',
    ranged: true,
  },
  {
    id: 'cluster',
    name: 'Cluster Bomb',
    category: 'weapons',
    icon: 'Orbit',
    hotkey: 'K',
    hint: 'Click to lob a shell. It bursts into five bouncing bomblets that blow up one by one.',
    desc: 'Cluster launcher. One shell scatters delayed mini bombs across a wide area.',
    ranged: true,
  },
  {
    id: 'mine',
    name: 'Mines',
    category: 'weapons',
    icon: 'Radar',
    hotkey: 'B',
    hint: 'Click to drop a mine. It arms, then blows when a target comes close.',
    desc: 'Proximity mine. Chain-reacts with barrels and other mines.',
  },
  {
    id: 'meteor',
    name: 'Orbital Strike',
    category: 'weapons',
    icon: 'Satellite',
    hotkey: 'O',
    hint: 'Click to mark a target. A meteor hits it moments later.',
    desc: 'Calls a burning meteor from orbit. Huge blast radius and heavy knockback.',
  },
  {
    id: 'sword',
    name: 'Blade',
    category: 'mayhem',
    icon: 'Sword',
    hotkey: '0',
    hint: 'Click and drag to slash through a line of targets.',
    desc: 'A razor-sharp blade. Cuts limbs clean off when gore is on.',
  },
  {
    id: 'hammer',
    name: 'Sledge',
    category: 'mayhem',
    icon: 'Hammer',
    hotkey: 'H',
    hint: 'Click to smash everything around the cursor.',
    desc: 'Sledgehammer. Launches ragdolls, breaks crates and glass.',
  },
  {
    id: 'punch',
    name: 'Punch',
    category: 'mayhem',
    icon: 'HandMetal',
    hotkey: 'J',
    hint: 'Click to throw a fast jab that knocks dummies flying.',
    desc: 'Quick close-range punch. Low damage and big knockback in a small area.',
  },
  {
    id: 'grenade',
    name: 'Grenade',
    category: 'mayhem',
    icon: 'Bomb',
    hotkey: 'G',
    hint: 'Click to drop a grenade. It blows in about two seconds.',
    desc: 'Timed fragmentation grenade with a big shockwave.',
  },
  {
    id: 'vortex',
    name: 'Vortex',
    category: 'mayhem',
    icon: 'Tornado',
    hotkey: 'V',
    hint: 'Hold to pull everything toward the cursor. Release to fling it.',
    desc: 'A swirling gravity well. Lifts ragdolls, crates, barrels and debris.',
  },
  {
    id: 'godfists',
    name: 'God Fists',
    category: 'special',
    icon: 'Sparkles',
    hotkey: 'Z',
    hint: 'Click to throw a thunderous punch that blasts dummies away in one hit.',
    desc: 'Special item. A huge shockwave punch with crushing damage and knockback.',
    unlockBadge: 'heavy-hitter',
  },
  {
    id: 'golden',
    name: 'Golden Gun',
    category: 'special',
    icon: 'Crown',
    hotkey: 'X',
    hint: 'Click to fire a piercing golden round with crushing knockback.',
    desc: 'Special item. A hand cannon that punches through a whole line of targets.',
    ranged: true,
    gun: GUN_SPECS.golden,
    unlockBadge: 'knockout-artist',
  },
  {
    id: 'singularity',
    name: 'Singularity',
    category: 'special',
    icon: 'Orbit',
    hotkey: 'N',
    hint: 'Click to open a gravity well. It drags in targets, then implodes.',
    desc: 'Special item. A black hole orb that pulls in everything nearby and bursts.',
    unlockBadge: 'rocks-fall',
  },
  {
    id: 'plasma',
    name: 'Plasma Rifle',
    category: 'weapons',
    icon: 'Atom',
    hotkey: 'U',
    hint: 'Hold to fire superheated plasma bolts. Bolts burst and set targets on fire.',
    desc: 'Plasma rifle. Fast glowing bolts that explode in a small hot burst.',
    ranged: true,
  },
  {
    id: 'launcher',
    name: 'Grenade Launcher',
    category: 'weapons',
    icon: 'CircleDot',
    hotkey: 'E',
    hint: 'Click to lob a bouncing grenade that blows up a moment later.',
    desc: 'Revolving launcher. Fires timed grenades across the whole room.',
    ranged: true,
  },
  {
    id: 'sonic',
    name: 'Sonic Cannon',
    category: 'weapons',
    icon: 'AudioWaveform',
    hotkey: 'W',
    hint: 'Click to blast a wide shockwave cone. Shoves targets and stuns robots.',
    desc: 'Sonic cannon. A close-range boom that throws dummies back and scrambles robots.',
    ranged: true,
  },
  {
    id: 'acid',
    name: 'Acid Sprayer',
    category: 'weapons',
    icon: 'Biohazard',
    hotkey: 'Y',
    hint: 'Hold to spray corrosive acid. It eats armor, robots, crates and barrels.',
    desc: 'Acid sprayer. Green goo that keeps burning through whatever it touches.',
    ranged: true,
  },
  {
    id: 'emp',
    name: 'EMP Charge',
    category: 'weapons',
    icon: 'Radio',
    hotkey: '.',
    hint: 'Click to throw a pulse charge. It bursts into an electric blast that stuns dummies and wrecks robots.',
    desc: 'EMP charge. A thrown pulse bomb that shocks every target in a wide radius.',
  },
  {
    id: 'ripper',
    name: 'Ripper',
    category: 'mayhem',
    icon: 'Drill',
    hotkey: 'I',
    hint: 'Hold to grind with a roaring saw blade. Tears through limbs and robots.',
    desc: 'Ripper saw. Hold the trigger to shred everything around the cursor.',
  },
  {
    id: 'sawblade',
    name: 'Sawblade',
    category: 'mayhem',
    icon: 'Disc',
    hotkey: 'A',
    hint: 'Click to launch a spinning saw disc. It slices through targets and bounces off walls.',
    desc: 'Saw launcher. A ripping disc that ricochets around the chamber cutting through everything.',
    ranged: true,
  },
  {
    id: 'cryobomb',
    name: 'Cryo Bomb',
    category: 'mayhem',
    icon: 'Snowflake',
    hotkey: 'S',
    hint: 'Click to throw a freezing canister. It bursts into icy mist and freezes targets solid.',
    desc: 'Cryo canister. A thrown bomb that freezes every dummy in a wide radius.',
  },
  {
    id: 'repulsor',
    name: 'Repulsor',
    category: 'mayhem',
    icon: 'Waves',
    hotkey: ',',
    hint: 'Hold to blast everything away from the cursor. Release to stop.',
    desc: 'Repulsion field. A steady outward push that scatters dummies, crates and barrels.',
  },
  {
    id: 'skylance',
    name: 'Sky Lance',
    category: 'special',
    icon: 'Satellite',
    hotkey: ';',
    hint: 'Hold to paint a target. A pillar of light falls from the sky and burns all under it.',
    desc: 'Special item. Hold the trigger to sweep a heavy orbital laser across the chamber.',
  },
  {
    id: 'sentry',
    name: 'Sentry Turret',
    category: 'special',
    icon: 'Crosshair',
    hotkey: '/',
    hint: 'Click to deploy an auto-turret. It tracks and shoots living targets for a while.',
    desc: 'Special item. A deployable turret that fires at any living dummy in range.',
  },
  {
    id: 'boomerang',
    name: 'Boomerang',
    category: 'special',
    icon: 'RotateCcw',
    hotkey: '[',
    hint: 'Click to throw a spinning blade. It slices on the way out and again on the way back.',
    desc: 'Special item. A returning tri-blade that hits every target twice.',
  },
  {
    id: 'swarm',
    name: 'Swarm Pod',
    category: 'special',
    icon: 'Radar',
    hotkey: ']',
    hint: 'Click to launch a pod of homing mini-missiles. Each one finds its own target.',
    desc: 'Special item. Nine homing micro-missiles that chase dummies and burst on contact.',
  },
];

export const TOOL_BY_ID: Record<ToolId, ToolDef> = TOOLS.reduce(
  (acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  },
  {} as Record<ToolId, ToolDef>,
);

export const HOTKEY_TO_TOOL: Record<string, ToolId> = TOOLS.reduce(
  (acc, tool) => {
    acc[tool.hotkey.toLowerCase()] = tool.id;
    return acc;
  },
  {} as Record<string, ToolId>,
);
