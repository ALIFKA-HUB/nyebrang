# 04 — Technical Architecture: **Nyebrang!**

Dokumen ini menjabarkan pemilihan pendekatan teknis, struktur modul, *state machine*, antarmuka data inti, dan strategi optimasi performa 60 FPS untuk proyek `nyebrang/`.

---

## 1. Perbandingan Pendekatan Teknis (*Approaches Considered*)

| Pendekatan | Ringkasan | Trade-off | Keputusan |
| --- | --- | --- | --- |
| **Approach A: Vite + TypeScript + Three.js (Vanilla) + HTML/CSS HUD + Vitest** | Pisahkan *pure TS game core* dari Three.js renderer; HUD ringan berbasis DOM overlay. | Perlu DOM helper kecil untuk 3 layar UI (sangat sederhana). Kontrol penuh 60 FPS, bundle kecil, *core logic* 100% dapat di-unit-test di Node. | **DIPILIH** |
| **Approach B: Vite + React + TypeScript + React Three Fiber (R3F)** | Scene 3D & UI dibangun sebagai komponen React. | Bundle lebih besar dan rawan frame drop di mobile bila posisi per-frame masuk React state; overkill untuk 3 layar arcade sederhana. | Ditolak |
| **Approach C: Zero-Build Vanilla HTML/JS + Three.js CDN** | Tanpa bundler dan tanpa TypeScript. | Tanpa type safety untuk koordinat 3D & collision, serta sulit menulis unit test otomatis. | Ditolak |

**Alasan Utama Memilih Approach A:** Menjamin pemisahan bersih `src/core/` vs `src/render/` sesuai `docs/00-STANDARDS.md`, performa stabil di mobile, dan sangat mudah diverifikasi lewat Vitest.

---

## 2. Struktur Folder (`nyebrang/`)

```text
nyebrang/
├── docs/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.ts                 # Bootstrap: gabungkan core, renderer, audio, input & RAF loop
    ├── core/                   # 100% Pure TypeScript (ZERO import three/DOM)
    │   ├── types.ts            # Semua tipe state, lane, entity, character, event
    │   ├── constants.ts        # Ukuran grid, durasi hop, kecepatan kendaraan, harga karakter
    │   ├── rng.ts              # Mulberry32 seedable PRNG wrapper
    │   ├── laneGenerator.ts    # Generator 4 jenis jalur + solvable path invariants
    │   ├── collision.ts        # Deteksi tabrakan kendaraan, KRL, sungai, rakit & batas
    │   ├── gameEngine.ts       # State machine, update(dt), input buffer, camera push, scoring
    │   └── saveStore.ts        # Codec validasi JSON & abstraksi storage (`nyebrang_save_v1`)
    ├── render/                 # Layer Three.js
    │   ├── voxelBuilder.ts     # Helper BoxGeometry shared + material color cache
    │   ├── models.ts           # Resep voxel 5 karakter, kendaraan Nusantara, pohon, rakit, elang
    │   ├── sceneManager.ts     # WebGLRenderer, OrthographicCamera, lights, shadow rig, resize
    │   ├── worldRenderer.ts    # Sinkronisasi lane/entity dari core state + recycle/pooling mesh
    │   └── effectsRenderer.ts  # Partikel voxel crash/splash/coin, camera shake, animasi elang
    ├── audio/
    │   └── soundEngine.ts      # Web Audio API procedural SFX + mute & throttling
    ├── ui/
    │   ├── inputController.ts  # Keyboard (WASD/Arrow/Space/P/M) & Mobile Tap/Swipe recognizer
    │   └── hudController.ts    # Update DOM untuk Title, HUD, Character Select, Pause, Game Over
    └── __tests__/              # Vitest suite menguji src/core/
        ├── laneGenerator.test.ts
        ├── collision.test.ts
        ├── gameEngine.test.ts
        └── saveStore.test.ts
```

---

## 3. State Machine Game

```mermaid
stateDiagram-v2
    [*] --> READY
    READY --> PLAYING: First Directional Input (Hop 1)
    READY --> CHAR_SELECT: Open Character Drawer
    CHAR_SELECT --> READY: Close / Select Character
    PLAYING --> PAUSED: Key P / Esc / Pause Button / Tab Hidden
    PAUSED --> PLAYING: Resume / Key P / Esc
    PAUSED --> READY: Restart Session Button
    PLAYING --> DYING: Collision / Drown / SweptOff / Eagle
    DYING --> GAME_OVER: Death Animation Done (~0.65s)
    GAME_OVER --> READY: Main Lagi (Space / Tap)
    GAME_OVER --> CHAR_SELECT: Buka Pilih Karakter
```

*Kenapa ada state `DYING`?* Memberi jeda dramatis `650ms` agar pemain sempat melihat animasi kalah (ketabrak/nyemplung/disambar Elang) sebelum kartu Game Over muncul, sekaligus mencegah input spam pemain langsung menekan tombol "Main Lagi" secara tidak sengaja.

---

## 4. Model Data Inti (`src/core/types.ts`)

```ts
export type GameStatus = 'READY' | 'CHAR_SELECT' | 'PLAYING' | 'PAUSED' | 'DYING' | 'GAME_OVER';
export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type LaneKind = 'SAFE' | 'ROAD' | 'RIVER_LOG' | 'RIVER_LILY' | 'RAIL';
export type DeathReason = 'HIT_VEHICLE' | 'HIT_TRAIN' | 'DROWN' | 'SWEPT_OFF' | 'EAGLE';
export type CharacterId = 'ayam' | 'bebek' | 'kucing' | 'ojol' | 'robot';

export interface MovingEntity {
  id: number;
  kind: 'bajaj' | 'angkot' | 'truk' | 'krl' | 'log';
  x: number;          // posisi kontinu horizontal (dalam satuan tile)
  width: number;      // lebar dalam satuan tile
  speed: number;      // bertanda (+ kanan, - kiri)
}

export interface LaneData {
  row: number;
  kind: LaneKind;
  variant: number;             // warna variasi / seed visual
  staticObstacles: number[];   // daftar col integer pohon/gerobak (khusus SAFE)
  lilyCols: number[];          // daftar col integer teratai (khusus RIVER_LILY)
  entities: MovingEntity[];    // kendaraan atau rakit
  coinCol: number | null;      // null jika tidak ada / sudah diambil
  coinOnEntityId: number | null;
  railState?: {
    phase: 'IDLE' | 'WARNING' | 'PASSING';
    timer: number;
    direction: 1 | -1;
  };
}

export interface PlayerState {
  col: number;                 // kolom logis integer (-4..+4)
  row: number;                 // baris logis integer
  x: number;                   // posisi kontinu X (dipengaruhi drift rakit & interpolasi hop)
  z: number;                   // posisi kontinu row (untuk interpolasi hop)
  facing: Direction;
  hopping: boolean;
  hopProgress: number;         // 0..1
  hopFrom: { x: number; row: number };
  hopTo: { col: number; row: number };
  queuedDirection: Direction | null;
  idleTime: number;
}

export type GameEvent =
  | { type: 'HOP'; characterId: CharacterId; from: { x: number; row: number }; to: { col: number; row: number } }
  | { type: 'COIN_COLLECTED'; x: number; row: number; totalCoins: number }
  | { type: 'TRAIN_WARNING'; row: number }
  | { type: 'TRAIN_PASS'; row: number }
  | { type: 'PLAYER_DIED'; reason: DeathReason; x: number; row: number; entityKind?: MovingEntity['kind'] }
  | { type: 'CHARACTER_UNLOCKED'; characterId: CharacterId };

export interface GameState {
  status: GameStatus;
  score: number;
  sessionCoins: number;
  cameraRow: number;
  player: PlayerState;
  lanes: Map<number, LaneData>;
  deathReason: DeathReason | null;
  deathEntityKind: MovingEntity['kind'] | null;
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
```

---

## 5. Aliran Data Per Frame (`main.ts`)

1. Hitung `dt = Math.min((now - lastTime) / 1000, 0.05)`.
2. Panggil `const events = engine.step(dt)` di `src/core/gameEngine.ts`.
3. `worldRenderer.sync(engine.getState())`:
   - Hanya menambah mesh untuk `row` baru yang masuk window aktif `[cameraRow - 6, cameraRow + 18]`.
   - Langsung me-recycle/menghapus mesh untuk `row < cameraRow - 6` (menjaga jumlah mesh Three.js konstan ~25 baris selamanya!).
   - Memperbarui posisi `x` kendaraan/rakit dan posisi pemain `(worldX = x, worldZ = -z)`.
4. `effectsRenderer.handleEvents(events, dt)` memicu partikel, *screen shake*, atau animasi Elang.
5. `soundEngine.handleEvents(events)` memainkan SFX procedural sesuai event.
6. `hudController.sync(engine.getState())` hanya memperbarui DOM ketika nilai berubah (*dirty-check* pada skor, koin, status) agar tidak menyebabkan *layout thrashing*.

---

## 6. Optimasi Memori & GPU

- **Shared Unit Geometry:** Hanya 1 instance `THREE.BoxGeometry(1, 1, 1)` di seluruh aplikasi; setiap kubus voxel diatur lewat `mesh.scale.set(w, h, d)`.
- **Material Pool by Color:** `Map<number, THREE.MeshLambertMaterial>` sehingga seluruh kubus berwarna sama berbagi 1 material.
- **Sliding Window Lane Lifecycle:** Jumlah baris aktif di memori dikunci pada `25 baris` (`6` di belakang kamera + `19` di depan kamera). Tidak ada memori yang terus bertumbuh meski pemain mencapai skor `1.000`.
- **Pixel Ratio Cap:** `renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))` agar layar 3x/4x Retina HP tidak membuang GPU secara sia-sia.
