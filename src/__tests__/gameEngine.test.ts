import { describe, expect, it } from 'vitest';
import { GameEngine } from '../core/gameEngine';
import { DYING_DURATION, EAGLE_IDLE_LIMIT, HOP_DURATION, RAIL_WARNING_DURATION } from '../core/constants';
import { mulberry32 } from '../core/rng';
import { createDefaultSave } from '../core/saveStore';
import type { GameEvent, LaneData, PlayerState, StorageLike } from '../core/types';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
  };
}

function advance(engine: GameEngine, totalSeconds: number, stepDt = 0.02): GameEvent[] {
  const allEvents: GameEvent[] = [];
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
    expect(engine.isNewBest()).toBe(true);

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
      player: PlayerState;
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

  it('triggers DROWN, SWEPT_OFF, HIT_VEHICLE, and HIT_TRAIN death conditions', () => {
    // DROWN on river lily miss
    const drownEngine = new GameEngine({
      rng: mulberry32(11),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    drownEngine.getState().lanes.set(1, {
      row: 1,
      kind: 'RIVER_LILY',
      variant: 1,
      staticObstacles: [],
      lilyCols: [-3, 2, 4],
      entities: [],
      coinCol: null,
      coinOnEntityId: null,
    });
    drownEngine.queueInput('UP');
    const drownEvents = advance(drownEngine, HOP_DURATION + 0.02);
    expect(drownEvents.some((e) => e.type === 'PLAYER_DIED' && e.reason === 'DROWN')).toBe(true);
    expect(drownEngine.getState().deathReason).toBe('DROWN');

    // SWEPT_OFF while drifting on log past +/-4.8
    const sweptEngine = new GameEngine({
      rng: mulberry32(12),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    sweptEngine.queueInput('UP');
    advance(sweptEngine, HOP_DURATION + 0.02);
    sweptEngine.getState().lanes.set(1, {
      row: 1,
      kind: 'RIVER_LOG',
      variant: 1,
      staticObstacles: [],
      lilyCols: [],
      entities: [{ id: 800, kind: 'log', x: 4.7, width: 3.0, speed: 3.0 }],
      coinCol: null,
      coinOnEntityId: null,
    });
    (sweptEngine.getState().player as { x: number }).x = 4.7;
    const sweptEvents = advance(sweptEngine, 0.2, 0.05);
    expect(sweptEvents.some((e) => e.type === 'PLAYER_DIED' && e.reason === 'SWEPT_OFF')).toBe(true);

    // HIT_VEHICLE on ROAD
    const carEngine = new GameEngine({
      rng: mulberry32(13),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    carEngine.getState().lanes.set(1, {
      row: 1,
      kind: 'ROAD',
      variant: 1,
      staticObstacles: [],
      lilyCols: [],
      entities: [{ id: 801, kind: 'bajaj', x: 0, width: 1.1, speed: 0 }],
      coinCol: null,
      coinOnEntityId: null,
    });
    carEngine.queueInput('UP');
    const carEvents = advance(carEngine, HOP_DURATION + 0.02);
    expect(
      carEvents.some((e) => e.type === 'PLAYER_DIED' && e.reason === 'HIT_VEHICLE' && e.entityKind === 'bajaj'),
    ).toBe(true);

    // HIT_TRAIN on RAIL cycling IDLE -> WARNING -> PASSING
    const trainEngine = new GameEngine({
      rng: mulberry32(14),
      storage: createMemoryStorage(),
      initialSave: createDefaultSave(),
    });
    trainEngine.getState().lanes.set(1, {
      row: 1,
      kind: 'RAIL',
      variant: 1,
      staticObstacles: [],
      lilyCols: [],
      entities: [],
      coinCol: null,
      coinOnEntityId: null,
      railState: { phase: 'IDLE', timer: 0.2, direction: 1 },
    });
    trainEngine.queueInput('UP');
    const railEvents = advance(trainEngine, 0.2 + RAIL_WARNING_DURATION + 0.65, 0.02);
    expect(railEvents.some((e) => e.type === 'TRAIN_WARNING')).toBe(true);
    expect(railEvents.some((e) => e.type === 'TRAIN_PASS')).toBe(true);
    expect(
      railEvents.some((e) => e.type === 'PLAYER_DIED' && e.reason === 'HIT_TRAIN' && e.entityKind === 'krl'),
    ).toBe(true);
  });

  it('handles pause, character select, unlock/select, and mute toggles cleanly', () => {
    const storage = createMemoryStorage();
    const engine = new GameEngine({
      rng: mulberry32(55),
      storage,
      initialSave: { ...createDefaultSave(), coins: 30 },
    });

    engine.openCharSelect();
    expect(engine.getState().status).toBe('CHAR_SELECT');
    const unlockEvents = engine.tryUnlockOrSelectCharacter('bebek');
    expect(unlockEvents).toEqual([{ type: 'CHARACTER_UNLOCKED', characterId: 'bebek' }]);
    expect(engine.getSave().selectedCharacter).toBe('bebek');
    expect(engine.getSave().coins).toBe(5);

    engine.closeCharSelect();
    expect(engine.getState().status).toBe('READY');

    expect(engine.toggleMute()).toBe(true);
    expect(engine.getSave().muted).toBe(true);

    engine.queueInput('UP');
    expect(engine.getState().status).toBe('PLAYING');
    engine.pauseIfPlaying();
    expect(engine.getState().status).toBe('PAUSED');
    const frozenProgress = engine.getState().player.hopProgress;
    advance(engine, 0.2);
    expect(engine.getState().player.hopProgress).toBe(frozenProgress);

    engine.togglePause();
    expect(engine.getState().status).toBe('PLAYING');
  });
});
