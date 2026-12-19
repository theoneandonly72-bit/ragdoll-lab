import type { DummyKind } from './types';

/** Lockdown wave survival: clear every dummy in a wave before its timer runs out. */
export const LOCKDOWN_WAVES = 12;
export const LOCKDOWN_BREAK = 2.6;

export type LockdownStatus = 'idle' | 'break' | 'wave' | 'over' | 'won';

export interface LockdownState {
  wave: number;
  status: LockdownStatus;
  /** Seconds left in the current wave. */
  timeLeft: number;
  /** Seconds until the next wave starts. */
  breakLeft: number;
  /** Living targets plus targets still waiting to spawn. */
  threats: number;
  total: number;
  score: number;
  kills: number;
}

export interface LockdownPlan {
  kinds: DummyKind[];
  /** Seconds allowed for the wave. */
  time: number;
  /** Seconds between spawns. */
  interval: number;
}

const PLANS: DummyKind[][] = [
  ['normal', 'normal', 'normal'],
  ['normal', 'normal', 'hostile', 'hostile'],
  ['normal', 'ninja', 'normal', 'ninja'],
  ['hostile', 'bomber', 'normal', 'hostile'],
  ['normal', 'drone', 'ninja', 'drone', 'normal'],
  ['robot', 'hostile', 'ninja', 'drone'],
  ['robot', 'cyborg', 'robot', 'ninja'],
  ['titan', 'robot', 'ninja', 'drone'],
  ['big', 'robot', 'cyborg', 'bomber', 'drone'],
  ['mech', 'big', 'robot', 'hostile'],
  ['titan', 'mech', 'robot', 'bomber', 'bomber'],
  ['titan', 'mech', 'robot', 'cyborg', 'drone', 'bomber', 'bomber'],
];

export function lockdownPlan(wave: number): LockdownPlan {
  const idx = Math.max(0, Math.min(PLANS.length - 1, wave - 1));
  const kinds = [...PLANS[idx]];
  return {
    kinds,
    time: 26 + idx * 3,
    interval: 0.72,
  };
}

/** Points for defeating one dummy in Lockdown. */
export function lockdownKillScore(kind: DummyKind): number {
  switch (kind) {
    case 'titan':
      return 350;
    case 'mech':
      return 300;
    case 'big':
      return 220;
    case 'robot':
      return 190;
    case 'cyborg':
      return 170;
    case 'ninja':
    case 'bomber':
    case 'drone':
      return 140;
    default:
      return 100;
  }
}

/** Safe floor spawn slots in Bay 07. */
export const LOCKDOWN_SPAWN_X = [190, 330, 520, 720, 1080, 1260, 1440, 1620];
