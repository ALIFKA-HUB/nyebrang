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
