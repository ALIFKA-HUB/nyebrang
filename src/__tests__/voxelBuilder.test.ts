import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  getCachedMaterial,
  getMaterialCacheSize,
  getUnitBoxGeometry,
} from '../render/voxelBuilder';
import {
  createCharacterMesh,
  createCoinMesh,
  createCrossingGateMesh,
  createEagleMesh,
  createLilyMesh,
  createObstacleMesh,
  createPlayerShadowMesh,
  createRaftMesh,
  createVehicleMesh,
} from '../render/models';

describe('voxelBuilder and handcrafted Nusantara models', () => {
  it('shares a single unit BoxGeometry and deduplicates MeshLambertMaterial across all models', () => {
    const sharedGeo = getUnitBoxGeometry();
    expect(sharedGeo).toBeInstanceOf(THREE.BoxGeometry);
    expect(sharedGeo.parameters.width).toBe(1);
    expect(sharedGeo.parameters.height).toBe(1);
    expect(sharedGeo.parameters.depth).toBe(1);

    const gateRig = createCrossingGateMesh();
    expect(gateRig.lampLeft).toBeInstanceOf(THREE.Mesh);
    expect(gateRig.lampRight).toBeInstanceOf(THREE.Mesh);
    expect(gateRig.armLeft).toBeInstanceOf(THREE.Group);
    expect(gateRig.armRight).toBeInstanceOf(THREE.Group);

    const voxelGroups: THREE.Object3D[] = [
      createCharacterMesh('ayam'),
      createCharacterMesh('bebek'),
      createCharacterMesh('kucing'),
      createCharacterMesh('ojol'),
      createCharacterMesh('robot'),
      createVehicleMesh('bajaj'),
      createVehicleMesh('angkot'),
      createVehicleMesh('truk'),
      createVehicleMesh('krl'),
      createRaftMesh(2),
      createRaftMesh(3),
      createLilyMesh(false),
      createLilyMesh(true),
      createObstacleMesh(0),
      createObstacleMesh(1),
      createObstacleMesh(2),
      createObstacleMesh(3),
      createObstacleMesh(4),
      gateRig.group,
      createCoinMesh(),
      createEagleMesh(),
    ];

    let meshCount = 0;
    for (const root of voxelGroups) {
      let groupMeshCount = 0;
      root.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          meshCount += 1;
          groupMeshCount += 1;
          expect(obj.geometry).toBe(sharedGeo);
          expect(obj.material).toBeInstanceOf(THREE.MeshLambertMaterial);
        }
      });
      expect(groupMeshCount).toBeGreaterThan(0);
    }

    const shadowMesh = createPlayerShadowMesh();
    expect(shadowMesh).toBeInstanceOf(THREE.Mesh);
    expect(shadowMesh.geometry).toBe(sharedGeo);

    expect(meshCount).toBeGreaterThan(150);
    const cacheAfterFirstPass = getMaterialCacheSize();
    expect(cacheAfterFirstPass).toBeGreaterThan(10);

    // Building 30+ more models must NOT grow material cache
    for (let i = 0; i < 10; i += 1) {
      createCharacterMesh('ayam');
      createVehicleMesh('angkot');
      createObstacleMesh(i);
      createRaftMesh(i % 2 === 0 ? 2 : 3);
      createLilyMesh(i % 2 === 0);
      createCoinMesh();
    }
    expect(getMaterialCacheSize()).toBe(cacheAfterFirstPass);
  });

  it('caches materials distinctly by color, emissive color, and emissive intensity', () => {
    const baseA = getCachedMaterial(0xffd23f);
    const baseB = getCachedMaterial(0xffd23f, 0x000000, 0);
    const emissiveA = getCachedMaterial(0xffd23f, 0xf5a623, 0.35);
    const emissiveB = getCachedMaterial(0xffd23f, 0xf5a623, 0.85);

    expect(baseA).toBe(baseB);
    expect(baseA).not.toBe(emissiveA);
    expect(emissiveA).not.toBe(emissiveB);
  });
});
