import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  DYING_DURATION,
  EAGLE_IDLE_LIMIT,
  HOP_DURATION,
  VALID_CHARACTER_IDS,
  WINDOW_AHEAD,
  WINDOW_BEHIND,
} from '../core/constants';
import { GameEngine } from '../core/gameEngine';
import { LaneGenerator } from '../core/laneGenerator';
import { mulberry32 } from '../core/rng';
import { createDefaultSave } from '../core/saveStore';
import type { GameState, LaneData, StorageLike } from '../core/types';
import { EffectsRenderer } from '../render/effectsRenderer';
import { WorldRenderer } from '../render/worldRenderer';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
  };
}

function countObjects(obj: THREE.Object3D): number {
  let total = 1;
  for (const child of obj.children) {
    total += countObjects(child);
  }
  return total;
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
    const baselineResetCount = countObjects(scene);

    let elapsed = 0;
    const sceneCountsAfterRestart: number[] = [];

    for (let session = 0; session < 10; session += 1) {
      // Hop forward 15 times (skipping any blocked tiles by nudging sideways)
      for (let stepIdx = 0; stepIdx < 15; stepIdx += 1) {
        if (engine.getState().status === 'READY' || engine.getState().status === 'PLAYING') {
          const hopEvents = engine.queueInput('UP');
          effectsRenderer.handleEvents(
            hopEvents,
            engine.getState(),
            engine.getSave().selectedCharacter,
          );
          if (hopEvents.some((e) => e.type === 'HOP_BLOCKED')) {
            const sideEvents = engine.queueInput(stepIdx % 2 === 0 ? 'RIGHT' : 'LEFT');
            effectsRenderer.handleEvents(
              sideEvents,
              engine.getState(),
              engine.getSave().selectedCharacter,
            );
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
      const maxSteps = Math.ceil((EAGLE_IDLE_LIMIT + DYING_DURATION) / 0.05) + 30;
      while (engine.getState().status !== 'GAME_OVER' && guard < maxSteps) {
        const dt = 0.05;
        elapsed += dt;
        const ev = engine.step(dt);
        worldRenderer.sync(engine.getState(), dt, elapsed);
        effectsRenderer.handleEvents(ev, engine.getState(), engine.getSave().selectedCharacter);
        effectsRenderer.update(dt);
        guard += 1;
      }

      expect(engine.getState().status).toBe('GAME_OVER');

      // Restart cleanly
      engine.restart();
      worldRenderer.reset();
      effectsRenderer.reset();
      worldRenderer.setCharacter(engine.getSave().selectedCharacter);

      // Exact zero-leak check: empty post-reset scene graph matches fresh constructor count
      expect(countObjects(scene)).toBe(baselineResetCount);

      worldRenderer.sync(engine.getState(), 0.016, elapsed);

      // Exact zero-leak check against a fresh scene synced to the exact same state
      const referenceScene = new THREE.Scene();
      const referenceWorld = new WorldRenderer(referenceScene, engine.getSave().selectedCharacter);
      new EffectsRenderer(referenceScene, false);
      referenceWorld.sync(engine.getState(), 0.016, elapsed);
      expect(countObjects(scene)).toBe(countObjects(referenceScene));

      sceneCountsAfterRestart.push(countObjects(scene));
    }

    // Scene root children stay identical and total scene graph stays strictly bounded (no leak)
    expect(scene.children.length).toBe(2); // worldRoot + effectsRoot
    const maxCount = Math.max(...sceneCountsAfterRestart);
    const minCount = Math.min(...sceneCountsAfterRestart);
    // Variation across restarts is purely from procedural lane/vehicle counts (zero leak proven above)
    expect(sceneCountsAfterRestart[9]).toBeLessThanOrEqual(maxCount);
    expect(maxCount - minCount).toBeLessThan(350);
    expect(worldRenderer.getActiveLaneCount()).toBe(25);
  });

  it('keeps active lanes and scene objects strictly bounded over a 500-row walk and character swaps', () => {
    const scene = new THREE.Scene();
    const generator = new LaneGenerator(mulberry32(9001));
    const worldRenderer = new WorldRenderer(scene, 'ayam');
    const effectsRenderer = new EffectsRenderer(scene, false);

    const lanes = new Map<number, LaneData>();
    let highestRow = -WINDOW_BEHIND - 1;

    const ensureWindow = (cameraRow: number) => {
      const minRow = cameraRow - WINDOW_BEHIND;
      const maxRow = cameraRow + WINDOW_AHEAD;
      while (highestRow < maxRow) {
        const nextRow = highestRow + 1;
        lanes.set(nextRow, generator.generateLane(nextRow, lanes.get(nextRow - 1)));
        highestRow = nextRow;
      }
      for (const row of lanes.keys()) {
        if (row < minRow) {
          lanes.delete(row);
        }
      }
    };

    const state: GameState = {
      status: 'PLAYING',
      score: 0,
      sessionCoins: 0,
      cameraRow: 0,
      player: {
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
      },
      lanes,
      deathReason: null,
      deathEntityKind: null,
      deathTimer: 0,
    };

    const sampledCounts: number[] = [];
    for (let row = 0; row <= 500; row += 1) {
      state.cameraRow = row;
      state.score = row;
      state.player.row = row;
      state.player.z = row;
      ensureWindow(row);

      if (row % 25 === 0) {
        const charId = VALID_CHARACTER_IDS[(row / 25) % VALID_CHARACTER_IDS.length];
        worldRenderer.setCharacter(charId);
      }

      worldRenderer.sync(state, 0.016, row * 0.15);
      effectsRenderer.update(0.016);

      expect(worldRenderer.getActiveLaneCount()).toBe(WINDOW_BEHIND + WINDOW_AHEAD + 1);
      if (row % 100 === 0) {
        sampledCounts.push(countObjects(scene));
      }
    }

    expect(scene.children.length).toBe(2);
    expect(worldRenderer.getActiveLaneCount()).toBe(25);
    const baseline = sampledCounts[0];
    const finalCount = sampledCounts[sampledCounts.length - 1];
    // No monotonic accumulation across 500 generated & recycled rows
    expect(finalCount).toBeLessThan(baseline + 800);
    expect(Math.max(...sampledCounts)).toBeLessThan(baseline + 800);

    // Exact zero-leak check after 500 recycled rows against a fresh scene on the same final window
    const finalCharId = VALID_CHARACTER_IDS[(500 / 25) % VALID_CHARACTER_IDS.length];
    const freshScene = new THREE.Scene();
    const freshWorld = new WorldRenderer(freshScene, finalCharId);
    new EffectsRenderer(freshScene, false);
    freshWorld.sync(state, 0.016, 500 * 0.15);
    expect(countObjects(scene)).toBe(countObjects(freshScene));
  });
});
