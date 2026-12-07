import * as THREE from 'three';
import { CHARACTER_MAP } from '../core/constants';
import type { CharacterId, GameEvent, GameState } from '../core/types';
import { createEagleMesh } from './models';
import { getCachedMaterial, getUnitBoxGeometry } from './voxelBuilder';

interface ParticleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  baseSize: number;
  gravity: number;
}

interface RippleSlot {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  maxAge: number;
}

const PARTICLE_POOL_SIZE = 48;
const RIPPLE_POOL_SIZE = 8;

export class EffectsRenderer {
  private readonly root = new THREE.Group();
  private readonly particles: ParticleSlot[] = [];
  private readonly ripples: RippleSlot[] = [];
  private readonly eagleMesh: THREE.Group;
  private readonly eagleShadow: THREE.Mesh;
  private readonly reducedMotion: boolean;

  private trauma = 0;
  private hitstopTimer = 0;
  private shakeClock = 0;

  private eagleActive = false;
  private eagleTime = 0;
  private eagleTargetX = 0;
  private eagleTargetZ = 0;

  constructor(scene: THREE.Scene, reducedMotion = false) {
    this.reducedMotion = reducedMotion;
    const unitBox = getUnitBoxGeometry();
    const defaultMat = getCachedMaterial(0xffffff);

    for (let i = 0; i < PARTICLE_POOL_SIZE; i += 1) {
      const mesh = new THREE.Mesh(unitBox, defaultMat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
      this.particles.push({
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        maxAge: 0.4,
        baseSize: 0.12,
        gravity: 14,
      });
    }

    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xa8e1ff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    for (let i = 0; i < RIPPLE_POOL_SIZE; i += 1) {
      const mesh = new THREE.Mesh(unitBox, rippleMat);
      mesh.visible = false;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      this.root.add(mesh);
      this.ripples.push({ mesh, active: false, age: 0, maxAge: 0.35 });
    }

    this.eagleMesh = createEagleMesh();
    this.eagleMesh.visible = false;
    this.root.add(this.eagleMesh);

    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x101828,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.eagleShadow = new THREE.Mesh(unitBox, shadowMat);
    this.eagleShadow.visible = false;
    this.eagleShadow.castShadow = false;
    this.eagleShadow.receiveShadow = false;
    this.root.add(this.eagleShadow);

    scene.add(this.root);
  }

  reset(): void {
    for (const p of this.particles) {
      p.active = false;
      p.mesh.visible = false;
    }
    for (const r of this.ripples) {
      r.active = false;
      r.mesh.visible = false;
    }
    this.trauma = 0;
    this.hitstopTimer = 0;
    this.eagleActive = false;
    this.eagleTime = 0;
    this.eagleMesh.visible = false;
    this.eagleShadow.visible = false;
  }

  handleEvents(
    events: readonly GameEvent[],
    state: Readonly<GameState>,
    selectedCharacter: CharacterId = 'ayam',
  ): void {
    for (const event of events) {
      if (event.type === 'HOP') {
        const targetLane = state.lanes.get(event.to.row);
        if (targetLane && (targetLane.kind === 'RIVER_LOG' || targetLane.kind === 'RIVER_LILY')) {
          this.spawnRipple(event.to.col, -event.to.row, -0.09);
        } else {
          this.spawnBurst(event.from.x, 0.08, -event.from.row, 4, 0xd8e2dc, 1.4, 0.08, 0.25);
        }
      } else if (event.type === 'COIN_COLLECTED') {
        this.spawnBurst(event.x, 0.45, -event.row, 8, 0xffd23f, 3.2, 0.13, 0.42);
      } else if (event.type === 'CHARACTER_UNLOCKED') {
        this.spawnBurst(state.player.x, 0.55, -state.player.row, 10, 0xffd23f, 3.4, 0.13, 0.48);
        this.spawnBurst(state.player.x, 0.45, -state.player.row, 6, 0x22b14c, 2.8, 0.11, 0.42);
      } else if (event.type === 'PLAYER_DIED') {
        const charColorHex = parseInt(CHARACTER_MAP[selectedCharacter].primaryHex.slice(1), 16);
        if (event.reason === 'HIT_VEHICLE') {
          this.hitstopTimer = 0.045;
          this.addTrauma(0.65);
          this.spawnBurst(event.x, 0.35, -event.row, 14, charColorHex, 4.5, 0.16, 0.55);
          this.spawnBurst(event.x, 0.25, -event.row, 6, 0xff6b2b, 3.5, 0.12, 0.45);
        } else if (event.reason === 'HIT_TRAIN') {
          this.hitstopTimer = 0.045;
          this.addTrauma(1.0);
          this.spawnBurst(event.x, 0.45, -event.row, 16, 0xe63946, 7.2, 0.17, 0.6);
          this.spawnBurst(event.x, 0.4, -event.row, 6, charColorHex, 6.0, 0.15, 0.55);
        } else if (event.reason === 'DROWN') {
          this.addTrauma(0.35);
          this.spawnRipple(event.x, -event.row, -0.1);
          this.spawnBurst(event.x, 0.1, -event.row, 10, 0x38a3e8, 4.2, 0.15, 0.55);
          this.spawnBurst(event.x, 0.15, -event.row, 6, 0xe0f7ff, 3.6, 0.11, 0.45);
        } else if (event.reason === 'SWEPT_OFF') {
          this.addTrauma(0.3);
          this.spawnBurst(event.x, 0.15, -event.row, 10, 0xa8e1ff, 3.2, 0.13, 0.5);
        } else if (event.reason === 'EAGLE') {
          this.addTrauma(0.5);
          this.eagleActive = true;
          this.eagleTime = 0;
          this.eagleTargetX = event.x;
          this.eagleTargetZ = -event.row;
          this.eagleMesh.visible = true;
          this.eagleShadow.visible = true;
        }
      }
    }
  }

  update(dt: number): { shakeX: number; shakeY: number; shakeZ: number; hitstopActive: boolean } {
    this.shakeClock += dt;

    let hitstopActive = false;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      hitstopActive = true;
    }

    // Update pooled voxel particles
    for (const p of this.particles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
      p.mesh.position.z += p.vz * dt;
      p.mesh.rotation.x += dt * 7;
      p.mesh.rotation.y += dt * 5;
      const lifeRatio = 1 - p.age / p.maxAge;
      const s = Math.max(0.001, p.baseSize * lifeRatio);
      p.mesh.scale.set(s, s, s);
    }

    // Update pooled water ripples
    for (const r of this.ripples) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.age / r.maxAge;
      const scale = 0.4 + t * 0.9;
      r.mesh.scale.set(scale, 0.02, scale);
    }

    // Update swooping Elang Jawa choreography
    if (this.eagleActive) {
      this.eagleTime += dt;
      const duration = 0.65;
      const t = Math.min(1, this.eagleTime / duration);

      // Diagonal arc: (-5.5, +8, -3.5) -> (targetX, 0.55, targetZ) -> (+6.5, +7.5, +4)
      const startX = this.eagleTargetX - 5.5;
      const endX = this.eagleTargetX + 6.5;
      const startZ = this.eagleTargetZ - 3.5;
      const endZ = this.eagleTargetZ + 4.0;
      const ex = startX + (endX - startX) * t;
      const ez = startZ + (endZ - startZ) * t;
      const ey = 0.55 + Math.pow((t - 0.45) * 2.1, 2) * 7.2;

      this.eagleMesh.position.set(ex, ey, ez);
      this.eagleMesh.rotation.y = Math.atan2(endX - startX, endZ - startZ) + Math.PI;
      this.eagleMesh.rotation.z = Math.sin(t * Math.PI * 5) * 0.14;

      const shadowGrow = Math.sin(Math.min(1, t * 1.4) * Math.PI) * 2.2;
      this.eagleShadow.position.set(this.eagleTargetX, 0.03, this.eagleTargetZ);
      this.eagleShadow.scale.set(Math.max(0.01, shadowGrow), 0.02, Math.max(0.01, shadowGrow));
      this.eagleShadow.visible = t < 0.72;

      if (t >= 1) {
        this.eagleActive = false;
        this.eagleMesh.visible = false;
        this.eagleShadow.visible = false;
      }
    }

    // Decaying quadratic trauma screen shake (75% attenuated under reducedMotion)
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const amp = this.trauma * this.trauma * (this.reducedMotion ? 0.12 : 0.48);
    const shakeX = Math.sin(this.shakeClock * 58) * amp;
    const shakeY = Math.cos(this.shakeClock * 47) * amp * 0.6;
    const shakeZ = Math.sin(this.shakeClock * 63 + 1.3) * amp;

    return { shakeX, shakeY, shakeZ, hitstopActive };
  }

  private addTrauma(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  private spawnBurst(
    x: number,
    y: number,
    z: number,
    count: number,
    color: number,
    speed: number,
    size: number,
    maxAge: number,
  ): void {
    const mat = getCachedMaterial(color);
    let spawned = 0;
    for (const slot of this.particles) {
      if (slot.active) continue;
      const angle = (spawned / Math.max(1, count)) * Math.PI * 2 + (spawned % 3) * 0.35;
      const mag = speed * (0.55 + ((spawned * 37) % 10) * 0.06);
      slot.active = true;
      slot.age = 0;
      slot.maxAge = maxAge;
      slot.baseSize = size;
      slot.vx = Math.cos(angle) * mag;
      slot.vy = speed * 0.85 + (spawned % 4) * 0.5;
      slot.vz = Math.sin(angle) * mag;
      slot.mesh.material = mat;
      slot.mesh.position.set(x, y, z);
      slot.mesh.scale.set(size, size, size);
      slot.mesh.visible = true;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  private spawnRipple(x: number, z: number, y: number): void {
    for (const slot of this.ripples) {
      if (slot.active) continue;
      slot.active = true;
      slot.age = 0;
      slot.mesh.position.set(x, y, z);
      slot.mesh.scale.set(0.4, 0.02, 0.4);
      slot.mesh.visible = true;
      break;
    }
  }
}
