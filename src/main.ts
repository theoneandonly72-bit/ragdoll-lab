import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow-condensed/800.css';
import './style.css';

import { Game } from './game/game';
import type { GameSettings, Quality, Stats } from './game/game';
import { CATEGORY_LABELS, HOTKEY_TO_TOOL, TOOLS, TOOL_BY_ID } from './game/tools';
import type { ToolCategory, ToolId } from './game/tools';
import { DUMMY_TYPE_BY_ID } from './game/types';
import type { DummyKind } from './game/types';
import { EVENT_TARGET_MS, VERSION, defaultToolOrder, hintMarkup, refreshIcons, shellMarkup } from './ui/templates';
import { MAPS } from './game/maps';
import type { MapId } from './game/maps';
import { TRIALS, TRIAL_BY_ID, TRIAL_STATS, formatTrialTime, medalFor, trialMapLabel } from './game/trials';
import type { TrialDef, TrialState } from './game/trials';
import { BADGES, BADGE_BY_ID, formatBadgeValue, tallyTrials } from './game/badges';
import type { BadgeDef, CareerStats } from './game/badges';
import { LOCKDOWN_WAVES } from './game/lockdown';
import type { LockdownState } from './game/lockdown';
import type { RaidResult, RaidState } from './game/raid';
import { ALL_VERSIONS, getRules, isClassic } from './game/versions';
import type { VersionRules } from './game/versions';
import { CountdownShow, LiveEvent } from './game/live-event';

const SETTINGS_KEY = 'ragdoll-lab.settings.v1';
const INTRO_KEY = 'ragdoll-lab.intro.v1';
const LOADOUT_KEY = 'ragdoll-lab.loadout.v1';
const SPAWN_KEY = 'ragdoll-lab.spawnkind.v1';
const MAP_KEY = 'ragdoll-lab.map.v1';
const UPDATE_SEEN_KEY = 'ragdoll-lab.update-seen.v1';
const TRIALS_KEY = 'ragdoll-lab.trials.v1';
const CAREER_KEY = 'ragdoll-lab.career.v1';
const BADGES_KEY = 'ragdoll-lab.badges.v1';
const LOCKDOWN_KEY = 'ragdoll-lab.lockdown.v1';
const VERSION_KEY = 'ragdoll-lab.version.v1';
const DEFAULT_SETTINGS: GameSettings = {
  gore: true,
  impactFrames: true,
  xray: true,
  sound: true,
  music: true,
  shake: true,
  quality: 'auto',
};
const MAX_ZOOM = 2.4;

const MAP_INFO: Record<MapId, { label: string; note: string }> = {
  bay07: {
    label: 'Bay 07',
    note: 'Bay 07: the original test chamber. Three decks and a big red door.',
  },
  reactor: {
    label: 'Reactor Bay 12',
    note: 'Reactor Bay 12: a cold coolant hall with five narrow decks and a glowing core.',
  },
  foundry: {
    label: 'Foundry 09',
    note: 'Foundry 09: a hot forge hall. A molten slag channel splits the floor and two flame vents fire every six seconds.',
  },
  cryo: {
    label: 'Cryo Vault',
    note: 'Cryo Vault: a frozen vault with four icy decks and stasis tubes. Two floor vents blast freezing mist every seven seconds.',
  },
  assembly: {
    label: 'Assembly 01',
    note: 'Assembly 01: a robot factory floor. Two shock grates flicker, then zap anything standing on them every few seconds.',
  },
  sump: {
    label: 'Sump 13',
    note: 'Sump 13: a toxic drain. Green sludge strips on the floor dissolve dummies, robots, crates and barrels.',
  },
  morgue: {
    label: 'Morgue 04',
    note: 'Morgue 04: a cold storage hall with steel decks and no hazards. A clean place for careful shots.',
  },
  orbit: {
    label: 'Orbital Dock 21',
    note: 'Orbital Dock 21: a space dock with low gravity. Everything floats and falls slowly.',
  },
  containment: {
    label: 'Containment 06',
    note: 'Containment 06: the breach ward. Two shock grates flicker and zap anything on the floor, and two freezing vents blast mist that freezes dummies solid.',
  },
};

const QUALITY_INFO: Record<Quality, { label: string; note: string }> = {
  auto: {
    label: 'Auto',
    note: 'Auto: watches your frame rate and lowers resolution first, then particles, shadows and physics, to keep play smooth. The FPS meter is in the top bar.',
  },
  low: {
    label: 'Low',
    note: 'Low: for slow devices. Lower resolution, no soft shadows, fewer particles and the lightest physics.',
  },
  medium: {
    label: 'Medium',
    note: 'Medium: balanced. Sharper than Low and lighter than High.',
  },
  high: {
    label: 'High',
    note: 'High: sharpest picture, soft shadows and the most particles. Pick Auto for smooth play on slower devices.',
  },
};

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage is optional */
  }
}

function loadSettings(): GameSettings {
  const raw = storageGet(SETTINGS_KEY);
  if (!raw) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const q = parsed.quality;
    return {
      gore: parsed.gore !== false,
      impactFrames: parsed.impactFrames !== false,
      xray: parsed.xray !== false,
      sound: parsed.sound !== false,
      music: parsed.music !== false,
      shake: parsed.shake !== false,
      quality: q === 'auto' || q === 'low' || q === 'medium' || q === 'high' ? q : 'auto',
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** Saved sidebar order, limited to the tools of the active version. */
function loadToolOrder(rules: VersionRules): ToolId[] {
  const allowed = new Set<ToolId>(rules.tools);
  const base = defaultToolOrder().filter((id) => allowed.has(id));
  const raw = storageGet(LOADOUT_KEY);
  if (!raw) return base;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return base;
    const seen = new Set<ToolId>();
    const out: ToolId[] = [];
    for (const id of parsed) {
      if (typeof id === 'string' && id in TOOL_BY_ID && allowed.has(id as ToolId) && !seen.has(id as ToolId)) {
        seen.add(id as ToolId);
        out.push(id as ToolId);
      }
    }
    for (const id of base) if (!seen.has(id)) out.push(id);
    return out;
  } catch {
    return base;
  }
}

function loadSpawnKind(rules: VersionRules): DummyKind {
  const raw = storageGet(SPAWN_KEY);
  return raw && (rules.dummies as string[]).includes(raw) && raw in DUMMY_TYPE_BY_ID ? (raw as DummyKind) : rules.dummies[0];
}

function loadMap(rules: VersionRules): MapId {
  const raw = storageGet(MAP_KEY);
  return raw && (rules.maps as string[]).includes(raw) ? (raw as MapId) : rules.maps[0];
}

/** Classic version picked in the Time Machine, or an empty string for the latest build. */
function loadClassicId(): string {
  const raw = storageGet(VERSION_KEY);
  return raw && isClassic(raw) ? raw : '';
}

/** Best Lockdown record saved on this device. */
function loadLockdownRecord(): { bestWave: number; bestScore: number } {
  const out = { bestWave: 0, bestScore: 0 };
  const raw = storageGet(LOCKDOWN_KEY);
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    const rec = parsed as Record<string, unknown>;
    if (typeof rec.bestWave === 'number' && Number.isFinite(rec.bestWave) && rec.bestWave > 0) {
      out.bestWave = Math.min(LOCKDOWN_WAVES, Math.floor(rec.bestWave));
    }
    if (typeof rec.bestScore === 'number' && Number.isFinite(rec.bestScore) && rec.bestScore > 0) {
      out.bestScore = Math.floor(rec.bestScore);
    }
  } catch {
    /* use zeroes */
  }
  return out;
}

/** Saved best trial times in seconds, keyed by trial id. */
function loadTrialBests(): Record<string, number> {
  const raw = storageGet(TRIALS_KEY);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (id in TRIAL_BY_ID && typeof value === 'number' && Number.isFinite(value) && value > 0) out[id] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** Saved lifetime action totals for badges. Missing or bad values count as zero. */
function loadCareer(): CareerStats {
  const out = {} as CareerStats;
  for (const stat of TRIAL_STATS) out[stat] = 0;
  const raw = storageGet(CAREER_KEY);
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
    for (const stat of TRIAL_STATS) {
      const value = (parsed as Record<string, unknown>)[stat];
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) out[stat] = value;
    }
  } catch {
    /* use zeroes */
  }
  return out;
}

/** Saved ids of earned badges. Unknown ids are ignored. */
function loadEarnedBadges(): Set<string> {
  const out = new Set<string>();
  const raw = storageGet(BADGES_KEY);
  if (!raw) return out;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return out;
    for (const id of parsed) {
      if (typeof id === 'string' && id in BADGE_BY_ID) out.add(id);
    }
  } catch {
    /* start with no badges */
  }
  return out;
}

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

function $button(id: string): HTMLButtonElement {
  return $(id) as HTMLButtonElement;
}

type TrophyTab = 'modes' | 'trials' | 'badges' | 'gear';
type UpdatesTab = 'notes' | 'time';
type TrialPauseOwner = 'trials' | 'help' | 'updates' | 'lore' | 'event';
const HUB_TABS: TrophyTab[] = ['modes', 'trials', 'badges', 'gear'];

async function start() {
  await Promise.allSettled([
    document.fonts.load('800 100px "Barlow Condensed"'),
    document.fonts.load('700 24px "Barlow Condensed"'),
    document.fonts.load('600 15px "Inter Variable"'),
    document.fonts.load('500 13px "Inter Variable"'),
  ]);

  const app = $('app');
  const classicInit = loadClassicId();
  const legacyActive = isClassic(classicInit);
  const rules: VersionRules = getRules(classicInit || 'latest');
  const hubAvailable = rules.lockdown || rules.trials || rules.badges || rules.special;
  const introVisibleInit = storageGet(INTRO_KEY) !== '1';
  const spawnKindInit = loadSpawnKind(rules);
  const mapIdInit = loadMap(rules);
  app.innerHTML = shellMarkup({
    introVisible: introVisibleInit,
    toolOrder: loadToolOrder(rules),
    spawnKind: spawnKindInit,
    dummies: rules.dummies,
  });
  refreshIcons();

  // DOM references (all exist before the Game is constructed).
  const canvas = $('game') as HTMLCanvasElement;
  const intro = $('intro');
  const statAlive = $('statAlive');
  const statSubjects = $('statSubjects');
  const statProps = $('statProps');
  const statFps = $('statFps');
  const slowmoBtn = $button('slowmoBtn');
  const pauseBtn = $button('pauseBtn');
  const resetBtn = $button('resetBtn');
  const trialsBtn = $button('trialsBtn');
  const updatesBtn = $button('updatesBtn');
  const loreBtn = $button('loreBtn');
  const helpBtn = $button('helpBtn');
  const settingsBtn = $button('settingsBtn');
  const rail = $('toolRail');
  const railList = $('railList');
  const railFilter = document.getElementById('railFilter') as HTMLInputElement | null;

  /**
   * Narrows the loadout by name or id. Category headings hide with their last
   * visible row, so a filtered rail reads as one short list rather than gaps.
   */
  function applyRailFilter() {
    if (!railList) return;
    const q = (railFilter?.value ?? '').trim().toLowerCase();
    const buttons = Array.from(railList.querySelectorAll<HTMLButtonElement>('.tool-btn'));
    const visibleCats = new Set<string>();
    for (const btn of buttons) {
      const name = (btn.dataset.tool ?? '').toLowerCase();
      const label = (btn.querySelector('.tool-name')?.textContent ?? '').toLowerCase();
      const match = !q || label.includes(q) || name.includes(q);
      btn.classList.toggle('is-filtered', !match);
      if (match) visibleCats.add(btn.dataset.cat ?? '');
    }
    for (const head of Array.from(railList.querySelectorAll<HTMLElement>('.rail-label'))) {
      head.classList.toggle('is-filtered', !visibleCats.has(head.dataset.cat ?? ''));
    }
  }

  railFilter?.addEventListener('input', applyRailFilter);
  railFilter?.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    if (railFilter.value) {
      railFilter.value = '';
      applyRailFilter();
    } else {
      railFilter.blur();
    }
  });
  const hintBar = $('hintBar');
  const spawnBar = $('spawnBar');
  const zoomOut = $button('zoomOut');
  const zoomLabel = $button('zoomLabel');
  const zoomIn = $button('zoomIn');
  const zoomReset = $button('zoomReset');
  const toastWrap = $('toastWrap');
  const settingsScrim = $('settingsScrim');
  const settingsPanel = $('settingsPanel');
  const settingsClose = $button('settingsClose');
  const goreCard = $('goreCard');
  const goreToggle = $button('goreToggle');
  const goreNote = $('goreNote');
  const soundToggle = $button('soundToggle');
  const musicToggle = $button('musicToggle');
  const shakeToggle = $button('shakeToggle');
  const impactToggle = $button('impactToggle');
  const xrayToggle = $button('xrayToggle');
  const qualityNote = $('qualityNote');
  const qualityBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-quality]'));
  const mapNote = $('mapNote');
  const mapBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('.seg-btn[data-map]'));
  const helpModal = $('helpModal');
  const helpBackdrop = $('helpBackdrop');
  const helpClose = $button('helpClose');
  const helpDone = $button('helpDone');
  const updatesModal = $('updatesModal');
  const updatesBackdrop = $('updatesBackdrop');
  const updatesClose = $button('updatesClose');
  const updatesDone = $button('updatesDone');
  const updatesTabs = Array.from(updatesModal.querySelectorAll<HTMLButtonElement>('.trials-tab'));
  const updatesTabNotes = $('updatesTabNotes');
  const updatesTabTime = $('updatesTabTime');
  const updatesPanelNotes = $('updatesPanelNotes');
  const updatesPanelTime = $('updatesPanelTime');
  const updatesBuildTip = $('updatesBuildTip');
  const legacyBanner = $('legacyBanner');
  const legacyLabel = $('legacyLabel');
  const legacyReturn = $button('legacyReturn');
  const eventStrip = $button('eventStrip');
  const eventModal = $('eventModal');
  const eventBackdrop = $('eventBackdrop');
  const eventClose = $button('eventClose');
  const eventDone = $button('eventDone');
  const eventWatch = $button('eventWatch');
  const view3dBtn = $button('view3dBtn');
  const brandSub = document.querySelector<HTMLElement>('.brand-sub');
  const loreModal = $('loreModal');
  const loreBackdrop = $('loreBackdrop');
  const loreClose = $button('loreClose');
  const loreDone = $button('loreDone');
  const trialHud = $('trialHud');
  const trialKicker = $('trialKicker');
  const trialTitle = $('trialTitle');
  const trialGoals = $('trialGoals');
  const trialTime = $('trialTime');
  const trialBest = $('trialBest');
  const trialQuit = $button('trialQuit');
  const trialsModal = $('trialsModal');
  const trialsBackdrop = $('trialsBackdrop');
  const trialsClose = $button('trialsClose');
  const trialsDone = $button('trialsDone');
  const trialsSummary = $('trialsSummary');
  const trialsProgressFill = $('trialsProgressFill');
  const trialsLead = $('trialsLead');
  const trialsTabs = Array.from(trialsModal.querySelectorAll<HTMLButtonElement>('.trials-tab'));
  const trialsTabCount = $('trialsTabCount');
  const badgesTabCount = $('badgesTabCount');
  const trialsPanelTrials = $('trialsPanelTrials');
  const trialsPanelBadges = $('trialsPanelBadges');
  const badgesSummary = $('badgesSummary');
  const badgesProgressFill = $('badgesProgressFill');
  const trialResultModal = $('trialResultModal');
  const trialResultBackdrop = $('trialResultBackdrop');
  const trialResultMedal = $('trialResultMedal');
  const trialResultKicker = $('trialResultKicker');
  const trialResultTitle = $('trialResultTitle');
  const trialResultLead = $('trialResultLead');
  const trialResultTime = $('trialResultTime');
  const trialResultBest = $('trialResultBest');
  const trialResultPar = $('trialResultPar');
  const trialResultGoals = $('trialResultGoals');
  const trialResultDone = $button('trialResultDone');
  const trialResultRetry = $button('trialResultRetry');
  const trialResultNext = $button('trialResultNext');
  const trialsPanelModes = $('trialsPanelModes');
  const trialsPanelGear = $('trialsPanelGear');
  const modesTrialsSummary = $('modesTrialsSummary');
  const lockdownBestChip = $('lockdownBestChip');
  const lockdownRecordEl = $('lockdownRecord');
  const lockdownStart = $button('lockdownStart');
  const gearSummary = $('gearSummary');
  const gearProgressFill = $('gearProgressFill');
  const gearTabCount = $('gearTabCount');
  const lockdownHud = $('lockdownHud');
  const lockdownKicker = $('lockdownKicker');
  const lockdownTitle = $('lockdownTitle');
  const lockdownGoals = $('lockdownGoals');
  const lockdownTime = $('lockdownTime');
  const lockdownScore = $('lockdownScore');
  const lockdownQuit = $button('lockdownQuit');
  const raidHud = $('raidHud');
  const raidKicker = $('raidKicker');
  const raidTag = $('raidTag');
  const raidTitle = $('raidTitle');
  const raidGoals = $('raidGoals');
  const raidArmFill = $('raidArmFill');
  const raidArmText = $('raidArmText');
  const raidRogueText = $('raidRogueText');
  const lockdownResultModal = $('lockdownResultModal');
  const lockdownResultBackdrop = $('lockdownResultBackdrop');
  const lockdownResultMedal = $('lockdownResultMedal');
  const lockdownResultKicker = $('lockdownResultKicker');
  const lockdownResultTitle = $('lockdownResultTitle');
  const lockdownResultLead = $('lockdownResultLead');
  const lockdownResultWave = $('lockdownResultWave');
  const lockdownResultScore = $('lockdownResultScore');
  const lockdownResultKills = $('lockdownResultKills');
  const lockdownResultBest = $('lockdownResultBest');
  const lockdownResultDone = $button('lockdownResultDone');
  const lockdownResultRetry = $button('lockdownResultRetry');
  const enterBtn = $button('enterBtn');
  const introSettings = $button('introSettings');

  let settings: GameSettings = loadSettings();
  let currentTool: ToolId = 'grab';
  let spawnKind: DummyKind = spawnKindInit;
  let mapId: MapId = mapIdInit;
  let slowmo = false;
  let settingsOpen = false;
  let helpOpen = false;
  let eventOpen = false;
  let eventWasLive: boolean | null = null;
  let updatesOpen = false;
  let updatesTab: UpdatesTab = 'notes';
  let loreOpen = false;
  let trialsOpen = false;
  let trialResultOpen = false;
  let trialPausedBy: TrialPauseOwner | null = null;
  let trophyTab: TrophyTab = 'modes';
  let introVisible = introVisibleInit;
  let paused = false;
  let trialDef: TrialDef | null = null;
  let trialState: TrialState | null = null;
  let trialBests: Record<string, number> = loadTrialBests();
  let career: CareerStats = loadCareer();
  let earnedBadges: Set<string> = loadEarnedBadges();
  let lockdownActive = false;
  let lockdownState: LockdownState | null = null;
  let lockdownRecord: { bestWave: number; bestScore: number } = loadLockdownRecord();
  let lockdownResultOpen = false;
  // True until the player has seen the update log for this version.
  let pendingAutoUpdate = storageGet(UPDATE_SEEN_KEY) !== VERSION;

  const gameSettings = (): GameSettings => ({
    ...settings,
    music: rules.music && settings.music,
    impactFrames: rules.impactFrames && settings.impactFrames,
    xray: rules.xray && settings.xray,
  });

  const game = new Game(
    canvas,
    gameSettings(),
    {
      onStats: updateStats,
      onCamera: updateZoom,
      onTrial: updateTrial,
      onCareer: updateCareer,
      onLockdown: updateLockdown,
      onRaid: updateRaid,
      onFps: updateFps,
    },
    mapIdInit,
  );
  game.loadCareer(career);
  game.setProgressEnabled(!legacyActive);
  game.setRaidEnabled(rules.raid);

  // ---- 3D view toggle ------------------------------------------------------
  const VIEW3D_KEY = 'ragdoll-lab.view3d.v1';
  let view3dWanted = storageGet(VIEW3D_KEY) === '1';

  function setView3D(on: boolean, quiet = false) {
    const ok = game.setView3D(on);
    view3dWanted = ok;
    view3dBtn.setAttribute('aria-pressed', ok ? 'true' : 'false');
    view3dBtn.classList.toggle('is-on', ok);
    storageSet(VIEW3D_KEY, ok ? '1' : '0');
    if (on && !ok) {
      if (!quiet) toast('3D view is not available on this device.', 'box', 'danger');
      return;
    }
    if (ok) game.playUiSound('tool');
    if (!quiet) toast(ok ? '3D view on. Right-drag to orbit.' : '2D view on.', 'box', ok ? 'neutral' : 'calm');
  }
  if (view3dWanted) setView3D(true, true);

  // ---- LIVE event cinematic ------------------------------------------------
  const liveOverlay = document.createElement('div');
  liveOverlay.id = 'liveEvent';
  liveOverlay.setAttribute('aria-hidden', 'true');
  liveOverlay.style.cssText = 'position:fixed;inset:0;z-index:80;background:#000;display:none;cursor:pointer;';
  const liveCanvas = document.createElement('canvas');
  liveCanvas.style.cssText = 'width:100%;height:100%;display:block;';
  liveOverlay.appendChild(liveCanvas);
  app.appendChild(liveOverlay);
  const liveCtx = liveCanvas.getContext('2d');
  let liveRunning = false;
  let liveRaf = 0;
  let liveLast = 0;
  let liveDpr = 1;
  /** 'countdown' rolls 10 -> 0, then 'event' plays the show on its own. */
  let livePhase: 'countdown' | 'event' = 'countdown';
  let liveCountdownStart = 0;
  let liveLastTickSec = 10;
  const liveCountdown = new CountdownShow();
  const liveEvent = new LiveEvent({
    onCue: (cue) => {
      try {
        if (cue === 'tick') game.audio.mineBeep();
        else if (cue === 'alarm') game.audio.raidAlarm();
        else if (cue === 'rift') game.audio.rocketLaunch();
        else if (cue === 'suction') game.audio.orbitalCall();
        else if (cue === 'lightning') game.audio.tesla();
        else if (cue === 'implode') game.audio.railCharge(1);
        else if (cue === 'boom') game.audio.explosion();
        else if (cue === 'title') game.audio.trialWin();
      } catch {
        /* sound is optional */
      }
    },
    onFinish: () => stopLiveEvent(),
  });

  /** Hands the overlay from the countdown to the live event at zero. */
  function beginLiveShow() {
    livePhase = 'event';
    liveLast = performance.now();
    liveEvent.start();
  }

  function liveFrame(now: number) {
    if (!liveRunning) return;
    const dt = Math.min(0.05, Math.max(0, (now - liveLast) / 1000));
    liveLast = now;
    const cdElapsed = (now - liveCountdownStart) / 1000;
    if (livePhase === 'event') {
      liveEvent.update(dt);
      if (!liveRunning) return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (liveCanvas.width !== Math.round(w * dpr) || liveCanvas.height !== Math.round(h * dpr)) {
      liveCanvas.width = Math.round(w * dpr);
      liveCanvas.height = Math.round(h * dpr);
      liveDpr = dpr;
    }
    if (liveCtx) {
      liveCtx.setTransform(liveDpr, 0, 0, liveDpr, 0, 0);
      if (livePhase === 'countdown') liveCountdown.draw(liveCtx, w, h, cdElapsed);
      else liveEvent.draw(liveCtx, w, h);
    }
    if (liveRunning && livePhase === 'countdown') {
      const rem = Math.max(0, liveCountdown.duration - cdElapsed);
      const sec = Math.ceil(rem);
      if (sec < liveLastTickSec) {
        liveLastTickSec = sec;
        try {
          game.audio.mineBeep();
        } catch {
          /* sound is optional */
        }
      }
      if (cdElapsed >= liveCountdown.duration) beginLiveShow();
    }
    if (liveRunning) liveRaf = requestAnimationFrame(liveFrame);
  }

  function startLiveEvent() {
    if (liveRunning) return;
    if (eventOpen) closeEvent(false);
    if (updatesOpen) closeUpdates(false);
    if (settingsOpen) closeSettings(false);
    if (helpOpen) closeHelp(false);
    if (loreOpen) closeLore(false);
    if (introVisible) {
      // The show starts by itself on load, so the welcome screen must not stay
      // under it and block the lab when the show ends.
      introVisible = false;
      storageSet(INTRO_KEY, '1');
      intro.classList.add('hidden');
      updateBlocking();
    }
    liveRunning = true;
    livePhase = 'countdown';
    liveOverlay.style.display = 'block';
    liveOverlay.setAttribute('aria-hidden', 'false');
    game.audio.unlock();
    liveCountdownStart = performance.now();
    liveLast = liveCountdownStart;
    liveLastTickSec = liveCountdown.duration;
    liveRaf = requestAnimationFrame(liveFrame);
  }

  function stopLiveEvent() {
    if (!liveRunning) return;
    liveRunning = false;
    if (liveRaf) cancelAnimationFrame(liveRaf);
    liveRaf = 0;
    liveOverlay.style.display = 'none';
    liveOverlay.setAttribute('aria-hidden', 'true');
    toast('The lab is open. Welcome to v6.000.', 'sparkles', 'neutral');
    if (pendingAutoUpdate) window.setTimeout(showAutoUpdate, 420);
  }

  function skipLiveEvent() {
    if (!liveRunning) return;
    if (livePhase === 'countdown') beginLiveShow();
    else liveEvent.skip();
  }

  function updateStats(stats: Stats) {
    statAlive.textContent = String(stats.alive);
    statSubjects.textContent = String(stats.subjects);
    statProps.textContent = String(stats.props);
  }

  function updateFps(fps: number) {
    statFps.textContent = String(fps);
  }

  function updateZoom(zoom: number) {
    zoomLabel.textContent = `${Math.round(zoom * 100)}%`;
    zoomOut.disabled = zoom <= 1.001;
    zoomLabel.disabled = Math.abs(zoom - 1) < 0.001;
    zoomIn.disabled = zoom >= MAX_ZOOM - 0.001;
  }

  // -------------------------------------------------------------------------
  // Lab Trials
  // -------------------------------------------------------------------------

  /** Refreshes the trial cards with saved best times, medals and medal totals. */
  function paintTrials() {
    for (const t of TRIALS) {
      const best = trialBests[t.id];
      const bestEl = trialsModal.querySelector<HTMLElement>(`[data-best="${t.id}"]`);
      const badge = trialsModal.querySelector<HTMLElement>(`[data-trial-medal="${t.id}"]`);
      const card = trialsModal.querySelector<HTMLElement>(`.trial-card[data-trial="${t.id}"]`);
      if (best !== undefined) {
        const medal = medalFor(t, best);
        if (bestEl) bestEl.textContent = `Best ${formatTrialTime(best)}`;
        if (badge) {
          badge.textContent = medal.charAt(0).toUpperCase() + medal.slice(1);
          badge.className = `trial-badge ${medal}`;
        }
        if (card) card.classList.add('done');
      } else {
        if (bestEl) bestEl.textContent = 'No time yet';
        if (badge) {
          badge.textContent = 'New';
          badge.className = 'trial-badge new';
        }
        if (card) card.classList.remove('done');
      }
    }
    const tally = tallyTrials(trialBests);
    trialsSummary.textContent =
      tally.done === 0
        ? `0 of ${TRIALS.length} complete`
        : `${tally.done} of ${TRIALS.length} complete · ${tally.gold} gold, ${tally.silver} silver, ${tally.bronze} bronze`;
    trialsProgressFill.style.width = `${(tally.done / TRIALS.length) * 100}%`;
    trialsTabCount.textContent = `${tally.done}/${TRIALS.length}`;
    modesTrialsSummary.textContent = tally.done === 0 ? `0 of ${TRIALS.length} complete` : `${tally.done} of ${TRIALS.length} complete · ${tally.gold} gold`;
  }

  /** Refreshes the Lockdown record shown on the Modes tab. */
  function paintLockdownRecord() {
    lockdownBestChip.textContent = `Best: wave ${lockdownRecord.bestWave}`;
    lockdownRecordEl.textContent =
      lockdownRecord.bestWave > 0 || lockdownRecord.bestScore > 0
        ? `Best wave ${lockdownRecord.bestWave} · ${lockdownRecord.bestScore.toLocaleString('en-US')} points`
        : 'No runs yet';
  }

  /** True when the player owns the badge that unlocks this special item. */
  function isToolUnlocked(id: ToolId): boolean {
    const tool = TOOL_BY_ID[id];
    if (!tool?.unlockBadge) return true;
    return earnedBadges.has(tool.unlockBadge);
  }

  /** Shows a lock on special tools that are not unlocked yet. */
  function refreshRailLocks() {
    rail.querySelectorAll<HTMLButtonElement>('.tool-btn').forEach((btn) => {
      const id = btn.dataset.tool as ToolId;
      const tool = id ? TOOL_BY_ID[id] : null;
      const locked = !!tool?.unlockBadge && !isToolUnlocked(id);
      btn.classList.toggle('locked', locked);
      if (locked && tool?.unlockBadge) {
        const badge = BADGE_BY_ID[tool.unlockBadge];
        btn.title = `Locked — earn ${badge?.name ?? 'its badge'} to unlock ${tool.name}`;
        btn.setAttribute('aria-label', `${tool.name} (locked). Earn ${badge?.name ?? 'its badge'} to unlock.`);
      } else if (tool) {
        btn.title = `${tool.name} — ${tool.desc}`;
        btn.setAttribute('aria-label', `${tool.name}: ${tool.desc}`);
      }
      btn.setAttribute('aria-disabled', String(locked));
    });
    refreshIcons();
  }

  /** Refreshes the Gear tab: unlock state, badge progress and Equip buttons. */
  function paintGear() {
    const ctx = { career, trialBests, lockdown: lockdownRecord };
    const special = TOOLS.filter((t) => t.category === 'special');
    let unlocked = 0;
    for (const tool of special) {
      const badge = tool.unlockBadge ? BADGE_BY_ID[tool.unlockBadge] : null;
      const owned = isToolUnlocked(tool.id);
      if (owned) unlocked++;
      const p = badge ? badge.progress(ctx) : null;
      const card = trialsModal.querySelector<HTMLElement>(`.gear-card[data-gear-card="${tool.id}"]`);
      const state = trialsModal.querySelector<HTMLElement>(`[data-gear-state="${tool.id}"]`);
      const prog = trialsModal.querySelector<HTMLElement>(`[data-gear-progress="${tool.id}"]`);
      const fill = trialsModal.querySelector<HTMLElement>(`[data-gear-fill="${tool.id}"]`);
      const btn = trialsModal.querySelector<HTMLButtonElement>(`[data-gear-equip="${tool.id}"]`);
      if (card) card.classList.toggle('earned', owned);
      if (state) state.textContent = owned ? 'Unlocked' : 'Locked';
      if (prog) prog.textContent = p ? `${formatBadgeValue(p.value)} / ${formatBadgeValue(p.target)}` : '';
      if (fill) fill.style.width = `${owned ? 100 : p ? Math.min(100, (p.value / p.target) * 100) : 0}%`;
      if (btn) {
        btn.disabled = !owned;
        btn.innerHTML = `<i data-lucide="${owned ? 'check' : 'lock'}"></i>${owned ? 'Equip' : 'Locked'}`;
      }
    }
    gearSummary.textContent = `${unlocked} of ${special.length} special items unlocked`;
    gearProgressFill.style.width = `${(unlocked / Math.max(1, special.length)) * 100}%`;
    gearTabCount.textContent = `${unlocked}/${special.length}`;
    refreshIcons();
  }

  /** Refreshes the badge cards with earned marks and live progress bars. */
  function paintBadges() {
    const ctx = { career, trialBests, lockdown: lockdownRecord };
    let earned = 0;
    for (const b of BADGES) {
      const p = b.progress(ctx);
      const isEarned = earnedBadges.has(b.id);
      if (isEarned) earned++;
      const card = trialsModal.querySelector<HTMLElement>(`.badge-card[data-badge-card="${b.id}"]`);
      const num = trialsModal.querySelector<HTMLElement>(`[data-badge-num="${b.id}"]`);
      const fill = trialsModal.querySelector<HTMLElement>(`[data-badge-fill="${b.id}"]`);
      if (card) card.classList.toggle('earned', isEarned);
      if (num) num.textContent = isEarned ? 'Earned' : `${formatBadgeValue(p.value)} / ${formatBadgeValue(p.target)}`;
      if (fill) fill.style.width = `${isEarned ? 100 : Math.min(100, (p.value / p.target) * 100)}%`;
    }
    badgesSummary.textContent = `${earned} of ${BADGES.length} earned`;
    badgesProgressFill.style.width = `${(earned / BADGES.length) * 100}%`;
    badgesTabCount.textContent = `${earned}/${BADGES.length}`;
  }

  /** Unlocks any badges whose goal is now met. New unlocks pop up on screen. */
  function syncBadges(announce = true): number {
    const ctx = { career, trialBests, lockdown: lockdownRecord };
    const fresh: BadgeDef[] = [];
    for (const badge of BADGES) {
      if (earnedBadges.has(badge.id)) continue;
      if (badge.progress(ctx).done) {
        earnedBadges.add(badge.id);
        fresh.push(badge);
      }
    }
    if (!fresh.length) return 0;
    storageSet(BADGES_KEY, JSON.stringify([...earnedBadges]));
    if (announce) {
      const shown = fresh.slice(0, 2);
      for (const badge of shown) toast(`Badge earned: ${badge.name}`, 'award', 'neutral');
      const more = fresh.length - shown.length;
      if (more > 0) toast(`+${more} more ${more === 1 ? 'badge' : 'badges'} earned`, 'award', 'neutral');
      // Announce any special item that this badge unlocks.
      const freshIds = new Set(fresh.map((b) => b.id));
      for (const tool of TOOLS) {
        if (tool.unlockBadge && freshIds.has(tool.unlockBadge)) {
          toast(`Special item unlocked: ${tool.name} (${tool.hotkey})`, 'sparkles', 'neutral');
        }
      }
    }
    paintGear();
    refreshRailLocks();
    return fresh.length;
  }

  /** Lifetime totals from the game: save them, check badges and refresh the badge tab. */
  function updateCareer(next: CareerStats) {
    if (legacyActive) return;
    career = next;
    storageSet(CAREER_KEY, JSON.stringify(career));
    syncBadges(true);
    paintBadges();
    paintGear();
  }

  /** Switches between the Lab hub tabs. */
  function setTrophyTab(tab: TrophyTab, sound = true) {
    trophyTab = tab;
    for (const btn of trialsTabs) {
      const on = btn.dataset.trophyTab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    trialsPanelModes.hidden = tab !== 'modes';
    trialsPanelTrials.hidden = tab !== 'trials';
    trialsPanelBadges.hidden = tab !== 'badges';
    trialsPanelGear.hidden = tab !== 'gear';
    trialsLead.textContent =
      tab === 'modes'
        ? `Pick a mode. Clear 12 Lockdown waves for score, or take on ${TRIALS.length} timed Lab Trials across all eight chambers. Best scores and times are saved on this device.`
        : tab === 'trials'
          ? 'Pick a trial. The scene resets, the timer starts and your goals appear in the corner. Finish fast for gold. Best times and medals are saved on this device.'
          : tab === 'gear'
            ? 'Special items unlock when you earn their badge. Equip an unlocked item here, or pick it from the Special group in the sidebar.'
            : 'Earn badges in the sandbox, Lockdown and Lab Trials. Every badge shows its goal and your progress. Earned badges are saved on this device.';
    if (sound) game.playUiSound('click');
  }

  /** Switches between Patch notes and Time machine in the update log. */
  function setUpdatesTab(tab: UpdatesTab, sound = true) {
    updatesTab = tab;
    for (const btn of updatesTabs) {
      const on = btn.dataset.updatesTab === tab;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
      btn.tabIndex = on ? 0 : -1;
    }
    updatesPanelNotes.hidden = tab !== 'notes';
    updatesPanelTime.hidden = tab !== 'time';
    if (tab === 'time') paintTimeMachine();
    if (sound) game.playUiSound('click');
  }

  /** Marks the active build in the Time Machine list. */
  function paintTimeMachine() {
    const activeId = legacyActive ? rules.id : 'latest';
    updatesModal.querySelectorAll<HTMLElement>('[data-tm-card]').forEach((card) => {
      const id = card.dataset.tmCard ?? 'latest';
      card.classList.toggle('active-version', id === activeId);
    });
    updatesModal.querySelectorAll<HTMLButtonElement>('[data-version-play]').forEach((btn) => {
      const id = btn.dataset.versionPlay ?? 'latest';
      const isActive = id === activeId;
      btn.disabled = isActive;
      const v = ALL_VERSIONS.find((ver) => ver.id === id);
      if (isActive) btn.textContent = id === 'latest' ? 'Playing latest build' : `Playing v${v?.version ?? id}`;
      else btn.textContent = id === 'latest' ? 'Play latest build' : `Play v${v?.version ?? id}`;
    });
    updatesBuildTip.innerHTML = legacyActive
      ? `<i data-lucide="history"></i>Classic build: v${rules.version} · Latest: v${VERSION}`
      : `<i data-lucide="history"></i>Current build: v${VERSION}`;
    refreshIcons();
  }

  /** Applies classic-version limits to the shell (banner, hidden buttons, disabled settings). */
  function paintLegacyState() {
    if (!legacyActive) return;
    legacyBanner.hidden = false;
    legacyLabel.textContent = `Classic build v${rules.version} · ${rules.title} — old rules apply`;
    if (brandSub) brandSub.textContent = `Classic build · v${rules.version}`;
    document.body.classList.add('legacy-active');
  }

  /** Live trial state from the game: updates the corner HUD and opens the result card. */
  function updateTrial(state: TrialState | null) {
    trialState = state;
    if (!state || !trialDef) {
      trialHud.hidden = true;
      if (!lockdownActive) document.body.classList.remove('trial-active');
      return;
    }
    const def = trialDef;
    trialHud.hidden = false;
    document.body.classList.add('trial-active');
    trialKicker.textContent = `Lab Trial ${String(def.index).padStart(2, '0')} · ${trialMapLabel(def.map)}`;
    trialTitle.textContent = def.title;
    trialGoals.innerHTML = def.goals
      .map((g) => {
        const have = state.counts[g.stat] ?? 0;
        const done = have >= g.target;
        return `<div class="trial-goal${done ? ' done' : ''}"><span class="trial-goal-mark"></span><span>${g.label}</span><span class="trial-goal-num">${Math.min(g.target, Math.floor(have))}/${g.target}</span></div>`;
      })
      .join('');
    trialTime.textContent = formatTrialTime(state.elapsed);
    trialTime.classList.toggle('complete', state.complete);
    const best = trialBests[def.id];
    trialBest.textContent =
      best !== undefined
        ? `Best ${formatTrialTime(best)} · Gold ${formatTrialTime(def.par)}`
        : `Gold target ${formatTrialTime(def.par)}`;
    if (state.complete) finishTrial(state, def);
  }

  function finishTrial(state: TrialState, def: TrialDef) {
    if (trialResultOpen) return;
    const time = state.elapsed;
    const medal = medalFor(def, time);
    const prev = trialBests[def.id];
    const isNewBest = prev === undefined || time < prev;
    if (isNewBest) {
      trialBests = { ...trialBests, [def.id]: time };
      storageSet(TRIALS_KEY, JSON.stringify(trialBests));
    }
    // Flush lifetime totals and trial badges now so the new best is counted at once.
    game.flushCareer();
    paintTrials();
    paintBadges();
    paintGear();
    if (!paused) setPaused(true);
    trialResultOpen = true;
    const idx = TRIALS.findIndex((t) => t.id === def.id);
    const next = idx >= 0 ? TRIALS[idx + 1] ?? null : null;
    const medalName = medal === 'gold' ? 'Gold' : medal === 'silver' ? 'Silver' : 'Bronze';
    trialResultModal.dataset.medal = medal;
    trialResultKicker.textContent = isNewBest ? 'New best time' : 'Trial complete';
    trialResultTitle.textContent = def.title;
    trialResultLead.textContent = next
      ? `${medalName} medal! Next up: ${next.title}.`
      : `${medalName} medal! You cleared every trial. The lab is yours.`;
    trialResultMedal.innerHTML = `<i data-lucide="${medal === 'gold' ? 'trophy' : 'medal'}"></i>`;
    trialResultTime.textContent = formatTrialTime(time);
    trialResultBest.textContent = formatTrialTime(trialBests[def.id] ?? time);
    trialResultPar.textContent = formatTrialTime(def.par);
    trialResultGoals.innerHTML = def.goals
      .map((g) => `<span><i data-lucide="circle-check"></i>${g.label}</span>`)
      .join('');
    trialResultNext.hidden = !next;
    trialResultNext.dataset.next = next ? next.id : '';
    trialResultRetry.dataset.retry = def.id;
    refreshIcons();
    trialResultModal.classList.add('open');
    trialResultModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    if (next) trialResultNext.focus({ preventScroll: true });
    else trialResultDone.focus({ preventScroll: true });
  }

  function closeTrialResult() {
    if (!trialResultOpen) return;
    trialResultOpen = false;
    trialResultModal.classList.remove('open');
    trialResultModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
  }

  /** Stops the active trial but keeps the current scene and tools. */
  function endTrial(silent = true) {
    if (!trialDef) return;
    game.cancelTrial();
    trialDef = null;
    trialState = null;
    trialPausedBy = null;
    trialHud.hidden = true;
    if (!lockdownActive) document.body.classList.remove('trial-active');
    if (!silent) toast('Trial ended. Sandbox mode.', 'flag', 'calm');
  }

  /** Pauses a running trial or Lockdown run while a window is open. */
  function pauseTrialFor(owner: TrialPauseOwner) {
    const liveTrial = !!trialDef && !!trialState && !trialState.complete;
    const liveLockdown = lockdownActive && !lockdownResultOpen && !paused;
    if ((liveTrial || liveLockdown) && !paused) {
      setPaused(true);
      trialPausedBy = owner;
    }
  }

  function resumeTrialFrom(owner: TrialPauseOwner) {
    if (trialPausedBy !== owner) return;
    trialPausedBy = null;
    if (paused) setPaused(false);
  }

  function startTrialById(id: string) {
    const def = TRIAL_BY_ID[id];
    if (!def || !rules.trials) return;
    if (trialsOpen) closeTrials(false, false);
    if (lockdownActive) endLockdown(true);
    if (trialResultOpen) closeTrialResult();
    if (settingsOpen) closeSettings(false);
    if (updatesOpen) closeUpdates(false);
    if (helpOpen) closeHelp(false);
    if (loreOpen) closeLore(false);
    trialPausedBy = null;
    if (paused) setPaused(false);
    trialDef = def;
    trialState = null;
    mapId = def.map;
    storageSet(MAP_KEY, mapId);
    paintSettings();
    // Game.startTrial emits the first trial state synchronously, which fills the HUD.
    game.startTrial(def);
    toast(`Trial ${String(def.index).padStart(2, '0')}: ${def.title}`, 'trophy', 'neutral');
    game.playUiSound('tool');
  }

  function openTrials() {
    if (trialsOpen || trialResultOpen || lockdownResultOpen || !hubAvailable) return;
    if (settingsOpen) closeSettings(false);
    if (updatesOpen) closeUpdates(false);
    if (helpOpen) closeHelp(false);
    if (loreOpen) closeLore(false);
    pauseTrialFor('trials');
    setTrophyTab(initialHubTab(), false);
    trialsOpen = true;
    paintTrials();
    paintBadges();
    paintGear();
    paintLockdownRecord();
    trialsModal.classList.add('open');
    trialsModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    game.playUiSound('click');
    trialsClose.focus({ preventScroll: true });
  }

  function closeTrials(playSound = true, resume = true) {
    if (!trialsOpen) return;
    trialsOpen = false;
    trialsModal.classList.remove('open');
    trialsModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
    const shouldResume = resume && trialPausedBy === 'trials';
    if (trialPausedBy === 'trials') trialPausedBy = null;
    if (shouldResume && paused) setPaused(false);
    if (playSound) game.playUiSound('click');
  }

  function quitTrial() {
    if (!trialResultOpen) endTrial(false);
    if (paused && !trialResultOpen) setPaused(false);
    game.playUiSound('click');
  }

  function resultDoneAction() {
    if (!trialResultOpen) return;
    closeTrialResult();
    endTrial(true);
    if (paused) setPaused(false);
    game.playUiSound('click');
  }

  function resultRetryAction() {
    const id = trialResultRetry.dataset.retry;
    closeTrialResult();
    if (id) startTrialById(id);
    else resultDoneAction();
  }

  function resultNextAction() {
    const id = trialResultNext.dataset.next;
    if (!id) {
      resultDoneAction();
      return;
    }
    closeTrialResult();
    startTrialById(id);
  }

  // -------------------------------------------------------------------------
  // Lockdown mode
  // -------------------------------------------------------------------------

  /** Live Lockdown state: updates the corner HUD and opens the result card at the end. */
  function updateLockdown(state: LockdownState | null) {
    if (!state) {
      lockdownState = null;
      lockdownHud.hidden = true;
      if (!trialDef) document.body.classList.remove('trial-active');
      return;
    }
    lockdownState = state;
    if (lockdownResultOpen && (state.status === 'over' || state.status === 'won')) {
      lockdownHud.hidden = true;
      return;
    }
    lockdownHud.hidden = false;
    document.body.classList.add('trial-active');
    lockdownKicker.textContent = `Lockdown · Wave ${state.wave} of ${LOCKDOWN_WAVES}`;
    if (state.status === 'break') {
      lockdownTitle.textContent = `Wave ${state.wave} incoming`;
      lockdownGoals.innerHTML =
        `<div class="trial-goal"><span class="trial-goal-mark"></span><span>Get ready</span><span class="trial-goal-num">${Math.max(0, state.breakLeft).toFixed(1)}s</span></div>` +
        `<div class="trial-goal"><span class="trial-goal-mark"></span><span>Best wave</span><span class="trial-goal-num">${Math.max(lockdownRecord.bestWave, Math.max(0, state.wave - 1))}</span></div>`;
    } else if (state.status === 'wave') {
      lockdownTitle.textContent = `Wave ${state.wave}`;
      lockdownGoals.innerHTML =
        `<div class="trial-goal${state.threats === 0 ? ' done' : ''}"><span class="trial-goal-mark"></span><span>Clear all dummies</span><span class="trial-goal-num">${state.threats} left</span></div>` +
        `<div class="trial-goal"><span class="trial-goal-mark"></span><span>Defeats</span><span class="trial-goal-num">${state.kills}</span></div>`;
    } else {
      lockdownTitle.textContent = state.status === 'won' ? 'Lockdown cleared!' : 'Lockdown over';
      lockdownGoals.innerHTML = `<div class="trial-goal"><span class="trial-goal-mark"></span><span>Defeats</span><span class="trial-goal-num">${state.kills}</span></div>`;
    }
    lockdownTime.textContent = formatTrialTime(state.status === 'break' ? state.breakLeft : state.timeLeft);
    lockdownTime.classList.toggle('complete', state.status === 'break' || state.status === 'won');
    lockdownScore.textContent = `Score ${state.score.toLocaleString('en-US')} · Defeats ${state.kills}`;
    if (state.status === 'over' || state.status === 'won') finishLockdown(state);
  }

  let raidResultShown: RaidResult | null = null;

  function updateRaid(state: RaidState | null) {
    if (!state) {
      raidHud.hidden = true;
      raidHud.classList.remove('is-win', 'is-lost');
      document.body.classList.remove('raid-active');
      raidResultShown = null;
      return;
    }
    raidHud.hidden = false;
    document.body.classList.add('raid-active');
    raidHud.classList.toggle('is-win', state.result === 'repelled');
    raidHud.classList.toggle('is-lost', state.result === 'arm-lost');
    raidKicker.textContent = state.result ? 'Bay 07 · Raid over' : 'Security alert · Bay 07';
    raidTag.textContent = state.result === 'repelled' ? 'CLEAR' : state.result === 'arm-lost' ? 'LOST' : 'RAID';
    raidTitle.textContent =
      state.result === 'repelled' ? 'Raid repelled!' : state.result === 'arm-lost' ? 'Arm destroyed!' : 'Raid! Rogues loose';
    const pct = Math.max(0, Math.min(100, Math.round((state.armHp / state.armMax) * 100)));
    raidGoals.innerHTML =
      `<div class="trial-goal${state.roguesLeft === 0 ? ' done' : ''}"><span class="trial-goal-mark"></span><span>Stop the rogues</span><span class="trial-goal-num">${state.roguesLeft} left</span></div>` +
      `<div class="trial-goal${state.squadLeft > 0 ? ' done' : ''}"><span class="trial-goal-mark"></span><span>Special forces squad</span><span class="trial-goal-num">${state.squadLeft} on site</span></div>`;
    raidArmFill.style.width = `${pct}%`;
    raidArmFill.classList.toggle('low', pct <= 35);
    raidArmText.textContent = `Arm ${pct}%`;
    raidArmText.classList.toggle('complete', state.result === 'repelled');
    raidRogueText.textContent = `Rogues ${state.roguesLeft}/${state.roguesTotal}`;
    if (state.result && raidResultShown !== state.result) {
      raidResultShown = state.result;
      if (state.result === 'repelled') toast('Raid repelled! The weapon arm is safe.', 'shield', 'calm');
      else toast('The weapon arm was destroyed!', 'triangle-alert', 'danger');
    } else if (!state.result) {
      raidResultShown = null;
    }
  }

  function finishLockdown(state: LockdownState) {
    if (lockdownResultOpen) return;
    const won = state.status === 'won';
    const cleared = won ? LOCKDOWN_WAVES : Math.max(0, state.wave - 1);
    const newWaveBest = cleared > lockdownRecord.bestWave;
    const newScoreBest = state.score > lockdownRecord.bestScore;
    if (newWaveBest) lockdownRecord.bestWave = cleared;
    if (newScoreBest) lockdownRecord.bestScore = state.score;
    if (newWaveBest || newScoreBest) storageSet(LOCKDOWN_KEY, JSON.stringify(lockdownRecord));
    // Flush totals so wave badges are counted at once.
    game.flushCareer();
    paintLockdownRecord();
    paintTrials();
    paintBadges();
    paintGear();
    if (!paused) setPaused(true);
    lockdownResultOpen = true;
    lockdownHud.hidden = true;
    lockdownResultModal.dataset.status = state.status;
    lockdownResultKicker.textContent = won ? 'All waves cleared' : newScoreBest || newWaveBest ? 'New Lockdown record' : 'Lockdown over';
    lockdownResultTitle.textContent = won ? 'Lockdown cleared!' : `Wave ${state.wave} failed`;
    lockdownResultLead.textContent = won
      ? `You cleared all ${LOCKDOWN_WAVES} waves in Bay 07. The lab is quiet again.`
      : `The wave timer ran out on wave ${state.wave}. ${cleared > 0 ? `You cleared ${cleared} wave${cleared === 1 ? '' : 's'}.` : 'Clear wave 1 next time.'}`;
    lockdownResultMedal.innerHTML = `<i data-lucide="${won ? 'trophy' : 'shield'}"></i>`;
    lockdownResultWave.textContent = `${cleared} / ${LOCKDOWN_WAVES}`;
    lockdownResultScore.textContent = state.score.toLocaleString('en-US');
    lockdownResultKills.textContent = String(state.kills);
    lockdownResultBest.innerHTML = `<span><i data-lucide="trophy"></i>Best: wave ${lockdownRecord.bestWave} · ${lockdownRecord.bestScore.toLocaleString('en-US')} points${newWaveBest || newScoreBest ? ' (new record!)' : ''}</span>`;
    refreshIcons();
    lockdownResultModal.classList.add('open');
    lockdownResultModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    lockdownResultRetry.focus({ preventScroll: true });
  }

  function closeLockdownResult() {
    if (!lockdownResultOpen) return;
    lockdownResultOpen = false;
    lockdownResultModal.classList.remove('open');
    lockdownResultModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
  }

  function startLockdownRun() {
    if (!rules.lockdown) return;
    if (trialsOpen) closeTrials(false, false);
    if (trialResultOpen) closeTrialResult();
    if (lockdownResultOpen) closeLockdownResult();
    if (settingsOpen) closeSettings(false);
    if (updatesOpen) closeUpdates(false);
    if (helpOpen) closeHelp(false);
    if (loreOpen) closeLore(false);
    if (trialDef) endTrial(true);
    trialPausedBy = null;
    if (slowmo) setSlowmo(false);
    if (paused) setPaused(false);
    mapId = 'bay07';
    storageSet(MAP_KEY, mapId);
    paintSettings();
    lockdownActive = true;
    lockdownState = null;
    // Game.startLockdown emits the first Lockdown state synchronously, which fills the HUD.
    game.startLockdown();
    toast('Lockdown started · clear wave 1', 'shield', 'neutral');
    game.playUiSound('tool');
  }

  /** Stops Lockdown and returns to the Bay 07 sandbox. */
  function endLockdown(silent = true) {
    if (!lockdownActive) return;
    game.cancelLockdown();
    lockdownActive = false;
    lockdownState = null;
    lockdownHud.hidden = true;
    trialPausedBy = null;
    if (!trialDef) document.body.classList.remove('trial-active');
    if (!silent) toast('Lockdown ended. Sandbox mode.', 'flag', 'calm');
  }

  function quitLockdown() {
    if (!lockdownResultOpen) {
      closeLockdownResult();
      endLockdown(false);
    }
    if (paused && !lockdownResultOpen) setPaused(false);
    game.playUiSound('click');
  }

  function lockdownResultDoneAction() {
    if (!lockdownResultOpen) return;
    closeLockdownResult();
    endLockdown(true);
    if (paused) setPaused(false);
    game.playUiSound('click');
  }

  function lockdownResultRetryAction() {
    if (!lockdownResultOpen) return;
    closeLockdownResult();
    startLockdownRun();
  }

  function setSwitch(el: HTMLButtonElement, on: boolean) {
    el.setAttribute('aria-checked', String(on));
    el.classList.toggle('on', on);
  }

  function paintSettings() {
    setSwitch(goreToggle, settings.gore);
    setSwitch(soundToggle, settings.sound);
    setSwitch(musicToggle, rules.music && settings.music);
    musicToggle.disabled = !settings.sound || !rules.music;
    musicToggle.title = !rules.music ? 'Not in this classic version' : settings.sound ? '' : 'Turn Sound effects on first';
    setSwitch(shakeToggle, settings.shake);
    setSwitch(impactToggle, rules.impactFrames && settings.impactFrames);
    setSwitch(xrayToggle, rules.xray && settings.xray);
    impactToggle.disabled = !rules.impactFrames;
    xrayToggle.disabled = !rules.xray;
    impactToggle.title = rules.impactFrames ? '' : 'Not in this classic version';
    xrayToggle.title = rules.xray ? '' : 'Not in this classic version';
    goreCard.classList.toggle('off', !settings.gore);
    goreNote.textContent = settings.gore
      ? 'Enabled. Shots spray blood, leave stains and can tear limbs off.'
      : 'Disabled. No blood, no stains and no dismemberment. Existing gore is cleared.';
    qualityBtns.forEach((btn) => {
      const on = btn.dataset.quality === settings.quality;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    qualityNote.textContent = QUALITY_INFO[settings.quality].note;
    mapBtns.forEach((btn) => {
      const id = btn.dataset.map as MapId;
      const avail = rules.maps.includes(id);
      const on = id === mapId;
      btn.disabled = !avail;
      btn.title = avail ? '' : 'Not in this classic version';
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    mapNote.textContent = legacyActive
      ? `Classic build v${rules.version}: chambers in this version — ${rules.maps.map((m) => MAP_INFO[m].label).join(', ')}.`
      : MAP_INFO[mapId].note;
  }

  function toast(message: string, icon = 'sparkles', tone: 'neutral' | 'danger' | 'calm' = 'neutral') {
    const el = document.createElement('div');
    el.className = `toast ${tone}`;
    el.innerHTML = `<span class="toast-ico"><i data-lucide="${icon}"></i></span><span>${message}</span>`;
    toastWrap.appendChild(el);
    while (toastWrap.children.length > 3) toastWrap.firstElementChild?.remove();
    refreshIcons();
    window.setTimeout(() => el.classList.add('out'), 2200);
    window.setTimeout(() => el.remove(), 2650);
  }

  function updateBlocking() {
    document.body.classList.toggle(
      'ui-blocking',
      settingsOpen || helpOpen || eventOpen || updatesOpen || loreOpen || trialsOpen || trialResultOpen || lockdownResultOpen || introVisible,
    );
  }

  function changeSetting(key: 'gore' | 'impactFrames' | 'xray' | 'sound' | 'music' | 'shake', value: boolean) {
    if (settings[key] === value) return;
    settings = { ...settings, [key]: value };
    storageSet(SETTINGS_KEY, JSON.stringify(settings));
    const effective =
      key === 'impactFrames'
        ? rules.impactFrames && value
        : key === 'xray'
          ? rules.xray && value
          : key === 'music'
            ? rules.music && value
            : value;
    game.setSettings({ [key]: effective });
    paintSettings();
    if (key === 'gore') {
      toast(value ? 'Gore and blood enabled' : 'Gore and blood disabled', 'droplets', value ? 'danger' : 'calm');
    } else if (key === 'impactFrames') {
      toast(value ? 'Impact frames on' : 'Impact frames off', 'sparkles', value ? 'neutral' : 'calm');
    } else if (key === 'xray') {
      toast(value ? 'X-ray scan on' : 'X-ray scan off', 'scan-line', value ? 'neutral' : 'calm');
    } else if (key === 'sound') {
      toast(value ? 'Sound effects on' : 'Sound effects muted', 'volume-2', 'neutral');
    } else if (key === 'music') {
      toast(value ? 'Calm music on' : 'Calm music off', 'music', 'neutral');
    } else {
      toast(value ? 'Screen shake on' : 'Screen shake off', 'vibrate', 'neutral');
    }
    game.playUiSound('click');
  }

  function changeQuality(q: Quality) {
    if (settings.quality === q) return;
    settings = { ...settings, quality: q };
    storageSet(SETTINGS_KEY, JSON.stringify(settings));
    game.setSettings({ quality: q });
    paintSettings();
    toast(`Graphics: ${QUALITY_INFO[q].label}`, 'gauge', q === 'low' ? 'calm' : 'neutral');
    game.playUiSound('click');
  }

  function changeMap(id: MapId) {
    if (mapId === id || !MAPS[id] || !rules.maps.includes(id)) return;
    if (trialDef) endTrial(true);
    if (lockdownActive) endLockdown(true);
    if (paused) setPaused(false);
    mapId = id;
    storageSet(MAP_KEY, id);
    game.setMap(id);
    paintSettings();
    toast(`${MAP_INFO[id].label} loaded`, 'map', 'neutral');
    game.playUiSound('click');
  }

  function setSlowmo(next: boolean) {
    if (slowmo === next || (next && !rules.slowmo)) return;
    slowmo = next;
    game.setSlowmo(next);
    document.body.classList.toggle('is-slowmo', next);
    slowmoBtn.classList.toggle('on', next);
    slowmoBtn.setAttribute('aria-pressed', String(next));
    game.playUiSound('click');
  }

  function paintSpawnBar() {
    spawnBar.querySelectorAll<HTMLButtonElement>('.spawn-kind').forEach((btn) => {
      const on = btn.dataset.kind === spawnKind;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    spawnBar.classList.toggle('open', currentTool === 'spawn');
  }

  function setSpawnKind(kind: DummyKind, sound = true) {
    if (!DUMMY_TYPE_BY_ID[kind] || !rules.dummies.includes(kind)) return;
    spawnKind = kind;
    game.setSpawnKind(kind);
    storageSet(SPAWN_KEY, kind);
    paintSpawnBar();
    updateHint();
    if (sound) game.playUiSound('tool');
  }

  function updateHint() {
    const tool = TOOL_BY_ID[currentTool];
    if (currentTool === 'spawn') {
      const def = DUMMY_TYPE_BY_ID[spawnKind];
      hintBar.innerHTML = hintMarkup({ ...tool, hint: `${def.name}: ${def.blurb} Click to spawn.` });
    } else {
      hintBar.innerHTML = hintMarkup(tool);
    }
    refreshIcons();
  }

  function selectTool(id: ToolId, sound = true) {
    const tool = TOOL_BY_ID[id];
    if (!tool || !rules.tools.includes(id)) return;
    if (!isToolUnlocked(id)) {
      const badge = tool.unlockBadge ? BADGE_BY_ID[tool.unlockBadge] : null;
      toast(`Locked: earn ${badge?.name ?? 'its badge'} to use ${tool.name}`, 'lock', 'neutral');
      if (sound) game.playUiSound('click');
      return;
    }
    currentTool = id;
    game.setTool(id);
    rail.querySelectorAll<HTMLButtonElement>('.tool-btn').forEach((btn) => {
      const on = btn.dataset.tool === id;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    updateHint();
    paintSpawnBar();
    if (sound) game.playUiSound('tool');
  }

  function setPaused(next: boolean) {
    if (paused === next) return;
    paused = next;
    game.setPaused(next);
    document.body.classList.toggle('is-paused', next);
    pauseBtn.innerHTML = `<i data-lucide="${next ? 'play' : 'pause'}"></i>`;
    pauseBtn.setAttribute('aria-label', next ? 'Resume simulation' : 'Pause simulation');
    pauseBtn.title = next ? 'Resume (P)' : 'Pause (P)';
    refreshIcons();
    game.playUiSound('click');
  }

  function resetScene() {
    trialPausedBy = null;
    if (lockdownResultOpen) closeLockdownResult();
    setPaused(false);
    game.resetScene();
    toast(trialDef ? 'Trial restarted' : lockdownActive ? 'Lockdown restarted' : 'Scene reset', 'rotate-ccw', 'neutral');
    game.playUiSound('click');
  }

  function openSettings() {
    if (settingsOpen) return;
    settingsOpen = true;
    settingsPanel.classList.add('open');
    settingsPanel.setAttribute('aria-hidden', 'false');
    settingsScrim.classList.add('open');
    settingsBtn.setAttribute('aria-expanded', 'true');
    settingsBtn.classList.add('active');
    updateBlocking();
    game.playUiSound('click');
  }

  function closeSettings(playSound = true) {
    if (!settingsOpen) return;
    settingsOpen = false;
    settingsPanel.classList.remove('open');
    settingsPanel.setAttribute('aria-hidden', 'true');
    settingsScrim.classList.remove('open');
    settingsBtn.setAttribute('aria-expanded', 'false');
    settingsBtn.classList.remove('active');
    updateBlocking();
    if (playSound) game.playUiSound('click');
  }

  function openHelp() {
    if (helpOpen) return;
    if (settingsOpen) closeSettings(false);
    if (updatesOpen) closeUpdates(false);
    if (loreOpen) closeLore(false);
    pauseTrialFor('help');
    helpOpen = true;
    helpModal.classList.add('open');
    helpModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    game.playUiSound('click');
    helpDone.focus({ preventScroll: true });
  }

  function closeHelp(playSound = true) {
    if (!helpOpen) return;
    helpOpen = false;
    helpModal.classList.remove('open');
    helpModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
    resumeTrialFrom('help');
    if (playSound) game.playUiSound('click');
  }

  /** Paints the countdown numbers on the top strip and the event card. */
  function paintEventCountdown() {
    const left = Math.max(0, EVENT_TARGET_MS - Date.now());
    const live = left <= 0;
    const days = Math.floor(left / 86_400_000);
    const hours = Math.floor((left % 86_400_000) / 3_600_000);
    const mins = Math.floor((left % 3_600_000) / 60_000);
    const secs = Math.floor((left % 60_000) / 1000);
    const setEv = (key: string, value: string) => {
      document.querySelectorAll<HTMLElement>(`[data-ev="${key}"]`).forEach((el) => {
        if (el.textContent !== value) el.textContent = value;
      });
    };
    setEv('d', live ? '00' : String(days).padStart(2, '0'));
    setEv('h', live ? '00' : String(hours).padStart(2, '0'));
    setEv('m', live ? '00' : String(mins).padStart(2, '0'));
    setEv('s', live ? '00' : String(secs).padStart(2, '0'));
    setEv('kicker', live ? 'Live now · v6.000' : 'Major update · v6.000');
    setEv('modalKicker', live ? 'Live now · The lab is open' : 'Incoming transmission · live event');
    eventStrip.classList.toggle('is-live', live);
    eventModal.classList.toggle('is-live', live);
    // Step aside while a trial or Lockdown HUD sits in the same top area.
    eventStrip.classList.toggle('tucked', !trialHud.hidden || !lockdownHud.hidden || !raidHud.hidden);
    if (eventWasLive === false && live) toast('CONTAINMENT BREAK is LIVE now!', 'radio', 'danger');
    eventWasLive = live;
  }

  function openEvent() {
    if (eventOpen) return;
    if (settingsOpen) closeSettings(false);
    if (updatesOpen) closeUpdates(false);
    if (helpOpen) closeHelp(false);
    if (loreOpen) closeLore(false);
    pauseTrialFor('event');
    eventOpen = true;
    eventModal.classList.add('open');
    eventModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    game.playUiSound('click');
    eventDone.focus({ preventScroll: true });
  }

  function closeEvent(playSound = true) {
    if (!eventOpen) return;
    eventOpen = false;
    eventModal.classList.remove('open');
    eventModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
    resumeTrialFrom('event');
    if (playSound) game.playUiSound('click');
  }

  function openUpdates() {
    if (updatesOpen) return;
    if (settingsOpen) closeSettings(false);
    if (helpOpen) closeHelp(false);
    if (loreOpen) closeLore(false);
    // Opening the update log counts as seeing this version's update post.
    if (pendingAutoUpdate) {
      pendingAutoUpdate = false;
      storageSet(UPDATE_SEEN_KEY, VERSION);
    }
    pauseTrialFor('updates');
    setUpdatesTab('notes', false);
    paintTimeMachine();
    updatesOpen = true;
    updatesModal.classList.add('open');
    updatesModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    game.playUiSound('click');
    updatesDone.focus({ preventScroll: true });
  }

  function closeUpdates(playSound = true) {
    if (!updatesOpen) return;
    updatesOpen = false;
    updatesModal.classList.remove('open');
    updatesModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
    resumeTrialFrom('updates');
    if (playSound) game.playUiSound('click');
  }

  function openLore() {
    if (loreOpen) return;
    if (settingsOpen) closeSettings(false);
    if (updatesOpen) closeUpdates(false);
    if (helpOpen) closeHelp(false);
    pauseTrialFor('lore');
    loreOpen = true;
    loreModal.classList.add('open');
    loreModal.setAttribute('aria-hidden', 'false');
    updateBlocking();
    game.playUiSound('click');
    loreDone.focus({ preventScroll: true });
  }

  function closeLore(playSound = true) {
    if (!loreOpen) return;
    loreOpen = false;
    loreModal.classList.remove('open');
    loreModal.setAttribute('aria-hidden', 'true');
    updateBlocking();
    resumeTrialFrom('lore');
    if (playSound) game.playUiSound('click');
  }

  /** Opens the update log by itself on the first boot after an update. */
  function showAutoUpdate() {
    if (!pendingAutoUpdate || legacyActive || liveRunning || introVisible || updatesOpen || loreOpen || helpOpen || eventOpen || settingsOpen || trialsOpen || trialResultOpen || lockdownResultOpen) return;
    openUpdates();
  }

  function dismissIntro() {
    if (!introVisible) return;
    introVisible = false;
    storageSet(INTRO_KEY, '1');
    intro.classList.add('leaving');
    window.setTimeout(() => intro.classList.add('hidden'), 560);
    updateBlocking();
    game.unlockAudio();
    game.playUiSound('tool');
  }

  // Sidebar order: drag (or Alt + arrow keys) to rearrange; saved on this device.
  function saveOrder() {
    const ids: ToolId[] = [];
    rail.querySelectorAll<HTMLButtonElement>('.tool-btn').forEach((btn) => {
      if (btn.dataset.tool) ids.push(btn.dataset.tool as ToolId);
    });
    storageSet(LOADOUT_KEY, JSON.stringify(ids));
  }

  /** Rebuilds the group labels so each category header sits above its first tool. */
  function normalizeRail() {
    railList.querySelectorAll('.rail-label').forEach((el) => el.remove());
    let lastCat: ToolCategory | null = null;
    for (const btn of Array.from(railList.querySelectorAll<HTMLButtonElement>('.tool-btn'))) {
      const cat = btn.dataset.cat as ToolCategory;
      if (cat !== lastCat) {
        const label = document.createElement('div');
        label.className = 'rail-label';
        label.dataset.cat = cat;
        label.textContent = CATEGORY_LABELS[cat] ?? cat;
        railList.insertBefore(label, btn);
        lastCat = cat;
      }
    }
  }

  let dragBtn: HTMLButtonElement | null = null;
  function finishDrag() {
    if (!dragBtn) return;
    dragBtn.classList.remove('dragging');
    dragBtn = null;
    normalizeRail();
    saveOrder();
  }

  // Tool rail & hints.
  game.setSpawnKind(spawnKind);
  selectTool('grab', false);

  // Classic versions hide the modes, tabs and buttons that came in later builds.
  paintLegacyState();
  if (!hubAvailable) trialsBtn.style.display = 'none';
  if (!rules.slowmo) slowmoBtn.style.display = 'none';
  const tabAvailable: Record<TrophyTab, boolean> = {
    modes: rules.lockdown,
    trials: rules.trials,
    badges: rules.badges,
    gear: rules.special,
  };
  for (const btn of trialsTabs) {
    const tab = btn.dataset.trophyTab as TrophyTab | undefined;
    if (tab && !tabAvailable[tab]) btn.hidden = true;
  }
  const availableHubTabs = (): TrophyTab[] => HUB_TABS.filter((t) => tabAvailable[t]);
  const initialHubTab = (): TrophyTab => availableHubTabs()[0] ?? 'modes';
  updatesTabNotes.hidden = false;
  updatesTabTime.hidden = false;

  // Top bar.
  trialsBtn.addEventListener('click', openTrials);
  slowmoBtn.addEventListener('click', () => setSlowmo(!slowmo));
  pauseBtn.addEventListener('click', () => setPaused(!paused));
  resetBtn.addEventListener('click', resetScene);
  updatesBtn.addEventListener('click', openUpdates);
  eventStrip.addEventListener('click', openEvent);
  eventClose.addEventListener('click', () => closeEvent());
  eventDone.addEventListener('click', () => closeEvent());
  eventWatch.addEventListener('click', () => startLiveEvent());
  liveOverlay.addEventListener('click', () => skipLiveEvent());
  view3dBtn.addEventListener('click', () => setView3D(!view3dWanted));
  eventBackdrop.addEventListener('click', () => closeEvent());
  loreBtn.addEventListener('click', openLore);
  helpBtn.addEventListener('click', openHelp);
  settingsBtn.addEventListener('click', () => (settingsOpen ? closeSettings() : openSettings()));

  // Sidebar: select, reorder by drag, reorder by keyboard.
  rail.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.tool-btn');
    if (!btn || !btn.dataset.tool) return;
    selectTool(btn.dataset.tool as ToolId);
  });
  rail.addEventListener('dragstart', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.tool-btn');
    if (!btn) return;
    dragBtn = btn;
    btn.classList.add('dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', btn.dataset.tool ?? '');
    }
  });
  rail.addEventListener('dragover', (e) => {
    if (!dragBtn) return;
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
    const over = (e.target as HTMLElement).closest<HTMLButtonElement>('.tool-btn');
    if (!over || over === dragBtn) return;
    const horizontal = window.matchMedia('(max-width: 760px)').matches;
    const rect = over.getBoundingClientRect();
    const after = horizontal ? e.clientX > rect.left + rect.width / 2 : e.clientY > rect.top + rect.height / 2;
    railList.insertBefore(dragBtn, after ? over.nextSibling : over);
  });
  rail.addEventListener('drop', (e) => {
    if (!dragBtn) return;
    e.preventDefault();
    finishDrag();
  });
  rail.addEventListener('dragend', finishDrag);
  rail.addEventListener('keydown', (e) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.tool-btn');
    if (!btn) return;
    e.preventDefault();
    const buttons = Array.from(railList.querySelectorAll<HTMLButtonElement>('.tool-btn'));
    const i = buttons.indexOf(btn);
    const j = e.key === 'ArrowUp' ? i - 1 : i + 1;
    if (j < 0 || j >= buttons.length) return;
    if (j < i) railList.insertBefore(btn, buttons[j]);
    else railList.insertBefore(btn, buttons[j].nextSibling);
    normalizeRail();
    saveOrder();
    btn.focus();
  });

  // Dummy Spawner type picker.
  spawnBar.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('.spawn-kind');
    if (!btn?.dataset.kind) return;
    setSpawnKind(btn.dataset.kind as DummyKind);
  });

  // Settings.
  settingsClose.addEventListener('click', () => closeSettings());
  settingsScrim.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    closeSettings();
  });
  goreToggle.addEventListener('click', () => changeSetting('gore', !settings.gore));
  impactToggle.addEventListener('click', () => changeSetting('impactFrames', !settings.impactFrames));
  xrayToggle.addEventListener('click', () => changeSetting('xray', !settings.xray));
  soundToggle.addEventListener('click', () => changeSetting('sound', !settings.sound));
  musicToggle.addEventListener('click', () => changeSetting('music', !settings.music));
  shakeToggle.addEventListener('click', () => changeSetting('shake', !settings.shake));
  qualityBtns.forEach((btn) => {
    btn.addEventListener('click', () => changeQuality(btn.dataset.quality as Quality));
  });
  mapBtns.forEach((btn) => {
    btn.addEventListener('click', () => changeMap(btn.dataset.map as MapId));
  });

  // Help.
  helpClose.addEventListener('click', () => closeHelp());
  helpDone.addEventListener('click', () => closeHelp());
  helpBackdrop.addEventListener('click', () => closeHelp());

  // Update log and Time machine.
  updatesClose.addEventListener('click', () => closeUpdates());
  updatesDone.addEventListener('click', () => closeUpdates());
  updatesBackdrop.addEventListener('click', () => closeUpdates());
  for (const btn of updatesTabs) {
    btn.addEventListener('click', () => {
      const tab: UpdatesTab = btn.dataset.updatesTab === 'time' ? 'time' : 'notes';
      if (tab === updatesTab) return;
      setUpdatesTab(tab);
    });
  }
  const updatesTablist = updatesModal.querySelector<HTMLElement>('.updates-tabs');
  updatesTablist?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const next: UpdatesTab = updatesTab === 'notes' ? 'time' : 'notes';
    setUpdatesTab(next);
    updatesTabs.find((b) => b.dataset.updatesTab === next)?.focus();
  });
  updatesPanelTime.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-version-play]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.versionPlay ?? 'latest';
    const activeId = legacyActive ? rules.id : 'latest';
    if (id === activeId) return;
    storageSet(VERSION_KEY, id === 'latest' ? '' : id);
    game.playUiSound('click');
    window.location.reload();
  });
  legacyReturn.addEventListener('click', () => {
    storageSet(VERSION_KEY, '');
    window.location.reload();
  });

  // Lab archive.
  loreClose.addEventListener('click', () => closeLore());
  loreDone.addEventListener('click', () => closeLore());
  loreBackdrop.addEventListener('click', () => closeLore());

  // Lab Trials: picker, corner HUD and result card.
  trialsClose.addEventListener('click', () => closeTrials());
  trialsDone.addEventListener('click', () => closeTrials());
  trialsBackdrop.addEventListener('click', () => closeTrials());
  const trialsGrid = trialsModal.querySelector('.trials-grid');
  trialsGrid?.addEventListener('click', (e) => {
    const card = (e.target as HTMLElement).closest<HTMLButtonElement>('.trial-card');
    if (!card?.dataset.trial) return;
    startTrialById(card.dataset.trial);
  });
  for (const btn of trialsTabs) {
    btn.addEventListener('click', () => {
      const rawTab = btn.dataset.trophyTab as TrophyTab | undefined;
      const tab: TrophyTab = rawTab && HUB_TABS.includes(rawTab) ? rawTab : 'modes';
      if (tab === trophyTab) return;
      setTrophyTab(tab);
    });
  }
  const trialsTablist = trialsModal.querySelector<HTMLElement>('.trials-tabs');
  trialsTablist?.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const order = availableHubTabs();
    if (!order.length) return;
    const i = order.indexOf(trophyTab);
    const next = order[(i + (e.key === 'ArrowRight' ? 1 : -1) + order.length) % order.length];
    setTrophyTab(next);
    trialsTabs.find((b) => b.dataset.trophyTab === next)?.focus();
  });
  // Modes tab: Lockdown start and shortcut to Lab Trials.
  lockdownStart.addEventListener('click', startLockdownRun);
  trialsPanelModes.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-open-tab]');
    if (!btn?.dataset.openTab) return;
    setTrophyTab(btn.dataset.openTab as TrophyTab);
  });
  // Gear tab: equip an unlocked special item.
  trialsPanelGear.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-gear-equip]');
    if (!btn || btn.disabled || !btn.dataset.gearEquip) return;
    const id = btn.dataset.gearEquip as ToolId;
    if (!isToolUnlocked(id)) return;
    selectTool(id);
    closeTrials(false);
    toast(`Equipped ${TOOL_BY_ID[id].name} · Press ${TOOL_BY_ID[id].hotkey} or click to use`, 'sparkles', 'neutral');
  });
  trialQuit.addEventListener('click', quitTrial);
  lockdownQuit.addEventListener('click', quitLockdown);
  lockdownResultDone.addEventListener('click', lockdownResultDoneAction);
  lockdownResultRetry.addEventListener('click', lockdownResultRetryAction);
  lockdownResultBackdrop.addEventListener('click', lockdownResultDoneAction);
  trialResultDone.addEventListener('click', resultDoneAction);
  trialResultRetry.addEventListener('click', resultRetryAction);
  trialResultNext.addEventListener('click', resultNextAction);
  trialResultBackdrop.addEventListener('click', resultDoneAction);

  // Intro.
  enterBtn.addEventListener('click', dismissIntro);
  introSettings.addEventListener('click', (e) => {
    e.stopPropagation();
    openSettings();
  });

  // Camera controls.
  zoomOut.addEventListener('click', () => {
    game.zoomBy(1 / 1.25);
    game.playUiSound('click');
  });
  zoomIn.addEventListener('click', () => {
    game.zoomBy(1.25);
    game.playUiSound('click');
  });
  zoomLabel.addEventListener('click', () => {
    game.resetView();
    game.playUiSound('click');
  });
  zoomReset.addEventListener('click', () => {
    game.resetView();
    game.playUiSound('click');
  });

  // Drop focus after mouse clicks so Space can be used for camera panning.
  app.addEventListener('click', (e) => {
    if (e.detail <= 0) return;
    const btn = (e.target as HTMLElement).closest('button');
    if (btn) btn.blur();
  });

  // Global shortcuts.
  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && typeof target.closest === 'function' && target.closest('input, textarea, select')) return;
    const key = e.key.toLowerCase();

    if (liveRunning) {
      if (key === 'escape' || key === 'enter' || key === ' ') {
        e.preventDefault();
        skipLiveEvent();
      }
      return;
    }

    if (key === 'escape') {
      if (lockdownResultOpen) lockdownResultDoneAction();
      else if (trialResultOpen) resultDoneAction();
      else if (trialsOpen) closeTrials();
      else if (updatesOpen) closeUpdates();
      else if (eventOpen) closeEvent();
      else if (loreOpen) closeLore();
      else if (helpOpen) closeHelp();
      else if (settingsOpen) closeSettings();
      return;
    }
    if (lockdownResultOpen) {
      if (key === 'enter' && !(target && target.tagName === 'BUTTON')) {
        e.preventDefault();
        lockdownResultRetryAction();
      }
      return;
    }
    if (trialResultOpen) {
      if (key === 'enter' && !(target && target.tagName === 'BUTTON')) {
        e.preventDefault();
        resultNextAction();
      }
      return;
    }
    if (trialsOpen) {
      if (key === 'enter' && !(target && target.tagName === 'BUTTON')) {
        e.preventDefault();
        closeTrials();
      }
      return;
    }
    if (updatesOpen) {
      if (key === 'enter') {
        e.preventDefault();
        closeUpdates();
      }
      return;
    }
    if (eventOpen) {
      if (key === 'enter') {
        e.preventDefault();
        closeEvent();
      }
      return;
    }
    if (loreOpen) {
      if (key === 'enter') {
        e.preventDefault();
        closeLore();
      }
      return;
    }
    if (helpOpen) {
      if (key === 'enter') {
        e.preventDefault();
        closeHelp();
      }
      return;
    }
    if (introVisible) {
      if (key === 'enter' && !settingsOpen) {
        e.preventDefault();
        dismissIntro();
      }
      return;
    }
    if (settingsOpen) return;
    if (key === 'p') {
      e.preventDefault();
      setPaused(!paused);
      return;
    }
    if (key === 'q') {
      e.preventDefault();
      if (rules.slowmo) setSlowmo(!slowmo);
      return;
    }
    if (key === 'd') {
      e.preventDefault();
      resetScene();
      return;
    }
    if (key === '?') {
      e.preventDefault();
      openHelp();
      return;
    }
    const toolId = HOTKEY_TO_TOOL[key];
    if (toolId) {
      e.preventDefault();
      selectTool(toolId);
    }
  });

  // Event countdown: classic builds keep the old look, so hide the strip there.
  if (legacyActive) eventStrip.hidden = true;
  paintEventCountdown();
  window.setInterval(paintEventCountdown, 500);

  // Saved totals may already qualify for badges and special items. Unlock quietly at boot.
  // Classic Time Machine runs never change progress.
  if (!legacyActive) syncBadges(false);
  setTrophyTab(initialHubTab(), false);
  paintSettings();
  paintTrials();
  paintBadges();
  paintGear();
  paintLockdownRecord();
  paintTimeMachine();
  refreshRailLocks();
  paintSpawnBar();
  updateBlocking();
  document.body.classList.remove('intro-open');

  // Latest build: the live show starts by itself on page load. The 10 -> 0
  // countdown rolls on its own, then the event plays and closes the overlay.
  if (!legacyActive) startLiveEvent();

  // Auto update popup: returning players see it right after boot. New players
  // see it once they close the welcome screen. It waits while the live show runs.
  if (pendingAutoUpdate && !legacyActive && !liveRunning) {
    if (introVisible) {
      const wait = window.setInterval(() => {
        if (introVisible) return;
        window.clearInterval(wait);
        window.setTimeout(showAutoUpdate, 640);
      }, 120);
    } else {
      window.setTimeout(showAutoUpdate, 420);
    }
  }
}

void start();
