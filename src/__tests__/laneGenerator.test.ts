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

        if (row >= 3 && row <= 15) {
          expect(lane.kind).not.toBe('RAIL');
        }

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
