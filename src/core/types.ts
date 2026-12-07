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
