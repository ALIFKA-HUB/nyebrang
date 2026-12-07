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
