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
