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
      const allCandidates: Array<{ cat: ClusterCategory; weight: number }> = [
        { cat: 'SAFE', weight: tier.weights.safe },
        { cat: 'ROAD', weight: tier.weights.road },
        { cat: 'RIVER', weight: tier.weights.river },
        { cat: 'RAIL', weight: tier.weights.rail },
      ];
      const candidates = allCandidates.filter(
        (c) => c.weight > 0 && c.cat !== this.clusterCategory,
      );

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
