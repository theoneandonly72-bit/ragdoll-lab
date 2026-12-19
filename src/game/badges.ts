import { TRIALS, emptyTrialCounts, medalFor } from './trials';
import type { TrialCounts, TrialStat } from './trials';

/** Lifetime totals across sandbox and trials. Saved on this device. */
export type CareerStats = TrialCounts;

export function emptyCareerStats(): CareerStats {
  return emptyTrialCounts();
}

export type BadgeTone = 'amber' | 'red' | 'cyan' | 'green' | 'violet';

export interface BadgeContext {
  career: CareerStats;
  trialBests: Record<string, number>;
  /** Best Lockdown run saved on this device. */
  lockdown: { bestWave: number; bestScore: number };
}

export interface BadgeProgress {
  value: number;
  target: number;
  done: boolean;
}

export interface BadgeDef {
  id: string;
  name: string;
  desc: string;
  /** Lucide icon name. */
  icon: string;
  tone: BadgeTone;
  target: number;
  progress: (ctx: BadgeContext) => BadgeProgress;
}

export interface TrialTally {
  done: number;
  gold: number;
  silver: number;
  bronze: number;
}

/** Counts completed trials and medals from saved best times. */
export function tallyTrials(trialBests: Record<string, number>): TrialTally {
  const tally: TrialTally = { done: 0, gold: 0, silver: 0, bronze: 0 };
  for (const trial of TRIALS) {
    const best = trialBests[trial.id];
    if (best === undefined) continue;
    tally.done++;
    tally[medalFor(trial, best)]++;
  }
  return tally;
}

export function formatBadgeValue(value: number): string {
  return Math.floor(Math.max(0, value)).toLocaleString('en-US');
}

function statBadge(
  id: string,
  name: string,
  desc: string,
  icon: string,
  stat: TrialStat,
  target: number,
  tone: BadgeTone,
): BadgeDef {
  return {
    id,
    name,
    desc,
    icon,
    tone,
    target,
    progress: (ctx) => {
      const value = ctx.career[stat];
      return { value, target, done: value >= target };
    },
  };
}

export const BADGES: BadgeDef[] = [
  statBadge('warm-up', 'Warm-Up', 'Deal 250 total damage.', 'crosshair', 'damage', 250, 'amber'),
  statBadge('heavy-hitter', 'Heavy Hitter', 'Deal 10,000 total damage.', 'hammer', 'damage', 10000, 'red'),
  statBadge('knockout-artist', 'Knockout Artist', 'Defeat 25 subjects.', 'skull', 'kills', 25, 'violet'),
  statBadge('titan-breaker', 'Titan Breaker', 'Defeat 3 Titans.', 'crown', 'titans', 3, 'amber'),
  statBadge('crate-cracker', 'Crate Cracker', 'Smash 30 crates.', 'box', 'crates', 30, 'amber'),
  statBadge('boom-crew', 'Boom Crew', 'Blow up 15 barrels.', 'bomb', 'barrels', 15, 'red'),
  statBadge('glass-ceiling', 'Glass Ceiling', 'Shatter 15 glass panes.', 'gem', 'glass', 15, 'cyan'),
  statBadge('cold-storage', 'Cold Storage', 'Freeze 12 subjects solid.', 'snowflake', 'freeze', 12, 'cyan'),
  statBadge('firestarter', 'Firestarter', 'Set 12 subjects on fire.', 'flame', 'ignite', 12, 'red'),
  statBadge('field-medic', 'Field Medic', 'Revive 8 subjects.', 'heart-pulse', 'revives', 8, 'green'),
  statBadge('clone-army', 'Clone Army', 'Clone 12 dummies.', 'copy', 'clones', 12, 'green'),
  statBadge('mine-sweeper', 'Mine Sweeper', 'Trigger 12 mines.', 'radar', 'mines', 12, 'violet'),
  statBadge('rocks-fall', 'Rocks Fall', 'Land 10 orbital strikes.', 'satellite', 'meteors', 10, 'violet'),
  {
    id: 'trial-runner',
    name: 'Trial Runner',
    desc: 'Finish 5 Lab Trials.',
    icon: 'flag',
    tone: 'amber',
    target: 5,
    progress: (ctx) => {
      const value = tallyTrials(ctx.trialBests).done;
      return { value, target: 5, done: value >= 5 };
    },
  },
  {
    id: 'gold-standard',
    name: 'Gold Standard',
    desc: `Earn gold in all ${TRIALS.length} Lab Trials.`,
    icon: 'trophy',
    tone: 'amber',
    target: TRIALS.length,
    progress: (ctx) => {
      const value = tallyTrials(ctx.trialBests).gold;
      return { value, target: TRIALS.length, done: value >= TRIALS.length };
    },
  },
  statBadge('ninja-slayer', 'Shadow Breaker', 'Defeat 10 Ninja dummies.', 'zap', 'ninjas', 10, 'cyan'),
  statBadge('bomb-squad', 'Bomb Squad', 'Defeat 8 Bomber dummies.', 'bomb', 'bombers', 8, 'red'),
  statBadge('heavy-hands', 'Heavy Hands', 'Use God Fists 15 times.', 'sparkles', 'godfists', 15, 'amber'),
  statBadge('golden-touch', 'Golden Touch', 'Fire the Golden Gun 20 times.', 'crown', 'golden', 20, 'amber'),
  statBadge('event-horizon', 'Event Horizon', 'Throw 10 Singularity orbs.', 'orbit', 'singularities', 10, 'violet'),
  statBadge('wave-rider', 'Wave Rider', 'Clear 10 Lockdown waves in total.', 'shield', 'lockdownWaves', 10, 'green'),
  {
    id: 'lockdown-legend',
    name: 'Lockdown Legend',
    desc: 'Clear all 12 waves in Lockdown mode.',
    icon: 'flag',
    tone: 'green',
    target: 12,
    progress: (ctx) => {
      const value = ctx.lockdown.bestWave;
      return { value, target: 12, done: value >= 12 };
    },
  },
  statBadge('centurion', 'Centurion', 'Defeat 100 subjects.', 'skull', 'kills', 100, 'violet'),
  statBadge('overkill', 'Overkill', 'Deal 50,000 total damage.', 'flame', 'damage', 50000, 'red'),
  statBadge('rust-buster', 'Rust Buster', 'Defeat 20 robot frames.', 'bot', 'robots', 20, 'cyan'),
  statBadge('mech-master', 'Mech Master', 'Defeat 3 War Mechs.', 'cpu', 'mechs', 3, 'red'),
  statBadge('head-popper', 'Head Popper', 'Blow off 15 heads.', 'skull', 'heads', 15, 'violet'),
  statBadge('sawbones', 'Sawbones', 'Launch 20 sawblades.', 'disc', 'sawblades', 20, 'amber'),
  statBadge('acid-trip', 'Acid Trip', 'Dissolve 10 dummies with acid.', 'biohazard', 'acid', 10, 'green'),
  statBadge('plasma-jockey', 'Plasma Jockey', 'Fire the Plasma Rifle 40 times.', 'atom', 'plasma', 40, 'cyan'),
  statBadge('sonic-boom', 'Sonic Boom', 'Fire the Sonic Cannon 20 times.', 'waves', 'sonic', 20, 'amber'),
  statBadge('undying', 'Undying', 'Defeat 5 Revenants.', 'rotate-ccw', 'revenants', 5, 'green'),
  statBadge('pushy', 'Pushy', 'Use the Repulsor 15 times.', 'waves', 'repulsor', 15, 'amber'),
  statBadge('static-shock', 'Static Shock', 'Throw 10 EMP Charges.', 'radio', 'emp', 10, 'cyan'),
];

export const BADGE_BY_ID: Record<string, BadgeDef> = BADGES.reduce(
  (acc, badge) => {
    acc[badge.id] = badge;
    return acc;
  },
  {} as Record<string, BadgeDef>,
);
