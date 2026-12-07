import * as THREE from 'three';
import { findSupportingLog, getCoinX } from '../core/collision';
import {
  HOP_HEIGHT,
  PLAYABLE_MAX_COL,
  PLAYABLE_MIN_COL,
  VISUAL_MAX_COL,
  VISUAL_MIN_COL,
} from '../core/constants';
import type { CharacterId, Direction, GameState, LaneData } from '../core/types';
import {
  createCharacterMesh,
  createCoinMesh,
  createCrossingGateMesh,
  createLilyMesh,
  createObstacleMesh,
  createPlayerShadowMesh,
  createRaftMesh,
  createVehicleMesh,
  type CrossingGateRig,
} from './models';
import {
  buildVoxelGroup,
  getCachedMaterial,
  getUnitBoxGeometry,
  type VoxelPart,
} from './voxelBuilder';

interface LaneRenderRecord {
  row: number;
  kind: LaneData['kind'];
  root: THREE.Group;
  entityMeshes: Map<number, THREE.Group>;
  lilyMeshes: Map<number, THREE.Group>;
  coinMesh: THREE.Group | null;
  gateRig: CrossingGateRig | null;
  waterOverlay: THREE.Mesh | null;
  hasNextTransition: boolean;
}

const LAMP_OFF_MAT = getCachedMaterial(0x5a1a1a, 0x000000, 0);
const LAMP_ON_MAT = getCachedMaterial(0xff3b30, 0xff2a1f, 0.95);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function directionToYaw(dir: Direction): number {
  switch (dir) {
    case 'UP':
      return 0;
    case 'DOWN':
      return Math.PI;
    case 'LEFT':
      return Math.PI / 2;
    case 'RIGHT':
      return -Math.PI / 2;
  }
}

function lerpAngle(current: number, target: number, alpha: number): number {
  const twoPi = Math.PI * 2;
  const diff = ((((target - current + Math.PI) % twoPi) + twoPi) % twoPi) - Math.PI;
  return current + diff * alpha;
}

export class WorldRenderer {
  private readonly scene: THREE.Scene;
  private readonly worldRoot = new THREE.Group();
  private readonly lanesGroup = new THREE.Group();
  private readonly laneRecords = new Map<number, LaneRenderRecord>();
  private readonly liveIds = new Set<number>();

  private readonly playerPivot = new THREE.Group();
  private playerModel: THREE.Group;
  private readonly playerShadow: THREE.Mesh;

  private currentYaw = 0;
  private nudgeTimer = 0;
  private nudgeDirX = 0;
  private nudgeDirZ = 0;
  private dipRow: number | null = null;
  private dipEntityId: number | null = null;
  private dipCol: number | null = null;
  private dipTimer = 0;
  private prevPlayerHopping = false;

  constructor(scene: THREE.Scene, initialCharacter: CharacterId) {
    this.scene = scene;
    this.worldRoot.add(this.lanesGroup);

    this.playerModel = createCharacterMesh(initialCharacter);
    this.playerPivot.add(this.playerModel);
    this.worldRoot.add(this.playerPivot);

    this.playerShadow = createPlayerShadowMesh();
    this.worldRoot.add(this.playerShadow);

    this.scene.add(this.worldRoot);
  }

  getActiveLaneCount(): number {
    return this.laneRecords.size;
  }

  setCharacter(id: CharacterId): void {
    this.playerPivot.remove(this.playerModel);
    this.playerModel = createCharacterMesh(id);
    this.playerPivot.add(this.playerModel);
  }

  triggerBlockedNudge(direction: Direction): void {
    this.nudgeTimer = 0.08;
    this.nudgeDirX = direction === 'RIGHT' ? 1 : direction === 'LEFT' ? -1 : 0;
    this.nudgeDirZ = direction === 'UP' ? -1 : direction === 'DOWN' ? 1 : 0;
  }

  triggerLandingDip(row: number, entityId: number | null): void {
    this.dipRow = row;
    this.dipEntityId = entityId;
    this.dipTimer = 0.22;
  }

  reset(): void {
    for (const record of this.laneRecords.values()) {
      this.lanesGroup.remove(record.root);
    }
    this.laneRecords.clear();
    this.nudgeTimer = 0;
    this.dipTimer = 0;
    this.dipRow = null;
    this.dipEntityId = null;
    this.dipCol = null;
    this.prevPlayerHopping = false;
    this.currentYaw = 0;
    this.playerPivot.visible = true;
    this.playerPivot.rotation.set(0, 0, 0);
    this.playerPivot.scale.set(1, 1, 1);
    this.playerShadow.visible = true;
  }

  sync(state: Readonly<GameState>, dt: number, elapsedTime: number): void {
    // 1. Remove recycled lanes outside state.lanes
    for (const [row, record] of this.laneRecords.entries()) {
      if (!state.lanes.has(row)) {
        this.lanesGroup.remove(record.root);
        this.laneRecords.delete(row);
      }
    }

    // 2. Create newly entered lanes & update all active lanes
    for (const [row, lane] of state.lanes.entries()) {
      let record = this.laneRecords.get(row);
      const nextKind = state.lanes.get(row + 1)?.kind;
      if (!record) {
        const prevKind = state.lanes.get(row - 1)?.kind;
        record = this.buildLaneRecord(lane, prevKind, nextKind);
        this.laneRecords.set(row, record);
        this.lanesGroup.add(record.root);
      } else if (!record.hasNextTransition && nextKind !== undefined) {
        this.applyForwardEdgeAccent(record, nextKind);
      }
      this.updateLaneRecord(record, lane, dt, elapsedTime);
    }

    // 3. Detect landing transition for raft / lily dip feedback
    if (this.prevPlayerHopping && !state.player.hopping && state.status === 'PLAYING') {
      const landedLane = state.lanes.get(state.player.row);
      if (landedLane?.kind === 'RIVER_LOG') {
        const log = findSupportingLog(state.player.x, landedLane);
        if (log) {
          this.dipCol = null;
          this.triggerLandingDip(landedLane.row, log.id);
        }
      } else if (landedLane?.kind === 'RIVER_LILY') {
        this.dipCol = state.player.col;
        this.triggerLandingDip(landedLane.row, null);
      }
    }
    this.prevPlayerHopping = state.player.hopping;

    if (this.dipTimer > 0) {
      this.dipTimer = Math.max(0, this.dipTimer - dt);
    }
    if (this.nudgeTimer > 0) {
      this.nudgeTimer = Math.max(0, this.nudgeTimer - dt);
    }

    // 4. Sync player position, parabola arc, squash & stretch, facing yaw & contact shadow
    this.syncPlayer(state, dt, elapsedTime);
  }

  private applyForwardEdgeAccent(
    record: LaneRenderRecord,
    nextKind: LaneData['kind'],
  ): void {
    record.hasNextTransition = true;
    const isRiver = record.kind === 'RIVER_LOG' || record.kind === 'RIVER_LILY';
    if (record.kind === 'SAFE' && nextKind === 'ROAD') {
      const curb = new THREE.Mesh(getUnitBoxGeometry(), getCachedMaterial(0xd8dee9));
      curb.position.set(0, 0.02, -0.46);
      curb.scale.set(9, 0.06, 0.08);
      curb.castShadow = false;
      curb.receiveShadow = true;
      record.root.add(curb);
    } else if (isRiver && nextKind !== 'RIVER_LOG' && nextKind !== 'RIVER_LILY') {
      const foam = new THREE.Mesh(getUnitBoxGeometry(), getCachedMaterial(0xa8e1ff));
      foam.position.set(0, -0.13, -0.44);
      foam.scale.set(18, 0.03, 0.12);
      foam.castShadow = false;
      foam.receiveShadow = true;
      record.root.add(foam);
    }
  }

  private buildLaneRecord(
    lane: LaneData,
    prevKind: LaneData['kind'] | undefined,
    nextKind: LaneData['kind'] | undefined,
  ): LaneRenderRecord {
    const root = new THREE.Group();
    root.position.set(0, 0, -lane.row);
    const parts: VoxelPart[] = [];
    const isEven = Math.abs(lane.row) % 2 === 0;
    const isRiver = lane.kind === 'RIVER_LOG' || lane.kind === 'RIVER_LILY';
    const earthColor = isEven ? 0x8c6239 : 0x734f2c;

    // Diorama cross-section terracotta earth skirt underneath every lane
    parts.push({
      x: 0,
      y: -0.45,
      z: 0,
      w: 18,
      h: 0.48,
      d: 1.0,
      color: earthColor,
      castShadow: false,
      receiveShadow: false,
    });

    let waterOverlay: THREE.Mesh | null = null;

    if (lane.kind === 'SAFE') {
      const grassPlayable = isEven ? 0x7cc957 : 0x6ab847;
      const grassBorder = isEven ? 0x53993a : 0x3d752a;
      parts.push(
        { x: 0, y: -0.1, z: 0, w: 9, h: 0.22, d: 1.0, color: grassPlayable, castShadow: false },
        { x: -6.75, y: -0.06, z: 0, w: 4.5, h: 0.3, d: 1.0, color: grassBorder, castShadow: false },
        { x: 6.75, y: -0.06, z: 0, w: 4.5, h: 0.3, d: 1.0, color: grassBorder, castShadow: false },
      );
      // Concrete curb accents when bordering ROAD
      if (nextKind === 'ROAD') {
        parts.push({ x: 0, y: 0.02, z: -0.46, w: 9, h: 0.06, d: 0.08, color: 0xd8dee9, castShadow: false });
      }
      if (prevKind === 'ROAD') {
        parts.push({ x: 0, y: 0.02, z: 0.46, w: 9, h: 0.06, d: 0.08, color: 0xd8dee9, castShadow: false });
      }
    } else if (lane.kind === 'ROAD') {
      const asphalt = isEven ? 0x4a4e5c : 0x3e4250;
      parts.push({ x: 0, y: -0.12, z: 0, w: 18, h: 0.2, d: 1.0, color: asphalt, castShadow: false });
      if (prevKind === 'ROAD') {
        for (let col = -7; col <= 7; col += 2) {
          parts.push({ x: col, y: -0.01, z: 0.48, w: 0.72, h: 0.02, d: 0.08, color: 0xe8edf2, castShadow: false });
        }
      }
    } else if (isRiver) {
      const waterColor = isEven ? 0x38a3e8 : 0x2b8fd1;
      waterOverlay = new THREE.Mesh(getUnitBoxGeometry(), getCachedMaterial(waterColor));
      waterOverlay.position.set(0, -0.22, 0);
      waterOverlay.scale.set(18, 0.16, 1.0);
      waterOverlay.castShadow = false;
      waterOverlay.receiveShadow = true;
      root.add(waterOverlay);

      // Subtle riverbank foam trim along transitions to land
      if (prevKind && prevKind !== 'RIVER_LOG' && prevKind !== 'RIVER_LILY') {
        parts.push({ x: 0, y: -0.13, z: 0.44, w: 18, h: 0.03, d: 0.12, color: 0xa8e1ff, castShadow: false });
      }
      if (nextKind && nextKind !== 'RIVER_LOG' && nextKind !== 'RIVER_LILY') {
        parts.push({ x: 0, y: -0.13, z: -0.44, w: 18, h: 0.03, d: 0.12, color: 0xa8e1ff, castShadow: false });
      }
    } else if (lane.kind === 'RAIL') {
      parts.push({ x: 0, y: -0.12, z: 0, w: 18, h: 0.2, d: 1.0, color: 0x635a52, castShadow: false });
      for (let x = -8.5; x <= 8.5; x += 0.85) {
        parts.push({ x, y: -0.01, z: 0, w: 0.22, h: 0.06, d: 0.82, color: 0x4a3728, castShadow: false });
      }
      parts.push(
        { x: 0, y: 0.03, z: -0.26, w: 18, h: 0.05, d: 0.08, color: 0xaeb6bf, castShadow: false },
        { x: 0, y: 0.03, z: 0.26, w: 18, h: 0.05, d: 0.08, color: 0xaeb6bf, castShadow: false },
      );
    }

    root.add(buildVoxelGroup(parts, { castShadow: false, receiveShadow: true }));

    // Static obstacles on SAFE + decorative trees on boundary cols (-7..-5, +5..+7)
    if (lane.kind === 'SAFE') {
      for (const col of lane.staticObstacles) {
        const obs = createObstacleMesh(lane.variant + col * 7);
        obs.position.set(col, 0.01, 0);
        root.add(obs);
      }
      for (let col = VISUAL_MIN_COL; col <= VISUAL_MAX_COL; col += 1) {
        if (col >= PLAYABLE_MIN_COL && col <= PLAYABLE_MAX_COL) continue;
        if (Math.abs(lane.row * 3 + col * 5 + lane.variant) % 3 !== 0) {
          const borderTree = createObstacleMesh((lane.variant + Math.abs(col)) % 4);
          borderTree.position.set(col, 0.09, 0);
          root.add(borderTree);
        }
      }
    }

    // Lily pads on RIVER_LILY
    const lilyMeshes = new Map<number, THREE.Group>();
    if (lane.kind === 'RIVER_LILY') {
      for (const col of lane.lilyCols) {
        const hasFlower = Math.abs(lane.variant + col) % 3 === 0;
        const lily = createLilyMesh(hasFlower);
        lily.position.set(col, 0, 0);
        root.add(lily);
        lilyMeshes.set(col, lily);
      }
    }

    // Crossing gate rig for RAIL
    let gateRig: CrossingGateRig | null = null;
    if (lane.kind === 'RAIL') {
      gateRig = createCrossingGateMesh();
      root.add(gateRig.group);
    }

    // Coin mesh if present
    let coinMesh: THREE.Group | null = null;
    if (lane.coinCol !== null || lane.coinOnEntityId !== null) {
      coinMesh = createCoinMesh();
      root.add(coinMesh);
    }

    return {
      row: lane.row,
      kind: lane.kind,
      root,
      entityMeshes: new Map(),
      lilyMeshes,
      coinMesh,
      gateRig,
      waterOverlay,
      hasNextTransition: nextKind !== undefined,
    };
  }

  private updateLaneRecord(
    record: LaneRenderRecord,
    lane: LaneData,
    dt: number,
    elapsedTime: number,
  ): void {
    // Sync moving entities (vehicles, logs, KRL)
    this.liveIds.clear();
    for (const entity of lane.entities) {
      this.liveIds.add(entity.id);
      let mesh = record.entityMeshes.get(entity.id);
      if (!mesh) {
        mesh = entity.kind === 'log' ? createRaftMesh(entity.width) : createVehicleMesh(entity.kind);
        record.entityMeshes.set(entity.id, mesh);
        record.root.add(mesh);
      }

      let yOffset = 0;
      if (entity.kind === 'bajaj') {
        yOffset = Math.sin(elapsedTime * 45 + entity.id) * 0.012;
      } else if (entity.kind === 'log') {
        yOffset = Math.sin(elapsedTime * 2.8 + entity.id) * 0.018;
        if (this.dipRow === lane.row && this.dipEntityId === entity.id && this.dipTimer > 0) {
          const dipPhase = Math.sin((this.dipTimer / 0.22) * Math.PI);
          yOffset -= dipPhase * 0.07;
        }
      }

      mesh.position.set(entity.x, yOffset, 0);
      if (entity.kind !== 'log') {
        mesh.rotation.y = entity.speed >= 0 ? 0 : Math.PI;
      }

      // Seamless diorama edge easing strictly inside the ±9.0 slab (zero floating outside cliff)
      let edgeScale: number;
      if (entity.kind === 'krl') {
        edgeScale = smoothstep(15.5, 13.5, Math.abs(entity.x));
      } else {
        const outerEdge = 8.9 - entity.width * 0.45;
        const innerEdge = outerEdge - 1.1;
        edgeScale = smoothstep(outerEdge, innerEdge, Math.abs(entity.x));
      }
      const clampedScale = Math.max(0.001, edgeScale);
      mesh.scale.set(clampedScale, clampedScale, clampedScale);
      mesh.visible = edgeScale > 0.01;
    }

    for (const [id, mesh] of record.entityMeshes.entries()) {
      if (!this.liveIds.has(id)) {
        record.root.remove(mesh);
        record.entityMeshes.delete(id);
      }
    }

    // Gentle bob + landing dip on lily pads
    if (record.lilyMeshes.size > 0) {
      for (const [col, lily] of record.lilyMeshes.entries()) {
        let lilyY = Math.sin(elapsedTime * 2.4 + lane.row + col) * 0.01;
        if (
          this.dipRow === lane.row &&
          this.dipEntityId === null &&
          this.dipCol === col &&
          this.dipTimer > 0
        ) {
          const dipPhase = Math.sin((this.dipTimer / 0.22) * Math.PI);
          lilyY -= dipPhase * 0.06;
        }
        lily.position.y = lilyY;
      }
    }

    // Update coin spin/float or remove when collected
    const coinX = getCoinX(lane);
    if (record.coinMesh) {
      if (coinX === null) {
        record.root.remove(record.coinMesh);
        record.coinMesh = null;
      } else {
        const hoverY = 0.36 + Math.sin(elapsedTime * 4.5 + lane.row) * 0.07;
        record.coinMesh.position.set(coinX, hoverY, 0);
        record.coinMesh.rotation.y = elapsedTime * 2.8 + lane.row;
        if (lane.coinOnEntityId !== null) {
          const carrierMesh = record.entityMeshes.get(lane.coinOnEntityId);
          if (carrierMesh) {
            record.coinMesh.scale.copy(carrierMesh.scale);
            record.coinMesh.visible = carrierMesh.visible;
          }
        }
      }
    }

    // Animate rail crossing gates & alternating flashing lamps (125ms interval)
    if (record.gateRig && lane.railState) {
      const alertActive = lane.railState.phase === 'WARNING' || lane.railState.phase === 'PASSING';
      const blinkPhase = Math.floor(elapsedTime * 8) % 2 === 0;
      record.gateRig.lampLeft.material = alertActive && blinkPhase ? LAMP_ON_MAT : LAMP_OFF_MAT;
      record.gateRig.lampRight.material = alertActive && !blinkPhase ? LAMP_ON_MAT : LAMP_OFF_MAT;

      const targetLeftZ = alertActive ? 0.08 : 1.35;
      const targetRightZ = alertActive ? -0.08 : -1.35;
      const alpha = Math.min(1, dt * 12);
      record.gateRig.armLeft.rotation.z += (targetLeftZ - record.gateRig.armLeft.rotation.z) * alpha;
      record.gateRig.armRight.rotation.z +=
        (targetRightZ - record.gateRig.armRight.rotation.z) * alpha;
    }

    // Gentle river surface breath
    if (record.waterOverlay) {
      record.waterOverlay.position.y = -0.22 + Math.sin(elapsedTime * 2.2 + lane.row * 0.9) * 0.012;
    }
  }

  private syncPlayer(state: Readonly<GameState>, dt: number, elapsedTime: number): void {
    const p = state.player;
    const targetYaw = directionToYaw(p.facing);
    this.currentYaw = lerpAngle(this.currentYaw, targetYaw, Math.min(1, dt * 28));

    const hopT = p.hopping ? p.hopProgress : 0;
    const hopY = p.hopping ? 4 * HOP_HEIGHT * hopT * (1 - hopT) : 0;

    let nudgeX = 0;
    let nudgeZ = 0;
    if (this.nudgeTimer > 0) {
      const nudgeFactor = Math.sin((this.nudgeTimer / 0.08) * Math.PI) * 0.12;
      nudgeX = this.nudgeDirX * nudgeFactor;
      nudgeZ = this.nudgeDirZ * nudgeFactor;
    }

    const baseLane = state.lanes.get(p.row);
    const groundY =
      baseLane && (baseLane.kind === 'RIVER_LOG' || baseLane.kind === 'RIVER_LILY') ? -0.02 : 0.01;

    let worldY = groundY + hopY;
    let scaleX = 1;
    let scaleY = 1;
    let scaleZ = 1;
    let visible = true;

    if (state.status === 'DYING' || state.status === 'GAME_OVER') {
      if (state.deathReason === 'HIT_VEHICLE') {
        scaleX = 1.45;
        scaleY = 0.12;
        scaleZ = 1.45;
        worldY = 0.02;
      } else if (state.deathReason === 'HIT_TRAIN') {
        visible = false;
      } else if (state.deathReason === 'DROWN') {
        worldY = groundY - Math.min(0.95, state.deathTimer * 2.4);
      } else if (state.deathReason === 'SWEPT_OFF') {
        this.playerPivot.rotation.z += dt * 10;
      } else if (state.deathReason === 'EAGLE') {
        visible = state.deathTimer < 0.28;
      }
    } else {
      this.playerPivot.rotation.z = 0;
      if (p.hopping) {
        if (hopT < 0.22) {
          const k = hopT / 0.22;
          scaleX = 1 - 0.15 * k;
          scaleY = 1 + 0.2 * k;
          scaleZ = 1 - 0.15 * k;
        } else if (hopT > 0.85) {
          const k = (hopT - 0.85) / 0.15;
          scaleX = 1 + 0.18 * k;
          scaleY = 1 - 0.18 * k;
          scaleZ = 1 + 0.18 * k;
        }
      } else {
        scaleY = 1 + Math.sin(elapsedTime * 5) * 0.03;
      }
    }

    this.playerPivot.visible = visible;
    this.playerPivot.position.set(p.x + nudgeX, worldY, -p.z + nudgeZ);
    this.playerPivot.rotation.y = this.currentYaw;
    this.playerPivot.scale.set(scaleX, scaleY, scaleZ);

    // Dynamic ground contact shadow shrinks mid-hop for accurate landing depth cue
    const showShadow = visible && state.deathReason !== 'DROWN' && state.deathReason !== 'SWEPT_OFF';
    this.playerShadow.visible = showShadow;
    const shadowScale = Math.max(0.32, 0.58 * (1 - 0.35 * (hopY / HOP_HEIGHT)));
    this.playerShadow.position.set(p.x + nudgeX, groundY + 0.02, -p.z + nudgeZ);
    this.playerShadow.scale.set(shadowScale, 0.02, shadowScale);
  }
}
