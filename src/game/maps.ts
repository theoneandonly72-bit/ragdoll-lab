/** Test chambers. Each map shares the same outer shell (1800 x 1000) but has its own decks, props and look. */

export type MapId = 'bay07' | 'reactor' | 'foundry' | 'cryo' | 'assembly' | 'sump' | 'morgue' | 'orbit' | 'containment';

export interface MapPlatform {
  left: number;
  right: number;
  top: number;
  thick: number;
}

export interface MapPoint {
  x: number;
  y: number;
}

export interface MapGlass {
  x: number;
  /** Top edge of the pane. */
  top: number;
  w: number;
  h: number;
}

export interface MapHazards {
  /** Molten slag strips along the floor. */
  slag?: Array<{ left: number; right: number }>;
  /** Floor vent x positions that blast fire in a cycle. */
  vents?: number[];
  /** Floor vent x positions that blast freezing mist in a cycle. */
  cryoVents?: number[];
  /** Live electric floor grates that zap anything on them in a cycle. */
  shock?: Array<{ left: number; right: number }>;
  /** Toxic sludge strips along the floor that dissolve anything in them. */
  sludge?: Array<{ left: number; right: number }>;
}

export interface MapDef {
  id: MapId;
  name: string;
  short: string;
  blurb: string;
  accent: string;
  platforms: MapPlatform[];
  subjects: Array<{ x: number; y: number; palette: number }>;
  /** Crate centers. */
  crates: MapPoint[];
  /** Barrel centers. */
  barrels: MapPoint[];
  glass: MapGlass[];
  hazards?: MapHazards;
  /** Gravity scale for the chamber. Missing means normal gravity (1). */
  gravity?: number;
}

export const MAPS: Record<MapId, MapDef> = {
  bay07: {
    id: 'bay07',
    name: 'Bay 07',
    short: 'Bay 07',
    blurb: 'The original test chamber. Three decks and a big red door.',
    accent: '#f5a93b',
    platforms: [
      { left: 120, right: 520, top: 660, thick: 26 },
      { left: 1280, right: 1680, top: 660, thick: 26 },
      { left: 560, right: 840, top: 430, thick: 22 },
      { left: 90, right: 300, top: 380, thick: 22 },
      { left: 880, right: 1130, top: 300, thick: 20 },
      { left: 1500, right: 1720, top: 390, thick: 22 },
      { left: 950, right: 1220, top: 560, thick: 22 },
    ],
    subjects: [
      { x: 360, y: 660, palette: 0 },
      { x: 650, y: 430, palette: 1 },
      { x: 470, y: 900, palette: 2 },
      { x: 140, y: 380, palette: 4 },
      { x: 1030, y: 300, palette: 3 },
      { x: 1610, y: 390, palette: 5 },
    ],
    crates: [
      { x: 205, y: 629 },
      { x: 205, y: 567 },
      { x: 1040, y: 869 },
      { x: 1040, y: 807 },
      { x: 1104, y: 869 },
      { x: 792, y: 399 },
      { x: 1375, y: 629 },
      { x: 220, y: 349 },
      { x: 220, y: 287 },
      { x: 915, y: 269 },
      { x: 915, y: 207 },
      { x: 1535, y: 359 },
      { x: 1535, y: 297 },
      { x: 1010, y: 529 },
      { x: 1010, y: 467 },
    ],
    barrels: [
      { x: 160, y: 868 },
      { x: 1200, y: 868 },
      { x: 1620, y: 868 },
      { x: 1588, y: 628 },
      { x: 1690, y: 358 },
      { x: 1180, y: 528 },
      { x: 720, y: 868 },
    ],
    glass: [
      { x: 285, top: 540, w: 12, h: 120 },
      { x: 1700, top: 770, w: 14, h: 130 },
      { x: 860, top: 770, w: 12, h: 130 },
      { x: 1080, top: 440, w: 12, h: 120 },
    ],
  },
  reactor: {
    id: 'reactor',
    name: 'Reactor Bay 12',
    short: 'Reactor 12',
    blurb: 'A cold coolant hall with five narrow decks and a glowing core.',
    accent: '#62e0cf',
    platforms: [
      { left: 96, right: 430, top: 690, thick: 24 },
      { left: 470, right: 640, top: 530, thick: 20 },
      { left: 690, right: 1110, top: 410, thick: 24 },
      { left: 1160, right: 1330, top: 530, thick: 20 },
      { left: 1370, right: 1704, top: 690, thick: 24 },
      { left: 90, right: 330, top: 360, thick: 22 },
      { left: 420, right: 720, top: 260, thick: 20 },
      { left: 860, right: 1120, top: 220, thick: 20 },
      { left: 1220, right: 1420, top: 300, thick: 20 },
    ],
    subjects: [
      { x: 260, y: 690, palette: 0 },
      { x: 900, y: 410, palette: 1 },
      { x: 580, y: 900, palette: 2 },
      { x: 180, y: 360, palette: 3 },
      { x: 560, y: 260, palette: 4 },
      { x: 1330, y: 300, palette: 5 },
    ],
    crates: [
      { x: 150, y: 659 },
      { x: 150, y: 597 },
      { x: 1236, y: 869 },
      { x: 1236, y: 807 },
      { x: 1300, y: 869 },
      { x: 770, y: 379 },
      { x: 1010, y: 379 },
      { x: 1560, y: 659 },
      { x: 260, y: 329 },
      { x: 450, y: 229 },
      { x: 450, y: 167 },
      { x: 900, y: 189 },
      { x: 960, y: 189 },
      { x: 1250, y: 269 },
      { x: 1000, y: 869 },
    ],
    barrels: [
      { x: 360, y: 868 },
      { x: 1400, y: 868 },
      { x: 1600, y: 868 },
      { x: 1650, y: 658 },
      { x: 680, y: 228 },
      { x: 1060, y: 188 },
      { x: 1390, y: 268 },
      { x: 820, y: 868 },
    ],
    glass: [
      { x: 454, top: 758, w: 12, h: 120 },
      { x: 1345, top: 560, w: 12, h: 110 },
      { x: 745, top: 300, w: 12, h: 110 },
    ],
    hazards: {
      cryoVents: [760],
    },
  },
  foundry: {
    id: 'foundry',
    name: 'Foundry 09',
    short: 'Foundry 09',
    blurb: 'A hot forge hall with a molten slag channel and timed flame vents.',
    accent: '#ff8a3d',
    platforms: [
      { left: 120, right: 500, top: 660, thick: 26 },
      { left: 620, right: 1180, top: 400, thick: 24 },
      { left: 1300, right: 1680, top: 640, thick: 26 },
      { left: 80, right: 320, top: 380, thick: 22 },
      { left: 370, right: 580, top: 250, thick: 20 },
      { left: 740, right: 1000, top: 210, thick: 20 },
      { left: 1230, right: 1460, top: 380, thick: 22 },
    ],
    subjects: [
      { x: 320, y: 660, palette: 5 },
      { x: 900, y: 400, palette: 1 },
      { x: 1480, y: 640, palette: 3 },
      { x: 150, y: 380, palette: 0 },
      { x: 440, y: 250, palette: 2 },
      { x: 1350, y: 380, palette: 4 },
    ],
    crates: [
      { x: 180, y: 629 },
      { x: 180, y: 567 },
      { x: 660, y: 869 },
      { x: 660, y: 807 },
      { x: 724, y: 869 },
      { x: 1100, y: 369 },
      { x: 1560, y: 609 },
      { x: 250, y: 349 },
      { x: 520, y: 219 },
      { x: 520, y: 157 },
      { x: 800, y: 179 },
      { x: 860, y: 179 },
      { x: 1275, y: 349 },
      { x: 300, y: 869 },
      { x: 300, y: 807 },
    ],
    barrels: [
      { x: 590, y: 868 },
      { x: 1200, y: 868 },
      { x: 1620, y: 868 },
      { x: 1640, y: 608 },
      { x: 950, y: 178 },
      { x: 1425, y: 348 },
      { x: 1540, y: 868 },
    ],
    glass: [
      { x: 525, top: 760, w: 12, h: 120 },
      { x: 1260, top: 760, w: 12, h: 120 },
      { x: 760, top: 290, w: 12, h: 110 },
      { x: 1330, top: 510, w: 12, h: 130 },
    ],
    hazards: {
      slag: [{ left: 820, right: 1040 }],
      vents: [430, 1370],
    },
  },
  cryo: {
    id: 'cryo',
    name: 'Cryo Vault',
    short: 'Cryo Vault',
    blurb: 'A frozen vault with icy decks and timed cryo vents that freeze anything in their mist.',
    accent: '#8fe6ff',
    platforms: [
      { left: 110, right: 450, top: 650, thick: 24 },
      { left: 540, right: 790, top: 470, thick: 22 },
      { left: 1010, right: 1260, top: 470, thick: 22 },
      { left: 1350, right: 1690, top: 650, thick: 24 },
      { left: 80, right: 300, top: 390, thick: 22 },
      { left: 470, right: 700, top: 240, thick: 20 },
      { left: 850, right: 1110, top: 310, thick: 20 },
      { left: 1280, right: 1520, top: 330, thick: 20 },
    ],
    subjects: [
      { x: 280, y: 650, palette: 3 },
      { x: 1130, y: 470, palette: 1 },
      { x: 760, y: 900, palette: 5 },
      { x: 160, y: 390, palette: 0 },
      { x: 600, y: 240, palette: 2 },
      { x: 1440, y: 330, palette: 4 },
    ],
    crates: [
      { x: 190, y: 619 },
      { x: 190, y: 557 },
      { x: 780, y: 869 },
      { x: 780, y: 807 },
      { x: 844, y: 869 },
      { x: 1090, y: 439 },
      { x: 1600, y: 619 },
      { x: 250, y: 359 },
      { x: 500, y: 209 },
      { x: 500, y: 147 },
      { x: 900, y: 279 },
      { x: 960, y: 279 },
      { x: 1340, y: 299 },
      { x: 1000, y: 869 },
    ],
    barrels: [
      { x: 160, y: 868 },
      { x: 1180, y: 868 },
      { x: 1630, y: 868 },
      { x: 1590, y: 618 },
      { x: 1080, y: 278 },
      { x: 1495, y: 298 },
      { x: 560, y: 868 },
    ],
    glass: [
      { x: 495, top: 750, w: 12, h: 130 },
      { x: 1305, top: 750, w: 12, h: 130 },
      { x: 1716, top: 760, w: 12, h: 120 },
      { x: 740, top: 340, w: 12, h: 130 },
      { x: 1180, top: 340, w: 12, h: 130 },
    ],
    hazards: {
      cryoVents: [400, 1400],
    },
  },
  assembly: {
    id: 'assembly',
    name: 'Assembly 01',
    short: 'Assembly 01',
    blurb: 'The robot factory floor. Live shock grates zap anything that steps on them.',
    accent: '#5bc8ff',
    platforms: [
      { left: 120, right: 500, top: 660, thick: 26 },
      { left: 620, right: 1180, top: 470, thick: 24 },
      { left: 1300, right: 1680, top: 660, thick: 26 },
      { left: 800, right: 1000, top: 310, thick: 20 },
      { left: 80, right: 300, top: 390, thick: 22 },
      { left: 530, right: 720, top: 280, thick: 20 },
      { left: 1050, right: 1280, top: 240, thick: 20 },
      { left: 1380, right: 1600, top: 450, thick: 22 },
    ],
    subjects: [
      { x: 300, y: 660, palette: 0 },
      { x: 900, y: 310, palette: 3 },
      { x: 540, y: 900, palette: 1 },
      { x: 1480, y: 660, palette: 5 },
      { x: 150, y: 390, palette: 2 },
      { x: 580, y: 280, palette: 4 },
      { x: 1230, y: 240, palette: 0 },
    ],
    crates: [
      { x: 180, y: 629 },
      { x: 180, y: 567 },
      { x: 1180, y: 869 },
      { x: 1180, y: 807 },
      { x: 1244, y: 869 },
      { x: 1420, y: 629 },
      { x: 240, y: 359 },
      { x: 660, y: 249 },
      { x: 660, y: 187 },
      { x: 1090, y: 209 },
      { x: 1150, y: 209 },
      { x: 1430, y: 419 },
      { x: 1430, y: 357 },
      { x: 380, y: 869 },
      { x: 380, y: 807 },
    ],
    barrels: [
      { x: 160, y: 868 },
      { x: 1540, y: 868 },
      { x: 1640, y: 628 },
      { x: 1560, y: 418 },
      { x: 1700, y: 868 },
    ],
    glass: [
      { x: 520, top: 760, w: 12, h: 120 },
      { x: 1240, top: 760, w: 12, h: 120 },
      { x: 740, top: 340, w: 12, h: 130 },
      { x: 1140, top: 340, w: 12, h: 130 },
    ],
    hazards: {
      shock: [
        { left: 700, right: 860 },
        { left: 920, right: 1080 },
      ],
    },
  },
  sump: {
    id: 'sump',
    name: 'Toxic Sump 13',
    short: 'Sump 13',
    blurb: 'A leaking waste sump with green sludge channels that dissolve anything in them.',
    accent: '#8ee04a',
    platforms: [
      { left: 110, right: 420, top: 650, thick: 24 },
      { left: 520, right: 700, top: 480, thick: 22 },
      { left: 760, right: 1040, top: 480, thick: 22 },
      { left: 1100, right: 1280, top: 480, thick: 22 },
      { left: 1360, right: 1700, top: 650, thick: 24 },
      { left: 80, right: 300, top: 340, thick: 22 },
      { left: 350, right: 560, top: 260, thick: 20 },
      { left: 640, right: 860, top: 280, thick: 20 },
      { left: 1180, right: 1380, top: 300, thick: 20 },
    ],
    subjects: [
      { x: 260, y: 650, palette: 2 },
      { x: 900, y: 480, palette: 1 },
      { x: 800, y: 900, palette: 4 },
      { x: 150, y: 340, palette: 0 },
      { x: 730, y: 280, palette: 3 },
      { x: 1300, y: 300, palette: 5 },
    ],
    crates: [
      { x: 170, y: 619 },
      { x: 170, y: 557 },
      { x: 760, y: 869 },
      { x: 760, y: 807 },
      { x: 824, y: 869 },
      { x: 1180, y: 449 },
      { x: 1620, y: 619 },
      { x: 240, y: 309 },
      { x: 400, y: 229 },
      { x: 400, y: 167 },
      { x: 520, y: 229 },
      { x: 800, y: 249 },
      { x: 800, y: 187 },
      { x: 1220, y: 269 },
      { x: 1220, y: 207 },
      { x: 960, y: 869 },
    ],
    barrels: [
      { x: 150, y: 868 },
      { x: 1300, y: 868 },
      { x: 1650, y: 868 },
      { x: 1560, y: 619 },
      { x: 1350, y: 268 },
    ],
    glass: [
      { x: 440, top: 760, w: 12, h: 120 },
      { x: 1320, top: 760, w: 12, h: 120 },
      { x: 620, top: 350, w: 12, h: 130 },
      { x: 1000, top: 350, w: 12, h: 130 },
    ],
    hazards: {
      sludge: [
        { left: 380, right: 620 },
        { left: 1030, right: 1270 },
      ],
    },
  },
  morgue: {
    id: 'morgue',
    name: 'Morgue 04',
    short: 'Morgue 04',
    blurb: 'A cold autopsy ward with steel slabs, specimen jars and drained blood channels.',
    accent: '#b8e6d2',
    platforms: [
      { left: 120, right: 460, top: 670, thick: 24 },
      { left: 560, right: 760, top: 500, thick: 22 },
      { left: 830, right: 970, top: 330, thick: 20 },
      { left: 1040, right: 1240, top: 500, thick: 22 },
      { left: 1340, right: 1680, top: 670, thick: 24 },
      { left: 90, right: 310, top: 400, thick: 22 },
      { left: 380, right: 590, top: 280, thick: 20 },
      { left: 660, right: 880, top: 190, thick: 20 },
      { left: 1060, right: 1280, top: 230, thick: 20 },
    ],
    subjects: [
      { x: 290, y: 670, palette: 3 },
      { x: 900, y: 330, palette: 0 },
      { x: 700, y: 900, palette: 5 },
      { x: 140, y: 400, palette: 1 },
      { x: 490, y: 280, palette: 2 },
      { x: 1190, y: 230, palette: 4 },
    ],
    crates: [
      { x: 180, y: 639 },
      { x: 180, y: 577 },
      { x: 820, y: 869 },
      { x: 820, y: 807 },
      { x: 884, y: 869 },
      { x: 1120, y: 469 },
      { x: 1600, y: 639 },
      { x: 240, y: 369 },
      { x: 420, y: 249 },
      { x: 420, y: 187 },
      { x: 700, y: 159 },
      { x: 760, y: 159 },
      { x: 1110, y: 199 },
      { x: 1050, y: 869 },
    ],
    barrels: [
      { x: 160, y: 868 },
      { x: 1250, y: 868 },
      { x: 1640, y: 868 },
      { x: 1560, y: 638 },
      { x: 1260, y: 198 },
      { x: 430, y: 868 },
    ],
    glass: [
      { x: 490, top: 750, w: 12, h: 120 },
      { x: 1300, top: 750, w: 12, h: 120 },
      { x: 900, top: 200, w: 12, h: 130 },
      { x: 1500, top: 540, w: 12, h: 130 },
    ],
  },
  orbit: {
    id: 'orbit',
    name: 'Orbital Dock 21',
    short: 'Dock 21',
    blurb: 'A station dock above the planet. Low gravity makes every hit fly farther.',
    accent: '#9fb7ff',
    platforms: [
      { left: 120, right: 420, top: 680, thick: 24 },
      { left: 520, right: 820, top: 500, thick: 22 },
      { left: 840, right: 960, top: 320, thick: 20 },
      { left: 980, right: 1280, top: 500, thick: 22 },
      { left: 1380, right: 1680, top: 680, thick: 24 },
      { left: 80, right: 300, top: 380, thick: 22 },
      { left: 360, right: 580, top: 270, thick: 20 },
      { left: 620, right: 820, top: 180, thick: 20 },
      { left: 1040, right: 1300, top: 250, thick: 20 },
      { left: 1380, right: 1620, top: 420, thick: 22 },
    ],
    subjects: [
      { x: 270, y: 680, palette: 1 },
      { x: 670, y: 500, palette: 4 },
      { x: 1500, y: 680, palette: 5 },
      { x: 140, y: 380, palette: 0 },
      { x: 470, y: 270, palette: 3 },
      { x: 1150, y: 250, palette: 2 },
    ],
    crates: [
      { x: 180, y: 649 },
      { x: 180, y: 587 },
      { x: 760, y: 869 },
      { x: 760, y: 807 },
      { x: 824, y: 869 },
      { x: 580, y: 469 },
      { x: 1560, y: 649 },
      { x: 240, y: 349 },
      { x: 400, y: 239 },
      { x: 400, y: 177 },
      { x: 680, y: 149 },
      { x: 740, y: 149 },
      { x: 1080, y: 219 },
      { x: 1080, y: 157 },
      { x: 1450, y: 389 },
      { x: 1510, y: 389 },
      { x: 1000, y: 869 },
      { x: 1000, y: 807 },
    ],
    barrels: [
      { x: 150, y: 868 },
      { x: 1500, y: 868 },
      { x: 1640, y: 868 },
      { x: 1620, y: 648 },
      { x: 1260, y: 218 },
      { x: 1590, y: 388 },
      { x: 1180, y: 868 },
    ],
    glass: [
      { x: 440, top: 760, w: 12, h: 120 },
      { x: 1320, top: 760, w: 12, h: 120 },
      { x: 620, top: 370, w: 12, h: 130 },
      { x: 1200, top: 370, w: 12, h: 130 },
    ],
    gravity: 0.55,
  },
  containment: {
    id: 'containment',
    name: 'Containment 06',
    short: 'Containment 06',
    blurb: 'The breach ward. Shock grates hold the floor and freezing vents guard the blast door.',
    accent: '#ff5f8a',
    platforms: [
      { left: 110, right: 450, top: 660, thick: 24 },
      { left: 540, right: 770, top: 500, thick: 22 },
      { left: 830, right: 970, top: 330, thick: 20 },
      { left: 1030, right: 1260, top: 500, thick: 22 },
      { left: 1350, right: 1690, top: 660, thick: 24 },
      { left: 80, right: 300, top: 390, thick: 22 },
      { left: 360, right: 600, top: 210, thick: 20 },
      { left: 660, right: 860, top: 170, thick: 20 },
      { left: 950, right: 1130, top: 190, thick: 20 },
    ],
    subjects: [
      { x: 280, y: 660, palette: 0 },
      { x: 900, y: 330, palette: 3 },
      { x: 620, y: 900, palette: 1 },
      { x: 1480, y: 660, palette: 5 },
      { x: 160, y: 390, palette: 2 },
      { x: 440, y: 210, palette: 4 },
    ],
    crates: [
      { x: 170, y: 629 },
      { x: 170, y: 567 },
      { x: 820, y: 869 },
      { x: 820, y: 807 },
      { x: 884, y: 869 },
      { x: 1130, y: 469 },
      { x: 1540, y: 629 },
      { x: 250, y: 359 },
      { x: 250, y: 297 },
      { x: 530, y: 179 },
      { x: 700, y: 139 },
      { x: 780, y: 139 },
      { x: 990, y: 159 },
      { x: 1050, y: 159 },
      { x: 1710, y: 869 },
    ],
    barrels: [
      { x: 150, y: 868 },
      { x: 1420, y: 868 },
      { x: 1620, y: 868 },
      { x: 1640, y: 638 },
      { x: 1100, y: 158 },
      { x: 300, y: 868 },
    ],
    glass: [
      { x: 480, top: 750, w: 12, h: 120 },
      { x: 1320, top: 750, w: 12, h: 120 },
      { x: 600, top: 370, w: 12, h: 130 },
      { x: 1190, top: 370, w: 12, h: 130 },
    ],
    hazards: {
      shock: [
        { left: 640, right: 800 },
        { left: 1000, right: 1160 },
        { left: 1460, right: 1580 },
      ],
      cryoVents: [560, 1240],
    },
  },
};

export const MAP_IDS: MapId[] = ['bay07', 'reactor', 'foundry', 'cryo', 'assembly', 'sump', 'morgue', 'orbit', 'containment'];

export function getMap(id: string | null | undefined): MapDef {
  if (id === 'reactor') return MAPS.reactor;
  if (id === 'foundry') return MAPS.foundry;
  if (id === 'cryo') return MAPS.cryo;
  if (id === 'assembly') return MAPS.assembly;
  if (id === 'sump') return MAPS.sump;
  if (id === 'morgue') return MAPS.morgue;
  if (id === 'orbit') return MAPS.orbit;
  if (id === 'containment') return MAPS.containment;
  return MAPS.bay07;
}
