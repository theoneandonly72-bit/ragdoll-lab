/** Bay 07 raid event: constants, state types and speech lines. */

export type RaidFaction = 'rogue' | 'squad';
export type RaidResult = 'repelled' | 'arm-lost';
export type RaidPhase = 'idle' | 'opening' | 'active' | 'closing';

export interface RaidState {
  phase: Exclude<RaidPhase, 'idle'>;
  result: RaidResult | null;
  armHp: number;
  armMax: number;
  roguesLeft: number;
  roguesTotal: number;
  squadLeft: number;
  door: number;
}

export const RAID_ARM_MAX = 100;
export const RAID_ARM_X = 900;
export const RAID_ARM_Y = 852;

/** Open doorway inside the Bay 07 door frame (matches scene.ts drawDoor). */
export const RAID_DOOR = { x: 808, y: 562, w: 184, h: 338 };
export const RAID_DOOR_W = 216;
export const RAID_DOOR_H = 360;

/** Real seconds until the first raid roll, then between rolls: one roll every 20 minutes. */
export const RAID_CHECK_FIRST: [number, number] = [20 * 60, 20 * 60];
export const RAID_CHECK_NEXT: [number, number] = [20 * 60, 20 * 60];
/** Chance that a roll starts a raid. */
export const RAID_CHANCE = 0.1;

/** Rogue stand positions around the weapon arm. */
export const RAID_ROGUE_SLOTS = [742, 816, 866, 934, 984, 1058];
/** Rogue release times after the alarm starts. */
export const RAID_ROGUE_TIMES = [0.8, 1.1, 1.4, 1.7, 2.0, 2.3];
/** Squad entry points and times. Operators come in from both sides. */
export const RAID_SQUAD_ENTRIES: Array<{ x: number; at: number }> = [
  { x: 430, at: 0.95 },
  { x: 1370, at: 1.25 },
  { x: 250, at: 1.55 },
];

export const RAID_DOOR_TIME = 0.9;
export const RAID_RETURN_TIME = 3.3;

export const ROGUE_LINES = [
  'Get the arm!',
  'Break it!',
  'Smash the arm!',
  'Free! Tear it down!',
  'Hit the arm!',
];

export const ROGUE_ARM_LINES = ['Smash it!', 'Break the arm!', 'Take it down!', 'Harder!'];

export const ROGUE_DOWN_LINES = ['Argh!', 'No fair!', 'Oof!', 'They got me!'];

export const SQUAD_LINES = [
  'Contact! Rogues at the door!',
  'Move in! Protect the arm!',
  'Hostiles identified. Engage!',
  'Cover the arm!',
];

export const SQUAD_WIN_LINES = ['All clear. Good work.', 'Area secure. Arm is safe.', 'Rogues down. Stand down.'];

export const SQUAD_LOSE_LINES = ['We lost the arm!', 'Fall back! The arm is gone!'];
