import * as THREE from 'three';

export interface VoxelPart {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  color: number;
  emissive?: number;
  emissiveIntensity?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
}

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const materialCache = new Map<string, THREE.MeshLambertMaterial>();

export function getUnitBoxGeometry(): THREE.BoxGeometry {
  return UNIT_BOX;
}

export function getCachedMaterial(
  color: number,
  emissive = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshLambertMaterial {
  const key = `${color}_${emissive}_${emissiveIntensity}`;
  const existing = materialCache.get(key);
  if (existing) return existing;

  const mat = new THREE.MeshLambertMaterial({
    color,
    emissive,
    emissiveIntensity,
  });
  materialCache.set(key, mat);
  return mat;
}

export function getMaterialCacheSize(): number {
  return materialCache.size;
}

export function buildVoxelGroup(
  parts: readonly VoxelPart[],
  options: { castShadow?: boolean; receiveShadow?: boolean } = {},
): THREE.Group {
  const group = new THREE.Group();
  const defaultCast = options.castShadow ?? true;
  const defaultReceive = options.receiveShadow ?? true;

  for (const part of parts) {
    const mesh = new THREE.Mesh(
      UNIT_BOX,
      getCachedMaterial(part.color, part.emissive ?? 0x000000, part.emissiveIntensity ?? 0),
    );
    mesh.position.set(part.x, part.y, part.z);
    mesh.scale.set(part.w, part.h, part.d);
    mesh.castShadow = part.castShadow ?? defaultCast;
    mesh.receiveShadow = part.receiveShadow ?? defaultReceive;
    group.add(mesh);
  }
  return group;
}
