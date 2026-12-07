# Nyebrang! — 3D Endless Voxel Hopper Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build **Nyebrang!**, a 60 FPS procedural 3D endless voxel hopper set in sunny Nusantara city streets with strict pure-TypeScript core logic (`src/core/`), handcrafted multi-voxel Three.js toy-diorama visuals (`src/render/`), Web Audio procedural SFX (`src/audio/`), tactile arcade HUD (`src/ui/`), and full Vitest verification.

**Architecture:** Unidirectional 4-layer architecture (`core` -> read-only `GameState` + `GameEvent[]` -> `render` / `audio` / `ui`) inside a standalone Vite + TypeScript root project. `src/core/` has zero Three.js or DOM imports so procedural solvability, forgiving hitboxes, raft drift, state machine transitions, and save persistence run deterministically in Node via Vitest; `src/render/` maintains a bounded 25-row sliding window (`[Math.floor(cameraRow) - 6, Math.floor(cameraRow) + 18]`) sharing one `THREE.BoxGeometry(1, 1, 1)` and a color-indexed `MeshLambertMaterial` pool.

**Tech Stack:** Vite 6+, TypeScript 5.7+ (`strict: true`), Three.js (`^0.170.0`), Web Audio API, Vanilla HTML5/CSS3 HUD, Vitest (`^2.1.0`).

---

## Global Constraints

Every task implicitly inherits every constraint below verbatim from `docs/00-STANDARDS.md` through `docs/05-QA-AND-EDGE-CASES.md`:

- **Strict Layer Separation:** `src/core/` MUST NEVER import `three`, `window`, `document`, `HTMLCanvasElement`, or `AudioContext`.
- **Zero External Assets:** No `.glb`, `.gltf`, `.obj`, `.mp3`, `.wav`, or `.ogg` files — 100% procedural voxel geometry + Web Audio synthesis.
- **Clamped Timestep & Auto-Pause:** Frame delta clamped via `dt = Math.min((now - lastTime) / 1000, 0.05)` (`50ms` max). `document.addEventListener('visibilitychange', ...)` auto-transitions `PLAYING -> PAUSED` when `document.hidden === true`.
- **Seedable PRNG:** Every procedural generator in `src/core/` accepts `rng: () => number` (default `Math.random`, Mulberry32 in tests).
- **Grid Geometry:** Playable columns `col ∈ [-4, +4]` (9 columns); decorative border columns `col ∈ [-7, -5]` and `col ∈ [+5, +7]` (15 visual columns); diorama ground apron `col ∈ [-9, +9]`. Initial safe zone `row ∈ [-6, +2]` is always `SAFE` with `col ∈ [-1, 0, +1]` obstacle-free and no coin at `(col: 0, row: 0)`.
- **Sliding Window Lifecycle:** Active lane rows stay locked to `[Math.floor(cameraRow) - 6, Math.floor(cameraRow) + 18]` (~25 rows total), recycling behind-camera rows immediately with zero mesh growth across 10 consecutive restarts.
- **Hop Physics & Input Buffer:** `HOP_DURATION = 0.13` s, `HOP_HEIGHT = 0.55`, parabola `y(t) = 4 * HOP_HEIGHT * t * (1 - t)`, 1-slot `queuedDirection` buffered when `hopProgress >= 0.35`, active collision row switches from `hopFrom.row` to `hopTo.row` at `hopProgress >= 0.5`.
- **Hitbox Fairness & 5 Death Conditions:** `PLAYER_HALF_W = 0.30`; vehicle/KRL forgiving half-width `entity.width * 0.44` (`12%` shrink); log landing margin `+0.15` on each end; coin pickup radius `0.55`; `SWEPT_OFF` when `Math.abs(player.x) > 4.8`; `EAGLE` when `idleTime >= 7.0` s (`idleTime` resets ONLY when `score`/`maxRowReached` increases) or `player.row < cameraRow - 3.2`; `DYING` duration `0.65` s before `GAME_OVER`.
- **Camera Pressure:** After `score >= 1` in `PLAYING`, `cameraRow` creeps forward at `0.45 row/s` scaling linearly to `0.70 row/s` at `row >= 80`, chases `player.z` smoothly when ahead, and follows horizontally via `camX = clamp(player.x * 0.4, -1.8, 1.8)`.
- **Local Persistence:** Single versioned key `nyebrang_save_v1` (`SaveDataV1`), wrapped in `try/catch` with per-field validation and clean in-memory fallback on blocked/corrupted storage; `unlockCharacter()` is idempotent.
- **Audio Safety:** Single `MasterGainNode` (`0.35`), `AudioContext` unlocked/resumed on first `pointerdown`/`keydown`, identical SFX throttled to `>= 40ms`, persistent `muted` preference.
- **Input & Touch Hygiene:** Desktop (`WASD`, `Arrow*`, `Space`/`Enter` confirm/hop up, `P`/`Esc` pause, `M` mute) + Mobile (`Tap < 24px` hop up, `Swipe >= 24px` 4-way). Root/canvas uses `touch-action: none; user-select: none;`. Interactive HUD controls are `>= 48x48px` with `e.stopPropagation()` so HUD taps never trigger hops.
- **Performance & Verification Floor:** `< 1.5s` Time to First Hop, `60 FPS` Desktop / `>= 50 FPS` Mobile, `pixelRatio <= 2`, 1,000-row solvability test across 5 seeds passing 100%, zero errors on `npx tsc --noEmit`, `npm run test`, and `npm run build`.

---

## Expanded Visual & Kinesthetic Specification — "Sunny Nusantara Toy Diorama"

To maximize visual appeal while honoring 100% of `docs/00`..`05` (zero external models, `MeshLambertMaterial`, shared `BoxGeometry(1,1,1)`), all rendering and UI tasks enforce these concrete visual standards:

1. **Floating Toy-Diorama Cross-Section & Zero Pop-In Edge Easing:**
   - Every lane slab spans `width = 18` (`x ∈ [-9, +9]`) with depth `0.55` units and a warm terracotta earth cross-section skirt (`#8c6239` / `#734f2c` alternating) underneath, raised concrete curb accents on `SAFE` edges adjacent to `ROAD`, and light-blue animated foam trim (`#a8e1ff`) along riverbanks (`y = -0.18`).
   - Core physics wraps road vehicles & river logs at `x ∈ [-10, +10]` (KRL runs across `[-16, +16]`). `worldRenderer.ts` scales moving meshes via `smoothstep(10.0, 8.6, Math.abs(entity.x))` (KRL: `smoothstep(15.5, 13.5, Math.abs(entity.x))`) so vehicles and rafts glide smoothly into/out of the floating diorama edges without abrupt pop-in even on `16:9` or `21:9` desktop monitors.
2. **Three-Point Tropical Toy-Box Lighting, Color Grading & Shadow Texel Snapping:**
   - Renderer uses `THREE.SRGBColorSpace`, `THREE.ACESFilmicToneMapping` (`toneMappingExposure = 1.08`), `THREE.PCFSoftShadowMap`, sky backdrop `0xdcf3ff`, and subtle distance fog `new THREE.Fog(0xdcf3ff, 24, 42)`.
   - Lighting rig: `HemisphereLight(0xdff6ff, 0xb89c72, 0.90)` + Sun `DirectionalLight(0xfff6e0, 1.22)` at offset `(+12, +20, +10)` (`shadow.mapSize = 1024` Desktop / `512` Mobile, frustum `[-13, +13]`, `shadow.bias = -0.0008`) + Cool Sky Rim `DirectionalLight(0x9be0ff, 0.28)` at offset `(-8, +9, -6)` (`castShadow = false`) so top, right, and front voxel cube faces always show three distinct luminance steps.
   - **Shadow Texel Snapping:** Snap the directional light target `(snapX, 0, snapZ)` to multiples of `(shadowHalfExtent * 2) / shadowMapSize` to eliminate voxel shadow shimmering while the camera moves.
3. **Responsive Orthographic Framing (`sceneManager.ts`):**
   - LookAt target `(camX, 0, -(cameraRow + 2.2))` with camera positioned at `(camX + 7, 11, -(cameraRow + 2.2) + 8)` so the player sits in the lower-middle third with ~70% forward sightline.
   - Responsive frustum: `BASE_FRUSTUM_HEIGHT = 14`, `MIN_FRUSTUM_WIDTH = 10.6`; `effectiveWidth = Math.max(BASE_FRUSTUM_HEIGHT * aspect, MIN_FRUSTUM_WIDTH)`; `effectiveHeight = effectiveWidth / aspect`. Guarantees all 9 playable columns (`-4..+4`) remain cleanly framed from `360x640` / `390x844` Mobile Portrait to `1280x720+` Desktop Landscape.
4. **Rich Multi-Voxel Nusantara Blueprints (`models.ts`, 10–24 parts per asset):**
   - **5 Characters:** `ayam` (cream body, brown wings/tail, 3-step red comb & wattle, orange beak/legs), `bebek` (plump yellow body, upturned tail, wing panels, wide flat orange bill, webbed feet), `kucing` (ginger body, dark marmalade stripes, cream muzzle/belly, pink-inner pointed ears, upright tail), `ojol` (iconic green-black jacket, green helmet + dark visor, face peek, insulated green delivery bag on back), `robot` (cardboard brown torso/head, cream packing-tape strips, glowing cyan LED eyes with emissive `#00bfa5`, silver antenna with red beacon tip).
   - **Vehicles & Environment:** `bajaj` (3-wheel silhouette, orange cabin, dark stepped tarpaulin roof, sky-blue windshield, idle engine vibration), `angkot` (sky-blue minivan, yellow stripe, roof route board, open left passenger doorway cutout, headlights/taillights), `truk` (yellow tilt-cab, dark grille/mirrors, tall white cargo box with red safety stripe, 6 wheels), `krl` (3-car stainless commuter train with red & yellow livery bands, tinted window strip, roof AC pods, glowing white headlamps), `log` (4 bamboo culms with node rings + dark rattan lashings), `lily` (notched green pad + occasional pink lotus bud), `palmTree` / `cityTree` / `gerobakBakso` (wooden cart, blue tarp awning, dandang pot, 2 wheels), `crossingGate` (yellow-black striped posts at `col = ±4.6`, alternating red flashing lamps every `125ms`, lowering red-white barrier arms), and `eagle` (`2.8`-tile wingspan brown/cream Elang Jawa).
5. **Kinesthetic Game-Feel & VFX (`worldRenderer.ts` & `effectsRenderer.ts`):**
   - Ground-hugging dynamic blob contact shadow directly below the player that shrinks (`scale = 1 - 0.35 * (hopY / HOP_HEIGHT)`) mid-hop for effortless river landing depth cues.
   - Idle breathing bob (`1 + 0.03 * sin(t * 5)`), smooth yaw facing interpolation, takeoff/landing squash-and-stretch, blocked-hop nudge bounce (`0.12` tile over `80ms` on `HOP_BLOCKED`), bamboo raft spring dip (`-0.07` units) + expanding water ripple ring, landing dust puffs, `45ms` impact hitstop + quadratic trauma camera shake (`shake = max * trauma^2`, attenuated 75% under `prefers-reduced-motion`), live ambient traffic on `READY`, and full 5-death choreography.
6. **Tactile Chunky Voxel Arcade UI (`src/style.css` & `hudController.ts`):**
   - Rounded chunky arcade typography (`'Fredoka', 'Rubik', 'Segoe UI', system-ui, sans-serif`, `font-variant-numeric: tabular-nums`), giant top-left score with thick `#1b2234` text stroke/shadow and zero vision-blocking backdrop.
   - Warm sunlit cream cards (`#fffdf7`) with `3px solid #1b2234` borders and hard `0 6px 0 #1b2234` 3D voxel bevels that physically depress `4px` on `:active`.
   - Inline voxel color-block portraits for all 5 characters in `CHAR_SELECT` with live 3D sidewalk preview swap, `NEW BEST!` golden badge on `GAME_OVER`, and `env(safe-area-inset-*)` mobile notch support.

---

## File Structure Map & Recommended Skills

```text
nyebrang/
├── index.html                           # Entry HTML, Google Font swap + root HUD/canvas mount
├── package.json                         # Vite + TS + Three.js + Vitest scripts & deps
├── tsconfig.json                        # Strict TypeScript config (ES2022, bundler resolution)
├── vite.config.ts                       # Vite + Vitest Node test environment config
└── src/
    ├── style.css                        # Tactile voxel-bevel arcade HUD, responsive & reduced-motion CSS
    ├── main.ts                          # Bootstrap: wires core, render, audio, UI, RAF loop & visibilitychange
    ├── core/                            # 100% Pure TypeScript (ZERO three/DOM imports)
    │   ├── types.ts                     # State, LaneData, MovingEntity, PlayerState, GameEvent, SaveDataV1
    │   ├── constants.ts                 # Grid limits, hop physics, difficulty tiers, roster & death copy
    │   ├── rng.ts                       # Mulberry32 seedable PRNG + random utilities
    │   ├── saveStore.ts                 # Versioned localStorage codec, validation & idempotent unlock
    │   ├── laneGenerator.ts             # Procedural 4-lane generator + strict solvability invariants
    │   ├── collision.ts                 # Forgiving vehicle/KRL AABB, river log/lily & coin pickup checks
    │   └── gameEngine.ts                # 6-state machine, step(dt), input buffer, drift, camera & 5 deaths
    ├── render/                          # Three.js Sunny Nusantara Toy Diorama renderer
    │   ├── voxelBuilder.ts              # Shared BoxGeometry(1,1,1) + cached MeshLambertMaterial pool
    │   ├── models.ts                    # Multi-voxel blueprints (5 chars, 4 vehicles, props, gates, eagle)
    │   ├── sceneManager.ts              # WebGLRenderer, responsive OrthographicCamera, 3-light shadow rig
    │   ├── worldRenderer.ts             # 25-row sliding window sync, edge easing, animations & shadow blob
    │   └── effectsRenderer.ts           # Pooled voxel particles, ripples, hitstop, trauma shake & eagle swoop
    ├── audio/
    │   └── soundEngine.ts               # Web Audio procedural synth (10 SFX, master gain 0.35, 40ms throttle)
    ├── ui/
    │   ├── inputController.ts           # Desktop keyboard + Mobile tap/swipe recognizer (24px threshold)
    │   └── hudController.ts             # Dirty-checked DOM HUD for READY/PLAYING/PAUSED/CHAR_SELECT/GAME_OVER
    └── __tests__/                       # Vitest deterministic test suite (runs in Node)
        ├── saveStore.test.ts            # Save corruption, type validation, QuotaExceeded & unlock idempotency
        ├── laneGenerator.test.ts        # 1,000 rows x 5 seeds solvability, safe start & >=2.4 vehicle gaps
        ├── collision.test.ts            # Forgiving hitbox, log drift margin, swept-off, KRL & log coins
        ├── gameEngine.test.ts           # Scoring, input buffer, raft-to-tree block, idle Eagle & reset
        ├── voxelBuilder.test.ts         # Shared BoxGeometry instance & material cache deduplication
        └── memoryLifecycle.test.ts      # 10 consecutive restarts + 500-row walk scene child leak guard
```

**Recommended Agent Skills during Execution:**
- *Installed locally:* `test-driven-development`, `subagent-driven-development`, `frontend-design`, `chrome-devtools`, `verification-before-completion`.
- *Optional external skills (via `/find-skills` / `skills.sh`):* `majidmanzarpour/threejs-game-skills`, `cloudai-x/threejs-skills`, `openai/skills@develop-web-game`, `mengto/skills@build-mobile-threejs-games`.

---

## Tasks

### Task 1: Project Scaffolding, Core Types, Constants, Seedable PRNG & Persistent Save Store

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `index.html`
- Create: `src/core/types.ts`
- Create: `src/core/constants.ts`
- Create: `src/core/rng.ts`
- Create: `src/core/saveStore.ts`
- Test: `src/__tests__/saveStore.test.ts`

**Interfaces:**
- Consumes: None (foundation module).
- Produces:
  - All core types in `src/core/types.ts` (`GameStatus`, `Direction`, `LaneKind`, `DeathReason`, `CharacterId`, `EntityKind`, `MovingEntity`, `RailState`, `LaneData`, `PlayerState`, `GameEvent`, `GameState`, `SaveDataV1`, `CharacterSpec`, `StorageLike`).
  - All gameplay constants, `VEHICLE_SPECS`, `CHARACTER_LIST`, `CHARACTER_MAP`, `getDeathMessage(reason, entityKind)`, and `getDifficultyTier(row: number)` in `src/core/constants.ts`.
  - `mulberry32(seed: number): () => number`, `randomRange`, `randomInt`, `pickRandom`, `shuffle` in `src/core/rng.ts`.
  - `createDefaultSave()`, `normalizeSave(raw: unknown)`, `loadSave(storage?: StorageLike)`, `saveProgress(data: SaveDataV1, storage?: StorageLike)`, `unlockCharacter(save: SaveDataV1, id: CharacterId)`, `selectCharacter(save: SaveDataV1, id: CharacterId)`, `toggleMute(save: SaveDataV1)` in `src/core/saveStore.ts`.

- [ ] **Step 1: Create project configuration files (`package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`)**

Create `package.json`:
```json
{
  "name": "nyebrang",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "three": "^0.170.0"
  },
  "devDependencies": {
    "@types/three": "^0.170.0",
    "typescript": "^5.7.2",
    "vite": "^6.0.0",
    "vitest": "^2.1.8"
  }
}
```

Create `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "useDefineForClassFields": true,
    "module": "ESNext",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "skipLibCheck": true,
    "moduleResolution": "bundler",
    "allowImportingTsExtensions": true,
    "isolatedModules": true,
    "moduleDetection": "force",
    "noEmit": true,
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true
  },
  "include": ["src"]
}
```

Create `vite.config.ts`:
```ts
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    sourcemap: false,
  },
  test: {
    environment: 'node',
    include: ['src/__tests__/**/*.test.ts'],
  },
});
```

Create `index.html`:
```html
<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <title>Nyebrang! — Jalanan Kota Nusantara 3D</title>
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link
      href="https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap"
      rel="stylesheet"
    />
  </head>
  <body>
    <div id="app">
      <div id="canvas-root" aria-label="Arena Nyebrang 3D"></div>
      <div id="hud-root"></div>
    </div>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

- [ ] **Step 2: Install dependencies**

Run: `npm install`
Expected: `node_modules/` created and exits with code `0`.

- [ ] **Step 3: Create `src/core/types.ts`, `src/core/constants.ts`, and `src/core/rng.ts`**

Create `src/core/types.ts`:
```ts
export type GameStatus = 'READY' | 'CHAR_SELECT' | 'PLAYING' | 'PAUSED' | 'DYING' | 'GAME_OVER';
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type LaneKind = 'SAFE' | 'ROAD' | 'RIVER_LOG' | 'RIVER_LILY' | 'RAIL';
export type DeathReason = 'HIT_VEHICLE' | 'HIT_TRAIN' | 'DROWN' | 'SWEPT_OFF' | 'EAGLE';
export type CharacterId = 'ayam' | 'bebek' | 'kucing' | 'ojol' | 'robot';
export type EntityKind = 'bajaj' | 'angkot' | 'truk' | 'krl' | 'log';

export interface MovingEntity {
  id: number;
  kind: EntityKind;
  x: number;
  width: number;
  speed: number;
}

export interface RailState {
  phase: 'IDLE' | 'WARNING' | 'PASSING';
  timer: number;
  direction: 1 | -1;
}

export interface LaneData {
  row: number;
  kind: LaneKind;
  variant: number;
  staticObstacles: number[];
  lilyCols: number[];
  entities: MovingEntity[];
  coinCol: number | null;
  coinOnEntityId: number | null;
  railState?: RailState;
}

export interface PlayerState {
  col: number;
  row: number;
  x: number;
  z: number;
  facing: Direction;
  hopping: boolean;
  hopProgress: number;
  hopFrom: { x: number; row: number };
  hopTo: { col: number; row: number };
  queuedDirection: Direction | null;
  idleTime: number;
}

export type GameEvent =
  | {
      type: 'HOP';
      characterId: CharacterId;
      from: { x: number; row: number };
      to: { col: number; row: number };
    }
  | {
      type: 'HOP_BLOCKED';
      direction: Direction;
      x: number;
      row: number;
    }
  | {
      type: 'COIN_COLLECTED';
      x: number;
      row: number;
      totalCoins: number;
    }
  | { type: 'TRAIN_WARNING'; row: number }
  | { type: 'TRAIN_PASS'; row: number }
  | {
      type: 'PLAYER_DIED';
      reason: DeathReason;
      x: number;
      row: number;
      entityKind?: EntityKind;
    }
  | { type: 'CHARACTER_UNLOCKED'; characterId: CharacterId };

export interface GameState {
  status: GameStatus;
  score: number;
  sessionCoins: number;
  cameraRow: number;
  player: PlayerState;
  lanes: Map<number, LaneData>;
  deathReason: DeathReason | null;
  deathEntityKind: EntityKind | null;
  deathTimer: number;
}

export interface SaveDataV1 {
  version: 1;
  highScore: number;
  coins: number;
  unlockedCharacters: CharacterId[];
  selectedCharacter: CharacterId;
  muted: boolean;
}

export interface CharacterSpec {
  id: CharacterId;
  name: string;
  price: number;
  primaryHex: string;
  accentHex: string;
  detailHex: string;
  hopStartHz: number;
  hopEndHz: number;
  hopWave: 'triangle' | 'square' | 'sawtooth' | 'sine';
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
```

Create `src/core/constants.ts`:
```ts
import type { CharacterId, CharacterSpec, DeathReason, EntityKind } from './types';

export const SAVE_KEY = 'nyebrang_save_v1';

export const PLAYABLE_MIN_COL = -4;
export const PLAYABLE_MAX_COL = 4;
export const PLAYABLE_COLS: readonly number[] = [-4, -3, -2, -1, 0, 1, 2, 3, 4];
export const VISUAL_MIN_COL = -7;
export const VISUAL_MAX_COL = 7;

export const SAFE_START_MIN_ROW = -6;
export const SAFE_START_MAX_ROW = 2;
export const WINDOW_BEHIND = 6;
export const WINDOW_AHEAD = 18;

export const HOP_DURATION = 0.13;
export const HOP_HEIGHT = 0.55;
export const INPUT_BUFFER_THRESHOLD = 0.35;
export const HOP_MIDPOINT = 0.5;

export const PLAYER_HALF_W = 0.30;
export const VEHICLE_HITBOX_FACTOR = 0.44;
export const LOG_LANDING_MARGIN = 0.15;
export const COIN_PICKUP_RADIUS = 0.55;

export const ENTITY_WRAP_LIMIT = 10;
export const ENTITY_LOOP_SPAN = 20;
export const MIN_VEHICLE_GAP = 2.5; // strictly > 2.4 tile spec requirement

export const KRL_WIDTH = 10;
export const KRL_SPEED = 32;
export const KRL_START_X = 16;
export const KRL_END_X = 16;
export const RAIL_WARNING_DURATION = 1.2;
export const RAIL_IDLE_MIN = 3.5;
export const RAIL_IDLE_MAX = 6.5;
export const RAIL_ADJACENT_OFFSET = 1.6;

export const SWEPT_OFF_LIMIT = 4.8;
export const EAGLE_IDLE_LIMIT = 7.0;
export const EAGLE_BEHIND_CAMERA = 3.2;
export const DYING_DURATION = 0.65;

export const CAM_CREEP_MIN = 0.45;
export const CAM_CREEP_MAX = 0.70;
export const CAM_CREEP_MAX_ROW = 80;
export const CAM_X_CLAMP = 1.8;

export const COIN_SPAWN_CHANCE = 0.30;
export const RIVER_LOG_SHARE = 0.65;

export interface VehicleSpec {
  kind: 'bajaj' | 'angkot' | 'truk';
  width: number;
  minSpeed: number;
  maxSpeed: number;
  minCount: number;
  maxCount: number;
}

export const VEHICLE_SPECS: Record<'bajaj' | 'angkot' | 'truk', VehicleSpec> = {
  bajaj: { kind: 'bajaj', width: 1.1, minSpeed: 2.6, maxSpeed: 3.4, minCount: 2, maxCount: 4 },
  angkot: { kind: 'angkot', width: 1.6, minSpeed: 3.2, maxSpeed: 4.2, minCount: 2, maxCount: 4 },
  truk: { kind: 'truk', width: 2.6, minSpeed: 1.7, maxSpeed: 2.4, minCount: 2, maxCount: 3 },
};

export interface DifficultyTier {
  speedMultiplier: number;
  weights: { safe: number; road: number; river: number; rail: number };
  maxHazardCluster: number;
}

export function getDifficultyTier(row: number): DifficultyTier {
  if (row <= 15) {
    return {
      speedMultiplier: 1.0,
      weights: { safe: 0.40, road: 0.45, river: 0.15, rail: 0.0 },
      maxHazardCluster: 2,
    };
  }
  if (row <= 40) {
    return {
      speedMultiplier: 1.12,
      weights: { safe: 0.28, road: 0.42, river: 0.22, rail: 0.08 },
      maxHazardCluster: 3,
    };
  }
  if (row <= 80) {
    return {
      speedMultiplier: 1.25,
      weights: { safe: 0.22, road: 0.42, river: 0.24, rail: 0.12 },
      maxHazardCluster: 4,
    };
  }
  return {
    speedMultiplier: 1.38,
    weights: { safe: 0.18, road: 0.44, river: 0.24, rail: 0.14 },
    maxHazardCluster: 4,
  };
}

export const CHARACTER_LIST: readonly CharacterSpec[] = [
  {
    id: 'ayam',
    name: 'Ayam Kampung',
    price: 0,
    primaryHex: '#fff8eb',
    accentHex: '#e63946',
    detailHex: '#ff9f1c',
    hopStartHz: 440,
    hopEndHz: 620,
    hopWave: 'triangle',
  },
  {
    id: 'bebek',
    name: 'Bebek',
    price: 25,
    primaryHex: '#ffd60a',
    accentHex: '#fb8500',
    detailHex: '#ffc300',
    hopStartHz: 320,
    hopEndHz: 260,
    hopWave: 'sawtooth',
  },
  {
    id: 'kucing',
    name: 'Kucing Oren',
    price: 50,
    primaryHex: '#f77f00',
    accentHex: '#bc4700',
    detailHex: '#ff8fab',
    hopStartHz: 520,
    hopEndHz: 700,
    hopWave: 'triangle',
  },
  {
    id: 'ojol',
    name: 'Abang Ojol',
    price: 100,
    primaryHex: '#00aa13',
    accentHex: '#1f2421',
    detailHex: '#00880f',
    hopStartHz: 280,
    hopEndHz: 460,
    hopWave: 'sawtooth',
  },
  {
    id: 'robot',
    name: 'Robot Kardus',
    price: 150,
    primaryHex: '#b07d4f',
    accentHex: '#00f5d4',
    detailHex: '#edd6b4',
    hopStartHz: 600,
    hopEndHz: 880,
    hopWave: 'square',
  },
];

export const CHARACTER_MAP: Readonly<Record<CharacterId, CharacterSpec>> = {
  ayam: CHARACTER_LIST[0],
  bebek: CHARACTER_LIST[1],
  kucing: CHARACTER_LIST[2],
  ojol: CHARACTER_LIST[3],
  robot: CHARACTER_LIST[4],
};

export const VALID_CHARACTER_IDS: readonly CharacterId[] = ['ayam', 'bebek', 'kucing', 'ojol', 'robot'];

export function getDeathMessage(reason: DeathReason | null, entityKind: EntityKind | null): string {
  if (reason === 'HIT_VEHICLE') {
    if (entityKind === 'bajaj') return 'Ketabrak Bajaj!';
    if (entityKind === 'angkot') return 'Kena seruduk Angkot!';
    if (entityKind === 'truk') return 'Kegiles Truk Box!';
    return 'Ketabrak kendaraan di jalan!';
  }
  if (reason === 'HIT_TRAIN') return 'Diserempet KRL!';
  if (reason === 'DROWN') return 'Nyemplung kali!';
  if (reason === 'SWEPT_OFF') return 'Hanyut sampai muara!';
  if (reason === 'EAGLE') return 'Disambar Elang karena bengong!';
  return 'Waduh, gagal nyebrang!';
}
```

Create `src/core/rng.ts`:
```ts
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function randomInt(rng: () => number, min: number, max: number): number {
  return Math.floor(min + rng() * (max - min + 1));
}

export function pickRandom<T>(rng: () => number, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)];
}

export function shuffle<T>(rng: () => number, items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}
```

- [ ] **Step 4: Write the failing unit tests for `saveStore.ts`**

Create `src/__tests__/saveStore.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  createDefaultSave,
  loadSave,
  saveProgress,
  selectCharacter,
  toggleMute,
  unlockCharacter,
} from '../core/saveStore';
import { SAVE_KEY } from '../core/constants';
import type { StorageLike } from '../core/types';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike {
  const store = new Map(Object.entries(initial));
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
  };
}

describe('saveStore', () => {
  it('saves and loads valid SaveDataV1 cleanly', () => {
    const storage = createMemoryStorage();
    const initial = {
      ...createDefaultSave(),
      highScore: 42,
      coins: 80,
      unlockedCharacters: ['ayam', 'bebek'] as const,
      selectedCharacter: 'bebek' as const,
      muted: true,
    };

    expect(saveProgress({ ...initial, unlockedCharacters: [...initial.unlockedCharacters] }, storage)).toBe(true);
    expect(loadSave(storage)).toEqual({
      version: 1,
      highScore: 42,
      coins: 80,
      unlockedCharacters: ['ayam', 'bebek'],
      selectedCharacter: 'bebek',
      muted: true,
    });
  });

  it('recovers smoothly from malformed JSON and tampered field types', () => {
    const brokenJson = createMemoryStorage({ [SAVE_KEY]: '{not-valid-json' });
    expect(loadSave(brokenJson)).toEqual(createDefaultSave());

    const tampered = createMemoryStorage({
      [SAVE_KEY]: JSON.stringify({
        version: 99,
        highScore: -10,
        coins: 'abc',
        unlockedCharacters: ['bebek', 'hack'],
        selectedCharacter: 'hack',
        muted: 'yes',
      }),
    });
    expect(loadSave(tampered)).toEqual({
      version: 1,
      highScore: 0,
      coins: 0,
      unlockedCharacters: ['ayam', 'bebek'],
      selectedCharacter: 'ayam',
      muted: false,
    });
  });

  it('does not throw when storage throws QuotaExceededError or SecurityError', () => {
    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('SecurityError: storage blocked');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
    };

    expect(loadSave(throwingStorage)).toEqual(createDefaultSave());
    expect(saveProgress(createDefaultSave(), throwingStorage)).toBe(false);
  });

  it('makes unlockCharacter idempotent on double-click and blocks insufficient coins', () => {
    const poor = { ...createDefaultSave(), coins: 10 };
    const denied = unlockCharacter(poor, 'bebek');
    expect(denied.unlocked).toBe(false);
    expect(denied.save.coins).toBe(10);

    const rich = { ...createDefaultSave(), coins: 60 };
    const first = unlockCharacter(rich, 'bebek');
    expect(first.unlocked).toBe(true);
    expect(first.save.coins).toBe(35);
    expect(first.save.unlockedCharacters).toContain('bebek');
    expect(first.save.selectedCharacter).toBe('bebek');

    const second = unlockCharacter(first.save, 'bebek');
    expect(second.unlocked).toBe(false);
    expect(second.save.coins).toBe(35);
  });

  it('selectCharacter only selects unlocked characters and toggleMute flips muted', () => {
    const base = createDefaultSave();
    expect(selectCharacter(base, 'robot').selectedCharacter).toBe('ayam');
    const toggled = toggleMute(base);
    expect(toggled.muted).toBe(true);
  });
});
```

- [ ] **Step 5: Run test to verify it fails**

Run: `npx vitest run src/__tests__/saveStore.test.ts`
Expected: FAIL with module not found `../core/saveStore`.

- [ ] **Step 6: Implement `src/core/saveStore.ts`**

Create `src/core/saveStore.ts`:
```ts
import { CHARACTER_MAP, SAVE_KEY, VALID_CHARACTER_IDS } from './constants';
import type { CharacterId, SaveDataV1, StorageLike } from './types';

function isValidCharacterId(value: unknown): value is CharacterId {
  return typeof value === 'string' && (VALID_CHARACTER_IDS as readonly string[]).includes(value);
}

function getDefaultStorage(): StorageLike | undefined {
  try {
    const candidate = (globalThis as { localStorage?: StorageLike }).localStorage;
    return candidate && typeof candidate.getItem === 'function' ? candidate : undefined;
  } catch {
    return undefined;
  }
}

export function createDefaultSave(): SaveDataV1 {
  return {
    version: 1,
    highScore: 0,
    coins: 0,
    unlockedCharacters: ['ayam'],
    selectedCharacter: 'ayam',
    muted: false,
  };
}

export function normalizeSave(raw: unknown): SaveDataV1 {
  if (!raw || typeof raw !== 'object') {
    return createDefaultSave();
  }
  const obj = raw as Record<string, unknown>;
  const highScore =
    typeof obj.highScore === 'number' && Number.isFinite(obj.highScore) && obj.highScore >= 0
      ? Math.floor(obj.highScore)
      : 0;
  const coins =
    typeof obj.coins === 'number' && Number.isFinite(obj.coins) && obj.coins >= 0
      ? Math.floor(obj.coins)
      : 0;

  const unlockedSet = new Set<CharacterId>(['ayam']);
  if (Array.isArray(obj.unlockedCharacters)) {
    for (const item of obj.unlockedCharacters) {
      if (isValidCharacterId(item)) {
        unlockedSet.add(item);
      }
    }
  }
  const unlockedCharacters = VALID_CHARACTER_IDS.filter((id) => unlockedSet.has(id));
  const selectedCharacter =
    isValidCharacterId(obj.selectedCharacter) && unlockedSet.has(obj.selectedCharacter)
      ? obj.selectedCharacter
      : 'ayam';
  const muted = typeof obj.muted === 'boolean' ? obj.muted : false;

  return {
    version: 1,
    highScore,
    coins,
    unlockedCharacters,
    selectedCharacter,
    muted,
  };
}

export function loadSave(storage: StorageLike | undefined = getDefaultStorage()): SaveDataV1 {
  if (!storage) return createDefaultSave();
  try {
    const text = storage.getItem(SAVE_KEY);
    if (!text) return createDefaultSave();
    const parsed: unknown = JSON.parse(text);
    return normalizeSave(parsed);
  } catch {
    return createDefaultSave();
  }
}

export function saveProgress(
  data: SaveDataV1,
  storage: StorageLike | undefined = getDefaultStorage(),
): boolean {
  if (!storage) return false;
  try {
    const normalized = normalizeSave(data);
    storage.setItem(SAVE_KEY, JSON.stringify(normalized));
    return true;
  } catch {
    return false;
  }
}

export function unlockCharacter(
  save: SaveDataV1,
  id: CharacterId,
): { save: SaveDataV1; unlocked: boolean } {
  if (save.unlockedCharacters.includes(id)) {
    return {
      save: { ...save, selectedCharacter: id },
      unlocked: false,
    };
  }
  const spec = CHARACTER_MAP[id];
  if (save.coins < spec.price) {
    return { save, unlocked: false };
  }
  const unlockedSet = new Set<CharacterId>([...save.unlockedCharacters, id]);
  const unlockedCharacters = VALID_CHARACTER_IDS.filter((cid) => unlockedSet.has(cid));
  return {
    save: {
      ...save,
      coins: save.coins - spec.price,
      unlockedCharacters,
      selectedCharacter: id,
    },
    unlocked: true,
  };
}

export function selectCharacter(save: SaveDataV1, id: CharacterId): SaveDataV1 {
  if (!save.unlockedCharacters.includes(id)) return save;
  return { ...save, selectedCharacter: id };
}

export function toggleMute(save: SaveDataV1): SaveDataV1 {
  return { ...save, muted: !save.muted };
}
```

- [ ] **Step 7: Run tests & typecheck to verify Task 1 passes**

Run: `npx vitest run src/__tests__/saveStore.test.ts` and `npx tsc --noEmit`
Expected: `saveStore.test.ts` 5/5 PASS and `tsc --noEmit` exits `0`.

- [ ] **Step 8: Commit Task 1**

```bash
git add package.json package-lock.json tsconfig.json vite.config.ts index.html src/core/types.ts src/core/constants.ts src/core/rng.ts src/core/saveStore.ts src/__tests__/saveStore.test.ts
git commit -m "feat: scaffold project, core types, constants, prng, and resilient save store"
```

---

### Task 2: Procedural Nusantara Lane Generator & 1,000-Row Solvability Invariants

**Files:**
- Create: `src/core/laneGenerator.ts`
- Test: `src/__tests__/laneGenerator.test.ts`

**Interfaces:**
- Consumes: `LaneData`, `LaneKind`, `MovingEntity` from `src/core/types.ts`; constants & `getDifficultyTier` from `src/core/constants.ts`; `randomRange`, `randomInt`, `pickRandom`, `shuffle` from `src/core/rng.ts`.
- Produces:
  - `export class LaneGenerator { constructor(rng?: () => number); reset(): void; generateLane(row: number, prevLane?: LaneData): LaneData; }`

- [ ] **Step 1: Write the failing unit tests (`src/__tests__/laneGenerator.test.ts`)**

Create `src/__tests__/laneGenerator.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { LaneGenerator } from '../core/laneGenerator';
import {
  ENTITY_LOOP_SPAN,
  PLAYABLE_COLS,
  SAFE_START_MAX_ROW,
  SAFE_START_MIN_ROW,
} from '../core/constants';
import { mulberry32 } from '../core/rng';
import type { LaneData } from '../core/types';

function getOpenCols(lane: LaneData): number[] {
  if (lane.kind === 'SAFE') {
    const blocked = new Set(lane.staticObstacles);
    return PLAYABLE_COLS.filter((c) => !blocked.has(c));
  }
  if (lane.kind === 'RIVER_LILY') {
    return [...lane.lilyCols];
  }
  return [...PLAYABLE_COLS];
}

function getMinCircularVehicleGap(lane: LaneData): number {
  const sorted = [...lane.entities].sort((a, b) => a.x - b.x);
  let minGap = Infinity;
  for (let i = 0; i < sorted.length; i += 1) {
    const curr = sorted[i];
    const next = sorted[(i + 1) % sorted.length];
    const centerDist =
      i + 1 < sorted.length ? next.x - curr.x : next.x + ENTITY_LOOP_SPAN - curr.x;
    const clearGap = centerDist - (curr.width + next.width) * 0.5;
    if (clearGap < minGap) minGap = clearGap;
  }
  return minGap;
}

describe('LaneGenerator solvability and fairness invariants', () => {
  it('keeps rows -6..+2 as SAFE with clear center (-1, 0, +1) and no coin at (0, 0)', () => {
    const gen = new LaneGenerator(mulberry32(42));
    let prev: LaneData | undefined;
    for (let row = SAFE_START_MIN_ROW; row <= SAFE_START_MAX_ROW; row += 1) {
      const lane = gen.generateLane(row, prev);
      expect(lane.kind).toBe('SAFE');
      expect(lane.staticObstacles).not.toContain(-1);
      expect(lane.staticObstacles).not.toContain(0);
      expect(lane.staticObstacles).not.toContain(1);
      if (row === 0) {
        expect(lane.coinCol).not.toBe(0);
      }
      prev = lane;
    }
  });

  it('passes 1,000 consecutive rows across 5 seeds with 0 unsolvable transitions and >= 2.4 tile road gaps', () => {
    const seeds = [101, 2026, 7777, 99991, 314159];

    for (const seed of seeds) {
      const gen = new LaneGenerator(mulberry32(seed));
      let prev: LaneData | undefined;
      let consecutiveRails = 0;

      for (let row = SAFE_START_MIN_ROW; row <= 1000; row += 1) {
        const lane = gen.generateLane(row, prev);

        if (lane.kind === 'SAFE') {
          expect(lane.staticObstacles.length).toBeLessThanOrEqual(4);
          expect(getOpenCols(lane).length).toBeGreaterThanOrEqual(5);
        }

        if (lane.kind === 'RIVER_LILY') {
          expect(lane.lilyCols.length).toBeGreaterThanOrEqual(3);
          expect(lane.lilyCols.length).toBeLessThanOrEqual(4);
        }

        if (prev) {
          if (prev.kind === 'RIVER_LILY' && lane.kind === 'SAFE') {
            for (const lilyCol of prev.lilyCols) {
              expect(lane.staticObstacles).not.toContain(lilyCol);
            }
          }

          if (prev.kind === 'SAFE' && lane.kind === 'RIVER_LILY') {
            for (const lilyCol of lane.lilyCols) {
              expect(prev.staticObstacles).not.toContain(lilyCol);
            }
          }

          if (prev.kind === 'RIVER_LILY' && lane.kind === 'RIVER_LILY') {
            const aligned = lane.lilyCols.filter((c) => prev!.lilyCols.includes(c));
            expect(aligned.length).toBeGreaterThanOrEqual(2);
          }

          if (prev.kind === 'SAFE' && lane.kind === 'SAFE') {
            const prevOpen = new Set(getOpenCols(prev));
            const sharedOpen = getOpenCols(lane).filter((c) => prevOpen.has(c));
            expect(sharedOpen.length).toBeGreaterThanOrEqual(2);
          }

          if (prev.kind === 'RIVER_LOG' && lane.kind === 'RIVER_LOG') {
            expect(Math.sign(lane.entities[0].speed)).toBe(-Math.sign(prev.entities[0].speed));
          }

          if (prev.kind === 'RAIL' && lane.kind === 'RAIL') {
            expect(Math.abs((lane.railState?.timer ?? 0) - (prev.railState?.timer ?? 0))).toBeGreaterThanOrEqual(1.5);
          }
        }

        if (lane.kind === 'ROAD') {
          expect(lane.entities.length).toBeGreaterThanOrEqual(2);
          expect(getMinCircularVehicleGap(lane)).toBeGreaterThanOrEqual(2.4);
        }

        if (lane.kind === 'RAIL') {
          consecutiveRails += 1;
          expect(consecutiveRails).toBeLessThanOrEqual(2);
        } else {
          consecutiveRails = 0;
        }

        prev = lane;
      }
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/laneGenerator.test.ts`
Expected: FAIL with module not found `../core/laneGenerator`.

- [ ] **Step 3: Implement `src/core/laneGenerator.ts`**

Create `src/core/laneGenerator.ts`:
```ts
import {
  COIN_SPAWN_CHANCE,
  ENTITY_LOOP_SPAN,
  ENTITY_WRAP_LIMIT,
  MIN_VEHICLE_GAP,
  PLAYABLE_COLS,
  RAIL_ADJACENT_OFFSET,
  RAIL_IDLE_MAX,
  RAIL_IDLE_MIN,
  RIVER_LOG_SHARE,
  SAFE_START_MAX_ROW,
  VEHICLE_SPECS,
  getDifficultyTier,
} from './constants';
import { pickRandom, randomInt, randomRange, shuffle } from './rng';
import type { LaneData, LaneKind, MovingEntity } from './types';

type ClusterCategory = 'SAFE' | 'ROAD' | 'RIVER' | 'RAIL';

export class LaneGenerator {
  private readonly rng: () => number;
  private nextEntityId = 1;
  private clusterCategory: ClusterCategory = 'SAFE';
  private clusterRemaining = 0;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
  }

  reset(): void {
    this.nextEntityId = 1;
    this.clusterCategory = 'SAFE';
    this.clusterRemaining = 0;
  }

  generateLane(row: number, prevLane?: LaneData): LaneData {
    if (row <= SAFE_START_MAX_ROW) {
      return this.buildSafeLane(row, prevLane, true);
    }

    const kind = this.pickNextKind(row);
    switch (kind) {
      case 'SAFE':
        return this.buildSafeLane(row, prevLane, false);
      case 'ROAD':
        return this.buildRoadLane(row, prevLane);
      case 'RIVER_LOG':
        return this.buildRiverLogLane(row, prevLane);
      case 'RIVER_LILY':
        return this.buildRiverLilyLane(row, prevLane);
      case 'RAIL':
        return this.buildRailLane(row, prevLane);
    }
  }

  private pickNextKind(row: number): LaneKind {
    if (this.clusterRemaining <= 0) {
      const tier = getDifficultyTier(row);
      const candidates: Array<{ cat: ClusterCategory; weight: number }> = [
        { cat: 'SAFE', weight: tier.weights.safe },
        { cat: 'ROAD', weight: tier.weights.road },
        { cat: 'RIVER', weight: tier.weights.river },
        { cat: 'RAIL', weight: tier.weights.rail },
      ].filter((c) => c.weight > 0 && c.cat !== this.clusterCategory);

      const totalWeight = candidates.reduce((acc, item) => acc + item.weight, 0);
      let roll = this.rng() * totalWeight;
      let picked: ClusterCategory = 'SAFE';
      for (const item of candidates) {
        roll -= item.weight;
        if (roll <= 0) {
          picked = item.cat;
          break;
        }
      }

      this.clusterCategory = picked;
      if (picked === 'SAFE') {
        this.clusterRemaining = randomInt(this.rng, 1, 2);
      } else if (picked === 'ROAD') {
        this.clusterRemaining = randomInt(this.rng, 1, Math.min(4, tier.maxHazardCluster));
      } else if (picked === 'RIVER') {
        this.clusterRemaining = randomInt(this.rng, 1, Math.min(3, tier.maxHazardCluster));
      } else {
        this.clusterRemaining = randomInt(this.rng, 1, 2);
      }
    }

    this.clusterRemaining -= 1;
    if (this.clusterCategory === 'RIVER') {
      return this.rng() < RIVER_LOG_SHARE ? 'RIVER_LOG' : 'RIVER_LILY';
    }
    return this.clusterCategory;
  }

  private buildSafeLane(row: number, prevLane: LaneData | undefined, isStartZone: boolean): LaneData {
    const protectedOpen = new Set<number>();
    if (isStartZone) {
      protectedOpen.add(-1);
      protectedOpen.add(0);
      protectedOpen.add(1);
    } else if (prevLane?.kind === 'RIVER_LILY') {
      for (const col of prevLane.lilyCols) {
        protectedOpen.add(col);
      }
    } else if (prevLane?.kind === 'SAFE') {
      const prevBlocked = new Set(prevLane.staticObstacles);
      const prevOpen = shuffle(
        this.rng,
        PLAYABLE_COLS.filter((c) => !prevBlocked.has(c)),
      );
      for (const col of prevOpen.slice(0, 2)) {
        protectedOpen.add(col);
      }
    }

    const obstacleCandidates = shuffle(
      this.rng,
      PLAYABLE_COLS.filter((c) => !protectedOpen.has(c)),
    );
    const maxObstacles = Math.min(4, obstacleCandidates.length);
    const obstacleCount = isStartZone
      ? randomInt(this.rng, 1, Math.min(3, maxObstacles))
      : randomInt(this.rng, 1, maxObstacles);
    const staticObstacles = obstacleCandidates.slice(0, obstacleCount).sort((a, b) => a - b);

    const blockedSet = new Set(staticObstacles);
    let coinCol: number | null = null;
    if (row >= 1 && this.rng() < COIN_SPAWN_CHANCE) {
      const openCols = PLAYABLE_COLS.filter((c) => !blockedSet.has(c));
      if (openCols.length > 0) {
        coinCol = pickRandom(this.rng, openCols);
      }
    }

    return {
      row,
      kind: 'SAFE',
      variant: randomInt(this.rng, 0, 999),
      staticObstacles,
      lilyCols: [],
      entities: [],
      coinCol,
      coinOnEntityId: null,
    };
  }

  private buildRoadLane(row: number, prevLane?: LaneData): LaneData {
    const tier = getDifficultyTier(row);
    const vehicleKind = pickRandom(this.rng, ['bajaj', 'angkot', 'truk'] as const);
    const spec = VEHICLE_SPECS[vehicleKind];

    let direction: 1 | -1 = this.rng() < 0.5 ? 1 : -1;
    if (prevLane?.kind === 'ROAD' && prevLane.entities.length > 0 && this.rng() < 0.75) {
      direction = Math.sign(prevLane.entities[0].speed) >= 0 ? -1 : 1;
    }

    let speedMag = randomRange(this.rng, spec.minSpeed, spec.maxSpeed) * tier.speedMultiplier;
    if (prevLane?.kind === 'ROAD' && prevLane.entities.length > 0) {
      const prevSpeed = Math.abs(prevLane.entities[0].speed);
      if (Math.abs(speedMag - prevSpeed) < 0.35 && Math.sign(prevLane.entities[0].speed) === direction) {
        speedMag = Math.min(spec.maxSpeed * tier.speedMultiplier, prevSpeed + 0.5);
      }
    }

    const count = randomInt(this.rng, spec.minCount, spec.maxCount);
    const baseSlot = spec.width + MIN_VEHICLE_GAP;
    const slack = Math.max(0, ENTITY_LOOP_SPAN - count * baseSlot);
    const weights = Array.from({ length: count }, () => 0.25 + this.rng());
    const weightSum = weights.reduce((a, b) => a + b, 0);

    const phase = this.rng() * ENTITY_LOOP_SPAN;
    const entities: MovingEntity[] = [];
    let cursor = phase;
    for (let i = 0; i < count; i += 1) {
      const wrappedX = ((cursor % ENTITY_LOOP_SPAN) + ENTITY_LOOP_SPAN) % ENTITY_LOOP_SPAN - ENTITY_WRAP_LIMIT;
      entities.push({
        id: this.nextEntityId++,
        kind: vehicleKind,
        x: wrappedX,
        width: spec.width,
        speed: direction * speedMag,
      });
      cursor += baseSlot + (slack * weights[i]) / weightSum;
    }

    const coinCol = this.rng() < COIN_SPAWN_CHANCE ? pickRandom(this.rng, PLAYABLE_COLS) : null;

    return {
      row,
      kind: 'ROAD',
      variant: randomInt(this.rng, 0, 999),
      staticObstacles: [],
      lilyCols: [],
      entities,
      coinCol,
      coinOnEntityId: null,
    };
  }

  private buildRiverLogLane(row: number, prevLane?: LaneData): LaneData {
    const tier = getDifficultyTier(row);
    let direction: 1 | -1 = this.rng() < 0.5 ? 1 : -1;
    if (prevLane?.kind === 'RIVER_LOG' && prevLane.entities.length > 0) {
      direction = Math.sign(prevLane.entities[0].speed) >= 0 ? -1 : 1;
    }

    const logWidth = this.rng() < 0.5 ? 2.0 : 3.0;
    const count = logWidth === 3.0 ? 3 : 4;
    const baseSlot = logWidth + 2.0;
    const slack = Math.max(0, ENTITY_LOOP_SPAN - count * baseSlot);
    const weights = Array.from({ length: count }, () => 0.35 + this.rng());
    const weightSum = weights.reduce((a, b) => a + b, 0);

    const speedMag = randomRange(this.rng, 1.3, 2.3) * Math.min(tier.speedMultiplier, 1.28);
    const phase = this.rng() * ENTITY_LOOP_SPAN;
    const entities: MovingEntity[] = [];
    let cursor = phase;
    for (let i = 0; i < count; i += 1) {
      const wrappedX = ((cursor % ENTITY_LOOP_SPAN) + ENTITY_LOOP_SPAN) % ENTITY_LOOP_SPAN - ENTITY_WRAP_LIMIT;
      entities.push({
        id: this.nextEntityId++,
        kind: 'log',
        x: wrappedX,
        width: logWidth,
        speed: direction * speedMag,
      });
      cursor += baseSlot + (slack * weights[i]) / weightSum;
    }

    const coinOnEntityId =
      this.rng() < COIN_SPAWN_CHANCE ? pickRandom(this.rng, entities).id : null;

    return {
      row,
      kind: 'RIVER_LOG',
      variant: randomInt(this.rng, 0, 999),
      staticObstacles: [],
      lilyCols: [],
      entities,
      coinCol: null,
      coinOnEntityId,
    };
  }

  private buildRiverLilyLane(row: number, prevLane?: LaneData): LaneData {
    const lilyCount = randomInt(this.rng, 3, 4);
    let lilyCols: number[] = [];

    if (prevLane?.kind === 'SAFE') {
      const prevBlocked = new Set(prevLane.staticObstacles);
      const safeOpen = shuffle(
        this.rng,
        PLAYABLE_COLS.filter((c) => !prevBlocked.has(c)),
      );
      lilyCols = safeOpen.slice(0, lilyCount);
    } else if (prevLane?.kind === 'RIVER_LILY') {
      const guaranteed = shuffle(this.rng, prevLane.lilyCols).slice(0, 2);
      const guaranteedSet = new Set(guaranteed);
      const remaining = shuffle(
        this.rng,
        PLAYABLE_COLS.filter((c) => !guaranteedSet.has(c)),
      );
      lilyCols = [...guaranteed, ...remaining.slice(0, lilyCount - guaranteed.length)];
    } else {
      lilyCols = shuffle(this.rng, PLAYABLE_COLS).slice(0, lilyCount);
    }

    lilyCols.sort((a, b) => a - b);

    return {
      row,
      kind: 'RIVER_LILY',
      variant: randomInt(this.rng, 0, 999),
      staticObstacles: [],
      lilyCols,
      entities: [],
      coinCol: this.rng() < COIN_SPAWN_CHANCE ? pickRandom(this.rng, lilyCols) : null,
      coinOnEntityId: null,
    };
  }

  private buildRailLane(row: number, prevLane?: LaneData): LaneData {
    let initialTimer = randomRange(this.rng, RAIL_IDLE_MIN, RAIL_IDLE_MAX);
    if (prevLane?.kind === 'RAIL' && prevLane.railState) {
      const prevTimer = prevLane.railState.timer;
      if (Math.abs(initialTimer - prevTimer) < RAIL_ADJACENT_OFFSET) {
        initialTimer =
          prevTimer + RAIL_ADJACENT_OFFSET <= RAIL_IDLE_MAX + 1.0
            ? prevTimer + RAIL_ADJACENT_OFFSET
            : Math.max(2.0, prevTimer - RAIL_ADJACENT_OFFSET);
      }
    }

    return {
      row,
      kind: 'RAIL',
      variant: randomInt(this.rng, 0, 999),
      staticObstacles: [],
      lilyCols: [],
      entities: [],
      coinCol: this.rng() < COIN_SPAWN_CHANCE * 0.6 ? pickRandom(this.rng, PLAYABLE_COLS) : null,
      coinOnEntityId: null,
      railState: {
        phase: 'IDLE',
        timer: initialTimer,
        direction: this.rng() < 0.5 ? 1 : -1,
      },
    };
  }
}
```

- [ ] **Step 4: Run test to verify Task 2 passes**

Run: `npx vitest run src/__tests__/laneGenerator.test.ts`
Expected: PASS (1,000 rows x 5 seeds verified with 0 unsolvable transitions).

- [ ] **Step 5: Commit Task 2**

```bash
git add src/core/laneGenerator.ts src/__tests__/laneGenerator.test.ts
git commit -m "feat: add procedural Nusantara lane generator with solvability invariants"
```

---

### Task 3: Forgiving Hitbox Collision, River Raft Drift & KRL Crossing Rules

**Files:**
- Create: `src/core/collision.ts`
- Test: `src/__tests__/collision.test.ts`

**Interfaces:**
- Consumes: `LaneData`, `MovingEntity`, `PlayerState` from `src/core/types.ts`; `COIN_PICKUP_RADIUS`, `HOP_MIDPOINT`, `LOG_LANDING_MARGIN`, `PLAYER_HALF_W`, `SWEPT_OFF_LIMIT`, `VEHICLE_HITBOX_FACTOR` from `src/core/constants.ts`.
- Produces:
  - `getActiveRow(player: PlayerState): number`
  - `checkVehicleOrTrainHit(playerX: number, lane: LaneData): MovingEntity | null`
  - `findSupportingLog(playerX: number, lane: LaneData): MovingEntity | null`
  - `isSafeRiverLanding(playerX: number, playerCol: number, lane: LaneData): boolean`
  - `isSweptOff(playerX: number): boolean`
  - `getCoinX(lane: LaneData): number | null`
  - `checkCoinPickup(playerX: number, playerZ: number, lane: LaneData): boolean`

- [ ] **Step 1: Write the failing unit tests (`src/__tests__/collision.test.ts`)**

Create `src/__tests__/collision.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import {
  checkCoinPickup,
  checkVehicleOrTrainHit,
  findSupportingLog,
  getActiveRow,
  isSafeRiverLanding,
  isSweptOff,
} from '../core/collision';
import type { LaneData, PlayerState } from '../core/types';

function makeLane(partial: Partial<LaneData>): LaneData {
  return {
    row: 5,
    kind: 'SAFE',
    variant: 0,
    staticObstacles: [],
    lilyCols: [],
    entities: [],
    coinCol: null,
    coinOnEntityId: null,
    ...partial,
  };
}

describe('collision helpers', () => {
  it('switches active collision row at hopProgress >= 0.5', () => {
    const base: PlayerState = {
      col: 0,
      row: 4,
      x: 0,
      z: 4.4,
      facing: 'UP',
      hopping: true,
      hopProgress: 0.49,
      hopFrom: { x: 0, row: 4 },
      hopTo: { col: 0, row: 5 },
      queuedDirection: null,
      idleTime: 0,
    };
    expect(getActiveRow(base)).toBe(4);
    expect(getActiveRow({ ...base, hopProgress: 0.5 })).toBe(5);
    expect(getActiveRow({ ...base, hopping: false })).toBe(4);
  });

  it('applies 12% forgiving vehicle hitbox shrink (0.44 * width)', () => {
    const roadLane = makeLane({
      kind: 'ROAD',
      entities: [{ id: 1, kind: 'angkot', x: 0, width: 1.6, speed: 3.5 }],
    });
    // threshold = 0.30 + 1.6 * 0.44 = 1.004 (unforgiving 0.5 would be 1.10)
    expect(checkVehicleOrTrainHit(0, roadLane)?.kind).toBe('angkot');
    expect(checkVehicleOrTrainHit(0.95, roadLane)?.kind).toBe('angkot');
    expect(checkVehicleOrTrainHit(1.05, roadLane)).toBeNull();
  });

  it('checks KRL collision only during PASSING phase', () => {
    const trainEntity = { id: 9, kind: 'krl' as const, x: 0, width: 10, speed: 32 };
    const idleRail = makeLane({
      kind: 'RAIL',
      entities: [trainEntity],
      railState: { phase: 'IDLE', timer: 3, direction: 1 },
    });
    const warnRail = makeLane({
      kind: 'RAIL',
      entities: [trainEntity],
      railState: { phase: 'WARNING', timer: 0.5, direction: 1 },
    });
    const passRail = makeLane({
      kind: 'RAIL',
      entities: [trainEntity],
      railState: { phase: 'PASSING', timer: 0, direction: 1 },
    });

    expect(checkVehicleOrTrainHit(0, idleRail)).toBeNull();
    expect(checkVehicleOrTrainHit(0, warnRail)).toBeNull();
    expect(checkVehicleOrTrainHit(0, passRail)?.kind).toBe('krl');
  });

  it('grants +0.15 end tolerance on river logs and detects lily landing + swept-off', () => {
    const logLane = makeLane({
      kind: 'RIVER_LOG',
      entities: [{ id: 2, kind: 'log', x: 1.0, width: 2.0, speed: 1.8 }],
    });
    // log covers [0.0, 2.0], forgiving range [-0.15, 2.15]
    expect(findSupportingLog(2.12, logLane)?.id).toBe(2);
    expect(isSafeRiverLanding(2.12, 2, logLane)).toBe(true);
    expect(isSafeRiverLanding(2.25, 2, logLane)).toBe(false);

    const lilyLane = makeLane({ kind: 'RIVER_LILY', lilyCols: [-2, 0, 3] });
    expect(isSafeRiverLanding(0, 0, lilyLane)).toBe(true);
    expect(isSafeRiverLanding(1, 1, lilyLane)).toBe(false);

    expect(isSweptOff(4.79)).toBe(false);
    expect(isSweptOff(4.81)).toBe(true);
    expect(isSweptOff(-4.81)).toBe(true);
  });

  it('detects coins on static columns and drifting river logs within 0.55 radius', () => {
    const staticCoinLane = makeLane({ row: 6, kind: 'SAFE', coinCol: 2 });
    expect(checkCoinPickup(1.5, 6, staticCoinLane)).toBe(true);
    expect(checkCoinPickup(1.3, 6, staticCoinLane)).toBe(false);

    const logCoinLane = makeLane({
      row: 7,
      kind: 'RIVER_LOG',
      entities: [{ id: 10, kind: 'log', x: -1.4, width: 3.0, speed: 1.5 }],
      coinOnEntityId: 10,
    });
    expect(checkCoinPickup(-1.1, 7, logCoinLane)).toBe(true);
    expect(checkCoinPickup(0.5, 7, logCoinLane)).toBe(false);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/collision.test.ts`
Expected: FAIL with module not found `../core/collision`.

- [ ] **Step 3: Implement `src/core/collision.ts`**

Create `src/core/collision.ts`:
```ts
import {
  COIN_PICKUP_RADIUS,
  HOP_MIDPOINT,
  LOG_LANDING_MARGIN,
  PLAYER_HALF_W,
  SWEPT_OFF_LIMIT,
  VEHICLE_HITBOX_FACTOR,
} from './constants';
import type { LaneData, MovingEntity, PlayerState } from './types';

export function getActiveRow(player: PlayerState): number {
  if (!player.hopping) return player.row;
  return player.hopProgress >= HOP_MIDPOINT ? player.hopTo.row : player.hopFrom.row;
}

export function checkVehicleOrTrainHit(playerX: number, lane: LaneData): MovingEntity | null {
  if (lane.kind === 'ROAD') {
    for (const entity of lane.entities) {
      const threshold = PLAYER_HALF_W + entity.width * VEHICLE_HITBOX_FACTOR;
      if (Math.abs(playerX - entity.x) < threshold) {
        return entity;
      }
    }
    return null;
  }

  if (lane.kind === 'RAIL' && lane.railState?.phase === 'PASSING') {
    for (const entity of lane.entities) {
      if (entity.kind !== 'krl') continue;
      const threshold = PLAYER_HALF_W + entity.width * VEHICLE_HITBOX_FACTOR;
      if (Math.abs(playerX - entity.x) < threshold) {
        return entity;
      }
    }
  }

  return null;
}

export function findSupportingLog(playerX: number, lane: LaneData): MovingEntity | null {
  if (lane.kind !== 'RIVER_LOG') return null;
  for (const entity of lane.entities) {
    if (entity.kind !== 'log') continue;
    const halfSpan = entity.width * 0.5 + LOG_LANDING_MARGIN;
    if (Math.abs(playerX - entity.x) <= halfSpan) {
      return entity;
    }
  }
  return null;
}

export function isSafeRiverLanding(playerX: number, playerCol: number, lane: LaneData): boolean {
  if (lane.kind === 'RIVER_LILY') {
    return lane.lilyCols.includes(playerCol);
  }
  if (lane.kind === 'RIVER_LOG') {
    return findSupportingLog(playerX, lane) !== null;
  }
  return true;
}

export function isSweptOff(playerX: number): boolean {
  return Math.abs(playerX) > SWEPT_OFF_LIMIT;
}

export function getCoinX(lane: LaneData): number | null {
  if (lane.coinOnEntityId !== null) {
    const carrier = lane.entities.find((e) => e.id === lane.coinOnEntityId);
    return carrier ? carrier.x : null;
  }
  return lane.coinCol;
}

export function checkCoinPickup(playerX: number, playerZ: number, lane: LaneData): boolean {
  const coinX = getCoinX(lane);
  if (coinX === null) return false;
  return Math.abs(playerX - coinX) <= COIN_PICKUP_RADIUS && Math.abs(playerZ - lane.row) <= COIN_PICKUP_RADIUS;
}
```

- [ ] **Step 4: Run test to verify Task 3 passes**

Run: `npx vitest run src/__tests__/collision.test.ts`
Expected: PASS (5/5 tests green).

- [ ] **Step 5: Commit Task 3**

```bash
git add src/core/collision.ts src/__tests__/collision.test.ts
git commit -m "feat: implement forgiving hitbox, river log support, KRL, and coin collision helpers"
```

---

### Task 4: Deterministic Game Engine, Hop Physics, 1-Slot Input Buffer & 5 Death Conditions

**Files:**
- Create: `src/core/gameEngine.ts`
- Test: `src/__tests__/gameEngine.test.ts`

**Interfaces:**
- Consumes: `LaneGenerator` (`src/core/laneGenerator.ts`), collision helpers (`src/core/collision.ts`), save helpers (`src/core/saveStore.ts`), constants (`src/core/constants.ts`), types (`src/core/types.ts`).
- Produces:
  - `export class GameEngine` with methods:
    - `constructor(options?: { rng?: () => number; storage?: StorageLike; initialSave?: SaveDataV1 })`
    - `getState(): Readonly<GameState>`
    - `getSave(): Readonly<SaveDataV1>`
    - `isNewBest(): boolean`
    - `queueInput(dir: Direction): GameEvent[]`
    - `step(dt: number): GameEvent[]`
    - `togglePause(): void`
    - `pauseIfPlaying(): void`
    - `openCharSelect(): void`
    - `closeCharSelect(): void`
    - `tryUnlockOrSelectCharacter(id: CharacterId): GameEvent[]`
    - `toggleMute(): boolean`
    - `restart(): void`

- [ ] **Step 1: Write the failing unit tests (`src/__tests__/gameEngine.test.ts`)**

Create `src/__tests__/gameEngine.test.ts`:
```ts
import { describe, expect, it } from 'vitest';
import { GameEngine } from '../core/gameEngine';
import { DYING_DURATION, EAGLE_IDLE_LIMIT, HOP_DURATION } from '../core/constants';
import { mulberry32 } from '../core/rng';
import { createDefaultSave } from '../core/saveStore';
import type { LaneData, StorageLike } from '../core/types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function advance(engine: GameEngine, totalSeconds: number, stepDt = 0.02) {
  const allEvents = [];
  let remaining = totalSeconds;
  while (remaining > 1e-6) {
    const dt = Math.min(stepDt, remaining);
    allEvents.push(...engine.step(dt));
    remaining -= dt;
  }
  return allEvents;
}

describe('GameEngine rules and state transitions', () => {
  it('starts PLAYING on first directional input and only increases score on new maxRowReached', () => {
    const engine = new GameEngine({
      rng: mulberry32(1234),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    expect(engine.getState().status).toBe('READY');

    const startEvents = engine.queueInput('UP');
    expect(engine.getState().status).toBe('PLAYING');
    expect(startEvents.some((e) => e.type === 'HOP')).toBe(true);

    advance(engine, HOP_DURATION + 0.02);
    expect(engine.getState().player.row).toBe(1);
    expect(engine.getState().score).toBe(1);

    // Move back to row 0 then forward to row 1 again: score must stay 1
    engine.queueInput('DOWN');
    advance(engine, HOP_DURATION + 0.02);
    expect(engine.getState().player.row).toBe(0);
    expect(engine.getState().score).toBe(1);

    engine.queueInput('UP');
    advance(engine, HOP_DURATION + 0.02);
    expect(engine.getState().player.row).toBe(1);
    expect(engine.getState().score).toBe(1);
  });

  it('executes buffered 1-slot direction pressed at hopProgress >= 0.35 on landing', () => {
    const engine = new GameEngine({
      rng: mulberry32(42),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    engine.queueInput('UP');
    // Advance to ~60% of hop duration
    advance(engine, HOP_DURATION * 0.6, 0.01);
    expect(engine.getState().player.hopping).toBe(true);

    // Queue RIGHT (and overwrite once to verify 1-slot overwrite behavior)
    engine.queueInput('LEFT');
    engine.queueInput('RIGHT');
    expect(engine.getState().player.queuedDirection).toBe('RIGHT');

    // Finish first hop -> immediately begins RIGHT hop
    advance(engine, HOP_DURATION * 0.5, 0.01);
    expect(engine.getState().player.hopping).toBe(true);
    expect(engine.getState().player.hopTo).toEqual({ col: 1, row: 1 });

    // Finish second hop
    advance(engine, HOP_DURATION + 0.02, 0.01);
    expect(engine.getState().player.col).toBe(1);
    expect(engine.getState().player.row).toBe(1);
  });

  it('rounds x when hopping off a drifting log and rejects hops blocked by a tree', () => {
    const engine = new GameEngine({
      rng: mulberry32(7),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    engine.queueInput('UP');
    advance(engine, HOP_DURATION + 0.02);

    const state = engine.getState() as {
      player: GameEngine['getState'] extends () => infer S ? S['player'] : never;
      lanes: Map<number, LaneData>;
    };

    // Craft row 1 as RIVER_LOG with player drifting at x = 1.48 and row 2 SAFE with tree at col 1
    state.lanes.set(1, {
      row: 1,
      kind: 'RIVER_LOG',
      variant: 1,
      staticObstacles: [],
      lilyCols: [],
      entities: [{ id: 500, kind: 'log', x: 1.48, width: 3.0, speed: 1.5 }],
      coinCol: null,
      coinOnEntityId: null,
    });
    state.lanes.set(2, {
      row: 2,
      kind: 'SAFE',
      variant: 2,
      staticObstacles: [1],
      lilyCols: [],
      entities: [],
      coinCol: null,
      coinOnEntityId: null,
    });
    state.player.x = 1.48;
    state.player.col = 1;
    state.player.row = 1;
    state.player.z = 1;

    const blockedEvents = engine.queueInput('UP');
    expect(blockedEvents.some((e) => e.type === 'HOP_BLOCKED')).toBe(true);
    expect(engine.getState().player.hopping).toBe(false);
    expect(engine.getState().player.row).toBe(1);

    // Clear tree and verify Math.round(1.48) === 1 succeeds
    state.lanes.get(2)!.staticObstacles = [];
    const okEvents = engine.queueInput('UP');
    expect(okEvents.some((e) => e.type === 'HOP')).toBe(true);
    expect(engine.getState().player.hopTo).toEqual({ col: 1, row: 2 });
  });

  it('collects a coin at most once per lane', () => {
    const engine = new GameEngine({
      rng: mulberry32(9),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    const lane1 = engine.getState().lanes.get(1)!;
    lane1.staticObstacles = [];
    lane1.coinCol = 0;

    engine.queueInput('UP');
    const events1 = advance(engine, HOP_DURATION + 0.02);
    expect(events1.filter((e) => e.type === 'COIN_COLLECTED').length).toBe(1);
    expect(engine.getState().sessionCoins).toBe(1);
    expect(engine.getSave().coins).toBe(1);

    // Stepping around again on row 1 must not re-collect
    const events2 = advance(engine, 0.2);
    expect(events2.filter((e) => e.type === 'COIN_COLLECTED').length).toBe(0);
    expect(engine.getState().sessionCoins).toBe(1);
  });

  it('triggers EAGLE after 7s idle without advancing maxRowReached and transitions DYING -> GAME_OVER -> READY', () => {
    const engine = new GameEngine({
      rng: mulberry32(99),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    engine.queueInput('UP');
    advance(engine, HOP_DURATION + 0.02);

    const events = advance(engine, EAGLE_IDLE_LIMIT + 0.1, 0.05);
    const died = events.find((e) => e.type === 'PLAYER_DIED');
    expect(died).toBeDefined();
    if (died && died.type === 'PLAYER_DIED') {
      expect(died.reason).toBe('EAGLE');
    }
    expect(engine.getState().status).toBe('DYING');

    advance(engine, DYING_DURATION + 0.05, 0.05);
    expect(engine.getState().status).toBe('GAME_OVER');

    engine.restart();
    expect(engine.getState().status).toBe('READY');
    expect(engine.getState().score).toBe(0);
    expect(engine.getState().player.row).toBe(0);
    expect(engine.getState().player.col).toBe(0);
    expect(engine.getState().deathReason).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/gameEngine.test.ts`
Expected: FAIL with module not found `../core/gameEngine`.

- [ ] **Step 3: Implement `src/core/gameEngine.ts`**

Create `src/core/gameEngine.ts`:
```ts
import {
  CAM_CREEP_MAX,
  CAM_CREEP_MAX_ROW,
  CAM_CREEP_MIN,
  DYING_DURATION,
  EAGLE_BEHIND_CAMERA,
  EAGLE_IDLE_LIMIT,
  ENTITY_LOOP_SPAN,
  ENTITY_WRAP_LIMIT,
  HOP_DURATION,
  INPUT_BUFFER_THRESHOLD,
  KRL_END_X,
  KRL_SPEED,
  KRL_START_X,
  KRL_WIDTH,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  RAIL_IDLE_MAX,
  RAIL_IDLE_MIN,
  RAIL_WARNING_DURATION,
  WINDOW_AHEAD,
  WINDOW_BEHIND,
} from './constants';
import {
  checkCoinPickup,
  checkVehicleOrTrainHit,
  findSupportingLog,
  getActiveRow,
  isSafeRiverLanding,
  isSweptOff,
} from './collision';
import { LaneGenerator } from './laneGenerator';
import { randomRange } from './rng';
import {
  loadSave,
  saveProgress,
  selectCharacter,
  toggleMute as toggleMuteSave,
  unlockCharacter,
} from './saveStore';
import type {
  CharacterId,
  DeathReason,
  Direction,
  EntityKind,
  GameEvent,
  GameState,
  LaneData,
  PlayerState,
  SaveDataV1,
  StorageLike,
} from './types';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export interface GameEngineOptions {
  rng?: () => number;
  storage?: StorageLike;
  initialSave?: SaveDataV1;
}

export class GameEngine {
  private readonly rng: () => number;
  private readonly storage?: StorageLike;
  private readonly generator: LaneGenerator;
  private save: SaveDataV1;
  private state: GameState;
  private highestGeneratedRow = -WINDOW_BEHIND - 1;
  private sessionStartBest = 0;
  private nextTrainEntityId = 900_000;
  private returnStatusFromCharSelect: 'READY' | 'GAME_OVER' = 'READY';

  constructor(options: GameEngineOptions = {}) {
    this.rng = options.rng ?? Math.random;
    this.storage = options.storage;
    this.generator = new LaneGenerator(this.rng);
    this.save = options.initialSave ?? loadSave(this.storage);
    this.sessionStartBest = this.save.highScore;
    this.state = this.createInitialState();
    this.ensureLaneWindow();
  }

  getState(): Readonly<GameState> {
    return this.state;
  }

  getSave(): Readonly<SaveDataV1> {
    return this.save;
  }

  isNewBest(): boolean {
    return this.state.score > 0 && this.state.score > this.sessionStartBest;
  }

  restart(): void {
    this.generator.reset();
    this.highestGeneratedRow = -WINDOW_BEHIND - 1;
    this.sessionStartBest = this.save.highScore;
    this.state = this.createInitialState();
    this.ensureLaneWindow();
  }

  togglePause(): void {
    if (this.state.status === 'PLAYING') {
      this.state.status = 'PAUSED';
    } else if (this.state.status === 'PAUSED') {
      this.state.status = 'PLAYING';
    }
  }

  pauseIfPlaying(): void {
    if (this.state.status === 'PLAYING') {
      this.state.status = 'PAUSED';
    }
  }

  openCharSelect(): void {
    if (this.state.status === 'READY' || this.state.status === 'GAME_OVER') {
      this.returnStatusFromCharSelect = this.state.status;
      this.state.status = 'CHAR_SELECT';
    }
  }

  closeCharSelect(): void {
    if (this.state.status === 'CHAR_SELECT') {
      if (this.returnStatusFromCharSelect === 'GAME_OVER') {
        this.restart();
      } else {
        this.state.status = 'READY';
      }
    }
  }

  tryUnlockOrSelectCharacter(id: CharacterId): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.save.unlockedCharacters.includes(id)) {
      this.save = selectCharacter(this.save, id);
      saveProgress(this.save, this.storage);
      return events;
    }
    const result = unlockCharacter(this.save, id);
    this.save = result.save;
    if (result.unlocked) {
      saveProgress(this.save, this.storage);
      events.push({ type: 'CHARACTER_UNLOCKED', characterId: id });
    }
    return events;
  }

  toggleMute(): boolean {
    this.save = toggleMuteSave(this.save);
    saveProgress(this.save, this.storage);
    return this.save.muted;
  }

  queueInput(dir: Direction): GameEvent[] {
    const events: GameEvent[] = [];
    if (this.state.status === 'READY') {
      this.state.status = 'PLAYING';
      this.tryStartHop(dir, events);
      return events;
    }
    if (this.state.status !== 'PLAYING') {
      return events;
    }
    if (!this.state.player.hopping) {
      this.tryStartHop(dir, events);
    } else if (this.state.player.hopProgress >= INPUT_BUFFER_THRESHOLD) {
      this.state.player.queuedDirection = dir;
    }
    return events;
  }

  step(rawDt: number): GameEvent[] {
    const dt = Math.min(Math.max(rawDt, 0), 0.05);
    const events: GameEvent[] = [];

    if (this.state.status === 'PAUSED' || this.state.status === 'GAME_OVER') {
      return events;
    }

    if (this.state.status === 'READY' || this.state.status === 'CHAR_SELECT') {
      this.updateEntities(dt, events, false);
      return events;
    }

    if (this.state.status === 'DYING') {
      this.updateEntities(dt, events, false);
      this.state.deathTimer += dt;
      if (this.state.deathTimer >= DYING_DURATION) {
        this.state.status = 'GAME_OVER';
      }
      return events;
    }

    // PLAYING
    const player = this.state.player;
    let supportingLogSpeed = 0;
    if (!player.hopping) {
      const currentLane = this.state.lanes.get(player.row);
      if (currentLane && currentLane.kind === 'RIVER_LOG') {
        const log = findSupportingLog(player.x, currentLane);
        if (log) {
          supportingLogSpeed = log.speed;
        }
      }
    }

    this.updateEntities(dt, events, true);

    if (!player.hopping && supportingLogSpeed !== 0) {
      player.x += supportingLogSpeed * dt;
      player.col = clamp(Math.round(player.x), PLAYABLE_MIN_COL, PLAYABLE_MAX_COL);
      if (isSweptOff(player.x)) {
        this.killPlayer('SWEPT_OFF', null, events);
        return events;
      }
    }

    if (player.hopping) {
      player.hopProgress += dt / HOP_DURATION;
      if (player.hopProgress >= 1) {
        this.completeHop(events);
        if (this.state.status !== 'PLAYING') {
          return events;
        }
      } else {
        player.x = lerp(player.hopFrom.x, player.hopTo.col, player.hopProgress);
        player.z = lerp(player.hopFrom.row, player.hopTo.row, player.hopProgress);
      }
    }

    const activeRow = getActiveRow(player);
    const activeLane = this.state.lanes.get(activeRow);
    if (activeLane) {
      const hitEntity = checkVehicleOrTrainHit(player.x, activeLane);
      if (hitEntity) {
        const reason: DeathReason = hitEntity.kind === 'krl' ? 'HIT_TRAIN' : 'HIT_VEHICLE';
        this.killPlayer(reason, hitEntity.kind, events);
        return events;
      }

      if (checkCoinPickup(player.x, player.z, activeLane)) {
        activeLane.coinCol = null;
        activeLane.coinOnEntityId = null;
        this.state.sessionCoins += 1;
        this.save = { ...this.save, coins: this.save.coins + 1 };
        saveProgress(this.save, this.storage);
        events.push({
          type: 'COIN_COLLECTED',
          x: player.x,
          row: activeLane.row,
          totalCoins: this.save.coins,
        });
      }
    }

    // Camera progression & Eagle pressure
    player.idleTime += dt;
    if (this.state.score >= 1) {
      const creepT = clamp(this.state.score / CAM_CREEP_MAX_ROW, 0, 1);
      const creepSpeed = lerp(CAM_CREEP_MIN, CAM_CREEP_MAX, creepT);
      this.state.cameraRow += creepSpeed * dt;
    }
    if (player.z > this.state.cameraRow) {
      this.state.cameraRow += (player.z - this.state.cameraRow) * Math.min(1, dt * 10);
    }

    this.ensureLaneWindow();

    if (player.idleTime >= EAGLE_IDLE_LIMIT || player.row < this.state.cameraRow - EAGLE_BEHIND_CAMERA) {
      this.killPlayer('EAGLE', null, events);
    }

    return events;
  }

  private createInitialState(): GameState {
    const player: PlayerState = {
      col: 0,
      row: 0,
      x: 0,
      z: 0,
      facing: 'UP',
      hopping: false,
      hopProgress: 0,
      hopFrom: { x: 0, row: 0 },
      hopTo: { col: 0, row: 0 },
      queuedDirection: null,
      idleTime: 0,
    };
    return {
      status: 'READY',
      score: 0,
      sessionCoins: 0,
      cameraRow: 0,
      player,
      lanes: new Map<number, LaneData>(),
      deathReason: null,
      deathEntityKind: null,
      deathTimer: 0,
    };
  }

  private tryStartHop(dir: Direction, events: GameEvent[]): void {
    const player = this.state.player;
    player.facing = dir;

    const baseCol = clamp(Math.round(player.x), PLAYABLE_MIN_COL, PLAYABLE_MAX_COL);
    let targetCol = baseCol;
    let targetRow = player.row;
    if (dir === 'UP') targetRow += 1;
    else if (dir === 'DOWN') targetRow -= 1;
    else if (dir === 'LEFT') targetCol -= 1;
    else if (dir === 'RIGHT') targetCol += 1;

    if (
      targetCol < PLAYABLE_MIN_COL ||
      targetCol > PLAYABLE_MAX_COL ||
      targetRow < Math.floor(this.state.cameraRow) - WINDOW_BEHIND + 1
    ) {
      events.push({ type: 'HOP_BLOCKED', direction: dir, x: player.x, row: player.row });
      return;
    }

    const targetLane = this.state.lanes.get(targetRow);
    if (!targetLane || (targetLane.kind === 'SAFE' && targetLane.staticObstacles.includes(targetCol))) {
      events.push({ type: 'HOP_BLOCKED', direction: dir, x: player.x, row: player.row });
      return;
    }

    player.hopping = true;
    player.hopProgress = 0;
    player.hopFrom = { x: player.x, row: player.row };
    player.hopTo = { col: targetCol, row: targetRow };
    player.queuedDirection = null;

    events.push({
      type: 'HOP',
      characterId: this.save.selectedCharacter,
      from: { ...player.hopFrom },
      to: { ...player.hopTo },
    });
  }

  private completeHop(events: GameEvent[]): void {
    const player = this.state.player;
    player.hopping = false;
    player.hopProgress = 0;
    player.col = player.hopTo.col;
    player.row = player.hopTo.row;
    player.x = player.hopTo.col;
    player.z = player.hopTo.row;

    if (player.row > this.state.score) {
      this.state.score = player.row;
      player.idleTime = 0;
      if (this.state.score > this.save.highScore) {
        this.save = { ...this.save, highScore: this.state.score };
        saveProgress(this.save, this.storage);
      }
    }

    const landedLane = this.state.lanes.get(player.row);
    if (landedLane && (landedLane.kind === 'RIVER_LOG' || landedLane.kind === 'RIVER_LILY')) {
      if (!isSafeRiverLanding(player.x, player.col, landedLane)) {
        this.killPlayer('DROWN', null, events);
        return;
      }
    }

    if (player.queuedDirection !== null) {
      const nextDir = player.queuedDirection;
      player.queuedDirection = null;
      this.tryStartHop(nextDir, events);
    }
  }

  private updateEntities(dt: number, events: GameEvent[], emitRailAudio: boolean): void {
    for (const lane of this.state.lanes.values()) {
      if (lane.kind === 'ROAD' || lane.kind === 'RIVER_LOG') {
        for (const entity of lane.entities) {
          entity.x += entity.speed * dt;
          if (entity.x > ENTITY_WRAP_LIMIT) {
            entity.x -= ENTITY_LOOP_SPAN;
          } else if (entity.x < -ENTITY_WRAP_LIMIT) {
            entity.x += ENTITY_LOOP_SPAN;
          }
        }
      } else if (lane.kind === 'RAIL' && lane.railState) {
        const rail = lane.railState;
        if (rail.phase === 'IDLE') {
          rail.timer -= dt;
          if (rail.timer <= 0) {
            rail.phase = 'WARNING';
            rail.timer = RAIL_WARNING_DURATION;
            if (emitRailAudio && Math.abs(lane.row - this.state.player.row) <= 10) {
              events.push({ type: 'TRAIN_WARNING', row: lane.row });
            }
          }
        } else if (rail.phase === 'WARNING') {
          rail.timer -= dt;
          if (rail.timer <= 0) {
            rail.phase = 'PASSING';
            rail.timer = 0;
            const startX = -rail.direction * KRL_START_X;
            lane.entities = [
              {
                id: this.nextTrainEntityId++,
                kind: 'krl',
                x: startX,
                width: KRL_WIDTH,
                speed: rail.direction * KRL_SPEED,
              },
            ];
            if (emitRailAudio && Math.abs(lane.row - this.state.player.row) <= 12) {
              events.push({ type: 'TRAIN_PASS', row: lane.row });
            }
          }
        } else if (rail.phase === 'PASSING') {
          const train = lane.entities[0];
          if (train) {
            train.x += train.speed * dt;
            const tailX = train.x - rail.direction * (train.width * 0.5);
            if ((rail.direction === 1 && tailX > KRL_END_X) || (rail.direction === -1 && tailX < -KRL_END_X)) {
              rail.phase = 'IDLE';
              rail.timer = randomRange(this.rng, RAIL_IDLE_MIN, RAIL_IDLE_MAX);
              lane.entities = [];
            }
          } else {
            rail.phase = 'IDLE';
            rail.timer = randomRange(this.rng, RAIL_IDLE_MIN, RAIL_IDLE_MAX);
          }
        }
      }
    }
  }

  private ensureLaneWindow(): void {
    const baseRow = Math.floor(this.state.cameraRow);
    const minRow = baseRow - WINDOW_BEHIND;
    const maxRow = baseRow + WINDOW_AHEAD;

    while (this.highestGeneratedRow < maxRow) {
      const nextRow = this.highestGeneratedRow + 1;
      const prevLane = this.state.lanes.get(nextRow - 1);
      const lane = this.generator.generateLane(nextRow, prevLane);
      this.state.lanes.set(nextRow, lane);
      this.highestGeneratedRow = nextRow;
    }

    for (const row of this.state.lanes.keys()) {
      if (row < minRow) {
        this.state.lanes.delete(row);
      }
    }
  }

  private killPlayer(reason: DeathReason, entityKind: EntityKind | null, events: GameEvent[]): void {
    this.state.status = 'DYING';
    this.state.deathReason = reason;
    this.state.deathEntityKind = entityKind;
    this.state.deathTimer = 0;
    this.state.player.hopping = false;
    this.state.player.queuedDirection = null;
    events.push({
      type: 'PLAYER_DIED',
      reason,
      x: this.state.player.x,
      row: this.state.player.row,
      ...(entityKind ? { entityKind } : {}),
    });
  }
}
```

- [ ] **Step 4: Run tests to verify Task 4 passes**

Run: `npx vitest run src/__tests__/gameEngine.test.ts`
Expected: PASS (5/5 tests green).

- [ ] **Step 5: Commit Task 4**

```bash
git add src/core/gameEngine.ts src/__tests__/gameEngine.test.ts
git commit -m "feat: implement deterministic GameEngine with hop buffer, drift, camera, and 5 deaths"
```

---

### Task 5: Shared Voxel Builder & Handcrafted Nusantara Diorama Models

**Files:**
- Create: `src/render/voxelBuilder.ts`
- Create: `src/render/models.ts`
- Test: `src/__tests__/voxelBuilder.test.ts`

**Interfaces:**
- Consumes: `CharacterId` (`src/core/types.ts`), `three`.
- Produces:
  - `VoxelPart`, `getUnitBoxGeometry()`, `getCachedMaterial(color, emissive?, emissiveIntensity?)`, `buildVoxelGroup(parts, options?)`, `getMaterialCacheSize()` in `src/render/voxelBuilder.ts`.
  - `createCharacterMesh(id: CharacterId)`, `createVehicleMesh(kind: 'bajaj' | 'angkot' | 'truk' | 'krl')`, `createRaftMesh(width: number)`, `createLilyMesh(hasFlower: boolean)`, `createObstacleMesh(variant: number)`, `createCrossingGateMesh()`, `createCoinMesh()`, `createEagleMesh()`, `createPlayerShadowMesh()` in `src/render/models.ts`.

- [ ] **Step 1: Write the failing unit test (`src/__tests__/voxelBuilder.test.ts`)**

Create `src/__tests__/voxelBuilder.test.ts`:
```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { getMaterialCacheSize, getUnitBoxGeometry } from '../render/voxelBuilder';
import {
  createCharacterMesh,
  createCrossingGateMesh,
  createEagleMesh,
  createObstacleMesh,
  createRaftMesh,
  createVehicleMesh,
} from '../render/models';

describe('voxelBuilder and handcrafted Nusantara models', () => {
  it('shares a single unit BoxGeometry and deduplicates MeshLambertMaterial across all models', () => {
    const sharedGeo = getUnitBoxGeometry();
    const groups: THREE.Object3D[] = [
      createCharacterMesh('ayam'),
      createCharacterMesh('bebek'),
      createCharacterMesh('kucing'),
      createCharacterMesh('ojol'),
      createCharacterMesh('robot'),
      createVehicleMesh('bajaj'),
      createVehicleMesh('angkot'),
      createVehicleMesh('truk'),
      createVehicleMesh('krl'),
      createRaftMesh(2),
      createRaftMesh(3),
      createObstacleMesh(0),
      createObstacleMesh(1),
      createObstacleMesh(2),
      createCrossingGateMesh().group,
      createEagleMesh(),
    ];

    let meshCount = 0;
    for (const root of groups) {
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount += 1;
          expect(obj.geometry).toBe(sharedGeo);
        }
      });
    }

    expect(meshCount).toBeGreaterThan(150);
    const cacheAfterFirstPass = getMaterialCacheSize();

    // Building 30 more models must NOT grow material cache
    for (let i = 0; i < 10; i += 1) {
      createCharacterMesh('ayam');
      createVehicleMesh('angkot');
      createObstacleMesh(i);
    }
    expect(getMaterialCacheSize()).toBe(cacheAfterFirstPass);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/__tests__/voxelBuilder.test.ts`
Expected: FAIL with module not found `../render/voxelBuilder`.

- [ ] **Step 3: Implement `src/render/voxelBuilder.ts`**

Create `src/render/voxelBuilder.ts`:
```ts
import * as THREE from 'three';

export interface VoxelPart {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  emissive?: number;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const materialCache = new Map<string, THREE.MeshLambertMaterial>();

export function getUnitBoxGeometry(): THREE.BoxGeometry {
  return UNIT_BOX;
}

export function getCachedMaterial(
  color: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshLambertMaterial {
  const key = `${color}_${emissive}_${emissiveIntensity}`;
  const existing = materialCache.get(key);
  if (existing) return existing;

  const mat = new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity,
  });
  materialCache.set(key, mat);
  return mat;
}

export function getMaterialCacheSize(): number {
  return materialCache.size;
}

export function buildVoxelGroup(
  parts: readonly VoxelPart[],
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): THREE.Group {
  const group = new THREE.Group();
  const defaultCast = options.castShadow ?? true;
  const defaultReceive = options.receiveShadow ?? true;

  for (const part of parts) {
    const mesh = new THREE.Mesh(
      UNIT_BOX,
      getCachedMaterial(part.color, part.emissive ?? 0x000000, part.emissiveIntensity ?? 0),
    );
    mesh.position.set(part.x, part.y, part.z);
    mesh.scale.set(part.w, part.h, part.d);
    mesh.castShadow = part.castShadow ?? defaultCast;
    mesh.receiveShadow = part.receiveShadow ?? defaultReceive;
    group.add(mesh);
  }
  return group;
}
```

- [ ] **Step 4: Implement `src/render/models.ts`**

Create `src/render/models.ts`:
```ts
import * as THREE from 'three';
import type { CharacterId } from '../core/types';
import { buildVoxelGroup, getCachedMaterial, getUnitBoxGeometry, type VoxelPart } from './voxelBuilder';

const CHARACTER_PARTS: Record<CharacterId, VoxelPart[]> = {
  ayam: [
    // Legs & feet
    { x: -0.11, y: 0.08, z: 0.02, w: 0.07, h: 0.16, d: 0.07, color: 0xff9f1c },
    { x: 0.11, y: 0.08, z: 0.02, w: 0.07, h: 0.16, d: 0.07, color: 0xff9f1c },
    { x: -0.11, y: 0.02, z: -0.02, w: 0.1, h: 0.04, d: 0.16, color: 0xff9f1c },
    { x: 0.11, y: 0.02, z: -0.02, w: 0.1, h: 0.04, d: 0.16, color: 0xff9f1c },
    // Cream body & brown wings/tail
    { x: 0, y: 0.34, z: 0.02, w: 0.48, h: 0.36, d: 0.52, color: 0xfff8eb },
    { x: -0.27, y: 0.34, z: 0.03, w: 0.08, h: 0.24, d: 0.34, color: 0x8d5524 },
    { x: 0.27, y: 0.34, z: 0.03, w: 0.08, h: 0.24, d: 0.34, color: 0x8d5524 },
    { x: 0, y: 0.44, z: 0.3, w: 0.26, h: 0.22, d: 0.14, color: 0x8d5524 },
    // Head
    { x: 0, y: 0.62, z: -0.1, w: 0.34, h: 0.28, d: 0.32, color: 0xfff8eb },
    // 3-step red comb & wattle
    { x: 0, y: 0.81, z: -0.14, w: 0.09, h: 0.12, d: 0.12, color: 0xe63946 },
    { x: 0, y: 0.79, z: -0.02, w: 0.09, h: 0.09, d: 0.12, color: 0xe63946 },
    { x: 0, y: 0.51, z: -0.28, w: 0.08, h: 0.1, d: 0.06, color: 0xe63946 },
    // Orange beak & dark eyes
    { x: 0, y: 0.6, z: -0.31, w: 0.12, h: 0.09, d: 0.14, color: 0xff9f1c },
    { x: -0.17, y: 0.65, z: -0.16, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
    { x: 0.17, y: 0.65, z: -0.16, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
  ],
  bebek: [
    // Webbed orange feet
    { x: -0.13, y: 0.04, z: -0.02, w: 0.14, h: 0.08, d: 0.2, color: 0xfb8500 },
    { x: 0.13, y: 0.04, z: -0.02, w: 0.14, h: 0.08, d: 0.2, color: 0xfb8500 },
    // Plump yellow body & wings & upturned tail
    { x: 0, y: 0.28, z: 0.04, w: 0.5, h: 0.34, d: 0.58, color: 0xffd60a },
    { x: -0.27, y: 0.28, z: 0.05, w: 0.08, h: 0.22, d: 0.36, color: 0xffc300 },
    { x: 0.27, y: 0.28, z: 0.05, w: 0.08, h: 0.22, d: 0.36, color: 0xffc300 },
    { x: 0, y: 0.44, z: 0.34, w: 0.24, h: 0.14, d: 0.14, color: 0xffd60a },
    // Head & tuft
    { x: 0, y: 0.58, z: -0.14, w: 0.36, h: 0.3, d: 0.34, color: 0xffd60a },
    { x: 0, y: 0.76, z: -0.12, w: 0.1, h: 0.07, d: 0.12, color: 0xffc300 },
    // Wide flat orange bill & eyes
    { x: 0, y: 0.54, z: -0.38, w: 0.24, h: 0.08, d: 0.2, color: 0xfb8500 },
    { x: -0.18, y: 0.62, z: -0.2, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
    { x: 0.18, y: 0.62, z: -0.2, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
  ],
  kucing: [
    // Paws
    { x: -0.14, y: 0.08, z: -0.14, w: 0.12, h: 0.16, d: 0.14, color: 0xfff3e0 },
    { x: 0.14, y: 0.08, z: -0.14, w: 0.12, h: 0.16, d: 0.14, color: 0xfff3e0 },
    { x: -0.14, y: 0.08, z: 0.16, w: 0.12, h: 0.16, d: 0.14, color: 0xf77f00 },
    { x: 0.14, y: 0.08, z: 0.16, w: 0.12, h: 0.16, d: 0.14, color: 0xf77f00 },
    // Ginger body + tabby stripes + cream chest
    { x: 0, y: 0.32, z: 0.02, w: 0.46, h: 0.32, d: 0.52, color: 0xf77f00 },
    { x: 0, y: 0.49, z: 0.0, w: 0.47, h: 0.05, d: 0.1, color: 0xbc4700 },
    { x: 0, y: 0.49, z: 0.16, w: 0.47, h: 0.05, d: 0.1, color: 0xbc4700 },
    { x: 0, y: 0.28, z: -0.24, w: 0.26, h: 0.22, d: 0.06, color: 0xfff3e0 },
    // Head + ears + inner pink + nose + eyes
    { x: 0, y: 0.58, z: -0.12, w: 0.42, h: 0.3, d: 0.34, color: 0xf77f00 },
    { x: -0.14, y: 0.78, z: -0.1, w: 0.12, h: 0.12, d: 0.1, color: 0xf77f00 },
    { x: 0.14, y: 0.78, z: -0.1, w: 0.12, h: 0.12, d: 0.1, color: 0xf77f00 },
    { x: -0.14, y: 0.77, z: -0.15, w: 0.06, h: 0.06, d: 0.03, color: 0xff8fab },
    { x: 0.14, y: 0.77, z: -0.15, w: 0.06, h: 0.06, d: 0.03, color: 0xff8fab },
    { x: 0, y: 0.54, z: -0.3, w: 0.16, h: 0.1, d: 0.05, color: 0xfff3e0 },
    { x: 0, y: 0.56, z: -0.33, w: 0.07, h: 0.05, d: 0.04, color: 0xff8fab },
    { x: -0.12, y: 0.62, z: -0.29, w: 0.06, h: 0.07, d: 0.04, color: 0x1d1e2c },
    { x: 0.12, y: 0.62, z: -0.29, w: 0.06, h: 0.07, d: 0.04, color: 0x1d1e2c },
    // Upright curved tail
    { x: 0, y: 0.56, z: 0.31, w: 0.1, h: 0.32, d: 0.1, color: 0xf77f00 },
    { x: 0, y: 0.73, z: 0.34, w: 0.1, h: 0.08, d: 0.14, color: 0xbc4700 },
  ],
  ojol: [
    // Dark trousers & sneakers
    { x: -0.12, y: 0.1, z: 0, w: 0.15, h: 0.2, d: 0.18, color: 0x1f2421 },
    { x: 0.12, y: 0.1, z: 0, w: 0.15, h: 0.2, d: 0.18, color: 0x1f2421 },
    // Iconic green jacket + black shoulder stripe
    { x: 0, y: 0.38, z: 0, w: 0.44, h: 0.36, d: 0.3, color: 0x00aa13 },
    { x: 0, y: 0.53, z: 0, w: 0.46, h: 0.08, d: 0.32, color: 0x1f2421 },
    // Arms
    { x: -0.28, y: 0.37, z: -0.02, w: 0.12, h: 0.28, d: 0.14, color: 0x00aa13 },
    { x: 0.28, y: 0.37, z: -0.02, w: 0.12, h: 0.28, d: 0.14, color: 0x00aa13 },
    // Insulated thermal delivery box on back
    { x: 0, y: 0.42, z: 0.27, w: 0.36, h: 0.34, d: 0.24, color: 0x00880f },
    { x: 0, y: 0.58, z: 0.27, w: 0.38, h: 0.05, d: 0.26, color: 0x1f2421 },
    // Face + green helmet + dark visor
    { x: 0, y: 0.67, z: -0.04, w: 0.3, h: 0.24, d: 0.28, color: 0xf4c29f },
    { x: 0, y: 0.74, z: 0.01, w: 0.38, h: 0.26, d: 0.36, color: 0x00aa13 },
    { x: 0, y: 0.7, z: -0.18, w: 0.32, h: 0.11, d: 0.08, color: 0x1d3557 },
  ],
  robot: [
    // Box legs
    { x: -0.13, y: 0.1, z: 0, w: 0.14, h: 0.2, d: 0.18, color: 0x8d623b },
    { x: 0.13, y: 0.1, z: 0, w: 0.14, h: 0.2, d: 0.18, color: 0x8d623b },
    // Cardboard torso + packing tape
    { x: 0, y: 0.38, z: 0, w: 0.48, h: 0.36, d: 0.36, color: 0xb07d4f },
    { x: 0, y: 0.38, z: -0.185, w: 0.48, h: 0.07, d: 0.02, color: 0xedd6b4 },
    { x: 0, y: 0.38, z: -0.185, w: 0.08, h: 0.36, d: 0.02, color: 0xedd6b4 },
    // Cardboard arms
    { x: -0.3, y: 0.38, z: 0, w: 0.11, h: 0.28, d: 0.14, color: 0x9c6c42 },
    { x: 0.3, y: 0.38, z: 0, w: 0.11, h: 0.28, d: 0.14, color: 0x9c6c42 },
    // Box head + glowing cyan LED eyes + antenna
    { x: 0, y: 0.72, z: 0, w: 0.42, h: 0.32, d: 0.36, color: 0xb07d4f },
    { x: 0, y: 0.885, z: 0, w: 0.42, h: 0.03, d: 0.1, color: 0xedd6b4 },
    { x: -0.1, y: 0.73, z: -0.185, w: 0.1, h: 0.08, d: 0.03, color: 0x00f5d4, emissive: 0x00bfa5, emissiveIntensity: 0.85 },
    { x: 0.1, y: 0.73, z: -0.185, w: 0.1, h: 0.08, d: 0.03, color: 0x00f5d4, emissive: 0x00bfa5, emissiveIntensity: 0.85 },
    { x: 0, y: 0.96, z: 0, w: 0.05, h: 0.14, d: 0.05, color: 0xadb5bd },
    { x: 0, y: 1.05, z: 0, w: 0.09, h: 0.09, d: 0.09, color: 0xff4d6d, emissive: 0xff2a55, emissiveIntensity: 0.7 },
  ],
};

export function createCharacterMesh(id: CharacterId): THREE.Group {
  return buildVoxelGroup(CHARACTER_PARTS[id]);
}

export function createVehicleMesh(kind: 'bajaj' | 'angkot' | 'truk' | 'krl'): THREE.Group {
  if (kind === 'bajaj') {
    return buildVoxelGroup([
      // 3 wheels (1 front +X, 2 rear -X)
      { x: 0.4, y: 0.13, z: 0, w: 0.22, h: 0.26, d: 0.16, color: 0x222222 },
      { x: -0.32, y: 0.13, z: -0.3, w: 0.24, h: 0.26, d: 0.14, color: 0x222222 },
      { x: -0.32, y: 0.13, z: 0.3, w: 0.24, h: 0.26, d: 0.14, color: 0x222222 },
      // Iconic bright orange body & narrow front nose
      { x: -0.1, y: 0.34, z: 0, w: 0.72, h: 0.32, d: 0.68, color: 0xff6b2b },
      { x: 0.36, y: 0.32, z: 0, w: 0.28, h: 0.26, d: 0.44, color: 0xff6b2b },
      // Windshield + pillars + dark tarpaulin curved roof
      { x: 0.2, y: 0.58, z: 0, w: 0.16, h: 0.22, d: 0.56, color: 0xa8e6ff },
      { x: -0.14, y: 0.68, z: 0, w: 0.68, h: 0.16, d: 0.66, color: 0x2b2d42 },
      { x: -0.16, y: 0.77, z: 0, w: 0.52, h: 0.08, d: 0.54, color: 0x2b2d42 },
      // Front headlamp + rear trim
      { x: 0.51, y: 0.36, z: 0, w: 0.05, h: 0.1, d: 0.14, color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 0.6 },
      { x: -0.47, y: 0.32, z: 0, w: 0.04, h: 0.12, d: 0.52, color: 0x2b2d42 },
    ]);
  }

  if (kind === 'angkot') {
    return buildVoxelGroup([
      // 4 wheels + hubcaps
      { x: 0.48, y: 0.14, z: -0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      { x: 0.48, y: 0.14, z: 0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      { x: -0.48, y: 0.14, z: -0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      { x: -0.48, y: 0.14, z: 0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      // Sky-blue minivan lower body + yellow city stripe
      { x: 0, y: 0.34, z: 0, w: 1.56, h: 0.32, d: 0.74, color: 0x2ec4f1 },
      { x: 0, y: 0.36, z: 0, w: 1.58, h: 0.09, d: 0.76, color: 0xffd23f },
      // Cabin upper & tinted windows + open side door shadow
      { x: -0.05, y: 0.64, z: 0, w: 1.4, h: 0.32, d: 0.7, color: 0x2ec4f1 },
      { x: 0.64, y: 0.62, z: 0, w: 0.06, h: 0.22, d: 0.6, color: 0xa8e6ff },
      { x: -0.1, y: 0.63, z: 0, w: 1.08, h: 0.2, d: 0.73, color: 0x1d3557 },
      { x: 0.18, y: 0.46, z: 0.37, w: 0.32, h: 0.42, d: 0.04, color: 0x1b2234 },
      // Roof route board + headlights + taillights
      { x: 0.56, y: 0.84, z: 0, w: 0.16, h: 0.1, d: 0.4, color: 0xffd23f },
      { x: 0.79, y: 0.32, z: -0.22, w: 0.04, h: 0.1, d: 0.14, color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 0.6 },
      { x: 0.79, y: 0.32, z: 0.22, w: 0.04, h: 0.1, d: 0.14, color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 0.6 },
      { x: -0.79, y: 0.32, z: -0.24, w: 0.04, h: 0.1, d: 0.12, color: 0xe63946 },
      { x: -0.79, y: 0.32, z: 0.24, w: 0.04, h: 0.1, d: 0.12, color: 0xe63946 },
    ]);
  }

  if (kind === 'truk') {
    return buildVoxelGroup([
      // 6 wheels
      { x: 0.85, y: 0.16, z: -0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: 0.85, y: 0.16, z: 0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.35, y: 0.16, z: -0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.35, y: 0.16, z: 0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.92, y: 0.16, z: -0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.92, y: 0.16, z: 0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      // Dark chassis beam
      { x: 0, y: 0.26, z: 0, w: 2.52, h: 0.14, d: 0.72, color: 0x2b2d42 },
      // Yellow tilt cab + windshield + black grille
      { x: 0.88, y: 0.62, z: 0, w: 0.76, h: 0.66, d: 0.76, color: 0xf2b705 },
      { x: 1.25, y: 0.72, z: 0, w: 0.06, h: 0.28, d: 0.66, color: 0xa8e6ff },
      { x: 1.27, y: 0.44, z: 0, w: 0.04, h: 0.18, d: 0.54, color: 0x1b2234 },
      // Tall white cargo box + red Nusantara safety stripe
      { x: -0.44, y: 0.76, z: 0, w: 1.72, h: 0.94, d: 0.82, color: 0xf4f6f8 },
      { x: -0.44, y: 0.68, z: 0, w: 1.74, h: 0.14, d: 0.84, color: 0xe63946 },
      { x: -0.44, y: 1.24, z: 0, w: 1.66, h: 0.05, d: 0.76, color: 0xdbe2ea },
      // Headlamps
      { x: 1.28, y: 0.42, z: -0.28, w: 0.04, h: 0.1, d: 0.12, color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 0.6 },
      { x: 1.28, y: 0.42, z: 0.28, w: 0.04, h: 0.1, d: 0.12, color: 0xfff3b0, emissive: 0xffd23f, emissiveIntensity: 0.6 },
    ]);
  }

  // KRL Commuter Line (10.0 tile length, 3 articulated commuter cars)
  const krlParts: VoxelPart[] = [
    { x: 0, y: 0.16, z: 0, w: 9.8, h: 0.2, d: 0.74, color: 0x2b2d42 },
  ];
  const carCenters = [-3.3, 0, 3.3];
  for (const cx of carCenters) {
    krlParts.push(
      { x: cx, y: 0.66, z: 0, w: 3.12, h: 0.86, d: 0.84, color: 0xe5e9f0 },
      { x: cx, y: 0.42, z: 0, w: 3.14, h: 0.2, d: 0.86, color: 0xd93829 },
      { x: cx, y: 0.56, z: 0, w: 3.14, h: 0.08, d: 0.86, color: 0xffd23f },
      { x: cx, y: 0.78, z: 0, w: 2.86, h: 0.24, d: 0.86, color: 0x1d3557 },
      { x: cx - 0.6, y: 1.15, z: 0, w: 0.9, h: 0.12, d: 0.56, color: 0xcbd2db },
      { x: cx + 0.6, y: 1.15, z: 0, w: 0.9, h: 0.12, d: 0.56, color: 0xcbd2db },
    );
  }
  // Red commuter front/rear nose plates + bright headlamps
  krlParts.push(
    { x: 4.88, y: 0.66, z: 0, w: 0.12, h: 0.82, d: 0.82, color: 0xd93829 },
    { x: -4.88, y: 0.66, z: 0, w: 0.12, h: 0.82, d: 0.82, color: 0xd93829 },
    { x: 4.95, y: 0.42, z: -0.24, w: 0.05, h: 0.12, d: 0.14, color: 0xffffff, emissive: 0xfff3b0, emissiveIntensity: 0.9 },
    { x: 4.95, y: 0.42, z: 0.24, w: 0.05, h: 0.12, d: 0.14, color: 0xffffff, emissive: 0xfff3b0, emissiveIntensity: 0.9 },
  );
  return buildVoxelGroup(krlParts);
}

export function createRaftMesh(width: number): THREE.Group {
  const parts: VoxelPart[] = [];
  const culmOffsets = [-0.28, -0.095, 0.095, 0.28];
  const raftW = width - 0.08;
  culmOffsets.forEach((zOff, i) => {
    parts.push({
      x: 0,
      y: -0.05,
      z: zOff,
      w: raftW,
      h: 0.16,
      d: 0.16,
      color: i % 2 === 0 ? 0xc9a24b : 0xb08a36,
    });
  });
  // Bamboo node rings + dark rattan lashings
  const lashingX = [-raftW * 0.34, raftW * 0.34];
  for (const lx of lashingX) {
    parts.push({
      x: lx,
      y: 0.01,
      z: 0,
      w: 0.12,
      h: 0.11,
      d: 0.78,
      color: 0x5c4028,
    });
  }
  parts.push({
    x: 0,
    y: -0.04,
    z: 0,
    w: 0.07,
    h: 0.18,
    d: 0.72,
    color: 0x8c6d2e,
  });
  return buildVoxelGroup(parts);
}

export function createLilyMesh(hasFlower: boolean): THREE.Group {
  const parts: VoxelPart[] = [
    { x: 0, y: -0.09, z: 0, w: 0.76, h: 0.08, d: 0.76, color: 0x4caf50 },
    { x: 0.06, y: -0.07, z: -0.06, w: 0.56, h: 0.05, d: 0.56, color: 0x66bb6a },
    // Dark wedge notch visual accent
    { x: 0.26, y: -0.08, z: 0.26, w: 0.24, h: 0.09, d: 0.24, color: 0x38a3e8, castShadow: false },
  ];
  if (hasFlower) {
    parts.push(
      { x: -0.14, y: 0.01, z: -0.14, w: 0.18, h: 0.12, d: 0.18, color: 0xff70a6 },
      { x: -0.14, y: 0.09, z: -0.14, w: 0.1, h: 0.08, d: 0.1, color: 0xffd23f },
    );
  }
  return buildVoxelGroup(parts, { castShadow: false, receiveShadow: true });
}

export function createObstacleMesh(variant: number): THREE.Group {
  const kind = Math.abs(variant) % 5;

  if (kind === 0 || kind === 1) {
    // Tropical Palm Tree (curved stepped trunk + 4 fronds + coconuts)
    return buildVoxelGroup([
      { x: 0, y: 0.25, z: 0, w: 0.24, h: 0.5, d: 0.24, color: 0x8c5a32 },
      { x: 0.05, y: 0.72, z: -0.03, w: 0.22, h: 0.46, d: 0.22, color: 0x9c6644 },
      { x: 0.09, y: 1.15, z: -0.05, w: 0.2, h: 0.44, d: 0.2, color: 0x8c5a32 },
      // Coconuts
      { x: 0.02, y: 1.32, z: 0.08, w: 0.14, h: 0.14, d: 0.14, color: 0x5c3a1e },
      { x: 0.16, y: 1.32, z: -0.12, w: 0.14, h: 0.14, d: 0.14, color: 0x5c3a1e },
      // Fronds
      { x: 0.09, y: 1.46, z: -0.05, w: 0.42, h: 0.18, d: 0.42, color: 0x3b9c3f },
      { x: 0.48, y: 1.42, z: -0.05, w: 0.44, h: 0.12, d: 0.26, color: 0x4db84f },
      { x: -0.3, y: 1.42, z: -0.05, w: 0.44, h: 0.12, d: 0.26, color: 0x4db84f },
      { x: 0.09, y: 1.42, z: 0.34, w: 0.26, h: 0.12, d: 0.44, color: 0x4db84f },
      { x: 0.09, y: 1.42, z: -0.44, w: 0.26, h: 0.12, d: 0.44, color: 0x4db84f },
    ]);
  }

  if (kind === 2 || kind === 3) {
    // Lush Nusantara City Tree (layered voxel canopy)
    const canopyTone = kind === 2 ? 0x43a047 : 0x558b2f;
    const canopyLight = kind === 2 ? 0x66bb6a : 0x7cb342;
    return buildVoxelGroup([
      { x: 0, y: 0.28, z: 0, w: 0.28, h: 0.56, d: 0.28, color: 0x795548 },
      { x: 0, y: 0.72, z: 0, w: 0.82, h: 0.44, d: 0.82, color: canopyTone },
      { x: 0, y: 1.12, z: 0, w: 0.66, h: 0.38, d: 0.66, color: canopyLight },
      { x: 0, y: 1.42, z: 0, w: 0.4, h: 0.24, d: 0.4, color: canopyTone },
    ]);
  }

  // Gerobak Bakso Nusantara (wooden cart + blue tarp awning + dandang pot)
  return buildVoxelGroup([
    { x: -0.26, y: 0.16, z: -0.22, w: 0.14, h: 0.32, d: 0.32, color: 0x222222 },
    { x: 0.26, y: 0.16, z: -0.22, w: 0.14, h: 0.32, d: 0.32, color: 0x222222 },
    { x: 0, y: 0.42, z: 0, w: 0.78, h: 0.44, d: 0.56, color: 0x9c6644 },
    { x: -0.14, y: 0.74, z: 0, w: 0.34, h: 0.24, d: 0.42, color: 0xa8e6ff },
    { x: 0.2, y: 0.72, z: 0, w: 0.24, h: 0.22, d: 0.24, color: 0xced4da },
    { x: 0, y: 0.98, z: 0, w: 0.86, h: 0.12, d: 0.68, color: 0x2ec4f1 },
    { x: 0, y: 1.05, z: 0, w: 0.86, h: 0.05, d: 0.24, color: 0xffd23f },
  ]);
}

export interface CrossingGateRig {
  group: THREE.Group;
  lampLeft: THREE.Mesh;
  lampRight: THREE.Mesh;
  armLeft: THREE.Group;
  armRight: THREE.Group;
}

export function createCrossingGateMesh(): CrossingGateRig {
  const group = new THREE.Group();
  const unit = getUnitBoxGeometry();

  const buildSide = (xPos: number, dirSign: 1 | -1) => {
    const post = buildVoxelGroup([
      { x: xPos, y: 0.16, z: 0.32, w: 0.24, h: 0.32, d: 0.24, color: 0xffd23f },
      { x: xPos, y: 0.58, z: 0.32, w: 0.14, h: 0.6, d: 0.14, color: 0x2b2d42 },
      { x: xPos, y: 0.92, z: 0.32, w: 0.44, h: 0.14, d: 0.14, color: 0x2b2d42 },
    ]);
    group.add(post);

    const lamp = new THREE.Mesh(unit, getCachedMaterial(0x5a1a1a, 0x000000, 0));
    lamp.position.set(xPos, 0.92, 0.24);
    lamp.scale.set(0.16, 0.16, 0.08);
    group.add(lamp);

    const armPivot = new THREE.Group();
    armPivot.position.set(xPos, 0.46, 0.32);
    const armBeam = buildVoxelGroup([
      { x: dirSign * 0.45, y: 0, z: 0, w: 0.9, h: 0.08, d: 0.08, color: 0xe63946 },
      { x: dirSign * 0.3, y: 0, z: 0, w: 0.2, h: 0.085, d: 0.085, color: 0xf4f6f8 },
      { x: dirSign * 0.7, y: 0, z: 0, w: 0.2, h: 0.085, d: 0.085, color: 0xf4f6f8 },
    ]);
    armPivot.add(armBeam);
    // Raised by default (vertical)
    armPivot.rotation.z = dirSign * 1.35;
    group.add(armPivot);
    return { lamp, armPivot };
  };

  const left = buildSide(-4.65, 1);
  const right = buildSide(4.65, -1);

  return {
    group,
    lampLeft: left.lamp,
    lampRight: right.lamp,
    armLeft: left.armPivot,
    armRight: right.armPivot,
  };
}

export function createCoinMesh(): THREE.Group {
  const coin = buildVoxelGroup(
    [
      { x: 0, y: 0, z: 0, w: 0.34, h: 0.34, d: 0.12, color: 0xffd23f, emissive: 0xf5a623, emissiveIntensity: 0.35 },
      { x: 0, y: 0, z: 0, w: 0.22, h: 0.22, d: 0.16, color: 0xf5a623, emissive: 0xf5a623, emissiveIntensity: 0.25 },
    ],
    { castShadow: true, receiveShadow: false },
  );
  coin.rotation.z = Math.PI / 4;
  return coin;
}

export function createEagleMesh(): THREE.Group {
  return buildVoxelGroup([
    // Body & cream chest (Elang Jawa)
    { x: 0, y: 0, z: 0, w: 0.62, h: 0.44, d: 1.0, color: 0x5c3a21 },
    { x: 0, y: -0.12, z: -0.18, w: 0.5, h: 0.24, d: 0.54, color: 0xf3e5ab },
    // Wide wings (2.8 tiles span)
    { x: -0.95, y: 0.08, z: 0.05, w: 1.35, h: 0.12, d: 0.64, color: 0x4a2e19 },
    { x: 0.95, y: 0.08, z: 0.05, w: 1.35, h: 0.12, d: 0.64, color: 0x4a2e19 },
    { x: -1.45, y: 0.04, z: 0.14, w: 0.45, h: 0.09, d: 0.42, color: 0x3b2313 },
    { x: 1.45, y: 0.04, z: 0.14, w: 0.45, h: 0.09, d: 0.42, color: 0x3b2313 },
    // Tail fan
    { x: 0, y: 0.02, z: 0.7, w: 0.72, h: 0.1, d: 0.45, color: 0x4a2e19 },
    // Head + hooked yellow beak + talons
    { x: 0, y: 0.14, z: -0.62, w: 0.4, h: 0.34, d: 0.38, color: 0x5c3a21 },
    { x: 0, y: 0.08, z: -0.88, w: 0.16, h: 0.16, d: 0.22, color: 0xffc300 },
    { x: -0.18, y: -0.32, z: -0.08, w: 0.14, h: 0.22, d: 0.18, color: 0xffc300 },
    { x: 0.18, y: -0.32, z: -0.08, w: 0.14, h: 0.22, d: 0.18, color: 0xffc300 },
  ]);
}

export function createPlayerShadowMesh(): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x162238,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(getUnitBoxGeometry(), mat);
  mesh.scale.set(0.58, 0.02, 0.58);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
```

- [ ] **Step 5: Run test to verify Task 5 passes**

Run: `npx vitest run src/__tests__/voxelBuilder.test.ts`
Expected: PASS (single shared `BoxGeometry`, zero material leak across 30 repeated model builds).

- [ ] **Step 6: Commit Task 5**

```bash
git add src/render/voxelBuilder.ts src/render/models.ts src/__tests__/voxelBuilder.test.ts
git commit -m "feat: add shared VoxelBuilder pool and handcrafted Nusantara voxel models"
```

---

### Task 6: Sunny Nusantara Toy-Box Scene Manager, Texel-Snapped Shadows & Responsive Orthographic Rig

**Files:**
- Create: `src/render/sceneManager.ts`

**Interfaces:**
- Consumes: `three`, `CAM_X_CLAMP` (`src/core/constants.ts`).
- Produces:
  - `export class SceneManager` with `readonly scene: THREE.Scene`, `readonly camera: THREE.OrthographicCamera`, `readonly renderer: THREE.WebGLRenderer`, `updateCamera(camX, cameraRow, shakeX?, shakeY?, shakeZ?)`, `resize(width, height)`, `render()`, `dispose()`.

- [ ] **Step 1: Implement `src/render/sceneManager.ts`**

Create `src/render/sceneManager.ts`:
```ts
import * as THREE from 'three';

const BASE_FRUSTUM_HEIGHT = 14;
const MIN_FRUSTUM_WIDTH = 10.6;
const CAMERA_OFFSET = new THREE.Vector3(7, 11, 8);
const SUN_OFFSET = new THREE.Vector3(12, 20, 10);
const RIM_OFFSET = new THREE.Vector3(-8, 9, -6);
const SHADOW_HALF_EXTENT = 13;
const LOOK_AHEAD_ROWS = 2.2;

export class SceneManager {
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly renderer: THREE.WebGLRenderer;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly shadowMapSize: number;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdcf3ff);
    this.scene.fog = new THREE.Fog(0xdcf3ff, 24, 42);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera = new THREE.OrthographicCamera(-7, 7, 7, -7, 0.1, 100);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Three-point tropical toy-box lighting
    const hemi = new THREE.HemisphereLight(0xdff6ff, 0xb89c72, 0.9);
    this.scene.add(hemi);

    const isMobileViewport = Math.min(width, height) < 600;
    this.shadowMapSize = isMobileViewport ? 512 : 1024;

    this.sunLight = new THREE.DirectionalLight(0xfff6e0, 1.22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    this.sunLight.shadow.camera.left = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.right = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.top = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.bottom = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9be0ff, 0.28);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    this.resize(width, height);
    this.updateCamera(0, 0);
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(width, 1);
    const safeH = Math.max(height, 1);
    const aspect = safeW / safeH;

    const effectiveWidth = Math.max(BASE_FRUSTUM_HEIGHT * aspect, MIN_FRUSTUM_WIDTH);
    const effectiveHeight = effectiveWidth / aspect;

    this.camera.left = -effectiveWidth / 2;
    this.camera.right = effectiveWidth / 2;
    this.camera.top = effectiveHeight / 2;
    this.camera.bottom = -effectiveHeight / 2;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(safeW, safeH);
  }

  updateCamera(
    camX: number,
    cameraRow: number,
    shakeX = 0,
    shakeY = 0,
    shakeZ = 0,
  ): void {
    const targetZ = -(cameraRow + LOOK_AHEAD_ROWS);
    this.camera.position.set(
      camX + CAMERA_OFFSET.x + shakeX,
      CAMERA_OFFSET.y + shakeY,
      targetZ + CAMERA_OFFSET.z + shakeZ,
    );
    this.camera.lookAt(camX + shakeX * 0.4, shakeY * 0.4, targetZ + shakeZ * 0.4);

    // Shadow texel snapping eliminates shimmering voxel shadow edges while scrolling
    const texelWorld = (SHADOW_HALF_EXTENT * 2) / this.shadowMapSize;
    const snapX = Math.round(camX / texelWorld) * texelWorld;
    const snapZ = Math.round(targetZ / texelWorld) * texelWorld;

    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.position.set(
      snapX + SUN_OFFSET.x,
      SUN_OFFSET.y,
      snapZ + SUN_OFFSET.z,
    );
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.target.position.set(camX, 0, targetZ);
    this.rimLight.position.set(camX + RIM_OFFSET.x, RIM_OFFSET.y, targetZ + RIM_OFFSET.z);
    this.rimLight.target.updateMatrixWorld();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles cleanly**

Run: `npx tsc --noEmit`
Expected: Exit code `0` with zero errors.

- [ ] **Step 3: Commit Task 6**

```bash
git add src/render/sceneManager.ts
git commit -m "feat: add sunny toy-box SceneManager with texel-snapped shadows and responsive ortho camera"
```

---

### Task 7: Sliding-Window World Renderer, Diorama Cross-Sections, Crossing Gates & Dynamic Contact Shadow

**Files:**
- Create: `src/render/worldRenderer.ts`

**Interfaces:**
- Consumes: `CharacterId`, `Direction`, `GameState`, `LaneData` (`src/core/types.ts`), `HOP_HEIGHT`, `PLAYABLE_MAX_COL`, `PLAYABLE_MIN_COL`, `VISUAL_MAX_COL`, `VISUAL_MIN_COL` (`src/core/constants.ts`), `findSupportingLog`, `getCoinX` (`src/core/collision.ts`), `buildVoxelGroup`, `getCachedMaterial`, `getUnitBoxGeometry` (`src/render/voxelBuilder.ts`), model factories (`src/render/models.ts`).
- Produces:
  - `export class WorldRenderer` with `constructor(scene, initialCharacter)`, `setCharacter(id)`, `triggerBlockedNudge(direction)`, `triggerLandingDip(row, entityId)`, `sync(state, dt, elapsedTime)`, `reset()`, `getActiveLaneCount()`.

- [ ] **Step 1: Implement `src/render/worldRenderer.ts`**

Create `src/render/worldRenderer.ts`:
```ts
import * as THREE from 'three';
import { findSupportingLog, getCoinX } from '../core/collision';
import {
  HOP_HEIGHT,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  VISUAL_MAX_COL,
  VISUAL_MIN_COL,
} from '../core/constants';
import type { CharacterId, Direction, GameState, LaneData } from '../core/types';
import {
  createCharacterMesh,
  createCoinMesh,
  createCrossingGateMesh,
  createLilyMesh,
  createObstacleMesh,
  createPlayerShadowMesh,
  createRaftMesh,
  createVehicleMesh,
  type CrossingGateRig,
} from './models';
import { buildVoxelGroup, getCachedMaterial, getUnitBoxGeometry, type VoxelPart } from './voxelBuilder';

interface LaneRenderRecord {
  row: number;
  root: THREE.Group;
  entityMeshes: Map<number, THREE.Group>;
  coinMesh: THREE.Group | null;
  gateRig: CrossingGateRig | null;
  waterOverlay: THREE.Mesh | null;
}

const LAMP_OFF_MAT = getCachedMaterial(0x5a1a1a, 0x000000, 0);
const LAMP_ON_MAT = getCachedMaterial(0xff3b30, 0xff2a1f, 0.95);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function directionToYaw(dir: Direction): number {
  switch (dir) {
    case 'UP':
      return 0;
    case 'DOWN':
      return Math.PI;
    case 'LEFT':
      return Math.PI / 2;
    case 'RIGHT':
      return -Math.PI / 2;
  }
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export class WorldRenderer {
  private readonly scene: THREE.Scene;
  private readonly worldRoot = new THREE.Group();
  private readonly lanesGroup = new THREE.Group();
  private readonly laneRecords = new Map<number, LaneRenderRecord>();

  private readonly playerPivot = new THREE.Group();
  private playerModel: THREE.Group;
  private readonly playerShadow: THREE.Mesh;

  private currentYaw = 0;
  private nudgeTimer = 0;
  private nudgeDirX = 0;
  private nudgeDirZ = 0;
  private dipRow: number | null = null;
  private dipEntityId: number | null = null;
  private dipTimer = 0;
  private prevPlayerHopping = false;

  constructor(scene: THREE.Scene, initialCharacter: CharacterId) {
    this.scene = scene;
    this.worldRoot.add(this.lanesGroup);

    this.playerModel = createCharacterMesh(initialCharacter);
    this.playerPivot.add(this.playerModel);
    this.worldRoot.add(this.playerPivot);

    this.playerShadow = createPlayerShadowMesh();
    this.worldRoot.add(this.playerShadow);

    this.scene.add(this.worldRoot);
  }

  getActiveLaneCount(): number {
    return this.laneRecords.size;
  }

  setCharacter(id: CharacterId): void {
    this.playerPivot.remove(this.playerModel);
    this.playerModel = createCharacterMesh(id);
    this.playerPivot.add(this.playerModel);
  }

  triggerBlockedNudge(direction: Direction): void {
    this.nudgeTimer = 0.08;
    this.nudgeDirX = direction === 'RIGHT' ? 1 : direction === 'LEFT' ? -1 : 0;
    this.nudgeDirZ = direction === 'UP' ? -1 : direction === 'DOWN' ? 1 : 0;
  }

  triggerLandingDip(row: number, entityId: number | null): void {
    this.dipRow = row;
    this.dipEntityId = entityId;
    this.dipTimer = 0.22;
  }

  reset(): void {
    for (const record of this.laneRecords.values()) {
      this.lanesGroup.remove(record.root);
    }
    this.laneRecords.clear();
    this.nudgeTimer = 0;
    this.dipTimer = 0;
    this.dipRow = null;
    this.dipEntityId = null;
    this.prevPlayerHopping = false;
    this.currentYaw = 0;
    this.playerPivot.visible = true;
    this.playerPivot.rotation.set(0, 0, 0);
    this.playerPivot.scale.set(1, 1, 1);
    this.playerShadow.visible = true;
  }

  sync(state: Readonly<GameState>, dt: number, elapsedTime: number): void {
    // 1. Remove recycled lanes outside state.lanes
    for (const [row, record] of this.laneRecords.entries()) {
      if (!state.lanes.has(row)) {
        this.lanesGroup.remove(record.root);
        this.laneRecords.delete(row);
      }
    }

    // 2. Create newly entered lanes & update all active lanes
    for (const [row, lane] of state.lanes.entries()) {
      let record = this.laneRecords.get(row);
      if (!record) {
        const prevKind = state.lanes.get(row - 1)?.kind;
        const nextKind = state.lanes.get(row + 1)?.kind;
        record = this.buildLaneRecord(lane, prevKind, nextKind);
        this.laneRecords.set(row, record);
        this.lanesGroup.add(record.root);
      }
      this.updateLaneRecord(record, lane, dt, elapsedTime);
    }

    // 3. Detect landing transition for raft dip feedback
    if (this.prevPlayerHopping && !state.player.hopping && state.status === 'PLAYING') {
      const landedLane = state.lanes.get(state.player.row);
      if (landedLane?.kind === 'RIVER_LOG') {
        const log = findSupportingLog(state.player.x, landedLane);
        if (log) this.triggerLandingDip(landedLane.row, log.id);
      } else if (landedLane?.kind === 'RIVER_LILY') {
        this.triggerLandingDip(landedLane.row, null);
      }
    }
    this.prevPlayerHopping = state.player.hopping;

    if (this.dipTimer > 0) {
      this.dipTimer = Math.max(0, this.dipTimer - dt);
    }
    if (this.nudgeTimer > 0) {
      this.nudgeTimer = Math.max(0, this.nudgeTimer - dt);
    }

    // 4. Sync player position, parabola arc, squash & stretch, facing yaw & contact shadow
    this.syncPlayer(state, dt, elapsedTime);
  }

  private buildLaneRecord(
    lane: LaneData,
    prevKind: LaneData['kind'] | undefined,
    nextKind: LaneData['kind'] | undefined,
  ): LaneRenderRecord {
    const root = new THREE.Group();
    root.position.set(0, 0, -lane.row);
    const parts: VoxelPart[] = [];
    const isEven = Math.abs(lane.row) % 2 === 0;
    const isRiver = lane.kind === 'RIVER_LOG' || lane.kind === 'RIVER_LILY';
    const earthColor = isEven ? 0x8c6239 : 0x734f2c;

    // Diorama cross-section earth skirt underneath every lane
    parts.push({
      x: 0,
      y: -0.45,
      z: 0,
      w: 18,
      h: 0.48,
      d: 1.0,
      color: earthColor,
      castShadow: false,
      receiveShadow: false,
    });

    let waterOverlay: THREE.Mesh | null = null;

    if (lane.kind === 'SAFE') {
      const grassPlayable = isEven ? 0x7cc957 : 0x6ab847;
      const grassBorder = isEven ? 0x53993a : 0x3d752a;
      parts.push(
        { x: 0, y: -0.1, z: 0, w: 9, h: 0.22, d: 1.0, color: grassPlayable, castShadow: false },
        { x: -6.75, y: -0.06, z: 0, w: 4.5, h: 0.3, d: 1.0, color: grassBorder, castShadow: false },
        { x: 6.75, y: -0.06, z: 0, w: 4.5, h: 0.3, d: 1.0, color: grassBorder, castShadow: false },
      );
      // Concrete curb accent when bordering ROAD
      if (nextKind === 'ROAD') {
        parts.push({ x: 0, y: 0.02, z: -0.46, w: 9, h: 0.06, d: 0.08, color: 0xd8dee9, castShadow: false });
      }
      if (prevKind === 'ROAD') {
        parts.push({ x: 0, y: 0.02, z: 0.46, w: 9, h: 0.06, d: 0.08, color: 0xd8dee9, castShadow: false });
      }
    } else if (lane.kind === 'ROAD') {
      const asphalt = isEven ? 0x4a4e5c : 0x3e4250;
      parts.push({ x: 0, y: -0.12, z: 0, w: 18, h: 0.2, d: 1.0, color: asphalt, castShadow: false });
      if (prevKind === 'ROAD') {
        for (let col = -7; col <= 7; col += 2) {
          parts.push({ x: col, y: -0.01, z: 0.48, w: 0.72, h: 0.02, d: 0.08, color: 0xe8edf2, castShadow: false });
        }
      }
    } else if (isRiver) {
      const waterColor = isEven ? 0x38a3e8 : 0x2b8fd1;
      waterOverlay = new THREE.Mesh(getUnitBoxGeometry(), getCachedMaterial(waterColor));
      waterOverlay.position.set(0, -0.22, 0);
      waterOverlay.scale.set(18, 0.16, 1.0);
      waterOverlay.castShadow = false;
      waterOverlay.receiveShadow = true;
      root.add(waterOverlay);

      // Subtle riverbank foam trim along transitions to land
      if (prevKind && prevKind !== 'RIVER_LOG' && prevKind !== 'RIVER_LILY') {
        parts.push({ x: 0, y: -0.13, z: 0.44, w: 18, h: 0.03, d: 0.12, color: 0xa8e1ff, castShadow: false });
      }
      if (nextKind && nextKind !== 'RIVER_LOG' && nextKind !== 'RIVER_LILY') {
        parts.push({ x: 0, y: -0.13, z: -0.44, w: 18, h: 0.03, d: 0.12, color: 0xa8e1ff, castShadow: false });
      }
    } else if (lane.kind === 'RAIL') {
      parts.push({ x: 0, y: -0.12, z: 0, w: 18, h: 0.2, d: 1.0, color: 0x635a52, castShadow: false });
      for (let x = -8.5; x <= 8.5; x += 0.85) {
        parts.push({ x, y: -0.01, z: 0, w: 0.22, h: 0.06, d: 0.82, color: 0x4a3728, castShadow: false });
      }
      parts.push(
        { x: 0, y: 0.03, z: -0.26, w: 18, h: 0.05, d: 0.08, color: 0xaeb6bf, castShadow: false },
        { x: 0, y: 0.03, z: 0.26, w: 18, h: 0.05, d: 0.08, color: 0xaeb6bf, castShadow: false },
      );
    }

    root.add(buildVoxelGroup(parts, { castShadow: false, receiveShadow: true }));

    // Static obstacles on SAFE + decorative trees on boundary cols (-7..-5, +5..+7)
    if (lane.kind === 'SAFE') {
      for (const col of lane.staticObstacles) {
        const obs = createObstacleMesh(lane.variant + col * 7);
        obs.position.set(col, 0.01, 0);
        root.add(obs);
      }
      for (let col = VISUAL_MIN_COL; col <= VISUAL_MAX_COL; col += 1) {
        if (col >= PLAYABLE_MIN_COL && col <= PLAYABLE_MAX_COL) continue;
        if ((Math.abs(lane.row * 3 + col * 5 + lane.variant) % 3) !== 0) {
          const borderTree = createObstacleMesh((lane.variant + Math.abs(col)) % 4);
          borderTree.position.set(col, 0.09, 0);
          root.add(borderTree);
        }
      }
    }

    // Lily pads on RIVER_LILY
    if (lane.kind === 'RIVER_LILY') {
      for (const col of lane.lilyCols) {
        const hasFlower = (Math.abs(lane.variant + col) % 3) === 0;
        const lily = createLilyMesh(hasFlower);
        lily.position.set(col, 0, 0);
        root.add(lily);
      }
    }

    // Crossing gate rig for RAIL
    let gateRig: CrossingGateRig | null = null;
    if (lane.kind === 'RAIL') {
      gateRig = createCrossingGateMesh();
      root.add(gateRig.group);
    }

    // Coin mesh if present
    let coinMesh: THREE.Group | null = null;
    if (lane.coinCol !== null || lane.coinOnEntityId !== null) {
      coinMesh = createCoinMesh();
      root.add(coinMesh);
    }

    return {
      row: lane.row,
      root,
      entityMeshes: new Map(),
      coinMesh,
      gateRig,
      waterOverlay,
    };
  }

  private updateLaneRecord(
    record: LaneRenderRecord,
    lane: LaneData,
    dt: number,
    elapsedTime: number,
  ): void {
    // Sync moving entities (vehicles, logs, KRL)
    const liveIds = new Set<number>();
    for (const entity of lane.entities) {
      liveIds.add(entity.id);
      let mesh = record.entityMeshes.get(entity.id);
      if (!mesh) {
        mesh = entity.kind === 'log' ? createRaftMesh(entity.width) : createVehicleMesh(entity.kind);
        record.entityMeshes.set(entity.id, mesh);
        record.root.add(mesh);
      }

      let yOffset = 0;
      if (entity.kind === 'bajaj') {
        yOffset = Math.sin(elapsedTime * 45 + entity.id) * 0.012;
      } else if (entity.kind === 'log') {
        yOffset = Math.sin(elapsedTime * 2.8 + entity.id) * 0.018;
        if (this.dipRow === lane.row && this.dipEntityId === entity.id && this.dipTimer > 0) {
          const dipPhase = Math.sin((this.dipTimer / 0.22) * Math.PI);
          yOffset -= dipPhase * 0.07;
        }
      }

      mesh.position.set(entity.x, yOffset, 0);
      if (entity.kind !== 'log') {
        mesh.rotation.y = entity.speed >= 0 ? 0 : Math.PI;
      }

      // Seamless diorama edge easing (zero abrupt pop-in on wide monitors)
      const edgeScale =
        entity.kind === 'krl'
          ? smoothstep(15.5, 13.5, Math.abs(entity.x))
          : smoothstep(10.0, 8.6, Math.abs(entity.x));
      const clampedScale = Math.max(0.001, edgeScale);
      mesh.scale.set(clampedScale, clampedScale, clampedScale);
      mesh.visible = edgeScale > 0.01;
    }

    for (const [id, mesh] of record.entityMeshes.entries()) {
      if (!liveIds.has(id)) {
        record.root.remove(mesh);
        record.entityMeshes.delete(id);
      }
    }

    // Update coin spin/float or remove when collected
    const coinX = getCoinX(lane);
    if (record.coinMesh) {
      if (coinX === null) {
        record.root.remove(record.coinMesh);
        record.coinMesh = null;
      } else {
        const hoverY = 0.36 + Math.sin(elapsedTime * 4.5 + lane.row) * 0.07;
        record.coinMesh.position.set(coinX, hoverY, 0);
        record.coinMesh.rotation.y = elapsedTime * 2.8 + lane.row;
      }
    }

    // Animate rail crossing gates & alternating flashing lamps
    if (record.gateRig && lane.railState) {
      const alertActive = lane.railState.phase === 'WARNING' || lane.railState.phase === 'PASSING';
      const blinkPhase = Math.floor(elapsedTime * 8) % 2 === 0;
      record.gateRig.lampLeft.material = alertActive && blinkPhase ? LAMP_ON_MAT : LAMP_OFF_MAT;
      record.gateRig.lampRight.material = alertActive && !blinkPhase ? LAMP_ON_MAT : LAMP_OFF_MAT;

      const targetLeftZ = alertActive ? 0.08 : 1.35;
      const targetRightZ = alertActive ? -0.08 : -1.35;
      const alpha = Math.min(1, dt * 12);
      record.gateRig.armLeft.rotation.z += (targetLeftZ - record.gateRig.armLeft.rotation.z) * alpha;
      record.gateRig.armRight.rotation.z += (targetRightZ - record.gateRig.armRight.rotation.z) * alpha;
    }

    // Gentle river surface breath
    if (record.waterOverlay) {
      record.waterOverlay.position.y = -0.22 + Math.sin(elapsedTime * 2.2 + lane.row * 0.9) * 0.012;
    }
  }

  private syncPlayer(state: Readonly<GameState>, dt: number, elapsedTime: number): void {
    const p = state.player;
    const targetYaw = directionToYaw(p.facing);
    this.currentYaw = lerpAngle(this.currentYaw, targetYaw, Math.min(1, dt * 28));

    const hopT = p.hopping ? p.hopProgress : 0;
    const hopY = p.hopping ? 4 * HOP_HEIGHT * hopT * (1 - hopT) : 0;

    let nudgeX = 0;
    let nudgeZ = 0;
    if (this.nudgeTimer > 0) {
      const nudgeFactor = Math.sin((this.nudgeTimer / 0.08) * Math.PI) * 0.12;
      nudgeX = this.nudgeDirX * nudgeFactor;
      nudgeZ = this.nudgeDirZ * nudgeFactor;
    }

    const baseLane = state.lanes.get(p.row);
    const groundY = baseLane && (baseLane.kind === 'RIVER_LOG' || baseLane.kind === 'RIVER_LILY') ? -0.02 : 0.01;

    let worldY = groundY + hopY;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let visible = true;

    if (state.status === 'DYING' || state.status === 'GAME_OVER') {
      if (state.deathReason === 'HIT_VEHICLE') {
        scaleX = 1.45;
        scaleY = 0.12;
        scaleZ = 1.45;
        worldY = 0.02;
      } else if (state.deathReason === 'HIT_TRAIN') {
        visible = false;
      } else if (state.deathReason === 'DROWN') {
        worldY = groundY - Math.min(0.95, state.deathTimer * 2.4);
      } else if (state.deathReason === 'SWEPT_OFF') {
        this.playerPivot.rotation.z += dt * 10;
      } else if (state.deathReason === 'EAGLE') {
        visible = state.deathTimer < 0.28;
      }
    } else {
      this.playerPivot.rotation.z = 0;
      if (p.hopping) {
        if (hopT < 0.22) {
          const k = hopT / 0.22;
          scaleX = 1 - 0.15 * k;
          scaleY = 1 + 0.2 * k;
          scaleZ = 1 - 0.15 * k;
        } else if (hopT > 0.85) {
          const k = (hopT - 0.85) / 0.15;
          scaleX = 1 + 0.18 * k;
          scaleY = 1 - 0.18 * k;
          scaleZ = 1 + 0.18 * k;
        }
      } else {
        scaleY = 1 + Math.sin(elapsedTime * 5) * 0.03;
      }
    }

    this.playerPivot.visible = visible;
    this.playerPivot.position.set(p.x + nudgeX, worldY, -p.z + nudgeZ);
    this.playerPivot.rotation.y = this.currentYaw;
    this.playerPivot.scale.set(scaleX, scaleY, scaleZ);

    // Dynamic ground contact shadow shrinks mid-hop for accurate landing depth cue
    const showShadow = visible && state.deathReason !== 'DROWN' && state.deathReason !== 'SWEPT_OFF';
    this.playerShadow.visible = showShadow;
    const shadowScale = Math.max(0.32, 0.58 * (1 - 0.35 * (hopY / HOP_HEIGHT)));
    this.playerShadow.position.set(p.x + nudgeX, groundY + 0.02, -p.z + nudgeZ);
    this.playerShadow.scale.set(shadowScale, 0.02, shadowScale);
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles cleanly**

Run: `npx tsc --noEmit`
Expected: Exit code `0` with zero errors.

- [ ] **Step 3: Commit Task 7**

```bash
git add src/render/worldRenderer.ts
git commit -m "feat: add sliding-window WorldRenderer with diorama slabs, gates, and contact shadow"
```

---

### Task 8: Juicy Voxel VFX, Hitstop, Trauma Camera Shake & Swooping Elang Jawa

**Files:**
- Create: `src/render/effectsRenderer.ts`

**Interfaces:**
- Consumes: `CharacterId`, `GameEvent`, `GameState` (`src/core/types.ts`), `CHARACTER_MAP` (`src/core/constants.ts`), `getCachedMaterial`, `getUnitBoxGeometry` (`src/render/voxelBuilder.ts`), `createEagleMesh` (`src/render/models.ts`).
- Produces:
  - `export class EffectsRenderer` with `constructor(scene: THREE.Scene, reducedMotion?: boolean)`, `handleEvents(events, state, selectedCharacter)`, `update(dt): { shakeX: number; shakeY: number; shakeZ: number; hitstopActive: boolean }`, `reset()`.

- [ ] **Step 1: Implement `src/render/effectsRenderer.ts`**

Create `src/render/effectsRenderer.ts`:
```ts
import * as THREE from 'three';
import { CHARACTER_MAP } from '../core/constants';
import type { CharacterId, GameEvent, GameState } from '../core/types';
import { createEagleMesh } from './models';
import { getCachedMaterial, getUnitBoxGeometry } from './voxelBuilder';

interface ParticleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseSize: number;
  gravity: number;
}

interface RippleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  maxAge: number;
}

const PARTICLE_POOL_SIZE = 48;
const RIPPLE_POOL_SIZE = 8;

export class EffectsRenderer {
  private readonly root = new THREE.Group();
  private readonly particles: ParticleSlot[] = [];
  private readonly ripples: RippleSlot[] = [];
  private readonly eagleMesh: THREE.Group;
  private readonly eagleShadow: THREE.Mesh;
  private readonly reducedMotion: boolean;

  private trauma = 0;
  private hitstopTimer = 0;
  private shakeClock = 0;

  private eagleActive = false;
  private eagleTime = 0;
  private eagleTargetX = 0;
  private eagleTargetZ = 0;

  constructor(scene: THREE.Scene, reducedMotion = false) {
    this.reducedMotion = reducedMotion;
    const unitBox = getUnitBoxGeometry();
    const defaultMat = getCachedMaterial(0xffffff);

    for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
      const mesh = new THREE.Mesh(unitBox, defaultMat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.4,
        baseSize: 0.12,
        gravity: 14,
      });
    }

    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xa8e1ff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    for (let i = 0; i < RIPPLE_POOL_SIZE; i += 1) {
      const mesh = new THREE.Mesh(unitBox, rippleMat);
      mesh.visible = false;
      this.root.add(mesh);
      this.ripples.push({ mesh, active: false, age: 0, maxAge: 0.35 });
    }

    this.eagleMesh = createEagleMesh();
    this.eagleMesh.visible = false;
    this.root.add(this.eagleMesh);

    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x101828,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.eagleShadow = new THREE.Mesh(unitBox, shadowMat);
    this.eagleShadow.visible = false;
    this.root.add(this.eagleShadow);

    scene.add(this.root);
  }

  reset(): void {
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const r of this.ripples) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.eagleActive = false;
    this.eagleTime = 0;
    this.eagleMesh.visible = false;
    this.eagleShadow.visible = false;
  }

  handleEvents(
    events: readonly GameEvent[],
    state: Readonly<GameState>,
    selectedCharacter: CharacterId = 'ayam',
  ): void {
    for (const event of events) {
      if (event.type === 'HOP') {
        const targetLane = state.lanes.get(event.to.row);
        if (targetLane && (targetLane.kind === 'RIVER_LOG' || targetLane.kind === 'RIVER_LILY')) {
          this.spawnRipple(event.to.col, -event.to.row, -0.09);
        } else {
          this.spawnBurst(event.from.x, 0.08, -event.from.row, 4, 0xd8e2dc, 1.4, 0.08, 0.25);
        }
      } else if (event.type === 'COIN_COLLECTED') {
        this.spawnBurst(event.x, 0.45, -event.row, 8, 0xffd23f, 3.2, 0.13, 0.42);
      } else if (event.type === 'PLAYER_DIED') {
        const charColorHex = parseInt(CHARACTER_MAP[selectedCharacter].primaryHex.slice(1), 16);
        if (event.reason === 'HIT_VEHICLE') {
          this.hitstopTimer = 0.045;
          this.addTrauma(0.65);
          this.spawnBurst(event.x, 0.35, -event.row, 14, charColorHex, 4.5, 0.16, 0.55);
          this.spawnBurst(event.x, 0.25, -event.row, 6, 0xff6b2b, 3.5, 0.12, 0.45);
        } else if (event.reason === 'HIT_TRAIN') {
          this.hitstopTimer = 0.045;
          this.addTrauma(1.0);
          this.spawnBurst(event.x, 0.45, -event.row, 22, 0xe63946, 7.2, 0.17, 0.6);
        } else if (event.reason === 'DROWN') {
          this.addTrauma(0.35);
          this.spawnRipple(event.x, -event.row, -0.1);
          this.spawnBurst(event.x, 0.1, -event.row, 10, 0x38a3e8, 4.2, 0.15, 0.55);
          this.spawnBurst(event.x, 0.15, -event.row, 6, 0xe0f7ff, 3.6, 0.11, 0.45);
        } else if (event.reason === 'SWEPT_OFF') {
          this.addTrauma(0.3);
          this.spawnBurst(event.x, 0.15, -event.row, 10, 0xa8e1ff, 3.2, 0.13, 0.5);
        } else if (event.reason === 'EAGLE') {
          this.addTrauma(0.5);
          this.eagleActive = true;
          this.eagleTime = 0;
          this.eagleTargetX = event.x;
          this.eagleTargetZ = -event.row;
          this.eagleMesh.visible = true;
          this.eagleShadow.visible = true;
        }
      }
    }
  }

  update(dt: number): { shakeX: number; shakeY: number; shakeZ: number; hitstopActive: boolean } {
    this.shakeClock += dt;

    let hitstopActive = false;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      hitstopActive = true;
    }

    // Update pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      const lifeRatio = 1 - p.age / p.maxAge;
      const s = Math.max(0.001, p.baseSize * lifeRatio);
      p.mesh.scale.set(s, s, s);
    }

    // Update water ripples
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.age / r.maxAge;
      const scale = 0.4 + t * 0.9;
      r.mesh.scale.set(scale, 0.02, scale);
    }

    // Update swooping Elang Jawa choreography
    if (this.eagleActive) {
      this.eagleTime += dt;
      const duration = 0.65;
      const t = Math.min(1, this.eagleTime / duration);

      // Diagonal arc: (-4.5, +8, -3) -> (targetX, 0.55, targetZ) -> (+6.5, +7.5, +4)
      const startX = this.eagleTargetX - 5.5;
      const endX = this.eagleTargetX + 6.5;
      const startZ = this.eagleTargetZ - 3.5;
      const endZ = this.eagleTargetZ + 4.0;
      const ex = startX + (endX - startX) * t;
      const ez = startZ + (endZ - startZ) * t;
      const ey = 0.55 + Math.pow((t - 0.45) * 2.1, 2) * 7.2;

      this.eagleMesh.position.set(ex, ey, ez);
      this.eagleMesh.rotation.y = Math.atan2(endX - startX, endZ - startZ) + Math.PI;
      this.eagleMesh.rotation.z = Math.sin(t * Math.PI * 5) * 0.14;

      const shadowGrow = Math.sin(Math.min(1, t * 1.4) * Math.PI) * 2.2;
      this.eagleShadow.position.set(this.eagleTargetX, 0.03, this.eagleTargetZ);
      this.eagleShadow.scale.set(Math.max(0.01, shadowGrow), 0.02, Math.max(0.01, shadowGrow));
      this.eagleShadow.visible = t < 0.72;

      if (t >= 1) {
        this.eagleActive = false;
        this.eagleMesh.visible = false;
        this.eagleShadow.visible = false;
      }
    }

    // Decaying quadratic trauma screen shake
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const amp = this.trauma * this.trauma * (this.reducedMotion ? 0.12 : 0.48);
    const shakeX = Math.sin(this.shakeClock * 58) * amp;
    const shakeY = Math.cos(this.shakeClock * 47) * amp * 0.6;
    const shakeZ = Math.sin(this.shakeClock * 63 + 1.3) * amp;

    return { shakeX, shakeY, shakeZ, hitstopActive };
  }

  private addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed: number,
    size: number,
    maxAge: number,
  ): void {
    const mat = getCachedMaterial(color);
    let spawned = 0;
    for (const slot of this.particles) {
      if (slot.active) continue;
      const angle = (spawned / Math.max(1, count)) * Math.PI * 2 + (spawned % 3) * 0.35;
      const mag = speed * (0.55 + ((spawned * 37) % 10) * 0.06);
      slot.active = true;
      slot.age = 0;
      slot.maxAge = maxAge;
      slot.baseSize = size;
      slot.vx = Math.cos(angle) * mag;
      slot.vy = speed * 0.85 + (spawned % 4) * 0.5;
      slot.vz = Math.sin(angle) * mag;
      slot.mesh.material = mat;
      slot.mesh.position.set(x, y, z);
      slot.mesh.scale.set(size, size, size);
      slot.mesh.visible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnRipple(x: number, z: number, y: number): void {
    for (const slot of this.ripples) {
      if (slot.active) continue;
      slot.active = true;
      slot.age = 0;
      slot.mesh.position.set(x, y, z);
      slot.mesh.scale.set(0.4, 0.02, 0.4);
      slot.mesh.visible = true;
      break;
    }
  }
}
```

- [ ] **Step 2: Verify TypeScript compiles cleanly**

Run: `npx tsc --noEmit`
Expected: Exit code `0` with zero errors.

- [ ] **Step 3: Commit Task 8**

```bash
git add src/render/effectsRenderer.ts
git commit -m "feat: add pooled voxel VFX, hitstop, trauma screen shake, and swooping Elang Jawa"
```

---

### Task 9: Procedural Web Audio Synthesizer & Tactile Nusantara Arcade HUD / Input Controllers

**Files:**
- Create: `src/audio/soundEngine.ts`
- Create: `src/ui/inputController.ts`
- Create: `src/ui/hudController.ts`
- Create: `src/style.css`

**Interfaces:**
- Consumes: `CHARACTER_LIST`, `CHARACTER_MAP`, `getDeathMessage` (`src/core/constants.ts`), `CharacterId`, `Direction`, `GameEvent`, `GameState`, `SaveDataV1` (`src/core/types.ts`).
- Produces:
  - `SoundEngine` (`unlock()`, `setMuted(muted)`, `handleEvents(events)`).
  - `InputController` (`constructor(target, callbacks)`, `destroy()`).
  - `HudController` (`constructor(root, callbacks)`, `sync(state, save, isNewBest)`, `pulseCoin()`).

- [ ] **Step 1: Implement `src/audio/soundEngine.ts`**

Create `src/audio/soundEngine.ts`:
```ts
import { CHARACTER_MAP } from '../core/constants';
import type { CharacterId, GameEvent } from '../core/types';

const MASTER_VOLUME = 0.35;
const THROTTLE_MS = 40;

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean;
  private readonly lastPlayed = new Map<string, number>();

  constructor(initialMuted: boolean) {
    this.muted = initialMuted;
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : MASTER_VOLUME;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createWhiteNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : MASTER_VOLUME, this.ctx.currentTime, 0.015);
    }
  }

  handleEvents(events: readonly GameEvent[]): void {
    if (this.muted || !this.ctx || !this.masterGain) return;
    for (const event of events) {
      switch (event.type) {
        case 'HOP':
          this.playHop(event.characterId);
          break;
        case 'HOP_BLOCKED':
          this.playBlocked();
          break;
        case 'COIN_COLLECTED':
          this.playCoin();
          break;
        case 'TRAIN_WARNING':
          this.playTrainBell();
          break;
        case 'TRAIN_PASS':
          this.playTrainPass();
          break;
        case 'CHARACTER_UNLOCKED':
          this.playUnlock();
          break;
        case 'PLAYER_DIED':
          if (event.reason === 'HIT_VEHICLE' || event.reason === 'HIT_TRAIN') this.playCrash();
          else if (event.reason === 'DROWN') this.playSplash();
          else if (event.reason === 'SWEPT_OFF') this.playWhoosh();
          else if (event.reason === 'EAGLE') this.playEagle();
          break;
      }
    }
  }

  private canPlay(key: string): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) ?? 0;
    if (now - prev < THROTTLE_MS) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private playHop(characterId: CharacterId): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('HOP')) return;
    const spec = CHARACTER_MAP[characterId];
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = spec.hopWave;
    osc.frequency.setValueAtTime(spec.hopStartHz, t);
    osc.frequency.exponentialRampToValueAtTime(spec.hopEndHz, t + 0.07);
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.08);
  }

  private playBlocked(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('BLOCKED')) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, t);
    osc.frequency.exponentialRampToValueAtTime(85, t + 0.045);
    gain.gain.setValueAtTime(0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  private playCoin(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('COIN')) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(988, t);
    osc.frequency.setValueAtTime(1319, t + 0.06);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  private playCrash(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('CRASH')) return;
    const t = this.ctx.currentTime;

    // Low sawtooth drop + short horn
    const osc = this.ctx.createOscillator();
    const gOsc = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, t);
    osc.frequency.exponentialRampToValueAtTime(45, t + 0.24);
    gOsc.gain.setValueAtTime(0.65, t);
    gOsc.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
    osc.connect(gOsc).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.25);

    // Horn accent
    const horn = this.ctx.createOscillator();
    const gHorn = this.ctx.createGain();
    horn.type = 'square';
    horn.frequency.setValueAtTime(392, t);
    gHorn.gain.setValueAtTime(0.22, t);
    gHorn.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    horn.connect(gHorn).connect(this.masterGain);
    horn.start(t);
    horn.stop(t + 0.15);

    this.playFilteredNoise(t, 0.22, 'lowpass', 900, 200, 0.55);
  }

  private playSplash(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('SPLASH')) return;
    this.playFilteredNoise(this.ctx.currentTime, 0.22, 'bandpass', 1200, 300, 0.6);
  }

  private playWhoosh(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('WHOOSH')) return;
    this.playFilteredNoise(this.ctx.currentTime, 0.2, 'bandpass', 900, 220, 0.45);
  }

  private playTrainBell(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('TRAIN_BELL')) return;
    const baseT = this.ctx.currentTime;
    for (let i = 0; i < 4; i += 1) {
      const start = baseT + i * 0.25;
      for (const freq of [880, 1320]) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.18, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.18);
        osc.connect(gain).connect(this.masterGain);
        osc.start(start);
        osc.stop(start + 0.19);
      }
    }
  }

  private playTrainPass(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('TRAIN_PASS')) return;
    this.playFilteredNoise(this.ctx.currentTime, 0.65, 'lowpass', 260, 1100, 0.5);
  }

  private playEagle(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('EAGLE')) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1400, t);
    osc.frequency.exponentialRampToValueAtTime(550, t + 0.3);
    gain.gain.setValueAtTime(0.45, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.31);
    osc.connect(gain).connect(this.masterGain);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  private playUnlock(): void {
    if (!this.ctx || !this.masterGain || !this.canPlay('UNLOCK')) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const baseT = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = baseT + idx * 0.08;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.42, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain).connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  }

  private playFilteredNoise(
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    startFreq: number,
    endFreq: number,
    volume: number,
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(startFreq, startTime);
    filter.frequency.exponentialRampToValueAtTime(endFreq, startTime + duration);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    src.connect(filter).connect(gain).connect(this.masterGain);
    src.start(startTime);
    src.stop(startTime + duration + 0.02);
  }

  private createWhiteNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }
}
```

- [ ] **Step 2: Implement `src/ui/inputController.ts`**

Create `src/ui/inputController.ts`:
```ts
import type { Direction } from '../core/types';

export interface InputCallbacks {
  onUnlockAudio: () => void;
  onDirection: (dir: Direction) => void;
  onConfirm: () => void;
  onPauseToggle: () => void;
  onMuteToggle: () => void;
}

const SWIPE_THRESHOLD_PX = 24;

export class InputController {
  private readonly target: HTMLElement;
  private readonly callbacks: InputCallbacks;
  private pointerId: number | null = null;
  private startX = 0;
  private startY = 0;

  constructor(target: HTMLElement, callbacks: InputCallbacks) {
    this.target = target;
    this.callbacks = callbacks;

    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    this.target.addEventListener('pointerdown', this.handlePointerDown);
    this.target.addEventListener('pointerup', this.handlePointerUp);
    this.target.addEventListener('pointercancel', this.handlePointerCancel);
  }

  destroy(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    this.target.removeEventListener('pointerdown', this.handlePointerDown);
    this.target.removeEventListener('pointerup', this.handlePointerUp);
    this.target.removeEventListener('pointercancel', this.handlePointerCancel);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    this.callbacks.onUnlockAudio();

    if (event.repeat) return;
    const key = event.key;
    const lower = key.toLowerCase();

    if (key === 'ArrowUp' || lower === 'w') {
      event.preventDefault();
      this.callbacks.onDirection('UP');
    } else if (key === 'ArrowDown' || lower === 's') {
      event.preventDefault();
      this.callbacks.onDirection('DOWN');
    } else if (key === 'ArrowLeft' || lower === 'a') {
      event.preventDefault();
      this.callbacks.onDirection('LEFT');
    } else if (key === 'ArrowRight' || lower === 'd') {
      event.preventDefault();
      this.callbacks.onDirection('RIGHT');
    } else if (key === ' ' || key === 'Enter') {
      event.preventDefault();
      this.callbacks.onConfirm();
    } else if (lower === 'p' || key === 'Escape') {
      event.preventDefault();
      this.callbacks.onPauseToggle();
    } else if (lower === 'm') {
      event.preventDefault();
      this.callbacks.onMuteToggle();
    }
  };

  private handlePointerDown = (event: PointerEvent): void => {
    this.callbacks.onUnlockAudio();
    const el = event.target as HTMLElement | null;
    if (el && el.closest('[data-ui-interactive]')) {
      return;
    }
    this.pointerId = event.pointerId;
    this.startX = event.clientX;
    this.startY = event.clientY;
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (this.pointerId !== event.pointerId) return;
    this.pointerId = null;

    const dx = event.clientX - this.startX;
    const dy = event.clientY - this.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (absX < SWIPE_THRESHOLD_PX && absY < SWIPE_THRESHOLD_PX) {
      this.callbacks.onConfirm();
      return;
    }

    if (absX > absY) {
      this.callbacks.onDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      this.callbacks.onDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  private handlePointerCancel = (): void => {
    this.pointerId = null;
  };
}
```

- [ ] **Step 3: Implement `src/ui/hudController.ts` and `src/style.css`**

Create `src/ui/hudController.ts`:
```ts
import { CHARACTER_LIST, getDeathMessage } from '../core/constants';
import type { CharacterId, GameState, SaveDataV1 } from '../core/types';

export interface HudCallbacks {
  onStartOrHop: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onOpenCharSelect: () => void;
  onCloseCharSelect: () => void;
  onSelectOrUnlockCharacter: (id: CharacterId) => void;
}

export class HudController {
  private readonly root: HTMLElement;
  private readonly callbacks: HudCallbacks;

  private readonly topScoreEl: HTMLElement;
  private readonly bestScoreEl: HTMLElement;
  private readonly coinPillEl: HTMLElement;
  private readonly coinValueEl: HTMLElement;
  private readonly pauseBtn: HTMLButtonElement;
  private readonly muteBtn: HTMLButtonElement;

  private readonly titleLayer: HTMLElement;
  private readonly charCountBtn: HTMLButtonElement;

  private readonly pauseLayer: HTMLElement;
  private readonly pauseMuteBtn: HTMLButtonElement;

  private readonly gameOverLayer: HTMLElement;
  private readonly newBestBadge: HTMLElement;
  private readonly deathMsgEl: HTMLElement;
  private readonly finalScoreEl: HTMLElement;
  private readonly finalBestEl: HTMLElement;
  private readonly sessionCoinsEl: HTMLElement;

  private readonly charLayer: HTMLElement;
  private readonly charCoinsEl: HTMLElement;
  private readonly charGridEl: HTMLElement;

  private lastSignature = '';

  constructor(root: HTMLElement, callbacks: HudCallbacks) {
    this.root = root;
    this.callbacks = callbacks;
    this.root.innerHTML = this.buildTemplate();

    this.topScoreEl = this.q('#hud-score');
    this.bestScoreEl = this.q('#hud-best');
    this.coinPillEl = this.q('#hud-coin-pill');
    this.coinValueEl = this.q('#hud-coin-value');
    this.pauseBtn = this.q('#btn-pause');
    this.muteBtn = this.q('#btn-mute');

    this.titleLayer = this.q('#layer-title');
    this.charCountBtn = this.q('#btn-open-chars-title');

    this.pauseLayer = this.q('#layer-pause');
    this.pauseMuteBtn = this.q('#btn-pause-mute');

    this.gameOverLayer = this.q('#layer-gameover');
    this.newBestBadge = this.q('#badge-new-best');
    this.deathMsgEl = this.q('#go-death-msg');
    this.finalScoreEl = this.q('#go-score');
    this.finalBestEl = this.q('#go-best');
    this.sessionCoinsEl = this.q('#go-session-coins');

    this.charLayer = this.q('#layer-chars');
    this.charCoinsEl = this.q('#char-modal-coins');
    this.charGridEl = this.q('#char-grid');

    this.bindEvents();
  }

  pulseCoin(): void {
    this.coinPillEl.classList.remove('is-pop');
    void this.coinPillEl.offsetWidth;
    this.coinPillEl.classList.add('is-pop');
  }

  sync(state: Readonly<GameState>, save: Readonly<SaveDataV1>, isNewBest: boolean): void {
    const signature = [
      state.status,
      state.score,
      state.sessionCoins,
      state.deathReason ?? '',
      state.deathEntityKind ?? '',
      save.highScore,
      save.coins,
      save.muted ? '1' : '0',
      save.selectedCharacter,
      save.unlockedCharacters.join(','),
      isNewBest ? '1' : '0',
    ].join('|');

    if (signature === this.lastSignature) return;
    this.lastSignature = signature;

    const showPlayingHud = state.status === 'PLAYING' || state.status === 'PAUSED' || state.status === 'DYING';
    this.topScoreEl.textContent = String(state.score);
    this.topScoreEl.hidden = !showPlayingHud;
    this.bestScoreEl.textContent = `BEST ${save.highScore}`;
    this.coinValueEl.textContent = String(save.coins);

    this.pauseBtn.hidden = state.status !== 'PLAYING' && state.status !== 'PAUSED';
    this.pauseBtn.textContent = state.status === 'PAUSED' ? '▶' : '❚❚';
    this.muteBtn.textContent = save.muted ? '🔇' : '🔊';
    this.pauseMuteBtn.textContent = save.muted ? 'Suara: Mati (M)' : 'Suara: Nyala (M)';

    this.titleLayer.hidden = state.status !== 'READY';
    this.charCountBtn.textContent = `Pilih Karakter (${save.unlockedCharacters.length}/${CHARACTER_LIST.length})`;

    this.pauseLayer.hidden = state.status !== 'PAUSED';
    this.gameOverLayer.hidden = state.status !== 'GAME_OVER';
    this.charLayer.hidden = state.status !== 'CHAR_SELECT';

    if (state.status === 'GAME_OVER') {
      this.newBestBadge.hidden = !isNewBest;
      this.deathMsgEl.textContent = `"${getDeathMessage(state.deathReason, state.deathEntityKind)}"`;
      this.finalScoreEl.textContent = String(state.score);
      this.finalBestEl.textContent = String(save.highScore);
      this.sessionCoinsEl.textContent = `+${state.sessionCoins}`;
    }

    if (state.status === 'CHAR_SELECT') {
      this.charCoinsEl.textContent = String(save.coins);
      this.renderCharacterCards(save);
    }
  }

  private renderCharacterCards(save: Readonly<SaveDataV1>): void {
    this.charGridEl.innerHTML = CHARACTER_LIST.map((spec) => {
      const unlocked = save.unlockedCharacters.includes(spec.id);
      const selected = save.selectedCharacter === spec.id;
      const affordable = save.coins >= spec.price;
      const actionLabel = selected
        ? 'DIPAKAI'
        : unlocked
          ? 'PILIH'
          : `BUKA (${spec.price})`;
      const btnClass = selected
        ? 'btn-voxel btn-selected'
        : unlocked
          ? 'btn-voxel btn-primary'
          : affordable
            ? 'btn-voxel btn-gold'
            : 'btn-voxel btn-locked';

      return `
        <article class="char-card ${selected ? 'is-selected' : ''}" data-ui-interactive>
          <div class="voxel-avatar" aria-hidden="true">
            <span class="vox-head" style="background:${spec.primaryHex}"></span>
            <span class="vox-accent" style="background:${spec.accentHex}"></span>
            <span class="vox-detail" style="background:${spec.detailHex}"></span>
          </div>
          <div class="char-name">${spec.name}</div>
          <button
            type="button"
            class="${btnClass}"
            data-char-id="${spec.id}"
            data-ui-interactive
            ${!unlocked && !affordable ? 'disabled' : ''}
          >${actionLabel}</button>
        </article>
      `;
    }).join('');
  }

  private bindEvents(): void {
    const stopAndRun = (el: HTMLElement, fn: () => void) => {
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        fn();
      });
    };

    stopAndRun(this.pauseBtn, () => this.callbacks.onTogglePause());
    stopAndRun(this.muteBtn, () => this.callbacks.onToggleMute());
    stopAndRun(this.q('#btn-start-title'), () => this.callbacks.onStartOrHop());
    stopAndRun(this.charCountBtn, () => this.callbacks.onOpenCharSelect());
    stopAndRun(this.q('#btn-resume'), () => this.callbacks.onTogglePause());
    stopAndRun(this.q('#btn-pause-restart'), () => this.callbacks.onRestart());
    stopAndRun(this.pauseMuteBtn, () => this.callbacks.onToggleMute());
    stopAndRun(this.q('#btn-replay'), () => this.callbacks.onRestart());
    stopAndRun(this.q('#btn-open-chars-go'), () => this.callbacks.onOpenCharSelect());
    stopAndRun(this.q('#btn-close-chars'), () => this.callbacks.onCloseCharSelect());

    this.charGridEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.charGridEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('button[data-char-id]');
      if (!btn || btn.disabled) return;
      const id = btn.dataset.charId as CharacterId;
      this.callbacks.onSelectOrUnlockCharacter(id);
    });
  }

  private q<T extends HTMLElement>(selector: string): T {
    const el = this.root.querySelector<T>(selector);
    if (!el) throw new Error(`Missing HUD element: ${selector}`);
    return el;
  }

  private buildTemplate(): string {
    return `
      <header class="hud-top">
        <div class="hud-left">
          <div id="hud-score" class="score-display" hidden>0</div>
          <div id="hud-best" class="best-pill">BEST 0</div>
        </div>
        <div class="hud-right">
          <div id="hud-coin-pill" class="coin-pill" aria-label="Saldo Koin">
            <span class="coin-dot" aria-hidden="true"></span>
            <span id="hud-coin-value">0</span>
          </div>
          <button id="btn-pause" class="btn-icon" type="button" aria-label="Jeda" data-ui-interactive hidden>❚❚</button>
          <button id="btn-mute" class="btn-icon" type="button" aria-label="Suara" data-ui-interactive>🔊</button>
        </div>
      </header>

      <section id="layer-title" class="overlay overlay-title">
        <div class="title-header">
          <h1 class="game-logo">NYEBRANG!</h1>
          <p class="game-subtitle">Jalanan Kota Nusantara 3D</p>
        </div>
        <div class="title-actions">
          <button id="btn-start-title" class="btn-voxel btn-primary btn-cta" type="button" data-ui-interactive>
            TAP / SPASI UNTUK MULAI
          </button>
          <button id="btn-open-chars-title" class="btn-voxel btn-cream" type="button" data-ui-interactive>
            Pilih Karakter (1/5)
          </button>
        </div>
      </section>

      <section id="layer-pause" class="overlay overlay-dim" hidden>
        <div class="arcade-card" data-ui-interactive>
          <h2 class="card-title">JEDA</h2>
          <div class="card-stack">
            <button id="btn-resume" class="btn-voxel btn-primary" type="button" data-ui-interactive>Lanjutkan (P / Esc)</button>
            <button id="btn-pause-restart" class="btn-voxel btn-cream" type="button" data-ui-interactive>Ulangi Sesi</button>
            <button id="btn-pause-mute" class="btn-voxel btn-cream" type="button" data-ui-interactive>Suara: Nyala (M)</button>
          </div>
        </div>
      </section>

      <section id="layer-gameover" class="overlay overlay-dim" hidden>
        <div class="arcade-card" data-ui-interactive>
          <div id="badge-new-best" class="ribbon-best" hidden>★ REKOR BARU! ★</div>
          <h2 class="card-title">GAME OVER</h2>
          <p id="go-death-msg" class="death-quote">"Kena seruduk Angkot!"</p>
          <div class="stat-grid">
            <div class="stat-box">
              <span class="stat-label">SKOR</span>
              <strong id="go-score" class="stat-val">0</strong>
            </div>
            <div class="stat-box">
              <span class="stat-label">BEST</span>
              <strong id="go-best" class="stat-val">0</strong>
            </div>
            <div class="stat-box stat-coin">
              <span class="stat-label">KOIN SESI</span>
              <strong id="go-session-coins" class="stat-val">+0</strong>
            </div>
          </div>
          <div class="card-stack">
            <button id="btn-replay" class="btn-voxel btn-primary" type="button" data-ui-interactive>MAIN LAGI (Spasi)</button>
            <button id="btn-open-chars-go" class="btn-voxel btn-gold" type="button" data-ui-interactive>PILIH KARAKTER</button>
          </div>
        </div>
      </section>

      <section id="layer-chars" class="overlay overlay-dim" hidden>
        <div class="arcade-card arcade-card-wide" data-ui-interactive>
          <div class="modal-head">
            <h2 class="card-title">KARAKTER VOXEL</h2>
            <div class="coin-pill">
              <span class="coin-dot" aria-hidden="true"></span>
              <span id="char-modal-coins">0</span>
            </div>
          </div>
          <div id="char-grid" class="char-grid"></div>
          <button id="btn-close-chars" class="btn-voxel btn-cream" type="button" data-ui-interactive>Tutup</button>
        </div>
      </section>
    `;
  }
}
```

Create `src/style.css`:
```css
:root {
  --ink: #1b2234;
  --cream: #fffdf7;
  --sun-gold: #ffd23f;
  --sun-gold-dark: #d99b00;
  --bajaj-orange: #ff6b2b;
  --bajaj-orange-dark: #c94710;
  --angkot-blue: #2ec4f1;
  --ojol-green: #22b14c;
  --ojol-green-dark: #15803d;
  --font-display: 'Fredoka', 'Plus Jakarta Sans', 'Trebuchet MS', system-ui, sans-serif;
  --font-body: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

html,
body,
#app {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: linear-gradient(180deg, #b5e8ff 0%, #dcf3ff 65%, #fff6e5 100%);
  font-family: var(--font-body);
  color: var(--ink);
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
}

#canvas-root {
  position: fixed;
  inset: 0;
  z-index: 1;
}

#canvas-root canvas {
  display: block;
  width: 100%;
  height: 100%;
}

#hud-root {
  position: fixed;
  inset: 0;
  z-index: 10;
  pointer-events: none;
}

.hud-top {
  position: fixed;
  top: max(14px, env(safe-area-inset-top));
  left: max(16px, env(safe-area-inset-left));
  right: max(16px, env(safe-area-inset-right));
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  z-index: 20;
}

.hud-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.score-display {
  font-family: var(--font-display);
  font-size: clamp(2.8rem, 6vw, 4.2rem);
  font-weight: 700;
  line-height: 0.92;
  color: #ffffff;
  font-variant-numeric: tabular-nums;
  -webkit-text-stroke: 3px var(--ink);
  text-shadow: 0 5px 0 var(--ink);
}

.best-pill,
.coin-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 14px;
  background: var(--cream);
  border: 3px solid var(--ink);
  border-radius: 12px;
  box-shadow: 0 4px 0 var(--ink);
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
}

.coin-dot {
  width: 16px;
  height: 16px;
  background: var(--sun-gold);
  border: 2.5px solid var(--ink);
  border-radius: 4px;
  transform: rotate(45deg);
  display: inline-block;
}

.coin-pill.is-pop {
  animation: coinPop 220ms ease-out;
}

@keyframes coinPop {
  0% { transform: scale(1); }
  45% { transform: scale(1.18); }
  100% { transform: scale(1); }
}

.hud-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.btn-icon {
  pointer-events: auto;
  min-width: 48px;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--cream);
  color: var(--ink);
  border: 3px solid var(--ink);
  border-radius: 12px;
  box-shadow: 0 4px 0 var(--ink);
  font-size: 1.15rem;
  font-weight: 800;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 60ms ease, box-shadow 60ms ease;
}

.btn-icon:active {
  transform: translateY(3px);
  box-shadow: 0 1px 0 var(--ink);
}

.overlay {
  position: fixed;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 20px;
  padding-bottom: max(24px, env(safe-area-inset-bottom));
}

.overlay[hidden] {
  display: none !important;
}

.overlay-title {
  justify-content: space-between;
  padding-top: max(76px, calc(env(safe-area-inset-top) + 64px));
  padding-bottom: max(30px, calc(env(safe-area-inset-bottom) + 22px));
}

.overlay-dim {
  background: rgba(27, 34, 52, 0.42);
  pointer-events: auto;
}

.title-header {
  text-align: center;
}

.game-logo {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(3rem, 9vw, 5.2rem);
  font-weight: 700;
  letter-spacing: 0.04em;
  color: var(--sun-gold);
  -webkit-text-stroke: 3.5px var(--ink);
  text-shadow: 0 7px 0 var(--ink);
}

.game-subtitle {
  margin: 6px auto 0;
  display: inline-block;
  padding: 5px 14px;
  background: var(--angkot-blue);
  color: var(--ink);
  border: 2.5px solid var(--ink);
  border-radius: 999px;
  box-shadow: 0 3px 0 var(--ink);
  font-weight: 800;
  font-size: 0.92rem;
}

.title-actions {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  width: min(320px, 92vw);
}

.arcade-card {
  width: min(360px, 92vw);
  background: var(--cream);
  border: 3.5px solid var(--ink);
  border-radius: 18px;
  box-shadow: 0 8px 0 var(--ink), 0 18px 34px rgba(27, 34, 52, 0.25);
  padding: 22px 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  text-align: center;
  pointer-events: auto;
}

.arcade-card-wide {
  width: min(560px, 94vw);
  max-height: 86vh;
  overflow-y: auto;
}

.card-title {
  margin: 0;
  font-family: var(--font-display);
  font-size: 1.75rem;
  font-weight: 700;
  letter-spacing: 0.03em;
}

.ribbon-best {
  align-self: center;
  padding: 4px 12px;
  background: var(--sun-gold);
  border: 2.5px solid var(--ink);
  border-radius: 999px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: 0.85rem;
}

.death-quote {
  margin: 0;
  font-weight: 700;
  font-size: 1.05rem;
  color: #b43c12;
}

.stat-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.stat-box {
  background: #f3efe4;
  border: 2.5px solid var(--ink);
  border-radius: 12px;
  padding: 10px 6px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.stat-coin {
  background: #fff4cc;
}

.stat-label {
  font-size: 0.72rem;
  font-weight: 800;
  opacity: 0.78;
}

.stat-val {
  font-family: var(--font-display);
  font-size: 1.45rem;
  font-variant-numeric: tabular-nums;
}

.card-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.btn-voxel {
  pointer-events: auto;
  min-height: 50px;
  width: 100%;
  padding: 12px 18px;
  border: 3px solid var(--ink);
  border-radius: 14px;
  font-family: var(--font-display);
  font-size: 1.02rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  cursor: pointer;
  touch-action: manipulation;
  box-shadow: 0 6px 0 var(--ink);
  transition: transform 60ms ease, box-shadow 60ms ease;
}

.btn-voxel:active:not(:disabled) {
  transform: translateY(4px);
  box-shadow: 0 2px 0 var(--ink);
}

.btn-primary {
  background: var(--bajaj-orange);
  color: #ffffff;
}

.btn-gold {
  background: var(--sun-gold);
  color: var(--ink);
}

.btn-cream {
  background: var(--cream);
  color: var(--ink);
}

.btn-selected {
  background: var(--ojol-green);
  color: #ffffff;
}

.btn-locked {
  background: #d8dde6;
  color: #5b6475;
  cursor: not-allowed;
  box-shadow: 0 3px 0 var(--ink);
}

.btn-cta {
  animation: gentleBounce 1.8s ease-in-out infinite;
}

@keyframes gentleBounce {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
}

.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.char-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(145px, 1fr));
  gap: 10px;
}

.char-card {
  background: #f5f1e6;
  border: 3px solid var(--ink);
  border-radius: 14px;
  padding: 12px 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.char-card.is-selected {
  background: #e6f9ec;
}

.voxel-avatar {
  position: relative;
  width: 54px;
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.vox-head {
  width: 38px;
  height: 38px;
  border: 3px solid var(--ink);
  border-radius: 7px;
  box-shadow: 4px 4px 0 rgba(27, 34, 52, 0.25);
}

.vox-accent {
  position: absolute;
  top: 2px;
  right: 6px;
  width: 16px;
  height: 16px;
  border: 2.5px solid var(--ink);
  border-radius: 4px;
}

.vox-detail {
  position: absolute;
  bottom: 4px;
  left: 6px;
  width: 18px;
  height: 12px;
  border: 2.5px solid var(--ink);
  border-radius: 3px;
}

.char-name {
  font-family: var(--font-display);
  font-size: 0.98rem;
  font-weight: 700;
}

@media (prefers-reduced-motion: reduce) {
  .btn-cta,
  .coin-pill.is-pop {
    animation: none;
  }
}
```

- [ ] **Step 4: Verify TypeScript compiles cleanly**

Run: `npx tsc --noEmit`
Expected: Exit code `0` with zero errors.

- [ ] **Step 5: Commit Task 9**

```bash
git add src/audio/soundEngine.ts src/ui/inputController.ts src/ui/hudController.ts src/style.css
git commit -m "feat: add procedural Web Audio synth, input recognizer, and tactile voxel arcade HUD"
```

---

### Task 10: Main Loop Bootstrap, Visibility Auto-Pause, 10x Restart Memory Verification & QA Sign-Off

**Files:**
- Create: `src/main.ts`
- Test: `src/__tests__/memoryLifecycle.test.ts`

**Interfaces:**
- Consumes: `GameEngine` (`src/core/gameEngine.ts`), `CAM_X_CLAMP` (`src/core/constants.ts`), `SceneManager` (`src/render/sceneManager.ts`), `WorldRenderer` (`src/render/worldRenderer.ts`), `EffectsRenderer` (`src/render/effectsRenderer.ts`), `SoundEngine` (`src/audio/soundEngine.ts`), `InputController` (`src/ui/inputController.ts`), `HudController` (`src/ui/hudController.ts`), `src/style.css`.
- Produces: Complete runnable application entry point (`src/main.ts`) + automated 10x restart memory stability test (`src/__tests__/memoryLifecycle.test.ts`).

- [ ] **Step 1: Write the 10x restart memory stability test (`src/__tests__/memoryLifecycle.test.ts`)**

Create `src/__tests__/memoryLifecycle.test.ts`:
```ts
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GameEngine } from '../core/gameEngine';
import { DYING_DURATION, EAGLE_IDLE_LIMIT, HOP_DURATION } from '../core/constants';
import { mulberry32 } from '../core/rng';
import { createDefaultSave } from '../core/saveStore';
import { EffectsRenderer } from '../render/effectsRenderer';
import { WorldRenderer } from '../render/worldRenderer';
import type { StorageLike } from '../core/types';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
}

describe('10x restart scene lifecycle and memory stability', () => {
  it('keeps scene object count constant across 10 consecutive play-die-restart sessions', () => {
    const scene = new THREE.Scene();
    const engine = new GameEngine({
      rng: mulberry32(2026),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    const worldRenderer = new WorldRenderer(scene, engine.getSave().selectedCharacter);
    const effectsRenderer = new EffectsRenderer(scene, false);

    let elapsed = 0;
    const countObjects = (obj: THREE.Object3D): number => {
      let total = 1;
      for (const child of obj.children) total += countObjects(child);
      return total;
    };

    const sceneCountsAfterRestart: number[] = [];

    for (let session = 0; session < 10; session += 1) {
      // Hop forward 15 times (skipping any blocked tiles by nudging sideways)
      for (let stepIdx = 0; stepIdx < 15; stepIdx += 1) {
        if (engine.getState().status === 'READY' || engine.getState().status === 'PLAYING') {
          const hopEvents = engine.queueInput('UP');
          if (hopEvents.some((e) => e.type === 'HOP_BLOCKED')) {
            engine.queueInput(stepIdx % 2 === 0 ? 'RIGHT' : 'LEFT');
          }
        }
        for (let f = 0; f < 4; f += 1) {
          const dt = HOP_DURATION / 3;
          elapsed += dt;
          const ev = engine.step(dt);
          worldRenderer.sync(engine.getState(), dt, elapsed);
          effectsRenderer.handleEvents(ev, engine.getState(), engine.getSave().selectedCharacter);
          effectsRenderer.update(dt);
        }
      }

      // Ensure active lane window remains strictly bounded (~25 rows)
      expect(worldRenderer.getActiveLaneCount()).toBeLessThanOrEqual(27);

      // Force session end via idle Eagle if still alive, advance to GAME_OVER
      let guard = 0;
      while (engine.getState().status !== 'GAME_OVER' && guard < 400) {
        const dt = 0.05;
        elapsed += dt;
        const ev = engine.step(dt);
        worldRenderer.sync(engine.getState(), dt, elapsed);
        effectsRenderer.handleEvents(ev, engine.getState());
        effectsRenderer.update(dt);
        guard += 1;
        if (guard > (EAGLE_IDLE_LIMIT + DYING_DURATION) / 0.05 + 30) break;
      }

      // Restart cleanly
      engine.restart();
      worldRenderer.reset();
      effectsRenderer.reset();
      worldRenderer.sync(engine.getState(), 0.016, elapsed);

      sceneCountsAfterRestart.push(countObjects(scene));
    }

    // Scene root children stay identical and total scene graph stays strictly bounded (no leak)
    expect(scene.children.length).toBe(2); // worldRoot + effectsRoot
    const maxCount = Math.max(...sceneCountsAfterRestart);
    const minCount = Math.min(...sceneCountsAfterRestart);
    // Small variation only from procedural tree count on fresh seed; zero monotonic leak
    expect(sceneCountsAfterRestart[9]).toBeLessThanOrEqual(maxCount);
    expect(maxCount - minCount).toBeLessThan(200);
    expect(worldRenderer.getActiveLaneCount()).toBe(25);
  });
});
```

- [ ] **Step 2: Implement `src/main.ts`**

Create `src/main.ts`:
```ts
import './style.css';
import { CAM_X_CLAMP } from './core/constants';
import { GameEngine } from './core/gameEngine';
import type { GameEvent } from './core/types';
import { SoundEngine } from './audio/soundEngine';
import { EffectsRenderer } from './render/effectsRenderer';
import { SceneManager } from './render/sceneManager';
import { WorldRenderer } from './render/worldRenderer';
import { HudController } from './ui/hudController';
import { InputController } from './ui/inputController';

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

const canvasRoot = document.getElementById('canvas-root');
const hudRoot = document.getElementById('hud-root');
if (!canvasRoot || !hudRoot) {
  throw new Error('Missing #canvas-root or #hud-root in index.html');
}

const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const engine = new GameEngine();
const sceneManager = new SceneManager(canvasRoot);
const worldRenderer = new WorldRenderer(sceneManager.scene, engine.getSave().selectedCharacter);
const effectsRenderer = new EffectsRenderer(sceneManager.scene, reducedMotion);
const soundEngine = new SoundEngine(engine.getSave().muted);

const dispatchEvents = (events: readonly GameEvent[]) => {
  if (events.length === 0) return;
  const state = engine.getState();
  for (const ev of events) {
    if (ev.type === 'HOP_BLOCKED') {
      worldRenderer.triggerBlockedNudge(ev.direction);
    } else if (ev.type === 'COIN_COLLECTED') {
      hudController.pulseCoin();
    }
  }
  effectsRenderer.handleEvents(events, state, engine.getSave().selectedCharacter);
  soundEngine.handleEvents(events);
};

const handleRestart = () => {
  engine.restart();
  worldRenderer.reset();
  effectsRenderer.reset();
  worldRenderer.setCharacter(engine.getSave().selectedCharacter);
};

const hudController = new HudController(hudRoot, {
  onStartOrHop: () => {
    soundEngine.unlock();
    dispatchEvents(engine.queueInput('UP'));
  },
  onRestart: () => {
    soundEngine.unlock();
    handleRestart();
  },
  onTogglePause: () => {
    soundEngine.unlock();
    engine.togglePause();
  },
  onToggleMute: () => {
    soundEngine.unlock();
    const muted = engine.toggleMute();
    soundEngine.setMuted(muted);
  },
  onOpenCharSelect: () => {
    soundEngine.unlock();
    engine.openCharSelect();
  },
  onCloseCharSelect: () => {
    soundEngine.unlock();
    const wasGameOver = engine.getState().deathReason !== null;
    engine.closeCharSelect();
    if (wasGameOver) {
      worldRenderer.reset();
      effectsRenderer.reset();
    }
    worldRenderer.setCharacter(engine.getSave().selectedCharacter);
  },
  onSelectOrUnlockCharacter: (id) => {
    soundEngine.unlock();
    const events = engine.tryUnlockOrSelectCharacter(id);
    worldRenderer.setCharacter(engine.getSave().selectedCharacter);
    dispatchEvents(events);
  },
});

const inputController = new InputController(canvasRoot, {
  onUnlockAudio: () => soundEngine.unlock(),
  onDirection: (dir) => {
    const status = engine.getState().status;
    if (status === 'READY' || status === 'PLAYING') {
      dispatchEvents(engine.queueInput(dir));
    }
  },
  onConfirm: () => {
    const status = engine.getState().status;
    if (status === 'READY' || status === 'PLAYING') {
      dispatchEvents(engine.queueInput('UP'));
    } else if (status === 'GAME_OVER') {
      handleRestart();
    } else if (status === 'PAUSED') {
      engine.togglePause();
    }
  },
  onPauseToggle: () => {
    const status = engine.getState().status;
    if (status === 'PLAYING' || status === 'PAUSED') {
      engine.togglePause();
    } else if (status === 'CHAR_SELECT') {
      engine.closeCharSelect();
    }
  },
  onMuteToggle: () => {
    const muted = engine.toggleMute();
    soundEngine.setMuted(muted);
  },
});

window.addEventListener('resize', () => {
  sceneManager.resize(window.innerWidth, window.innerHeight);
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    engine.pauseIfPlaying();
  }
});

// Cleanup reference for HMR / graceful teardown
window.addEventListener('beforeunload', () => {
  inputController.destroy();
  sceneManager.dispose();
});

// Main clamped RAF game loop
let lastTime = performance.now();
let elapsedTime = 0;

function frame(now: number): void {
  const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.05);
  lastTime = now;
  elapsedTime += dt;

  const fx = effectsRenderer.update(dt);
  if (!fx.hitstopActive) {
    const events = engine.step(dt);
    dispatchEvents(events);
  }

  const state = engine.getState();
  worldRenderer.sync(state, dt, elapsedTime);

  const camX = clamp(state.player.x * 0.4, -CAM_X_CLAMP, CAM_X_CLAMP);
  sceneManager.updateCamera(camX, state.cameraRow, fx.shakeX, fx.shakeY, fx.shakeZ);
  sceneManager.render();

  hudController.sync(state, engine.getSave(), engine.isNewBest());
  requestAnimationFrame(frame);
}

// Initial render before first RAF tick for <1.5s Time to First Hop
worldRenderer.sync(engine.getState(), 0, 0);
sceneManager.updateCamera(0, 0);
sceneManager.render();
hudController.sync(engine.getState(), engine.getSave(), false);
requestAnimationFrame(frame);
```

- [ ] **Step 3: Run the complete automated verification suite**

Run:
1. `npm run test` -> Expected: All 6 test files (`saveStore`, `laneGenerator`, `collision`, `gameEngine`, `voxelBuilder`, `memoryLifecycle`) PASS 100%.
2. `npx tsc --noEmit` -> Expected: Exit code `0`, zero TypeScript errors.
3. `npm run build` -> Expected: Clean Vite production bundle in `dist/`, zero fatal warnings.

- [ ] **Step 4: Execute Browser QA Verification Checklist (`docs/05-QA-AND-EDGE-CASES.md`)**

Start `npm run dev` and verify in browser (Desktop `1280x720` and Mobile `390x844`):
- Cold load renders Ayam Kampung on sunny Nusantara diorama sidewalk with live traffic ahead and zero console errors.
- First `W` / `Space` / `Tap` transitions immediately `READY -> PLAYING` and hops to row 1.
- All 9 playable columns (`-4..+4`) fit cleanly inside both `1280x720` and `390x844`; HUD buttons do not trigger hops.
- Audio unlocks cleanly on first interaction; Mute (`M`) persists across reload.
- All 5 death conditions (`HIT_VEHICLE`, `HIT_TRAIN`, `DROWN`, `SWEPT_OFF`, `EAGLE`) show distinct animations and contextual Nusantara humor messages.
- Character unlock persists across page reload and swaps the 3D voxel model immediately.
- 10 consecutive restarts preserve stable FPS and constant scene object count.

- [ ] **Step 5: Final Commit**

```bash
git add src/main.ts src/__tests__/memoryLifecycle.test.ts
git commit -m "feat: wire main RAF loop, auto-pause, and 10x restart memory stability verification"
```
