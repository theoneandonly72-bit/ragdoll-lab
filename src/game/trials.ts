import type { MapId } from './maps';
import type { DummyKind } from './types';

export type TrialStat =
  | 'damage'
  | 'kills'
  | 'titans'
  | 'crates'
  | 'barrels'
  | 'freeze'
  | 'glass'
  | 'ignite'
  | 'revives'
  | 'clones'
  | 'mines'
  | 'meteors'
  | 'ninjas'
  | 'bombers'
  | 'godfists'
  | 'golden'
  | 'singularities'
  | 'lockdownWaves'
  | 'robots'
  | 'mechs'
  | 'heads'
  | 'sawblades'
  | 'acid'
  | 'plasma'
  | 'sonic'
  | 'revenants'
  | 'repulsor'
  | 'emp';

export type TrialCounts = Record<TrialStat, number>;

export interface TrialState {
  id: string;
  elapsed: number;
  counts: TrialCounts;
  complete: boolean;
}

export interface TrialGoal {
  stat: TrialStat;
  target: number;
  /** Full goal text for cards, e.g. "Deal 300 total damage". */
  label: string;
}

export interface TrialSpawn {
  kind: DummyKind;
  x: number;
  /** Feet height. */
  y: number;
  palette?: number;
}

export interface TrialDef {
  id: string;
  index: number;
  title: string;
  blurb: string;
  map: MapId;
  /** Finish at or under this time (seconds) for a gold medal. */
  par: number;
  goals: TrialGoal[];
  spawns?: TrialSpawn[];
  crates?: Array<{ x: number; y: number }>;
  barrels?: Array<{ x: number; y: number }>;
}

export type TrialMedal = 'gold' | 'silver' | 'bronze';

export const TRIAL_STATS: TrialStat[] = [
  'damage',
  'kills',
  'titans',
  'crates',
  'barrels',
  'freeze',
  'glass',
  'ignite',
  'revives',
  'clones',
  'mines',
  'meteors',
  'ninjas',
  'bombers',
  'godfists',
  'golden',
  'singularities',
  'lockdownWaves',
  'robots',
  'mechs',
  'heads',
  'sawblades',
  'acid',
  'plasma',
  'sonic',
  'revenants',
  'repulsor',
  'emp',
];

export function emptyTrialCounts(): TrialCounts {
  const counts = {} as TrialCounts;
  for (const stat of TRIAL_STATS) counts[stat] = 0;
  return counts;
}

/** Gold at or under par, silver up to 1.75x par, bronze for any finish. */
export function medalFor(def: TrialDef, time: number): TrialMedal {
  if (time <= def.par) return 'gold';
  if (time <= def.par * 1.75) return 'silver';
  return 'bronze';
}

export function formatTrialTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe - mins * 60;
  const whole = Math.floor(secs);
  const tenths = Math.floor((secs - whole) * 10);
  return `${mins}:${String(whole).padStart(2, '0')}.${tenths}`;
}

export function trialSummary(def: TrialDef): string {
  return def.goals.map((g) => g.label).join(' + ');
}

export const TRIALS: TrialDef[] = [
  {
    id: 'wake-up',
    index: 1,
    title: 'Wake-Up Call',
    blurb: 'Warm up the weapon arm on the Bay 07 crew.',
    map: 'bay07',
    par: 20,
    goals: [{ stat: 'damage', target: 300, label: 'Deal 300 total damage' }],
  },
  {
    id: 'demolition',
    index: 2,
    title: 'Demolition Crew',
    blurb: 'Clear the decks with wood and fire.',
    map: 'bay07',
    par: 28,
    goals: [
      { stat: 'crates', target: 5, label: 'Smash 5 crates' },
      { stat: 'barrels', target: 2, label: 'Blow up 2 barrels' },
    ],
  },
  {
    id: 'cold-snap',
    index: 3,
    title: 'Cold Snap',
    blurb: 'Freeze two subjects solid with the Freeze Ray.',
    map: 'bay07',
    par: 12,
    goals: [{ stat: 'freeze', target: 2, label: 'Freeze 2 subjects solid' }],
  },
  {
    id: 'meltdown',
    index: 4,
    title: 'Meltdown',
    blurb: 'Set off the coolant hall without losing the whole bay.',
    map: 'reactor',
    par: 28,
    goals: [
      { stat: 'barrels', target: 3, label: 'Blow up 3 barrels' },
      { stat: 'crates', target: 5, label: 'Destroy 5 crates' },
    ],
  },
  {
    id: 'clone-lab',
    index: 5,
    title: 'Clone Lab',
    blurb: 'Use the Clone Ray to grow four healthy copies.',
    map: 'reactor',
    par: 12,
    goals: [{ stat: 'clones', target: 4, label: 'Clone 4 dummies' }],
  },
  {
    id: 'firestorm',
    index: 6,
    title: 'Firestorm',
    blurb: 'Light up the whole room. A spare subject is waiting on the floor.',
    map: 'reactor',
    par: 14,
    goals: [{ stat: 'ignite', target: 4, label: 'Set 4 dummies on fire' }],
    spawns: [{ kind: 'normal', x: 900, y: 900, palette: 4 }],
  },
  {
    id: 'heavy-metal',
    index: 7,
    title: 'Heavy Metal',
    blurb: 'A Titan is on the centre deck. Bring it down.',
    map: 'foundry',
    par: 28,
    goals: [{ stat: 'titans', target: 1, label: 'Defeat a Titan' }],
    spawns: [{ kind: 'titan', x: 750, y: 400 }],
  },
  {
    id: 'meteor-shower',
    index: 8,
    title: 'Meteor Shower',
    blurb: 'Call three meteors from orbit and watch Foundry 09 shake.',
    map: 'foundry',
    par: 10,
    goals: [{ stat: 'meteors', target: 3, label: 'Land 3 orbital strikes' }],
  },
  {
    id: 'final-exam',
    index: 9,
    title: 'Final Exam',
    blurb: 'A Titan and two hostile dummies join the regular crew. Clear the room.',
    map: 'foundry',
    par: 45,
    goals: [
      { stat: 'titans', target: 1, label: 'Defeat the Titan' },
      { stat: 'kills', target: 5, label: 'Defeat 5 subjects in total' },
    ],
    spawns: [
      { kind: 'titan', x: 750, y: 400 },
      { kind: 'hostile', x: 280, y: 900, palette: 2 },
      { kind: 'hostile', x: 1120, y: 900, palette: 5 },
    ],
  },
  {
    id: 'bot-breaker',
    index: 10,
    title: 'Bot Breaker',
    blurb: 'Three Rust-Bots are loose on the Assembly 01 line. Shut them down.',
    map: 'assembly',
    par: 30,
    goals: [{ stat: 'robots', target: 3, label: 'Defeat 3 robots' }],
    spawns: [
      { kind: 'robot', x: 300, y: 660 },
      { kind: 'robot', x: 900, y: 310 },
      { kind: 'robot', x: 1480, y: 660 },
    ],
  },
  {
    id: 'headhunter',
    index: 11,
    title: 'Headhunter',
    blurb: 'Use a heavy round on the Morgue 04 crew. Blow off three heads.',
    map: 'morgue',
    par: 28,
    goals: [{ stat: 'heads', target: 3, label: 'Blow off 3 heads' }],
    spawns: [{ kind: 'normal', x: 700, y: 900, palette: 1 }],
  },
  {
    id: 'acid-bath',
    index: 12,
    title: 'Acid Bath',
    blurb: 'Dissolve three dummies with the Acid Sprayer in Toxic Sump 13.',
    map: 'sump',
    par: 30,
    goals: [{ stat: 'acid', target: 3, label: 'Melt 3 dummies with acid' }],
  },
  {
    id: 'containment-break',
    index: 13,
    title: 'Containment Break',
    blurb: 'Two Revenants are loose in Containment 06. Put them down three times before they pile up.',
    map: 'containment',
    par: 34,
    goals: [{ stat: 'revenants', target: 3, label: 'Defeat 3 Revenants' }],
    spawns: [
      { kind: 'revenant', x: 620, y: 900 },
      { kind: 'revenant', x: 1480, y: 660 },
    ],
  },
];

export const TRIAL_BY_ID: Record<string, TrialDef> = TRIALS.reduce(
  (acc, trial) => {
    acc[trial.id] = trial;
    return acc;
  },
  {} as Record<string, TrialDef>,
);

export function trialMapLabel(map: MapId): string {
  if (map === 'reactor') return 'Reactor 12';
  if (map === 'foundry') return 'Foundry 09';
  if (map === 'cryo') return 'Cryo Vault';
  if (map === 'assembly') return 'Assembly 01';
  if (map === 'sump') return 'Sump 13';
  if (map === 'morgue') return 'Morgue 04';
  if (map === 'orbit') return 'Dock 21';
  if (map === 'containment') return 'Containment 06';
  return 'Bay 07';
}
