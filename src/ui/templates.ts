import {
  createIcons,
  Settings,
  Pause,
  Play,
  RotateCcw,
  CircleHelp,
  X,
  Droplets,
  Volume2,
  Vibrate,
  Minus,
  Plus,
  Maximize2,
  ArrowRight,
  Sparkles,
  MousePointer2,
  Skull,
  Hand,
  PersonStanding,
  HeartPulse,
  Eraser,
  Crosshair,
  Zap,
  Target,
  ScanLine,
  Flame,
  Snowflake,
  Sword,
  Hammer,
  HandMetal,
  Bomb,
  Tornado,
  Cog,
  Bolt,
  Rocket,
  PlugZap,
  History,
  Hourglass,
  GripVertical,
  Gauge,
  User,
  Users,
  Shield,
  Swords,
  Weight,
  TriangleAlert,
  BookOpen,
  Map as MapIcon,
  Orbit,
  Copy,
  Radar,
  Satellite,
  Trophy,
  Medal,
  Timer,
  ListChecks,
  CircleCheck,
  ChevronRight,
  Crown,
  Flag,
  Star,
  Award,
  Lock,
  Check,
  Box,
  Gem,
  Music,
  Atom,
  CircleDot,
  Drill,
  Disc,
  AudioWaveform,
  Biohazard,
  Bot,
  Cpu,
  Bug,
  Waves,
  CalendarClock,
  Radio,
} from 'lucide';

import { CATEGORY_LABELS, TOOLS, TOOL_BY_ID } from '../game/tools';
import type { ToolCategory, ToolDef, ToolId } from '../game/tools';
import { DUMMY_TYPES } from '../game/types';
import type { DummyKind } from '../game/types';
import { TRIALS, formatTrialTime, trialMapLabel, trialSummary } from '../game/trials';
import { BADGES, BADGE_BY_ID, formatBadgeValue } from '../game/badges';
import { LOCKDOWN_WAVES } from '../game/lockdown';
import { ALL_VERSIONS, CURRENT_VERSION, featureList } from '../game/versions';

export const LUCIDE_ICONS = {
  Music,
  Settings,
  Pause,
  Play,
  RotateCcw,
  CircleHelp,
  X,
  Droplets,
  Volume2,
  Vibrate,
  Minus,
  Plus,
  Maximize2,
  ArrowRight,
  Sparkles,
  MousePointer2,
  Skull,
  Hand,
  PersonStanding,
  HeartPulse,
  Eraser,
  Crosshair,
  Zap,
  Target,
  ScanLine,
  Flame,
  Snowflake,
  Sword,
  Hammer,
  HandMetal,
  Bomb,
  Tornado,
  Cog,
  Bolt,
  Rocket,
  PlugZap,
  History,
  Hourglass,
  GripVertical,
  Gauge,
  User,
  Users,
  Shield,
  Swords,
  Weight,
  TriangleAlert,
  BookOpen,
  Map: MapIcon,
  Orbit,
  Copy,
  Radar,
  Satellite,
  Trophy,
  Medal,
  Timer,
  ListChecks,
  CircleCheck,
  ChevronRight,
  Crown,
  Flag,
  Star,
  Award,
  Lock,
  Check,
  Box,
  Gem,
  Atom,
  CircleDot,
  Drill,
  Disc,
  AudioWaveform,
  Biohazard,
  Bot,
  Cpu,
  Bug,
  Waves,
  CalendarClock,
  Radio,
};

export function refreshIcons() {
  createIcons({ icons: LUCIDE_ICONS });
}

export function kebab(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

export function defaultToolOrder(): ToolId[] {
  return TOOLS.map((t) => t.id);
}

/** Sidebar with every item and weapon. Items can be dragged to a new place. */
function buildRail(order: ToolId[]): string {
  const items = order.map((id) => TOOL_BY_ID[id]).filter((t): t is ToolDef => !!t);
  let lastCat: ToolCategory | null = null;
  const parts: string[] = [];
  for (const t of items) {
    if (t.category !== lastCat) {
      parts.push(`<div class="rail-label" data-cat="${t.category}">${CATEGORY_LABELS[t.category]}</div>`);
      lastCat = t.category;
    }
    parts.push(`
            <button class="tool-btn" type="button" draggable="true" data-tool="${t.id}" data-cat="${t.category}" aria-label="${t.name}: ${t.desc}" aria-pressed="false" title="${t.name} — ${t.desc}">
              <span class="tool-ico"><i data-lucide="${kebab(t.icon)}"></i></span>
              <span class="tool-name">${t.name}</span>
              <span class="tool-key">${t.hotkey}</span>
              ${t.unlockBadge ? '<span class="tool-lock" aria-hidden="true"><i data-lucide="lock"></i></span>' : ''}
              <span class="tool-grip" aria-hidden="true"><i data-lucide="grip-vertical"></i></span>
            </button>`);
  }
  return `
    <div class="rail-head">
      <div>
        <div class="rail-kicker">Sidebar</div>
        <div class="rail-title">Loadout</div>
      </div>
      <span class="rail-count">${items.length}</span>
    </div>
    <div class="rail-filter">
      <input
        class="rail-filter-input"
        id="railFilter"
        type="search"
        placeholder="Filter tools"
        aria-label="Filter tools in the loadout"
        autocomplete="off"
        spellcheck="false"
      />
    </div>
    <div class="rail-list" id="railList">${parts.join('')}
    </div>
    <div class="rail-foot"><i data-lucide="grip-vertical"></i><span>Drag tools to rearrange</span></div>`;
}

const SPAWN_ICONS: Record<DummyKind, string> = {
  normal: 'user',
  police: 'shield',
  hostile: 'swords',
  big: 'weight',
  titan: 'crown',
  ninja: 'zap',
  bomber: 'bomb',
  robot: 'bot',
  mech: 'cpu',
  drone: 'bug',
  cyborg: 'shield',
  revenant: 'heart-pulse',
  rogue: 'flame',
  squad: 'crosshair',
};

/** Dummy type picker shown while the Dummy Spawner tool is selected. */
export function spawnBarMarkup(selected: DummyKind = 'normal', allowed?: DummyKind[]): string {
  const list = allowed ? DUMMY_TYPES.filter((d) => allowed.includes(d.id)) : DUMMY_TYPES;
  const buttons = list.map(
    (d) => `
      <button class="spawn-kind${d.id === selected ? ' active' : ''}" type="button" data-kind="${d.id}" aria-pressed="${d.id === selected}" title="${d.blurb}" style="--tint:${d.tint}">
        <i data-lucide="${SPAWN_ICONS[d.id]}"></i>
        <span>${d.name}</span>
      </button>`,
  ).join('');
  return `<span class="spawnbar-label"><i data-lucide="person-standing"></i>Spawn</span>${buttons}`;
}

export function hintMarkup(tool: ToolDef): string {
  return `
    <div class="hint-main">
      <span class="hint-icon"><i data-lucide="${kebab(tool.icon)}"></i></span>
      <span class="hint-title">${tool.name}</span>
      <span class="hint-sep"></span>
      <span class="hint-desc">${tool.hint}</span>
    </div>
    <div class="hint-keys">
      <span><kbd>LMB</kbd> use</span>
      <span><kbd>Space</kbd> + drag to pan</span>
      <span><kbd>Scroll</kbd> zoom</span>
    </div>`;
}

export function settingsPanelMarkup(): string {
  return `
    <div class="pop-head">
      <div>
        <div class="pop-kicker">Lab preferences</div>
        <h2>Settings</h2>
      </div>
      <button class="close-btn" id="settingsClose" type="button" aria-label="Close settings"><i data-lucide="x"></i></button>
    </div>

    <div class="gore-card" id="goreCard">
      <div class="setting-row feature">
        <span class="setting-icon gore"><i data-lucide="droplets"></i></span>
        <span class="setting-text">
          <span class="setting-title">Gore &amp; blood</span>
          <span class="setting-desc">Blood splatter, pools and dismemberment.</span>
        </span>
        <button class="switch gore" id="goreToggle" type="button" role="switch" aria-checked="true" aria-label="Gore and blood">
          <span class="switch-thumb"></span>
        </button>
      </div>
      <p class="gore-note" id="goreNote">Enabled. Shots spray blood, leave stains and can tear limbs off.</p>
    </div>

    <div class="setting-row">
      <span class="setting-icon"><i data-lucide="sparkles"></i></span>
      <span class="setting-text">
        <span class="setting-title">Impact frames</span>
        <span class="setting-desc">Freeze-frame, flash and comic burst on heavy hits.</span>
      </span>
      <button class="switch" id="impactToggle" type="button" role="switch" aria-checked="true" aria-label="Impact frames">
        <span class="switch-thumb"></span>
      </button>
    </div>

    <div class="setting-row">
      <span class="setting-icon"><i data-lucide="scan-line"></i></span>
      <span class="setting-text">
        <span class="setting-title">X-ray scan</span>
        <span class="setting-desc">Skeleton and organ scan when you hover over a dummy.</span>
      </span>
      <button class="switch" id="xrayToggle" type="button" role="switch" aria-checked="true" aria-label="X-ray scan">
        <span class="switch-thumb"></span>
      </button>
    </div>

    <div class="pop-divider"></div>

    <div class="quality-card" id="qualityCard">
      <div class="setting-row feature">
        <span class="setting-icon"><i data-lucide="gauge"></i></span>
        <span class="setting-text">
          <span class="setting-title">Graphics</span>
          <span class="setting-desc">Pick Low if the game runs slow on your device.</span>
        </span>
      </div>
      <div class="segmented four" role="group" aria-label="Graphics quality">
        <button class="seg-btn" type="button" data-quality="auto" aria-pressed="false"><strong>Auto</strong><span>Adaptive</span></button>
        <button class="seg-btn" type="button" data-quality="low" aria-pressed="false"><strong>Low</strong><span>Fastest</span></button>
        <button class="seg-btn" type="button" data-quality="medium" aria-pressed="false"><strong>Medium</strong><span>Balanced</span></button>
        <button class="seg-btn" type="button" data-quality="high" aria-pressed="false"><strong>High</strong><span>Best look</span></button>
      </div>
      <p class="quality-note" id="qualityNote">Auto: watches your frame rate and lowers resolution first, then particles, shadows and physics, to keep play smooth. The FPS meter is in the top bar.</p>
    </div>

    <div class="pop-divider"></div>

    <div class="map-card" id="mapCard">
      <div class="setting-row feature">
        <span class="setting-icon"><i data-lucide="map"></i></span>
        <span class="setting-text">
          <span class="setting-title">Test chamber</span>
          <span class="setting-desc">Switch map. The scene resets when you change it.</span>
        </span>
      </div>
      <div class="segmented map-grid" role="group" aria-label="Test chamber">
        <button class="seg-btn" type="button" data-map="bay07" aria-pressed="false"><strong>Bay 07</strong><span>Original</span></button>
        <button class="seg-btn" type="button" data-map="reactor" aria-pressed="false"><strong>Reactor 12</strong><span>Coolant</span></button>
        <button class="seg-btn" type="button" data-map="foundry" aria-pressed="false"><strong>Foundry 09</strong><span>Forge</span></button>
        <button class="seg-btn" type="button" data-map="cryo" aria-pressed="false"><strong>Cryo Vault</strong><span>Frozen</span></button>
        <button class="seg-btn" type="button" data-map="assembly" aria-pressed="false"><strong>Assembly 01</strong><span>Shock grates</span></button>
        <button class="seg-btn" type="button" data-map="sump" aria-pressed="false"><strong>Sump 13</strong><span>Sludge</span></button>
        <button class="seg-btn" type="button" data-map="morgue" aria-pressed="false"><strong>Morgue 04</strong><span>Cold storage</span></button>
        <button class="seg-btn" type="button" data-map="orbit" aria-pressed="false"><strong>Dock 21</strong><span>Low gravity</span></button>
        <button class="seg-btn" type="button" data-map="containment" aria-pressed="false"><strong>Containment 06</strong><span>Breach ward</span></button>
      </div>
      <p class="quality-note" id="mapNote">Bay 07: the original test chamber. Three decks and a big red door.</p>
    </div>

    <div class="pop-divider"></div>

    <div class="setting-row">
      <span class="setting-icon"><i data-lucide="volume-2"></i></span>
      <span class="setting-text">
        <span class="setting-title">Sound effects</span>
        <span class="setting-desc">Gunshots, impacts and explosions.</span>
      </span>
      <button class="switch" id="soundToggle" type="button" role="switch" aria-checked="true" aria-label="Sound effects">
        <span class="switch-thumb"></span>
      </button>
    </div>

    <div class="setting-row">
      <span class="setting-icon"><i data-lucide="music"></i></span>
      <span class="setting-text">
        <span class="setting-title">Calm music</span>
        <span class="setting-desc">Soft background music. Needs sound effects on.</span>
      </span>
      <button class="switch" id="musicToggle" type="button" role="switch" aria-checked="true" aria-label="Calm music">
        <span class="switch-thumb"></span>
      </button>
    </div>

    <div class="setting-row">
      <span class="setting-icon"><i data-lucide="vibrate"></i></span>
      <span class="setting-text">
        <span class="setting-title">Screen shake</span>
        <span class="setting-desc">Camera kick on heavy hits.</span>
      </span>
      <button class="switch" id="shakeToggle" type="button" role="switch" aria-checked="true" aria-label="Screen shake">
        <span class="switch-thumb"></span>
      </button>
    </div>

    <div class="pop-foot">
      <span class="foot-dot"></span>
      Changes apply instantly. Settings are saved on this device.
    </div>`;
}

export function helpMarkup(): string {
  return `
    <div class="modal-card panel" role="dialog" aria-modal="true" aria-labelledby="helpTitle">
      <button class="close-btn modal-x" id="helpClose" type="button" aria-label="Close help"><i data-lucide="x"></i></button>
      <div class="modal-kicker">Field manual</div>
      <h2 id="helpTitle">How to play</h2>
      <p class="modal-lead">Pick a tool from the sidebar, aim with the lab's weapon arm at the bottom of the chamber, and click anywhere in the scene. Drag tools in the sidebar to rearrange them. Living dummies walk on their own, talk, avoid walls and each other, and get up slowly after a hard hit. A downed dummy waits for clear room, so a pile rises one subject at a time. Hover over any dummy to scan its X-ray. Pick any of the nine test chambers in Settings: Bay 07, Reactor Bay 12, Foundry 09, Cryo Vault, Assembly 01, Sump 13, Morgue 04, Orbital Dock 21 or Containment 06. Press the trophy button for the Lab hub: Lockdown mode, Lab Trials, Badges and special Gear. Open the Update log to use the Time machine and play older builds. Open the Lab archive for the story. Turn gore, impact frames and X-ray on or off in Settings.</p>
      <div class="help-grid">
        <div class="help-item">
          <span class="help-ico"><i data-lucide="mouse-pointer-2"></i></span>
          <div><strong>Aim and click</strong><span>Guns, beams, rockets and fire fly from the weapon arm toward your cursor. Charge the Railgun, spin up the Minigun and arc the Tesla Coil.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="hand"></i></span>
          <div><strong>Grab and throw</strong><span>Use Grab to drag ragdolls, crates, barrels and even live grenades. Release to throw them.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="person-standing"></i></span>
          <div><strong>Dummy Spawner</strong><span>Pick any of the twelve dummy types and click to spawn it: Normal, Police, Hostile, Big, Titan, Ninja, Bomber, Rust-Bot, War Mech, Tick Drone, Cyborg or Revenant. Police break up fights, hostile dummies start them, Big dummies are heavy, Titans are armored bosses, Ninjas are very fast, Bombers and Tick Drones explode when they go down, and Rust-Bots, War Mechs and Tick Drones are steel robots that spark and leak oil instead of blood. Revenants get back up about four seconds after they fall, again and again. Acid, sludge or losing the head stops them for good.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="bot"></i></span>
          <div><strong>Robots</strong><span>Rust-Bots are the basic steel frame. War Mechs are huge, slow and tough, with 360 percent health. Tick Drones are small, fast flyers that blow up when destroyed. Cyborgs are half frame, half machine. Robots throw sparks when hit, talk in a flat voice and do not bleed. Acid eats them faster. When a robot head comes off it pops into gears, plates and bolts.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="atom"></i></span>
          <div><strong>New weapons</strong><span>Plasma Rifle (U): hold to fire hot bolts that burst and set targets on fire. Grenade Launcher (E): lobs timed grenades across the room. Sonic Cannon (W): a wide shockwave cone that throws dummies back and stuns robots. Acid Sprayer (Y): hold to spray acid that keeps burning through frames, robots, crates and barrels. Ripper (I): hold to grind everything around the cursor. Sawblade (A): launches a bouncing saw disc. Cryo Bomb (S): bursts into freezing mist and freezes every dummy in range. Repulsor (,): hold to blast everything away from the cursor. EMP Charge (.): a thrown pulse bomb that stuns dummies and wrecks robots.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="skull"></i></span>
          <div><strong>Gore and heads</strong><span>Heavy hits to the head, sniper rounds, explosions and the Sledgehammer can blow a head clean off. The head shatters: the skull, brain, eyes and meat fly out as real pieces that bounce on the floor, blood sprays in a wide arc and the neck keeps pumping a fountain for a few seconds. Blood drops leave splats where they land, and floor pools slowly spread. Robot heads break into gears, plates and bolts instead.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="bomb"></i></span>
          <div><strong>Chain reactions</strong><span>Shoot or burn red barrels to set off big explosions. Fire spreads to crates and ragdolls. Mines join in too.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="orbit"></i></span>
          <div><strong>Cluster Bomb</strong><span>Press K and click to lob a shell. It bursts on impact into five small bombs that bounce and explode one after another.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="heart-pulse"></i></span>
          <div><strong>Heal and erase</strong><span>Hold Medkit on a ragdoll to heal wounds or revive it. Drag Eraser over anything to remove it.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="hourglass"></i></span>
          <div><strong>Slow motion and graphics</strong><span>Press Q or the hourglass button to slow the scene to 0.35x speed. Graphics Auto watches your frame rate and lowers the load when frames get slow. Pick Low, Medium or High by hand in Settings. The FPS meter sits in the top bar.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="maximize-2"></i></span>
          <div><strong>Move the camera</strong><span>Scroll to zoom. Hold Space and drag, or right-drag, to pan. Press P to pause. Press D to reset the room.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="scan-line"></i></span>
          <div><strong>X-ray scan</strong><span>Hover the cursor over a dummy to see its skeleton and organs. Hurt dummies show damaged parts on the scan.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="sparkles"></i></span>
          <div><strong>Impact frames</strong><span>Heavy hits freeze the scene for a split second with a white flash, speed lines and a comic burst. Turn impact frames and X-ray on or off in Settings.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="trophy"></i></span>
          <div><strong>Lab hub: Lockdown, Trials, Badges and Gear</strong><span>Press the trophy button in the top bar. Modes has Lockdown: clear 12 waves in Bay 07 before each wave timer runs out, and beat your best score. Robots join the waves from wave 5. Trials has ${TRIALS.length} timed challenges. Badges tracks ${BADGES.length} goals. Gear shows three special items and how to unlock them: God Fists (Z), Golden Gun (X) and Singularity (N).</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="satellite"></i></span>
          <div><strong>Orbital Strike, Mines and Clone Ray</strong><span>Orbital Strike (O) marks a spot and drops a meteor on it. Mines (B) arm, then blow up when a target comes close. Clone Ray (C) makes a fresh copy of any dummy, even a Titan.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="flame"></i></span>
          <div><strong>Foundry 09 hazards</strong><span>The glowing slag channel melts anything that touches it. Two floor vents glow, then blast fire upward every six seconds. Keep dummies and crates out of both.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="snowflake"></i></span>
          <div><strong>Cryo Vault vents</strong><span>The frozen vault has four icy decks, stasis tubes and a frozen core. Two floor vents glow, then blast freezing mist upward every seven seconds. Dummies caught in the mist slow down and freeze solid. Frozen dummies are brittle.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="map"></i></span>
          <div><strong>Mega update chambers</strong><span>Assembly 01 is a robot factory floor with two shock grates that flicker, then zap anything standing on them. Sump 13 is a toxic drain with green sludge strips that dissolve frames and props. Morgue 04 is a cold storage hall with steel decks and no hazards. Orbital Dock 21 is a space dock with low gravity: everything floats and falls slowly.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="flame"></i></span>
          <div><strong>Containment 06 and the Revenant</strong><span>Containment 06 is the breach ward: a holding block with barred cells, a sealed blast door and two glowing specimen tanks. Two shock grates hold the floor and two freezing vents guard the walkways. It is also where Revenants live. A Revenant gets back up about four seconds after it falls, again and again, until you take its head, erase it, or melt it in acid or sludge.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="droplets"></i></span>
          <div><strong>Special items</strong><span>Earn badges to unlock special tools. Heavy Hitter unlocks God Fists (Z): a golden shockwave punch that blasts dummies away. Knockout Artist unlocks the Golden Gun (X): a piercing hand cannon. Rocks Fall unlocks Singularity (N): a gravity well that pulls targets in, then implodes.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="satellite"></i></span>
          <div><strong>Breach special tools and the 3D view</strong><span>Four special tools need no badge: Sky Lance (;) holds a charged pillar of light on the cursor, Sentry Turret (/) deploys an auto-turret, Boomerang ([) throws a returning tri-blade and Swarm Pod (]) fires nine homing mini-missiles. Press the cube button in the top bar to switch to the 3D view. In 3D, right-drag orbits the camera. Dummies now panic when a friend dies or a blast goes off: they scream, grab their heads, flinch and run, and the panic spreads to their neighbors.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="shield"></i></span>
          <div><strong>Bay 07 raids</strong><span>In normal Bay 07 sandbox play, the raid alarm rolls once every 20 minutes with a 10% chance to sound: door 07 slides open and rogue test subjects with steel pipes rush the weapon arm. A special forces squad arrives to stop them. Help the squad or protect the arm. Raids do not happen in Lab Trials, Lockdown or Time Machine builds before v3.003.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="history"></i></span>
          <div><strong>Time machine</strong><span>Open the Update log and pick the Time machine tab to play older versions with their old rules, from the first build to v4.001. A banner at the top shows the classic version and has a button to return to the latest build. Classic runs do not change badge or trial progress.</span></div>
        </div>
        <div class="help-item">
          <span class="help-ico"><i data-lucide="droplets"></i></span>
          <div><strong>Settings switches</strong><span>Open Settings with the gear icon to turn gore and blood, impact frames, X-ray and screen shake on or off at any time. You can also switch chambers, change Graphics and turn calm music on or off there.</span></div>
        </div>
      </div>
      <div class="help-keys">
        <span><kbd>1</kbd>–<kbd>9</kbd>, <kbd>0</kbd> tools</span>
        <span><kbd>Z</kbd> God Fists</span>
        <span><kbd>X</kbd> Golden Gun</span>
        <span><kbd>N</kbd> Singularity</span>
        <span><kbd>J</kbd> punch</span>
        <span><kbd>H</kbd> sledge</span>
        <span><kbd>B</kbd> mines</span>
        <span><kbd>O</kbd> orbital strike</span>
        <span><kbd>C</kbd> clone ray</span>
        <span><kbd>U</kbd> plasma rifle</span>
        <span><kbd>E</kbd> grenade launcher</span>
        <span><kbd>W</kbd> sonic cannon</span>
        <span><kbd>Y</kbd> acid sprayer</span>
        <span><kbd>I</kbd> ripper</span>
        <span><kbd>A</kbd> sawblade</span>
        <span><kbd>S</kbd> cryo bomb</span>
        <span><kbd>,</kbd> repulsor</span>
        <span><kbd>.</kbd> EMP charge</span>
        <span><kbd>G</kbd> grenade</span>
        <span><kbd>K</kbd> cluster bomb</span>
        <span><kbd>V</kbd> vortex</span>
        <span><kbd>M</kbd> minigun</span>
        <span><kbd>L</kbd> railgun</span>
        <span><kbd>R</kbd> rocket</span>
        <span><kbd>T</kbd> tesla</span>
        <span><kbd>F</kbd> freeze</span>
        <span><kbd>Q</kbd> slow-mo</span>
        <span><kbd>P</kbd> pause</span>
        <span><kbd>?</kbd> help</span>
      </div>
      <div class="modal-foot">
        <span class="modal-tip"><i data-lucide="droplets"></i>Gore &amp; blood can be switched off in Settings.</span>
        <button class="btn-primary" id="helpDone" type="button">Got it</button>
      </div>
    </div>`;
}

type ChangeKind = 'new' | 'fix' | 'improved';

interface PatchEntry {
  /** Title override. When missing the entry is shown as "Patch <version>". */
  title?: string;
  version: string;
  date: string;
  summary: string;
  changes: Array<{ kind: ChangeKind; text: string }>;
}

export const VERSION = CURRENT_VERSION;

const CHANGE_LABELS: Record<ChangeKind, string> = {
  new: 'New',
  fix: 'Fixed',
  improved: 'Improved',
};

// Newest patch first. Add a new entry at the top for each update.
const PATCHES: PatchEntry[] = [
  {
    title: 'CONTAINMENT BREAK 6.000',
    version: '6.000',
    date: 'December 20, 2026',
    summary: 'The CONTAINMENT BREAK major update, the biggest build yet: a new breach ward and bigger chambers all over the lab, four new special tools, the Revenant frame, a full 3D view, smarter and more scared dummies with new animations, better impact frames, cleaner physics and a one-minute cinematic LIVE event.',
    changes: [
      {
        kind: 'new',
        text: 'New special tools (4). Sky Lance (;): hold to charge a target, then a pillar of light falls from the sky, sweeps the cursor and burns everything under it. Sentry Turret (/): deploys an auto-turret that tracks and shoots living dummies for 14 seconds. Boomerang ([): throws a spinning tri-blade that cuts on the way out and again on the way back. Swarm Pod (]): fires nine homing mini-missiles that burst on contact.',
      },
      {
        kind: 'new',
        text: '3D view. Press the new 3D button in the top bar to switch between the classic 2D view and a full 3D chamber with real depth, lights, shadows and bloom. It is very heavy, so use it on a fast device. Right-drag to orbit the camera in 3D.',
      },
      {
        kind: 'new',
        text: 'LIVE EVENT: CONTAINMENT BREAK. A one-minute cinematic show. The ward goes dark, the blast door cracks, a rift opens in the sky and pulls the dummies, crates and barrels up into it. Then everything goes black, the shockwave hits and the title lands. The countdown starts by itself when the page loads: a smooth countdown rolls from 10 down to 0, then the show starts on its own. You can also open the event card and press Watch the live event to play it again.',
      },
      {
        kind: 'new',
        text: 'New chamber: Containment 06. The breach ward has nine decks across five tiers, a sealed blast door, a row of holding cells and two glowing specimen tanks. Shock grates on the floor flicker, then zap anything on them, and freezing vents blast mist that freezes dummies solid. Pick it in Settings.',
      },
      {
        kind: 'improved',
        text: 'Bigger chambers. All nine chambers now have more decks, crates, barrels, glass panes and subjects. Many chambers gained extra hazards. Containment 06 is the largest, with six subjects.',
      },
      {
        kind: 'improved',
        text: 'Smarter dummies. A dummy that sees another dummy die stops, grabs its head and screams. Explosions make nearby dummies flinch, shield their faces and shout. Panic is now contagious: it spreads to neighbors, and panicked dummies sprint, throw their arms up and scream. New comic emotes, sweat drops and bigger body poses show how scared they are.',
      },
      {
        kind: 'improved',
        text: 'Impact frames are bigger and better: a longer freeze, red and cyan flash bars, expanding shock rings, halftone dots, a vignette pulse and a comic sound word on heavy hits. Physics runs with more solver steps for cleaner piles and joints.',
      },
      {
        kind: 'new',
        text: 'New tool: Repulsor (,). Hold the button to push everything near the cursor away in all directions. Dummies, crates, barrels and debris scatter inside a pink pulse ring. Release to stop.',
      },
      {
        kind: 'new',
        text: 'New tool: EMP Charge (.). Click to throw a pulse charge. After a short fuse it bursts into a wide electric blast that shocks and stuns dummies, shoves loose props and does heavy damage to robots and cyborgs.',
      },
      {
        kind: 'new',
        text: 'New dummy: Revenant. A VX-7 frame rebuilt with mint conduit and a steel brow brace. When it falls it gets back up about four seconds later at full health, again and again. Acid, sludge or losing the head stops it for good. Erasing it also works.',
      },
      {
        kind: 'new',
        text: 'One new Lab Trial: Containment Break in Containment 06. Put down three Revenants before the timer runs out. Three new badges: Undying (defeat 5 Revenants), Pushy (use the Repulsor 15 times) and Static Shock (throw 10 EMP Charges).',
      },
      {
        kind: 'new',
        text: 'New archive files for Containment 06 and the Revenant frame. The help guide now lists 39 tools, 12 dummy types and 9 chambers.',
      },
      {
        kind: 'improved',
        text: 'The Time Machine now includes build v5.002, the MEGA update with the grab hotfixes, so you can replay the last build before CONTAINMENT BREAK. Classic builds v3.000 to v3.003 keep their original tool and dummy lists.',
      },
    ],
  },
  {
    title: 'Grab Feel Hotfix 5.002',
    version: '5.002',
    date: 'December 18, 2026',
    summary: 'Grab hotfix: picked-up dummies no longer turn stiff. The part in your hand follows the cursor at once, the body follows close behind, and the arms, legs and head hang loose and swing on their joints.',
    changes: [
      {
        kind: 'fix',
        text: 'Picked-up dummies are no longer stiff. The old fix locked every part in place. Now only the part in your hand and the torso and hips follow the cursor, with a light pull. Arms, legs and head stay free to dangle, bend and swing while you hold the dummy.',
      },
      {
        kind: 'improved',
        text: 'Holding a dummy still feels quick and calm. It follows the cursor at once, the body does not trail far behind, and fast spins and wild limb flips are damped. Flicking the cursor on release still throws the dummy.',
      },
    ],
  },
  {
    title: 'Emergency Hotfix 5.001',
    version: '5.001',
    date: 'December 18, 2026',
    summary: 'Emergency grab hotfix: picked-up dummies now follow the cursor at once, keep their limbs and head calm, and can be flung across the room.',
    changes: [
      {
        kind: 'fix',
        text: 'Picked-up dummies no longer go crazy. The whole dummy is carried as one calm unit, so its arms, legs and head stay in place instead of spinning and flailing while you hold it.',
      },
      {
        kind: 'fix',
        text: 'Picked-up dummies follow the cursor at once. The dummy keeps its shape and stays close to the cursor while you drag it, instead of lagging behind on a weak spring.',
      },
      {
        kind: 'fix',
        text: 'You can fling dummies again. Flick the cursor as you let go to throw the dummy at high speed, with a spin that depends on where you held it. This also works for crates, barrels, grenades and other loose objects.',
      },
    ],
  },
  {
    title: 'New Update! 5.000',
    version: '5.000',
    date: 'December 17, 2026',
    summary: 'The MEGA update: four new chambers, seven new weapons, robot dummies, exploding heads with flying skulls and brains, better blood flow, more trials, badges and lore, plus many bug fixes.',
    changes: [
      {
        kind: 'new',
        text: 'Four new test chambers. Assembly 01 is a robot factory floor with two shock grates that flicker, then zap anything on them. Sump 13 is a toxic drain with green sludge strips that corrode dummies, robots, crates and barrels. Morgue 04 is a cold storage hall with steel decks and no hazards. Orbital Dock 21 is a space dock with low gravity, so everything falls slowly.',
      },
      {
        kind: 'new',
        text: 'Seven new tools. Plasma Rifle (U) fires glowing bolts that burst and set targets on fire. Grenade Launcher (E) lobs timed grenades across the room. Sonic Cannon (W) blasts a wide cone that throws dummies back and stuns robots. Acid Sprayer (Y) sprays acid that keeps burning through frames, robots, crates and barrels. Ripper (I) grinds everything around the cursor. Sawblade (A) launches a bouncing saw disc that cuts through dummies and props. Cryo Bomb (S) bursts into freezing mist and freezes every dummy in range.',
      },
      {
        kind: 'new',
        text: 'Robots! Four new dummy types: Rust-Bot (basic steel frame), War Mech (huge, slow, 360 percent health), Tick Drone (small, fast, explodes when destroyed) and Cyborg (half frame, half machine). Robots have metal heads, glowing visors, chest cores and antennae. They spark and leak oil instead of bleeding, talk in a flat voice, and throw sparks while damaged.',
      },
      {
        kind: 'new',
        text: 'Head shatter gore. A sniper round, a heavy hit or a strong blast to the head now blows it apart: the skull, brain, eyes and meat fly out as real pieces that bounce on the floor. The neck pumps a blood fountain for a few seconds, a wide spray arcs across the room and a large pool forms. Robot heads break into gears, plates and bolts instead.',
      },
      {
        kind: 'improved',
        text: 'Better blood drops and flow. Blood bursts now throw more drops in three shades of red at varied speeds. Drops leave splats where they land, and floor splats grow into spreading pools over a few seconds. Pool and splat amounts stay capped so the scene does not slow down.',
      },
      {
        kind: 'new',
        text: 'Three new Lab Trials: Bot Breaker in Assembly 01 (defeat 3 robots), Headhunter in Morgue 04 (blow off 3 heads) and Acid Bath in Sump 13 (melt 3 dummies with acid). Seven new badges: Rust Buster, Mech Master, Head Popper, Sawbones, Acid Trip, Plasma Jockey and Sonic Boom.',
      },
      {
        kind: 'new',
        text: 'Lockdown waves now bring robots: Tick Drones from wave 5, Rust-Bots from wave 6, Cyborgs from wave 7 and War Mechs from wave 10. Mech kills score 300 points. Time Machine adds builds v4.000 and v4.001 (the last builds before this update) so you can still play them.',
      },
      {
        kind: 'new',
        text: 'More lore in the Lab archive: IRONFRAME Robotics Division, Assembly 01, Toxic Sump 13, Morgue 04, Orbital Dock 21, arm update 5.0 and the head shop. Older lore entries now list all eight chambers and 33 tools.',
      },
      {
        kind: 'fix',
        text: 'Cryo Bomb, Sonic Cannon, Acid Sprayer and Plasma Rifle all clear fire or acid states cleanly: freezing a burning dummy puts the fire out, medkit clears acid, and acid goes inert on frozen targets.',
      },
      {
        kind: 'fix',
        text: 'Erase now removes loose gibs. Bullets and explosions push gibs around instead of passing through them. Clearing gore (or changing chamber) removes gibs, pools and acid state with the rest of the mess.',
      },
      {
        kind: 'fix',
        text: 'Robot parts never create blood drops or pools, and dead robots leave a scorch mark instead of a blood pool. Drone deaths use the same delayed blast rule as Bombers, with a smaller radius.',
      },
      {
        kind: 'improved',
        text: 'Time Machine classic builds before v5.000 keep their old tools, chambers and dummy types: the four new chambers, seven new tools and four robot types only appear in builds v5.000 and later.',
      },
      {
        kind: 'improved',
        text: 'Help, welcome screen, Settings chamber picker and the Lab hub now cover all eight chambers, 33 tools, 11 dummy types, 12 trials and 31 badges.',
      },
    ],
  },
  {
    title: 'New Update! 4.001',
    version: '4.001',
    date: 'December 17, 2026',
    summary: 'Time Machine builds for the latest updates, calmer ragdoll piles and much rarer Bay 07 raids.',
    changes: [
      {
        kind: 'new',
        text: 'Time Machine builds v3.000 to v3.003: play the latest updates from the Time machine tab in the Update log. v3.000 has special items, Lockdown, Ninja and Bomber dummies, 24 badges and the Time Machine. v3.001 settles dead dummies. v3.002 adds calm background music. v3.003 adds Bay 07 raids, so raids also work in that classic build.',
      },
      {
        kind: 'fix',
        text: 'Ragdolls in a pile no longer all stand up through each other. A downed subject stays limp until its standing spot is clear. The top subject gets up first and the others follow one by one.',
      },
      {
        kind: 'fix',
        text: 'New dummies no longer spawn inside other dummies or props. The Dummy Spawner, Clone Ray and Lockdown waves move the new subject to the nearest free spot on the same deck, and the spawn ghost shows where it will land.',
      },
      {
        kind: 'improved',
        text: 'Bay 07 raids are much rarer. The alarm now rolls once every 20 minutes with a 10% chance to start a raid, about one raid every three hours on average. The raid clock runs in real time, so slow motion does not stretch the wait.',
      },
      {
        kind: 'improved',
        text: 'Help now covers the new raid rate and the Time machine builds. Classic builds before v3.002 turn calm music off, and builds before v3.003 turn Bay 07 raids off.',
      },
    ],
  },
  {
    title: 'New Update! 4.000',
    version: '4.000',
    date: 'December 17, 2026',
    summary: 'The Frozen Vault update: a fourth chamber, faster rendering and physics all around, Auto graphics and a live FPS meter.',
    changes: [
      {
        kind: 'new',
        text: 'Cryo Vault chamber: a fourth test chamber with four icy decks, tall stasis tubes, a frozen core and frost along the floor. It joins Bay 07, Reactor Bay 12 and Foundry 09 in the chamber picker in Settings.',
      },
      {
        kind: 'new',
        text: 'Cryo vents: two floor vents in Cryo Vault glow, then blast freezing mist upward every seven seconds. Dummies caught in the mist slow down and freeze solid. Frozen dummies are brittle, so a hard hit breaks them apart.',
      },
      {
        kind: 'new',
        text: 'Auto graphics and FPS meter: a new Auto setting watches your frame rate and lowers the load when frames get slow. It cuts render resolution first, then particles, shadows and physics. A live FPS readout now sits in the top bar. Low, Medium and High are still there if you want to pick by hand.',
      },
      {
        kind: 'improved',
        text: 'Faster drawing in every chamber: the backdrop and floor decals are stored once as a single screen-sized picture and reused until something changes. Contact shadows and particle flashes now use small cached sprites. The background gradient is no longer rebuilt every frame.',
      },
      {
        kind: 'improved',
        text: 'Lighter physics and effects: physics solver steps, particle limits and soft shadows are trimmed, and busy scenes do less repeated work behind the scenes. Pausing now stops redraws until you move the mouse or change a setting.',
      },
      {
        kind: 'improved',
        text: 'Help, Settings, the Lab archive and the welcome screen now cover Cryo Vault, its freezing vents, Auto graphics and the FPS meter.',
      },
    ],
  },
  {
    title: 'New Update! 3.003',
    version: '3.003',
    date: 'December 16, 2026',
    summary: 'Random raids in Bay 07: rogue test subjects storm out of door 07 and a special forces squad helps you stop them.',
    changes: [
      {
        kind: 'new',
        text: 'Bay 07 raids: every so often, the 07 door slides open with a red alarm flash. Rogue test subjects in orange jumpsuits run out with steel pipes and try to smash the weapon arm to pieces. Sparks fly and the arm flashes each time they land a hit.',
      },
      {
        kind: 'new',
        text: 'Special forces squad: three heavily armored operators arrive from the sides with helmets, visors, plate carriers, knee pads and rifles. They move in, open fire on the rogues and clear the bay. You can join in with any tool or weapon.',
      },
      {
        kind: 'new',
        text: 'Raid alert panel: a new panel shows the arm condition, rogues left and squad members on site. When all rogues are down, the raid is repelled. If the arm reaches zero, the raid is lost. Raids only happen in normal Bay 07 sandbox play, not in Lab Trials, Lockdown or classic Time Machine builds.',
      },
    ],
  },
  {
    title: 'New Update! 3.002',
    version: '3.002',
    date: 'December 16, 2026',
    summary: 'Calm background music for the lab.',
    changes: [
      {
        kind: 'new',
        text: 'Calm background music: a soft looping track of slow chords and gentle bell notes plays in the lab. It starts when you enter the lab and follows the Sound effects switch. Turn it on or off with the new Calm music switch in Settings.',
      },
    ],
  },
  {
    title: 'Hotfix 3.001',
    version: '3.001',
    date: 'December 16, 2026',
    summary: 'A small hotfix for dead dummies.',
    changes: [
      {
        kind: 'fix',
        text: 'Dead dummies no longer crumple into each other or spin their heads wildly. Their heads and limbs now settle calmly after they fall.',
      },
    ],
  },
  {
    title: 'New Update! 3.000',
    version: '3.000',
    date: 'December 16, 2026',
    summary: 'The biggest update yet: special items, Lockdown mode, Ninja and Bomber dummies, 24 badges and the Time Machine.',
    changes: [
      {
        kind: 'new',
        text: 'Special items: earn badges to unlock three special tools in a new Special group in the sidebar. God Fists (Z) throws a huge golden shockwave punch that launches dummies away. Golden Gun (X) fires a piercing round with crushing knockback. Singularity (N) opens a gravity well that drags targets in, then implodes.',
      },
      {
        kind: 'new',
        text: 'Special item unlocks: God Fists needs Heavy Hitter (deal 10,000 total damage), Golden Gun needs Knockout Artist (defeat 25 subjects) and Singularity needs Rocks Fall (land 10 orbital strikes). Locked items show a lock in the sidebar and in the new Gear tab of the Lab hub.',
      },
      {
        kind: 'new',
        text: 'New game mode: Lockdown. Clear 12 waves of dummies in Bay 07 before each wave timer runs out. Every wave mixes in tougher types, from Ninjas to Titans. Kills and leftover time add score. Your best wave and best score are saved on this device, and any unlocked tool is allowed.',
      },
      {
        kind: 'new',
        text: 'Two new dummy types: Ninja (very fast, lightly built) and Bomber (explodes a moment after it goes down). The Dummy Spawner now has seven types.',
      },
      {
        kind: 'new',
        text: 'Nine new badges, for 24 in total. Track your Ninja and Bomber defeats, special item uses, Lockdown waves, 100 defeats and 50,000 total damage.',
      },
      {
        kind: 'new',
        text: 'Time Machine: open the Update log, pick the Time machine tab and play older versions with their old rules. Pick v1.00.0 for the first build with 14 tools, or v2.001 for the build before this one. A banner shows the classic version and brings you back to the latest build in one click.',
      },
      {
        kind: 'improved',
        text: 'The trophy room is now the Lab hub with four tabs: Modes, Trials, Badges and Gear. Find Lockdown and its best scores under Modes, and your special items under Gear.',
      },
      {
        kind: 'improved',
        text: 'The Help window, welcome screen, Settings and Lab archive cover the new tools, dummy types, Lockdown mode and Time Machine. Classic versions turn off newer tools, chambers, dummy types and extras, and do not change badge or trial progress.',
      },
    ],
  },
  {
    title: 'New Update! 2.001',
    version: '2.001',
    date: 'December 16, 2026',
    summary: 'Lab Badges, a fair trial clock and small fixes.',
    changes: [
      {
        kind: 'new',
        text: 'Lab Badges: the trophy button now opens the Trophy Room with two tabs. The Badges tab has 15 badges, from Warm-Up to Gold Standard. Earn them in the sandbox and in Lab Trials. Each card shows your progress.',
      },
      {
        kind: 'new',
        text: 'Badge progress and earned badges are saved on this device. A pop-up tells you when you earn a new badge.',
      },
      {
        kind: 'fix',
        text: 'The trial timer now counts real time. Slow motion and impact freeze-frames no longer add extra seconds to your run.',
      },
      {
        kind: 'fix',
        text: 'Help, Lab archive and Update log now pause an active trial. The trial resumes when you close the window.',
      },
      {
        kind: 'fix',
        text: 'Mines that blow up in a chain reaction or in slag now count toward badge progress.',
      },
      {
        kind: 'fix',
        text: 'The Lab archive now lists all three test chambers and notes that trial runs count toward badges.',
      },
      {
        kind: 'improved',
        text: 'The Lab Trials tab now shows your medal count next to completion. The welcome screen, How to play window and Lab archive cover badges.',
      },
    ],
  },
  {
    title: 'New Update! 2.000',
    version: '2.000',
    date: 'December 16, 2026',
    summary: 'The big one: Lab Trials, Foundry 09, Titan, Orbital Strike, Mines and Clone Ray.',
    changes: [
      {
        kind: 'new',
        text: 'Lab Trials: press the trophy button in the top bar and take on nine trials across all three chambers. Each trial sets the scene, gives you goals and times you. Finish under par for gold, under 1.75x par for silver, or take bronze for any finish.',
      },
      {
        kind: 'new',
        text: 'Trial HUD and results: the active trial shows your goals, progress, timer and best time in the corner. Quit at any time. After a finish you can retry, jump to the next trial, or go back to the sandbox. Best times are saved on your device.',
      },
      {
        kind: 'new',
        text: 'New chamber: Foundry 09. A hot forge hall with three decks, a glowing molten slag channel in the floor and two timed flame vents. Slag burns anything that touches it. Vents glow, then blast fire upward every six seconds. Pick it in Settings under Test chamber.',
      },
      {
        kind: 'new',
        text: 'New dummy type: Titan. Pick Titan in the Dummy Spawner to drop a huge armored boss with riveted chest armor, a power core and more than four times the health of a normal dummy. It is slow, heavy and hard to knock down.',
      },
      {
        kind: 'new',
        text: 'New tool: Orbital Strike (O). Click to mark a spot. A targeting beam and meteor appear moments later, then a massive blast with a heavy comic impact frame, shockwave and crater.',
      },
      {
        kind: 'new',
        text: 'New tool: Mines (B). Click to drop a proximity mine. It arms, beeps, then explodes when a dummy, crate or barrel comes close. Mines chain-react with barrels and explosions. They also blow up if they land in slag.',
      },
      {
        kind: 'new',
        text: 'New tool: Clone Ray (C). Click any dummy to grow a healthy copy of it on the same deck, with the same colors and type. It works on Titans too.',
      },
      {
        kind: 'new',
        text: 'The Dummy Spawner now has five types: Normal, Police, Hostile, Big and Titan.',
      },
      {
        kind: 'improved',
        text: 'Dummies have new lines about Lab Trials, the Titan, Foundry 09, meteors and beeping mines. Titans have their own deep voice.',
      },
      {
        kind: 'improved',
        text: 'The Help window, Lab archive, welcome screen and Settings map picker cover the new chamber, tools, Titan and trials.',
      },
    ],
  },
  {
    title: 'New Update! 1.006',
    version: '1.006',
    date: 'December 16, 2026',
    summary: 'New switches for impact frames and X-ray, right in Settings.',
    changes: [
      {
        kind: 'new',
        text: 'Impact frames switch in Settings: turn the freeze-frame, white flash, speed lines and comic burst on or off. When it is off, heavy hits play at normal speed.',
      },
      {
        kind: 'new',
        text: 'X-ray scan switch in Settings: turn the hover scan, skeleton overlay and readout on or off.',
      },
      {
        kind: 'improved',
        text: 'Both switches apply at once, even in the middle of a hit, and stay saved on your device.',
      },
    ],
  },
  {
    title: 'New Update! 1.005',
    version: '1.005',
    date: 'December 16, 2026',
    summary: 'Impact frames, smarter dummies, Cluster Bomb, Reactor Bay 12 and a lab archive.',
    changes: [
      {
        kind: 'new',
        text: 'Impact frames: heavy hits now freeze the scene for a split second with a white flash, speed lines and a comic burst. Sledge, blade, punches, bombs and explosions all trigger it.',
      },
      {
        kind: 'new',
        text: 'New weapon: Cluster Bomb (K). It lobs a shell that bursts on impact into five small bombs. They scatter, bounce and explode one after another.',
      },
      {
        kind: 'new',
        text: 'New map: Reactor Bay 12. A cold coolant hall with five narrow decks and a glowing core. Pick it in Settings under Test chamber.',
      },
      {
        kind: 'new',
        text: 'Lab archive button in the top bar: read the lore of the lab, the VX-7 Gel-Frames, Project LONGPALM, Reactor Bay 12 and the Overseer.',
      },
      {
        kind: 'new',
        text: 'Dummies have new lines about the archive, the reactor bay and the update.',
      },
      {
        kind: 'fix',
        text: 'Dummies no longer walk mindlessly into walls, crates, barrels or glass. They pick a goal, check the path first and wait when it is blocked.',
      },
      {
        kind: 'fix',
        text: 'Dummies no longer glitch, clip into or grind against each other. They keep a safe gap and step back when they are pushed.',
      },
      {
        kind: 'fix',
        text: 'Hostile and police dummies only chase targets on their own deck and never walk at the edge of a platform.',
      },
      {
        kind: 'new',
        text: 'This update log opens by itself on your first visit after the update. Press the history button to read it again.',
      },
      {
        kind: 'improved',
        text: 'Standing pose data is now reused, so the simulation loop does less work every frame.',
      },
    ],
  },
  {
    title: 'New Update! 1.004',
    version: '1.004',
    date: 'December 16, 2026',
    summary: 'Slow motion, graphics options, a new sidebar and the Dummy Spawner.',
    changes: [
      {
        kind: 'new',
        text: 'Slow motion: press Q or the hourglass button in the top bar to run the whole scene at 0.35x speed. Press Q again to go back to normal speed.',
      },
      {
        kind: 'new',
        text: 'Graphics setting in Settings: Low for slow devices, Medium and High. It changes picture sharpness, shadows, particle count and physics steps.',
      },
      {
        kind: 'new',
        text: 'New clean sidebar for items and weapons. Every tool shows its name and key. Drag tools to rearrange your loadout; the game remembers the order.',
      },
      {
        kind: 'new',
        text: 'Dummy Spawner with four types: Normal, Police, Hostile and Big. Pick a type and click anywhere to spawn it. The ghost preview shows the type and snaps to platforms.',
      },
      {
        kind: 'new',
        text: 'Police dummies break up fights and shove hostile dummies. Hostile dummies pick fights with other dummies. Big dummies are heavy, slow and hard to knock down.',
      },
      {
        kind: 'new',
        text: 'New Punch tool (J): a fast close-range jab that sends dummies and props flying.',
      },
      {
        kind: 'fix',
        text: 'On touch screens, the reticle, X-ray scan and spawn ghost no longer stay stuck at the last tap point after you lift your finger.',
      },
      {
        kind: 'fix',
        text: 'Dummies spawned just above a platform now land with their feet on the deck instead of clipping into it.',
      },
      {
        kind: 'improved',
        text: 'Big dummies are drawn, scanned and shadowed at their full size. Each dummy type has its own voice and new lines about the update.',
      },
    ],
  },
  {
    title: 'New Update! 1.003',
    version: '1.003',
    date: 'December 16, 2026',
    summary: 'Living subjects, X-ray vision and a slower, more painful recovery.',
    changes: [
      {
        kind: 'new',
        text: 'X-ray scan: hover over any subject to see its skeleton, brain, lungs, heart and other organs. Damaged parts show up on the scan.',
      },
      {
        kind: 'new',
        text: 'Subjects now walk around Bay 07 on their own and talk to each other with speech bubbles and chatter sounds.',
      },
      {
        kind: 'new',
        text: 'Subjects react when picked up: they panic, flail their limbs and shout. Hits, burns and Medkit revives also get reactions.',
      },
      {
        kind: 'fix',
        text: 'Headshots and hard throws now knock a subject down. It lies limp first, then pushes itself up slowly. Low health makes it even slower.',
      },
      {
        kind: 'fix',
        text: 'Medkit no longer revives a decapitated subject into a headless body that stands up.',
      },
      { kind: 'fix', text: 'Subjects spawned near the floor no longer stand half-buried in it.' },
      { kind: 'improved', text: 'New walking and get-up animation, plus mouth movement while talking.' },
    ],
  },
  {
    version: '1.00.1',
    date: 'December 16, 2026',
    summary: 'Physics fixes, four new weapons and a visual pass.',
    changes: [
      { kind: 'new', text: 'Four new weapons: Minigun (M), Railgun (L), Rocket (R) and Tesla Coil (T).' },
      {
        kind: 'fix',
        text: 'Ragdolls no longer fall over at spawn. Living subjects stand on their own and get back up after light hits, grabs or a Medkit revive.',
      },
      {
        kind: 'fix',
        text: 'Grabbed objects, thrown ragdolls, blast waves and the Vortex now stay inside the Bay 07 chamber.',
      },
      { kind: 'fix', text: 'Blood stains no longer show on the chamber walls or outside the box.' },
      {
        kind: 'fix',
        text: 'Glass panes no longer shield the three starting subjects. Bullets and the Railgun beam now pass through broken glass.',
      },
      { kind: 'fix', text: 'Flamethrower flames now reach your cursor.' },
      { kind: 'fix', text: 'The Help button now shows on phones, and the Help window fits small screens.' },
      {
        kind: 'improved',
        text: 'New arm models for each new weapon, richer tracers, a rocket smoke trail, charge and spin rings on the reticle, and soft contact shadows.',
      },
      { kind: 'improved', text: 'Living subjects blink while they stand idle.' },
    ],
  },
  {
    version: '1.00.0',
    date: 'Initial release',
    summary: 'First build of Ragdoll Lab.',
    changes: [
      {
        kind: 'new',
        text: '14 tools: grab, spawn, Medkit, eraser, four guns, flamethrower, freeze ray, blade, sledge, grenade and vortex.',
      },
      { kind: 'new', text: 'Bay 07 test chamber with three ragdolls, crates, barrels and glass panes.' },
      { kind: 'new', text: 'Gore and blood toggle in Settings, with blood, stains and dismemberment.' },
      { kind: 'new', text: 'Pause, camera zoom and pan, Help window and saved settings.' },
    ],
  },
];

export function updatesMarkup(): string {
  const entries = PATCHES.map(
    (patch, i) => `
        <article class="update-entry${i === 0 ? ' latest' : ''}">
          <header class="update-head">
            <div class="update-title-row">
              <h3>${patch.title ?? `Patch ${patch.version}`}</h3>
              ${i === 0 ? '<span class="update-badge">Latest</span>' : ''}
            </div>
            <span class="update-date">${patch.date}</span>
          </header>
          <p class="update-summary">${patch.summary}</p>
          <ul class="update-items">
            ${patch.changes
              .map(
                (c) =>
                  `<li><span class="update-tag ${c.kind}">${CHANGE_LABELS[c.kind]}</span><span>${c.text}</span></li>`,
              )
              .join('\n            ')}
          </ul>
        </article>`,
  ).join('');

  const ordered = [ALL_VERSIONS[ALL_VERSIONS.length - 1], ...ALL_VERSIONS.slice(0, -1).reverse()];
  const versionCards = ordered
    .map((v) => {
      const latest = v.id === 'latest';
      return `
        <article class="tm-card${latest ? ' latest' : ''}" data-tm-card="${v.id}">
          <div class="tm-head">
            <span class="tm-ver">v${v.version}</span>
            <span class="tm-title">${v.title}</span>
            <span class="tm-date">${v.date}</span>
            ${latest ? '<span class="update-badge">Latest</span>' : ''}
          </div>
          <p class="tm-blurb">${v.blurb}</p>
          <div class="tm-tags">${featureList(v).map((f) => `<span>${f}</span>`).join('')}</div>
          <button class="tm-play" type="button" data-version-play="${v.id}">${latest ? 'Play latest build' : `Play v${v.version}`}</button>
        </article>`;
    })
    .join('');
  return `
    <div class="modal-card panel updates-card" role="dialog" aria-modal="true" aria-labelledby="updatesTitle">
      <button class="close-btn modal-x" id="updatesClose" type="button" aria-label="Close update log"><i data-lucide="x"></i></button>
      <div class="updates-top">
        <div class="updates-heading">
          <div class="modal-kicker">Update log</div>
          <h2 id="updatesTitle">Lab history</h2>
        </div>
        <div class="trials-tabs updates-tabs" role="tablist" aria-label="Update log sections">
          <button class="trials-tab active" id="updatesTabNotes" type="button" role="tab" aria-selected="true" aria-controls="updatesPanelNotes" data-updates-tab="notes"><i data-lucide="list-checks"></i>Patch notes</button>
          <button class="trials-tab" id="updatesTabTime" type="button" role="tab" aria-selected="false" aria-controls="updatesPanelTime" data-updates-tab="time" tabindex="-1"><i data-lucide="history"></i>Time machine</button>
        </div>
      </div>
      <div class="updates-panel" id="updatesPanelNotes" role="tabpanel" aria-labelledby="updatesTabNotes">
        <p class="modal-lead">Every fix, weapon and improvement added to Ragdoll Lab.</p>
        <div class="updates-log">${entries}
        </div>
      </div>
      <div class="updates-panel" id="updatesPanelTime" role="tabpanel" aria-labelledby="updatesTabTime" hidden>
        <p class="modal-lead">Play the rules of older builds, like a time machine. Each classic version turns off the tools, chambers, dummy types and extras that came later. Classic runs do not change trial or badge progress. Old versions are rebuilt from the patch notes.</p>
        <div class="tm-grid">${versionCards}
        </div>
      </div>
      <div class="modal-foot">
        <span class="modal-tip" id="updatesBuildTip"><i data-lucide="history"></i>Current build: v${VERSION}</span>
        <button class="btn-primary" id="updatesDone" type="button">Close</button>
      </div>
    </div>`;
}

export interface LoreEntry {
  tag: string;
  title: string;
  text: string;
}

export const LORE_ENTRIES: LoreEntry[] = [
  {
    tag: 'Facility',
    title: 'Nine chambers, one roof',
    text: 'Ragdoll Lab runs nine test chambers under one roof. Bay 07 is the original steel hall with three decks and a big red door. Reactor Bay 12 is the cold coolant hall built around a live core. Foundry 09 is the hot forge hall with a molten slag channel and timed flame vents. Cryo Vault is the frozen deep-storage hall with stasis tubes, a frozen core and two vents that blast freezing mist. Assembly 01 is the robot factory floor with lagging shock grates. Sump 13 is the toxic drain under the old coolant pipes. Morgue 04 is the cold storage hall, and Orbital Dock 21 is the space dock where gravity is turned down to just over half. Containment 06 is the breach ward, a holding block built around a sealed blast door, with shock grates in the floor and freezing vents on the walkways. All nine share the same weapon arm, the same test subjects and the same long list of things that can go wrong.',
  },
  {
    tag: 'Subjects',
    title: 'VX-7 Gel-Frames',
    text: 'Every test subject is a VX-7 Gel-Frame: a pressurised gel body wrapped around a simple skeleton. That is why a frame can be shot, folded, burned and blown apart, then stand back up and complain about it. Health is listed as 132 percent. Nobody at the lab will explain the extra 32.',
  },
  {
    tag: 'Project',
    title: 'Project LONGPALM',
    text: 'LONGPALM is the name of the ceiling-mounted weapon arm at the bottom of every chamber. It carries all 33 tools, from a simple grabbing claw to the Railgun, the Cluster Bomb, the Clone Ray, the Plasma Rifle, the Ripper saw and the Cryo Bomb. Early sketches show a hand. The final design has no fingers, only attachments.',
  },
  {
    tag: 'Facility',
    title: 'Reactor Bay 12',
    text: 'Bay 12 was a coolant pump hall before the lab moved in. Its tanks and pipes still feed the lights, the five decks and the glowing core hatch. Staff are told not to lean on the glass. The subjects are told nothing.',
  },
  {
    tag: 'Notes',
    title: 'Chips and tempers',
    text: 'A page pinned inside the control booth reads: "Chips and Tempers: a study of why the dummies fight. Hostile frames start fights. Police frames stop them. Big frames just stand there and take up the room." A second note adds: "They no longer walk into walls. We checked."',
  },
  {
    tag: 'Memo',
    title: 'Overseer field notes',
    text: '"Day 41. The frames now hold conversations when they think nobody is watching. They talk about the update log. They asked for slower time, more weapons and a second room. We gave them all three. They still complain." - The Overseer',
  },
  {
    tag: 'Facility',
    title: 'Foundry 09',
    text: 'Foundry 09 was the lab forge and recycling hall. A channel of molten slag runs through the middle of the floor, and two old pressure vents still fire on a six-second cycle. The staff call the channel "the soup". The frames are told it is a warm bath. It is not a warm bath.',
  },
  {
    tag: 'Facility',
    title: 'Cryo Vault',
    text: 'Cryo Vault was built to keep old test frames on ice. Two stasis tubes still hold their last occupants, and the frozen core on the back wall has never once been switched off. Two floor vents release a freezing mist every seven seconds. Staff rota notes say the mist "builds character". The frames say it builds ice.',
  },
  {
    tag: 'Subjects',
    title: 'Titan frames',
    text: 'Titan is the largest VX-7 frame ever built. The lab bolted steel armor over its chest and brow, fitted a glowing power core, and gave it 420 percent of a normal frame\'s health. It walks slowly. It does not need to hurry.',
  },
  {
    tag: 'Program',
    title: 'The Trial Program',
    text: 'Twelve trials spread across the eight chambers. Each trial sets a goal and a par time. Finish under par for gold, or under one and three quarter times par for silver. Every other finish earns bronze. The prize is a line on the Overseer\'s clipboard and a place on the badge board.',
  },
  {
    tag: 'Hardware',
    title: 'Arm update 2.0',
    text: 'Three new attachments joined LONGPALM: the Clone Ray grows a healthy copy of any frame, the mine dispenser scatters beeping proximity charges, and the Orbital Strike uplink calls a meteor onto a marked spot. The uplink was approved by someone. Nobody knows who.',
  },
  {
    tag: 'Hardware',
    title: 'Arm update 3.0: special items',
    text: 'Three locked compartments opened on LONGPALM. God Fists is a golden gauntlet that empties a whole deck in one punch. The Golden Gun fires a single heavy round that passes through a line of frames. The Singularity projector drops a small, polite black hole that pulls everything in before it bursts. The Overseer only hands out the keys to frames that earn the right badges.',
  },
  {
    tag: 'Subjects',
    title: 'Ninja and Bomber frames',
    text: 'Two new frame lines came off the line. Ninja frames are light, fast and hard to catch. Bomber frames wear a blast vest, a stout helmet and a lit fuse; when a Bomber goes down, it takes a moment to think, then explodes. Staff have asked for a longer fuse. Management declined.',
  },
  {
    tag: 'Program',
    title: 'Lockdown protocol',
    text: 'When the red door seals and the klaxon sounds, Bay 07 runs Lockdown. Twelve waves of frames enter from the floor hatches. Clear each wave before its timer runs out. Kills and leftover seconds become points. The record board keeps the best wave and the best score on this device.',
  },
  {
    tag: 'Facility',
    title: 'The Time Machine',
    text: 'The archive room holds a terminal labeled TIME MACHINE. It does not move people through time. It makes the lab behave like an older build: the old loadout, the old chambers, the old frames, the old rules. The Overseer says this is the same thing, only cheaper. Classic runs are not written into the badge board.',
  },
  {
    tag: 'Subjects',
    title: 'IRONFRAME Robotics Division',
    text: 'Robots were never supposed to be test subjects. IRONFRAME built them for the night shifts: hauling crates, cleaning the sump and standing very still near the red door. Then someone in the budget office noticed that the frames never filed complaints, and the robots were moved onto the test floor. They do not bleed. They leak oil, throw sparks and speak in a flat voice that unsettles everyone. The Rust-Bots ask where their arms went. Nobody answers.',
  },
  {
    tag: 'Machines',
    title: 'The four robot frames',
    text: 'IRONFRAME sends four frames to the test floor. The Rust-Bot is a basic steel walker with a visor and an antenna. The War Mech is a huge slow walker with a glowing red core and over three times the health of a normal frame. The Tick Drone is a small fast scout that beeps a lot and blows up when it goes down. The Cyborg is a VX-7 frame with a steel half-plate, a mechanical eye and a short antenna; it is the only one that still remembers being soft.',
  },
  {
    tag: 'Facility',
    title: 'Assembly 01',
    text: 'Assembly 01 is the robot factory floor. Two shock grates sit in the deck, wired to an old welding bus. They flicker a warning, then zap for half a second on a four-second cycle. The grates still weld better than the robots do. The robots know this. They stand on the grates anyway.',
  },
  {
    tag: 'Facility',
    title: 'Toxic Sump 13',
    text: 'Sump 13 is the drain under the coolant pipes. Nobody has pumped it out since the first build. The green sludge strips left on the floor eat through metal, wood and gel frame at the same steady rate, which is why the robots avoid them and the crates do not. Staff documents call the sludge "the bath" as a joke. The frames stopped laughing at that one.',
  },
  {
    tag: 'Facility',
    title: 'Morgue 04',
    text: 'Morgue 04 was built to store spare frames in steel trays. The trays were never used. The hall now serves as the quiet chamber, with no flame, no frost and no acid, only cold lights and enough room for a clean, careful shot. The Overseer sends the new staff there first. He says it teaches them aim.',
  },
  {
    tag: 'Facility',
    title: 'Orbital Dock 21',
    text: 'Orbital Dock 21 is the lab loading bay in low orbit. Gravity in the dock is turned down to just over half, so frames float in a slow arc before they find the deck and debris takes its time coming down. The loading clamps complain when you shoot them. Everything complains in Dock 21, eventually.',
  },
  {
    tag: 'Hardware',
    title: 'Arm update 5.0: the MEGA build',
    text: 'LONGPALM received its biggest refit: a Plasma Rifle that fires bolts which burst and set fires, a revolving Grenade Launcher, a Sonic Cannon that scrambles robot servos, an Acid Sprayer, a close-range Ripper saw, a bouncing Sawblade disc launcher and a Cryo Bomb that freezes a wide area. The arm now carries 33 attachments. The engineers say it is finished. They said that last time too.',
  },
  {
    tag: 'Notes',
    title: 'The head shop',
    text: 'A memo taped to the wall of the gun room reads: "Subjects whose heads are removed by heavy impact do not come back. Medkit cannot rebuild a head. The parts go everywhere. Somebody in cleaning has started a jar for the skulls. Please do not encourage them." Next to it, in different ink: "The robots do not leave skulls. They leave gears. Cleaning is asking for a new jar."',
  },
  {
    tag: 'Chamber',
    title: 'Containment 06',
    text: 'Containment 06 is the breach ward, where the lab keeps the frames it does not want to lose. The cells line the left wall, the blast door sits in the middle and the specimen tanks on the right glow mint green. Two shock grates hold the floor and two freezing vents guard the walkways. The staff call the door sealed. The Revenants call it a suggestion.',
  },
  {
    tag: 'Specimen',
    title: 'The Revenant frame',
    text: 'Revenants are VX-7 frames rebuilt with mint-green conduit and a steel brow brace. When a Revenant goes down, the conduit pulls it back up about four seconds later at full health. Acid, sludge and losing the head stop it for good. Erasing the frame also works. The Medkit logs do not have a category for this, so the nurses started one called "again".',
  },
];

export function loreMarkup(): string {
  const entries = LORE_ENTRIES.map(
    (entry) => `
        <article class="lore-entry">
          <span class="lore-tag">${entry.tag}</span>
          <h3>${entry.title}</h3>
          <p>${entry.text}</p>
        </article>`,
  ).join('');

  return `
    <div class="modal-card panel updates-card lore-card" role="dialog" aria-modal="true" aria-labelledby="loreTitle">
      <button class="close-btn modal-x" id="loreClose" type="button" aria-label="Close lab archive"><i data-lucide="x"></i></button>
      <div class="modal-kicker">Lab archive</div>
      <h2 id="loreTitle">Bay 07 files</h2>
      <p class="modal-lead">Loose pages, labels and memos recovered from the lab. Read at your own risk.</p>
      <div class="lore-log">${entries}
      </div>
      <div class="modal-foot">
        <span class="modal-tip"><i data-lucide="book-open"></i>Recovered files · v${VERSION}</span>
        <button class="btn-primary" id="loreDone" type="button">Close</button>
      </div>
    </div>`;
}

function trialsMarkup(): string {
  const cards = TRIALS.map(
    (t) => `
        <button class="trial-card" type="button" data-trial="${t.id}">
          <span class="trial-card-top">
            <span class="trial-num">${String(t.index).padStart(2, '0')}</span>
            <span class="trial-chamber">${trialMapLabel(t.map)}</span>
            <span class="trial-par"><i data-lucide="timer"></i>Gold ${formatTrialTime(t.par)}</span>
            <span class="trial-badge" data-trial-medal="${t.id}">New</span>
          </span>
          <span class="trial-card-title">${t.title}</span>
          <span class="trial-card-goal">${trialSummary(t)}</span>
          <span class="trial-card-foot">
            <span class="trial-best" data-best="${t.id}">No time yet</span>
            <span class="trial-play">Start <i data-lucide="chevron-right"></i></span>
          </span>
        </button>`,
  ).join('');
  const badgeCards = BADGES.map(
    (b) => `
        <article class="badge-card" data-badge-card="${b.id}" data-tone="${b.tone}">
          <div class="badge-card-top">
            <span class="badge-ico"><i data-lucide="${b.icon}"></i></span>
            <span class="badge-mark badge-lock" aria-hidden="true"><i data-lucide="lock"></i></span>
            <span class="badge-mark badge-done" aria-hidden="true"><i data-lucide="check"></i></span>
          </div>
          <div class="badge-name">${b.name}</div>
          <div class="badge-desc">${b.desc}</div>
          <div class="badge-progress">
            <span class="badge-bar"><span data-badge-fill="${b.id}"></span></span>
            <span class="badge-num" data-badge-num="${b.id}">0 / ${formatBadgeValue(b.target)}</span>
          </div>
        </article>`,
  ).join('');
  const specialTools = TOOLS.filter((t) => t.category === 'special');
  const gearCards = specialTools
    .map((t) => {
      const badge = t.unlockBadge ? BADGE_BY_ID[t.unlockBadge] : null;
      return `
        <article class="gear-card" data-gear-card="${t.id}" data-tone="${badge?.tone ?? 'amber'}">
          <div class="gear-head">
            <span class="gear-ico"><i data-lucide="${kebab(t.icon)}"></i></span>
            <div class="gear-copy">
              <div class="gear-name">${t.name} <kbd>${t.hotkey}</kbd></div>
              <div class="gear-desc">${t.desc}</div>
            </div>
            <span class="gear-state" data-gear-state="${t.id}">Locked</span>
          </div>
          <div class="gear-unlock">
            <span class="gear-req" data-gear-req="${t.id}">${badge ? `Earn <strong>${badge.name}</strong>: ${badge.desc}` : 'Unlocked'}</span>
            <span class="gear-prog" data-gear-progress="${t.id}">0 / 1</span>
          </div>
          <div class="gear-bar"><span data-gear-fill="${t.id}"></span></div>
          <button class="gear-equip" type="button" data-gear-equip="${t.id}" disabled><i data-lucide="lock"></i>Locked</button>
        </article>`;
    })
    .join('');
  return `
    <div class="modal-card panel trials-card" role="dialog" aria-modal="true" aria-labelledby="trialsTitle">
      <button class="close-btn modal-x" id="trialsClose" type="button" aria-label="Close Lab hub"><i data-lucide="x"></i></button>
      <div class="trials-top">
        <div class="trials-heading">
          <div class="modal-kicker">Modes, trials &amp; awards</div>
          <h2 id="trialsTitle">Lab hub</h2>
        </div>
        <div class="trials-tabs" role="tablist" aria-label="Lab hub sections">
          <button class="trials-tab active" id="trialsTabModes" type="button" role="tab" aria-selected="true" aria-controls="trialsPanelModes" data-trophy-tab="modes"><i data-lucide="shield"></i>Modes</button>
          <button class="trials-tab" id="trialsTabTrials" type="button" role="tab" aria-selected="false" aria-controls="trialsPanelTrials" data-trophy-tab="trials" tabindex="-1"><i data-lucide="trophy"></i>Trials <span class="trials-tab-count" id="trialsTabCount">0/${TRIALS.length}</span></button>
          <button class="trials-tab" id="trialsTabBadges" type="button" role="tab" aria-selected="false" aria-controls="trialsPanelBadges" data-trophy-tab="badges" tabindex="-1"><i data-lucide="award"></i>Badges <span class="trials-tab-count" id="badgesTabCount">0/${BADGES.length}</span></button>
          <button class="trials-tab" id="trialsTabGear" type="button" role="tab" aria-selected="false" aria-controls="trialsPanelGear" data-trophy-tab="gear" tabindex="-1"><i data-lucide="sparkles"></i>Gear <span class="trials-tab-count" id="gearTabCount">0/${specialTools.length}</span></button>
        </div>
      </div>
      <p class="modal-lead" id="trialsLead">Pick a mode. Clear Lockdown waves, take on Lab Trials, earn badges or equip special items. Progress is saved on this device.</p>
      <div class="trials-panel modes-panel" id="trialsPanelModes" role="tabpanel" aria-labelledby="trialsTabModes">
        <div class="mode-card lockdown-mode">
          <div class="mode-top">
            <span class="mode-ico"><i data-lucide="shield"></i></span>
            <div class="mode-copy">
              <div class="mode-kicker">Wave survival · Bay 07</div>
              <div class="mode-title">Lockdown</div>
            </div>
            <span class="mode-best" id="lockdownBestChip">Best: wave 0</span>
          </div>
          <p class="mode-desc">Twelve waves of dummies enter Bay 07. Clear every dummy in a wave before its timer runs out. Kills and leftover seconds add score. Any unlocked tool is allowed, including special items.</p>
          <div class="mode-rules">
            <span><i data-lucide="timer"></i>Clear the wave before time runs out</span>
            <span><i data-lucide="users"></i>11 dummy types, robots from wave 5</span>
            <span><i data-lucide="flame"></i>Bombers explode when defeated</span>
          </div>
          <div class="mode-foot">
            <div class="mode-rec">
              <span class="mode-rec-label">Record</span>
              <span class="mode-rec-val" id="lockdownRecord">No runs yet</span>
            </div>
            <button class="btn-primary" id="lockdownStart" type="button"><i data-lucide="shield"></i>Start Lockdown</button>
          </div>
        </div>
        <div class="mode-card trials-shortcut">
          <div class="mode-top">
            <span class="mode-ico trophy"><i data-lucide="trophy"></i></span>
            <div class="mode-copy">
              <div class="mode-kicker">Timed challenges · ${TRIALS.length} trials</div>
              <div class="mode-title">Lab Trials</div>
            </div>
          </div>
          <p class="mode-desc">${TRIALS.length} solo challenges across all eight chambers. Finish under par for gold. Each trial has its own goals, HUD and saved best time.</p>
          <div class="mode-foot">
            <span class="mode-rec-val" id="modesTrialsSummary">0 of ${TRIALS.length} complete</span>
            <button class="btn-ghost" type="button" data-open-tab="trials">Open Lab Trials <i data-lucide="chevron-right"></i></button>
          </div>
        </div>
      </div>
      <div class="trials-panel" id="trialsPanelTrials" role="tabpanel" aria-labelledby="trialsTabTrials" hidden>
        <div class="trials-progress">
          <span id="trialsSummary">0 of ${TRIALS.length} complete</span>
          <span class="trials-progress-bar"><span id="trialsProgressFill"></span></span>
        </div>
        <div class="trials-grid">${cards}
        </div>
      </div>
      <div class="trials-panel badges-panel" id="trialsPanelBadges" role="tabpanel" aria-labelledby="trialsTabBadges" hidden>
        <div class="trials-progress badges-progress">
          <span id="badgesSummary">0 of ${BADGES.length} earned</span>
          <span class="trials-progress-bar"><span id="badgesProgressFill"></span></span>
        </div>
        <div class="badges-grid">${badgeCards}
        </div>
      </div>
      <div class="trials-panel gear-panel" id="trialsPanelGear" role="tabpanel" aria-labelledby="trialsTabGear" hidden>
        <div class="trials-progress badges-progress">
          <span id="gearSummary">0 of ${specialTools.length} special items unlocked</span>
          <span class="trials-progress-bar"><span id="gearProgressFill"></span></span>
        </div>
        <div class="gear-list">${gearCards}
        </div>
      </div>
      <div class="modal-foot">
        <span class="modal-tip"><i data-lucide="trophy"></i>Any unlocked tool is allowed. Progress is saved on this device.</span>
        <button class="btn-primary" id="trialsDone" type="button">Close</button>
      </div>
    </div>`;
}

export function introMarkup(): string {
  return `
    <div class="intro-inner">
      <div class="intro-eyebrow"><span class="eyebrow-dot"></span>PHYSICS SANDBOX · EIGHT CHAMBERS</div>
      <h1 class="intro-title">RAGDOLL <span>LAB</span></h1>
      <p class="intro-tagline">Guns, blades, meteors and gravity.<br />Test subjects provided.</p>
      <div class="intro-chips">
        <span><i data-lucide="sparkles"></i>${TOOLS.length} tools · 3 special items</span>
        <span><i data-lucide="users"></i>${DUMMY_TYPES.length} dummy types</span>
        <span><i data-lucide="map"></i>8 test chambers</span>
        <span><i data-lucide="trophy"></i>${TRIALS.length} lab trials · ${BADGES.length} badges</span>
        <span><i data-lucide="shield"></i>${LOCKDOWN_WAVES}-wave Lockdown · Time Machine</span>
      </div>
      <div class="intro-warning" role="note">
        <span class="intro-warning-ico"><i data-lucide="triangle-alert"></i></span>
        <div class="intro-warning-copy">
          <strong>Early build: bugs may happen</strong>
          <p>Ragdoll Lab is new and still in testing. Some things may glitch, break or crash. If that happens, reload the page and try again.</p>
        </div>
      </div>
      <button class="btn-primary btn-enter" id="enterBtn" type="button">
        <span>Enter the lab</span>
        <i data-lucide="arrow-right"></i>
      </button>
      <p class="intro-note">Cartoon violence. Open <button class="link-btn" id="introSettings" type="button">Settings</button> to turn gore, impact frames, X-ray and music on or off.</p>
    </div>`;
}

/** Date and time of the next major update and LIVE event (UTC). */
export const EVENT_TARGET_MS = Date.UTC(2026, 11, 20, 12, 0, 0);
export const EVENT_DATE_LABEL = 'Sunday, December 20, 2026 · 12:00 UTC';

/** Top-of-screen strip that counts down to the v6.000 major update and LIVE event. */
function eventStripMarkup(): string {
  return `
    <button class="event-strip panel" id="eventStrip" type="button" title="v6.000 CONTAINMENT BREAK: major update and LIVE event. Click for details.">
      <span class="event-live"><span class="event-live-dot" aria-hidden="true"></span>LIVE</span>
      <span class="event-copy">
        <span class="event-kicker" data-ev="kicker">Major update · v6.000</span>
        <span class="event-title">CONTAINMENT BREAK</span>
      </span>
      <span class="event-timer" aria-hidden="true">
        <span class="event-unit"><span class="event-num" data-ev="d">02</span><span class="event-lab">Days</span></span>
        <span class="event-colon">:</span>
        <span class="event-unit"><span class="event-num" data-ev="h">08</span><span class="event-lab">Hrs</span></span>
        <span class="event-colon">:</span>
        <span class="event-unit"><span class="event-num" data-ev="m">00</span><span class="event-lab">Min</span></span>
        <span class="event-colon">:</span>
        <span class="event-unit"><span class="event-num" data-ev="s">00</span><span class="event-lab">Sec</span></span>
      </span>
      <span class="event-now" aria-hidden="true"><span class="event-live-dot"></span>WE'RE LIVE</span>
      <span class="event-cta" aria-hidden="true"><i data-lucide="chevron-right"></i></span>
    </button>`;
}

/** Details card opened from the countdown strip. */
function eventModalMarkup(): string {
  return `
    <div class="event-modal modal" id="eventModal" aria-hidden="true">
      <div class="modal-backdrop" id="eventBackdrop"></div>
      <div class="modal-card panel event-card" role="dialog" aria-modal="true" aria-labelledby="eventTitle">
        <button class="close-btn modal-x" id="eventClose" type="button" aria-label="Close event details"><i data-lucide="x"></i></button>
        <div class="modal-kicker event-modal-kicker"><span class="event-live-dot" aria-hidden="true"></span><span data-ev="modalKicker">Incoming transmission · live event</span></div>
        <h2 id="eventTitle">v6.000 · CONTAINMENT BREAK</h2>
        <p class="modal-lead">A huge update and a breathtaking LIVE event land together. The lab doors will not hold. Here is what is coming and when it starts.</p>
        <div class="event-big-timer" aria-hidden="true">
          <div class="event-big-unit"><strong data-ev="d">02</strong><span>Days</span></div>
          <div class="event-big-unit"><strong data-ev="h">08</strong><span>Hours</span></div>
          <div class="event-big-unit"><strong data-ev="m">00</strong><span>Minutes</span></div>
          <div class="event-big-unit"><strong data-ev="s">00</strong><span>Seconds</span></div>
        </div>
        <div class="event-big-live" aria-hidden="true"><span class="event-live-dot"></span>THE LAB IS LIVE NOW</div>
        <p class="event-live-note">CONTAINMENT BREAK is rolling out now. Reload the page to load the newest build. Then join the LIVE event in the lab.</p>
        <ul class="event-points">
          <li><i data-lucide="flame"></i><div><strong>Major update v6.000</strong><span>The biggest build yet: Containment 06 and bigger chambers all over the lab. Four new special tools: Sky Lance, Sentry Turret, Boomerang and Swarm Pod. A new test frame that will not stay down: the Revenant. A full 3D view you can switch on from the top bar. Smarter, more scared dummies with new poses. Better impact frames and cleaner physics.</span></div></li>
          <li><i data-lucide="radio"></i><div><strong>LIVE event: CONTAINMENT BREAK</strong><span>A one-minute cinematic show. The ward goes dark, the blast door cracks, a rift opens and pulls everything up into the sky. Then the lights go out. The smooth 10-second countdown starts by itself when the page loads: it rolls from 10 to 0, then the show starts on its own. Press the button below to watch it again.</span></div></li>
          <li><i data-lucide="shield"></i><div><strong>Your lab carries over</strong><span>Trials, badges, Lockdown records and your loadout stay saved for the new build.</span></div></li>
        </ul>
        <div class="event-when"><i data-lucide="calendar-clock"></i>${EVENT_DATE_LABEL}</div>
        <div class="modal-foot">
          <span class="modal-tip"><i data-lucide="radio"></i>Countdown runs on your device clock</span>
          <button class="btn-ghost" id="eventWatch" type="button"><i data-lucide="play"></i>Watch the live event</button>
          <button class="btn-primary" id="eventDone" type="button">Back to the lab</button>
        </div>
      </div>
    </div>`;
}

export function shellMarkup(opts: {
  introVisible: boolean;
  toolOrder?: ToolId[];
  spawnKind?: DummyKind;
  dummies?: DummyKind[];
}): string {
  const order = opts.toolOrder ?? defaultToolOrder();
  return `
    <canvas id="game" aria-label="Ragdoll Lab physics sandbox"></canvas>

    <div class="slowmo-overlay" aria-hidden="true"></div>

    <header class="topbar">
      <div class="brand panel">
        <div class="brand-mark"><i data-lucide="skull"></i></div>
        <div class="brand-text">
          <div class="brand-title">RAGDOLL <span>LAB</span></div>
          <div class="brand-sub">Physics sandbox · v${VERSION}</div>
        </div>
      </div>

      <div class="stats panel" id="statsPanel" aria-live="off">
        <div class="stat"><span class="stat-dot"></span><span class="stat-num" id="statAlive">3</span><span class="stat-label">Alive</span></div>
        <span class="stat-sep"></span>
        <div class="stat"><span class="stat-num" id="statSubjects">3</span><span class="stat-label">Subjects</span></div>
        <span class="stat-sep"></span>
        <div class="stat"><span class="stat-num" id="statProps">13</span><span class="stat-label">Props</span></div>
        <span class="stat-sep fps-sep"></span>
        <div class="stat stat-fps" title="Live frames per second"><span class="stat-num" id="statFps">60</span><span class="stat-label">FPS</span></div>
      </div>

      <div class="top-actions panel">
        <button class="icon-btn trials" id="trialsBtn" type="button" aria-label="Lab hub: modes, trials, badges and gear" title="Lab hub · Modes, Trials, Badges &amp; Gear"><i data-lucide="trophy"></i></button>
        <button class="icon-btn slowmo" id="slowmoBtn" type="button" aria-label="Slow motion" aria-pressed="false" title="Slow motion (Q)"><i data-lucide="hourglass"></i></button>
        <button class="icon-btn" id="pauseBtn" type="button" aria-label="Pause simulation" title="Pause (P)"><i data-lucide="pause"></i></button>
        <button class="icon-btn" id="resetBtn" type="button" aria-label="Reset scene" title="Reset scene (D)"><i data-lucide="rotate-ccw"></i></button>
        <button class="icon-btn" id="loreBtn" type="button" aria-label="Lab archive" title="Lab archive"><i data-lucide="book-open"></i></button>
        <button class="icon-btn" id="updatesBtn" type="button" aria-label="Update log" title="Update log · v${VERSION}"><i data-lucide="history"></i></button>
        <button class="icon-btn" id="helpBtn" type="button" aria-label="How to play" title="How to play (?)"><i data-lucide="circle-help"></i></button>
        <button class="icon-btn" id="view3dBtn" type="button" aria-label="Switch between 2D and 3D view" aria-pressed="false" title="3D view · huge 3D chamber"><i data-lucide="box"></i></button>
        <button class="icon-btn gear" id="settingsBtn" type="button" aria-label="Settings" title="Settings" aria-expanded="false" aria-controls="settingsPanel"><i data-lucide="settings"></i></button>
      </div>
    </header>

    <div class="legacy-banner" id="legacyBanner" role="status" hidden>
      <span class="legacy-ico"><i data-lucide="history"></i></span>
      <span class="legacy-text" id="legacyLabel">Classic build</span>
      <button class="legacy-return" id="legacyReturn" type="button">Return to latest</button>
    </div>

    ${eventStripMarkup()}

    <aside class="toolrail panel" id="toolRail" aria-label="Sidebar: items and weapons">${buildRail(order)}</aside>

    <div class="hintbar panel" id="hintBar"></div>
    <div class="spawnbar panel" id="spawnBar" role="group" aria-label="Dummy type">${spawnBarMarkup(opts.spawnKind ?? 'normal', opts.dummies)}</div>

    <div class="zoombar panel" aria-label="Camera zoom">
      <button class="zoom-btn" id="zoomOut" type="button" aria-label="Zoom out" title="Zoom out"><i data-lucide="minus"></i></button>
      <button class="zoom-val" id="zoomLabel" type="button" title="Reset zoom">100%</button>
      <button class="zoom-btn" id="zoomIn" type="button" aria-label="Zoom in" title="Zoom in"><i data-lucide="plus"></i></button>
      <span class="zoom-sep"></span>
      <button class="zoom-btn" id="zoomReset" type="button" aria-label="Fit view" title="Fit view"><i data-lucide="maximize-2"></i></button>
    </div>

    <div class="paused-chip" id="pausedChip"><i data-lucide="pause"></i><strong>PAUSED</strong><span>Press P or the play button to resume</span></div>
    <div class="slowmo-chip" id="slowmoChip"><i data-lucide="hourglass"></i><strong>SLOW-MO</strong><span>0.35× speed · Press Q to turn off</span></div>

    <div class="trial-hud panel" id="trialHud" aria-live="polite" hidden>
      <div class="trial-hud-head">
        <span class="trial-hud-kicker" id="trialKicker"></span>
        <button class="trial-quit-btn" id="trialQuit" type="button" aria-label="Quit trial"><i data-lucide="flag"></i>Quit</button>
      </div>
      <div class="trial-hud-title" id="trialTitle"></div>
      <div class="trial-hud-goals" id="trialGoals"></div>
      <div class="trial-hud-foot">
        <span class="trial-hud-time" id="trialTime">0:00.0</span>
        <span class="trial-hud-best" id="trialBest"></span>
      </div>
    </div>

    <div class="trial-hud lockdown-hud" id="lockdownHud" aria-live="polite" hidden>
      <div class="trial-hud-head">
        <span class="trial-hud-kicker" id="lockdownKicker"></span>
        <button class="trial-quit-btn" id="lockdownQuit" type="button" aria-label="Quit Lockdown"><i data-lucide="flag"></i>Quit</button>
      </div>
      <div class="trial-hud-title" id="lockdownTitle">Wave 1</div>
      <div class="trial-hud-goals" id="lockdownGoals"></div>
      <div class="trial-hud-foot">
        <span class="trial-hud-time" id="lockdownTime">0:30</span>
        <span class="trial-hud-best" id="lockdownScore">Score 0</span>
      </div>
    </div>

    <div class="trial-hud raid-hud panel" id="raidHud" aria-live="polite" hidden>
      <div class="trial-hud-head">
        <span class="trial-hud-kicker" id="raidKicker">Security alert · Bay 07</span>
        <span class="raid-tag" id="raidTag">RAID</span>
      </div>
      <div class="trial-hud-title" id="raidTitle">Raid!</div>
      <div class="trial-hud-goals" id="raidGoals"></div>
      <div class="raid-bar" aria-hidden="true"><span id="raidArmFill"></span></div>
      <div class="trial-hud-foot">
        <span class="trial-hud-time" id="raidArmText">Arm 100%</span>
        <span class="trial-hud-best" id="raidRogueText">Rogues 6</span>
      </div>
    </div>

    <div class="toast-wrap" id="toastWrap" aria-live="polite"></div>

    <div class="scrim" id="settingsScrim"></div>
    <div class="settings-popover popover panel" id="settingsPanel" role="dialog" aria-label="Settings" aria-hidden="true">${settingsPanelMarkup()}</div>

    <div class="help-modal modal" id="helpModal" aria-hidden="true">
      <div class="modal-backdrop" id="helpBackdrop"></div>
      ${helpMarkup()}
    </div>

    <div class="updates-modal modal" id="updatesModal" aria-hidden="true">
      <div class="modal-backdrop" id="updatesBackdrop"></div>
      ${updatesMarkup()}
    </div>

    <div class="lore-modal modal" id="loreModal" aria-hidden="true">
      <div class="modal-backdrop" id="loreBackdrop"></div>
      ${loreMarkup()}
    </div>

    <div class="trials-modal modal" id="trialsModal" aria-hidden="true">
      <div class="modal-backdrop" id="trialsBackdrop"></div>
      ${trialsMarkup()}
    </div>

    <div class="trial-result-modal modal" id="trialResultModal" aria-hidden="true">
      <div class="modal-backdrop" id="trialResultBackdrop"></div>
      <div class="modal-card panel result-card" role="dialog" aria-modal="true" aria-labelledby="trialResultTitle">
        <div class="result-medal" id="trialResultMedal"><i data-lucide="trophy"></i></div>
        <div class="modal-kicker" id="trialResultKicker">Trial complete</div>
        <h2 id="trialResultTitle">Trial complete</h2>
        <p class="modal-lead" id="trialResultLead"></p>
        <div class="result-stats">
          <div><span>Your time</span><strong id="trialResultTime">0:00.0</strong></div>
          <div><span>Best time</span><strong id="trialResultBest">0:00.0</strong></div>
          <div><span>Gold target</span><strong id="trialResultPar">0:00.0</strong></div>
        </div>
        <div class="result-goals" id="trialResultGoals"></div>
        <div class="result-actions">
          <button class="btn-ghost" id="trialResultDone" type="button">Back to sandbox</button>
          <span class="result-spacer"></span>
          <button class="btn-ghost" id="trialResultRetry" type="button"><i data-lucide="rotate-ccw"></i>Retry</button>
          <button class="btn-primary" id="trialResultNext" type="button">Next trial <i data-lucide="chevron-right"></i></button>
        </div>
      </div>
    </div>

    <div class="trial-result-modal modal" id="lockdownResultModal" aria-hidden="true">
      <div class="modal-backdrop" id="lockdownResultBackdrop"></div>
      <div class="modal-card panel result-card" role="dialog" aria-modal="true" aria-labelledby="lockdownResultTitle">
        <div class="result-medal" id="lockdownResultMedal"><i data-lucide="shield"></i></div>
        <div class="modal-kicker" id="lockdownResultKicker">Lockdown over</div>
        <h2 id="lockdownResultTitle">Lockdown</h2>
        <p class="modal-lead" id="lockdownResultLead"></p>
        <div class="result-stats">
          <div><span>Wave cleared</span><strong id="lockdownResultWave">0</strong></div>
          <div><span>Score</span><strong id="lockdownResultScore">0</strong></div>
          <div><span>Defeats</span><strong id="lockdownResultKills">0</strong></div>
        </div>
        <div class="result-goals" id="lockdownResultBest"></div>
        <div class="result-actions">
          <button class="btn-ghost" id="lockdownResultDone" type="button">Back to sandbox</button>
          <span class="result-spacer"></span>
          <button class="btn-primary" id="lockdownResultRetry" type="button"><i data-lucide="rotate-ccw"></i>Retry Lockdown</button>
        </div>
      </div>
    </div>

    ${eventModalMarkup()}

    <section class="intro${opts.introVisible ? '' : ' hidden'}" id="intro" aria-label="Welcome to Ragdoll Lab">
      ${introMarkup()}
    </section>`;
}
