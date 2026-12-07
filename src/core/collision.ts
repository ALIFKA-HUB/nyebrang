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
