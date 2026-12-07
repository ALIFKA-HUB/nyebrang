import * as THREE from 'three';
import type { CharacterId } from '../core/types';
import {
  buildVoxelGroup,
  getCachedMaterial,
  getUnitBoxGeometry,
  type VoxelPart,
} from './voxelBuilder';

const CHARACTER_PARTS: Record<CharacterId, VoxelPart[]> = {
  ayam: [
    // Legs & feet
    { x: -0.11, y: 0.08, z: 0.02, w: 0.07, h: 0.16, d: 0.07, color: 0xff9f1c },
    { x: 0.11, y: 0.08, z: 0.02, w: 0.07, h: 0.16, d: 0.07, color: 0xff9f1c },
    { x: -0.11, y: 0.02, z: -0.02, w: 0.1, h: 0.04, d: 0.16, color: 0xff9f1c },
    { x: 0.11, y: 0.02, z: -0.02, w: 0.1, h: 0.04, d: 0.16, color: 0xff9f1c },
    // Cream body & brown wings/tail
    { x: 0, y: 0.34, z: 0.02, w: 0.48, h: 0.36, d: 0.52, color: 0xfff8eb },
    { x: -0.27, y: 0.34, z: 0.03, w: 0.08, h: 0.24, d: 0.34, color: 0x8d5524 },
    { x: 0.27, y: 0.34, z: 0.03, w: 0.08, h: 0.24, d: 0.34, color: 0x8d5524 },
    { x: 0, y: 0.44, z: 0.3, w: 0.26, h: 0.22, d: 0.14, color: 0x8d5524 },
    // Head
    { x: 0, y: 0.62, z: -0.1, w: 0.34, h: 0.28, d: 0.32, color: 0xfff8eb },
    // 3-step red comb & wattle
    { x: 0, y: 0.82, z: -0.16, w: 0.09, h: 0.12, d: 0.1, color: 0xe63946 },
    { x: 0, y: 0.8, z: -0.06, w: 0.09, h: 0.1, d: 0.1, color: 0xe63946 },
    { x: 0, y: 0.77, z: 0.03, w: 0.08, h: 0.07, d: 0.08, color: 0xe63946 },
    { x: 0, y: 0.51, z: -0.28, w: 0.08, h: 0.1, d: 0.06, color: 0xe63946 },
    // Orange beak & dark eyes
    { x: 0, y: 0.6, z: -0.31, w: 0.12, h: 0.09, d: 0.14, color: 0xff9f1c },
    { x: -0.17, y: 0.65, z: -0.16, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
    { x: 0.17, y: 0.65, z: -0.16, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
  ],
  bebek: [
    // Webbed orange feet
    { x: -0.13, y: 0.04, z: -0.02, w: 0.14, h: 0.08, d: 0.2, color: 0xfb8500 },
    { x: 0.13, y: 0.04, z: -0.02, w: 0.14, h: 0.08, d: 0.2, color: 0xfb8500 },
    // Plump yellow body & wings & upturned tail
    { x: 0, y: 0.28, z: 0.04, w: 0.5, h: 0.34, d: 0.58, color: 0xffd60a },
    { x: -0.27, y: 0.28, z: 0.05, w: 0.08, h: 0.22, d: 0.36, color: 0xffc300 },
    { x: 0.27, y: 0.28, z: 0.05, w: 0.08, h: 0.22, d: 0.36, color: 0xffc300 },
    { x: 0, y: 0.44, z: 0.34, w: 0.24, h: 0.14, d: 0.14, color: 0xffd60a },
    // Head & tuft
    { x: 0, y: 0.58, z: -0.14, w: 0.36, h: 0.3, d: 0.34, color: 0xffd60a },
    { x: 0, y: 0.76, z: -0.12, w: 0.1, h: 0.07, d: 0.12, color: 0xffc300 },
    // Wide flat orange bill & eyes
    { x: 0, y: 0.54, z: -0.38, w: 0.24, h: 0.08, d: 0.2, color: 0xfb8500 },
    { x: -0.18, y: 0.62, z: -0.2, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
    { x: 0.18, y: 0.62, z: -0.2, w: 0.04, h: 0.07, d: 0.07, color: 0x1d1e2c },
  ],
  kucing: [
    // Paws
    { x: -0.14, y: 0.08, z: -0.14, w: 0.12, h: 0.16, d: 0.14, color: 0xfff3e0 },
    { x: 0.14, y: 0.08, z: -0.14, w: 0.12, h: 0.16, d: 0.14, color: 0xfff3e0 },
    { x: -0.14, y: 0.08, z: 0.16, w: 0.12, h: 0.16, d: 0.14, color: 0xf77f00 },
    { x: 0.14, y: 0.08, z: 0.16, w: 0.12, h: 0.16, d: 0.14, color: 0xf77f00 },
    // Ginger body + tabby stripes + cream chest
    { x: 0, y: 0.32, z: 0.02, w: 0.46, h: 0.32, d: 0.52, color: 0xf77f00 },
    { x: 0, y: 0.49, z: 0.0, w: 0.47, h: 0.05, d: 0.1, color: 0xbc4700 },
    { x: 0, y: 0.49, z: 0.16, w: 0.47, h: 0.05, d: 0.1, color: 0xbc4700 },
    { x: 0, y: 0.28, z: -0.24, w: 0.26, h: 0.22, d: 0.06, color: 0xfff3e0 },
    // Head + ears + inner pink + nose + eyes
    { x: 0, y: 0.58, z: -0.12, w: 0.42, h: 0.3, d: 0.34, color: 0xf77f00 },
    { x: -0.14, y: 0.78, z: -0.1, w: 0.12, h: 0.12, d: 0.1, color: 0xf77f00 },
    { x: 0.14, y: 0.78, z: -0.1, w: 0.12, h: 0.12, d: 0.1, color: 0xf77f00 },
    { x: -0.14, y: 0.77, z: -0.15, w: 0.06, h: 0.06, d: 0.03, color: 0xff8fab },
    { x: 0.14, y: 0.77, z: -0.15, w: 0.06, h: 0.06, d: 0.03, color: 0xff8fab },
    { x: 0, y: 0.54, z: -0.3, w: 0.16, h: 0.1, d: 0.05, color: 0xfff3e0 },
    { x: 0, y: 0.56, z: -0.33, w: 0.07, h: 0.05, d: 0.04, color: 0xff8fab },
    { x: -0.12, y: 0.62, z: -0.29, w: 0.06, h: 0.07, d: 0.04, color: 0x1d1e2c },
    { x: 0.12, y: 0.62, z: -0.29, w: 0.06, h: 0.07, d: 0.04, color: 0x1d1e2c },
    // Upright curved tail
    { x: 0, y: 0.56, z: 0.31, w: 0.1, h: 0.32, d: 0.1, color: 0xf77f00 },
    { x: 0, y: 0.73, z: 0.34, w: 0.1, h: 0.08, d: 0.14, color: 0xbc4700 },
  ],
  ojol: [
    // Dark trousers & sneakers
    { x: -0.12, y: 0.1, z: 0, w: 0.15, h: 0.2, d: 0.18, color: 0x1f2421 },
    { x: 0.12, y: 0.1, z: 0, w: 0.15, h: 0.2, d: 0.18, color: 0x1f2421 },
    // Iconic green jacket + black shoulder stripe
    { x: 0, y: 0.38, z: 0, w: 0.44, h: 0.36, d: 0.3, color: 0x00aa13 },
    { x: 0, y: 0.53, z: 0, w: 0.46, h: 0.08, d: 0.32, color: 0x1f2421 },
    // Arms
    { x: -0.28, y: 0.37, z: -0.02, w: 0.12, h: 0.28, d: 0.14, color: 0x00aa13 },
    { x: 0.28, y: 0.37, z: -0.02, w: 0.12, h: 0.28, d: 0.14, color: 0x00aa13 },
    // Insulated thermal delivery box on back
    { x: 0, y: 0.42, z: 0.27, w: 0.36, h: 0.34, d: 0.24, color: 0x00880f },
    { x: 0, y: 0.58, z: 0.27, w: 0.38, h: 0.05, d: 0.26, color: 0x1f2421 },
    // Face + green helmet + dark visor
    { x: 0, y: 0.67, z: -0.04, w: 0.3, h: 0.24, d: 0.28, color: 0xf4c29f },
    { x: 0, y: 0.74, z: 0.01, w: 0.38, h: 0.26, d: 0.36, color: 0x00aa13 },
    { x: 0, y: 0.7, z: -0.18, w: 0.32, h: 0.11, d: 0.08, color: 0x1d3557 },
  ],
  robot: [
    // Box legs
    { x: -0.13, y: 0.1, z: 0, w: 0.14, h: 0.2, d: 0.18, color: 0x8d623b },
    { x: 0.13, y: 0.1, z: 0, w: 0.14, h: 0.2, d: 0.18, color: 0x8d623b },
    // Cardboard torso + packing tape
    { x: 0, y: 0.38, z: 0, w: 0.48, h: 0.36, d: 0.36, color: 0xb07d4f },
    { x: 0, y: 0.38, z: -0.185, w: 0.48, h: 0.07, d: 0.02, color: 0xedd6b4 },
    { x: 0, y: 0.38, z: -0.185, w: 0.08, h: 0.36, d: 0.02, color: 0xedd6b4 },
    // Cardboard arms
    { x: -0.3, y: 0.38, z: 0, w: 0.11, h: 0.28, d: 0.14, color: 0x9c6c42 },
    { x: 0.3, y: 0.38, z: 0, w: 0.11, h: 0.28, d: 0.14, color: 0x9c6c42 },
    // Box head + glowing cyan LED eyes + antenna
    { x: 0, y: 0.72, z: 0, w: 0.42, h: 0.32, d: 0.36, color: 0xb07d4f },
    { x: 0, y: 0.885, z: 0, w: 0.42, h: 0.03, d: 0.1, color: 0xedd6b4 },
    {
      x: -0.1,
      y: 0.73,
      z: -0.185,
      w: 0.1,
      h: 0.08,
      d: 0.03,
      color: 0x00f5d4,
      emissive: 0x00bfa5,
      emissiveIntensity: 0.85,
    },
    {
      x: 0.1,
      y: 0.73,
      z: -0.185,
      w: 0.1,
      h: 0.08,
      d: 0.03,
      color: 0x00f5d4,
      emissive: 0x00bfa5,
      emissiveIntensity: 0.85,
    },
    { x: 0, y: 0.96, z: 0, w: 0.05, h: 0.14, d: 0.05, color: 0xadb5bd },
    {
      x: 0,
      y: 1.05,
      z: 0,
      w: 0.09,
      h: 0.09,
      d: 0.09,
      color: 0xff4d6d,
      emissive: 0xff2a55,
      emissiveIntensity: 0.7,
    },
  ],
};

let cachedPlayerShadowMat: THREE.MeshBasicMaterial | null = null;

export function createCharacterMesh(id: CharacterId): THREE.Group {
  return buildVoxelGroup(CHARACTER_PARTS[id]);
}

export function createVehicleMesh(kind: 'bajaj' | 'angkot' | 'truk' | 'krl'): THREE.Group {
  if (kind === 'bajaj') {
    return buildVoxelGroup([
      // 3 wheels (1 front +X, 2 rear -X)
      { x: 0.4, y: 0.13, z: 0, w: 0.22, h: 0.26, d: 0.16, color: 0x222222 },
      { x: -0.32, y: 0.13, z: -0.3, w: 0.24, h: 0.26, d: 0.14, color: 0x222222 },
      { x: -0.32, y: 0.13, z: 0.3, w: 0.24, h: 0.26, d: 0.14, color: 0x222222 },
      // Iconic bright orange body & narrow front nose
      { x: -0.1, y: 0.34, z: 0, w: 0.72, h: 0.32, d: 0.68, color: 0xff6b2b },
      { x: 0.36, y: 0.32, z: 0, w: 0.28, h: 0.26, d: 0.44, color: 0xff6b2b },
      // Windshield + dark stepped tarpaulin curved roof
      { x: 0.2, y: 0.58, z: 0, w: 0.16, h: 0.22, d: 0.56, color: 0xa8e6ff },
      { x: -0.14, y: 0.68, z: 0, w: 0.68, h: 0.16, d: 0.66, color: 0x2b2d42 },
      { x: -0.16, y: 0.77, z: 0, w: 0.52, h: 0.08, d: 0.54, color: 0x2b2d42 },
      // Front headlamp + rear trim
      {
        x: 0.51,
        y: 0.36,
        z: 0,
        w: 0.05,
        h: 0.1,
        d: 0.14,
        color: 0xfff3b0,
        emissive: 0xffd23f,
        emissiveIntensity: 0.6,
      },
      { x: -0.47, y: 0.32, z: 0, w: 0.04, h: 0.12, d: 0.52, color: 0x2b2d42 },
    ]);
  }

  if (kind === 'angkot') {
    return buildVoxelGroup([
      // 4 wheels
      { x: 0.48, y: 0.14, z: -0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      { x: 0.48, y: 0.14, z: 0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      { x: -0.48, y: 0.14, z: -0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      { x: -0.48, y: 0.14, z: 0.34, w: 0.26, h: 0.28, d: 0.14, color: 0x222222 },
      // Sky-blue minivan lower body + yellow city stripe
      { x: 0, y: 0.34, z: 0, w: 1.56, h: 0.32, d: 0.74, color: 0x2ec4f1 },
      { x: 0, y: 0.36, z: 0, w: 1.58, h: 0.09, d: 0.76, color: 0xffd23f },
      // Cabin upper & tinted windows + open side door shadow
      { x: -0.05, y: 0.64, z: 0, w: 1.4, h: 0.32, d: 0.7, color: 0x2ec4f1 },
      { x: 0.64, y: 0.62, z: 0, w: 0.06, h: 0.22, d: 0.6, color: 0xa8e6ff },
      { x: -0.1, y: 0.63, z: 0, w: 1.08, h: 0.2, d: 0.73, color: 0x1d3557 },
      { x: 0.18, y: 0.46, z: 0.37, w: 0.32, h: 0.42, d: 0.04, color: 0x1b2234 },
      // Roof route board + headlights + taillights
      { x: 0.56, y: 0.84, z: 0, w: 0.16, h: 0.1, d: 0.4, color: 0xffd23f },
      {
        x: 0.79,
        y: 0.32,
        z: -0.22,
        w: 0.04,
        h: 0.1,
        d: 0.14,
        color: 0xfff3b0,
        emissive: 0xffd23f,
        emissiveIntensity: 0.6,
      },
      {
        x: 0.79,
        y: 0.32,
        z: 0.22,
        w: 0.04,
        h: 0.1,
        d: 0.14,
        color: 0xfff3b0,
        emissive: 0xffd23f,
        emissiveIntensity: 0.6,
      },
      { x: -0.79, y: 0.32, z: -0.24, w: 0.04, h: 0.1, d: 0.12, color: 0xe63946 },
      { x: -0.79, y: 0.32, z: 0.24, w: 0.04, h: 0.1, d: 0.12, color: 0xe63946 },
    ]);
  }

  if (kind === 'truk') {
    return buildVoxelGroup([
      // 6 wheels
      { x: 0.85, y: 0.16, z: -0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: 0.85, y: 0.16, z: 0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.35, y: 0.16, z: -0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.35, y: 0.16, z: 0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.92, y: 0.16, z: -0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      { x: -0.92, y: 0.16, z: 0.36, w: 0.3, h: 0.32, d: 0.16, color: 0x222222 },
      // Dark chassis beam
      { x: 0, y: 0.26, z: 0, w: 2.52, h: 0.14, d: 0.72, color: 0x2b2d42 },
      // Yellow tilt cab + windshield + black grille + side mirrors
      { x: 0.88, y: 0.62, z: 0, w: 0.76, h: 0.66, d: 0.76, color: 0xf2b705 },
      { x: 1.25, y: 0.72, z: 0, w: 0.06, h: 0.28, d: 0.66, color: 0xa8e6ff },
      { x: 1.27, y: 0.44, z: 0, w: 0.04, h: 0.18, d: 0.54, color: 0x1b2234 },
      { x: 1.15, y: 0.7, z: -0.43, w: 0.06, h: 0.14, d: 0.08, color: 0x1b2234 },
      { x: 1.15, y: 0.7, z: 0.43, w: 0.06, h: 0.14, d: 0.08, color: 0x1b2234 },
      // Tall white cargo box + red Nusantara safety stripe + roof trim
      { x: -0.44, y: 0.76, z: 0, w: 1.72, h: 0.94, d: 0.82, color: 0xf4f6f8 },
      { x: -0.44, y: 0.68, z: 0, w: 1.74, h: 0.14, d: 0.84, color: 0xe63946 },
      { x: -0.44, y: 1.24, z: 0, w: 1.66, h: 0.05, d: 0.76, color: 0xdbe2ea },
      // Headlamps
      {
        x: 1.28,
        y: 0.42,
        z: -0.28,
        w: 0.04,
        h: 0.1,
        d: 0.12,
        color: 0xfff3b0,
        emissive: 0xffd23f,
        emissiveIntensity: 0.6,
      },
      {
        x: 1.28,
        y: 0.42,
        z: 0.28,
        w: 0.04,
        h: 0.1,
        d: 0.12,
        color: 0xfff3b0,
        emissive: 0xffd23f,
        emissiveIntensity: 0.6,
      },
    ]);
  }

  // KRL Commuter Line (10.0 tile length, 3 articulated commuter cars)
  const krlParts: VoxelPart[] = [
    { x: 0, y: 0.16, z: 0, w: 9.8, h: 0.2, d: 0.74, color: 0x2b2d42 },
  ];
  const carCenters = [-3.3, 0, 3.3];
  for (const cx of carCenters) {
    krlParts.push(
      { x: cx, y: 0.66, z: 0, w: 3.12, h: 0.86, d: 0.84, color: 0xe5e9f0 },
      { x: cx, y: 0.42, z: 0, w: 3.14, h: 0.2, d: 0.86, color: 0xd93829 },
      { x: cx, y: 0.56, z: 0, w: 3.14, h: 0.08, d: 0.86, color: 0xffd23f },
      { x: cx, y: 0.78, z: 0, w: 2.86, h: 0.24, d: 0.86, color: 0x1d3557 },
      { x: cx - 0.6, y: 1.15, z: 0, w: 0.9, h: 0.12, d: 0.56, color: 0xcbd2db },
      { x: cx + 0.6, y: 1.15, z: 0, w: 0.9, h: 0.12, d: 0.56, color: 0xcbd2db },
    );
  }
  // Red commuter front/rear nose plates + bright headlamps
  krlParts.push(
    { x: 4.88, y: 0.66, z: 0, w: 0.12, h: 0.82, d: 0.82, color: 0xd93829 },
    { x: -4.88, y: 0.66, z: 0, w: 0.12, h: 0.82, d: 0.82, color: 0xd93829 },
    {
      x: 4.95,
      y: 0.42,
      z: -0.24,
      w: 0.05,
      h: 0.12,
      d: 0.14,
      color: 0xffffff,
      emissive: 0xfff3b0,
      emissiveIntensity: 0.9,
    },
    {
      x: 4.95,
      y: 0.42,
      z: 0.24,
      w: 0.05,
      h: 0.12,
      d: 0.14,
      color: 0xffffff,
      emissive: 0xfff3b0,
      emissiveIntensity: 0.9,
    },
  );
  return buildVoxelGroup(krlParts);
}

export function createRaftMesh(width: number): THREE.Group {
  const parts: VoxelPart[] = [];
  const culmOffsets = [-0.28, -0.095, 0.095, 0.28];
  const raftW = width - 0.08;
  culmOffsets.forEach((zOff, i) => {
    parts.push({
      x: 0,
      y: -0.05,
      z: zOff,
      w: raftW,
      h: 0.16,
      d: 0.16,
      color: i % 2 === 0 ? 0xc9a24b : 0xb08a36,
    });
  });
  // Dark rattan lashings across culms
  const lashingX = [-raftW * 0.34, raftW * 0.34];
  for (const lx of lashingX) {
    parts.push({
      x: lx,
      y: 0.01,
      z: 0,
      w: 0.12,
      h: 0.11,
      d: 0.78,
      color: 0x5c4028,
    });
  }
  // Bamboo node rings
  const nodePositions = width >= 2.8 ? [-raftW * 0.12, raftW * 0.12] : [0];
  for (const nx of nodePositions) {
    parts.push({
      x: nx,
      y: -0.04,
      z: 0,
      w: 0.07,
      h: 0.18,
      d: 0.72,
      color: 0x8c6d2e,
    });
  }
  return buildVoxelGroup(parts);
}

export function createLilyMesh(hasFlower: boolean): THREE.Group {
  const parts: VoxelPart[] = [
    { x: 0, y: -0.09, z: 0, w: 0.76, h: 0.08, d: 0.76, color: 0x4caf50 },
    { x: 0.06, y: -0.07, z: -0.06, w: 0.56, h: 0.05, d: 0.56, color: 0x66bb6a },
    // Dark wedge notch visual accent
    { x: 0.26, y: -0.08, z: 0.26, w: 0.24, h: 0.09, d: 0.24, color: 0x38a3e8, castShadow: false },
  ];
  if (hasFlower) {
    parts.push(
      { x: -0.14, y: 0.01, z: -0.14, w: 0.18, h: 0.12, d: 0.18, color: 0xff70a6 },
      { x: -0.14, y: 0.09, z: -0.14, w: 0.1, h: 0.08, d: 0.1, color: 0xffd23f },
    );
  }
  return buildVoxelGroup(parts, { castShadow: false, receiveShadow: true });
}

export function createObstacleMesh(variant: number): THREE.Group {
  const kind = Math.abs(variant) % 5;

  if (kind === 0 || kind === 1) {
    // Tropical Palm Tree (curved stepped trunk + 4 fronds + coconuts)
    return buildVoxelGroup([
      { x: 0, y: 0.25, z: 0, w: 0.24, h: 0.5, d: 0.24, color: 0x8c5a32 },
      { x: 0.05, y: 0.72, z: -0.03, w: 0.22, h: 0.46, d: 0.22, color: 0x9c6644 },
      { x: 0.09, y: 1.15, z: -0.05, w: 0.2, h: 0.44, d: 0.2, color: 0x8c5a32 },
      // Coconuts
      { x: 0.02, y: 1.32, z: 0.08, w: 0.14, h: 0.14, d: 0.14, color: 0x5c3a1e },
      { x: 0.16, y: 1.32, z: -0.12, w: 0.14, h: 0.14, d: 0.14, color: 0x5c3a1e },
      // Fronds
      { x: 0.09, y: 1.46, z: -0.05, w: 0.42, h: 0.18, d: 0.42, color: 0x3b9c3f },
      { x: 0.48, y: 1.42, z: -0.05, w: 0.44, h: 0.12, d: 0.26, color: 0x4db84f },
      { x: -0.3, y: 1.42, z: -0.05, w: 0.44, h: 0.12, d: 0.26, color: 0x4db84f },
      { x: 0.09, y: 1.42, z: 0.34, w: 0.26, h: 0.12, d: 0.44, color: 0x4db84f },
      { x: 0.09, y: 1.42, z: -0.44, w: 0.26, h: 0.12, d: 0.44, color: 0x4db84f },
    ]);
  }

  if (kind === 2 || kind === 3) {
    // Lush Nusantara City Tree (layered voxel canopy)
    const canopyTone = kind === 2 ? 0x43a047 : 0x558b2f;
    const canopyLight = kind === 2 ? 0x66bb6a : 0x7cb342;
    return buildVoxelGroup([
      { x: 0, y: 0.28, z: 0, w: 0.28, h: 0.56, d: 0.28, color: 0x795548 },
      { x: 0, y: 0.72, z: 0, w: 0.82, h: 0.44, d: 0.82, color: canopyTone },
      { x: 0, y: 1.12, z: 0, w: 0.66, h: 0.38, d: 0.66, color: canopyLight },
      { x: 0, y: 1.42, z: 0, w: 0.4, h: 0.24, d: 0.4, color: canopyTone },
    ]);
  }

  // Gerobak Bakso Nusantara (wooden cart + blue tarp awning + dandang pot + 2 wheels)
  return buildVoxelGroup([
    { x: -0.26, y: 0.16, z: -0.22, w: 0.14, h: 0.32, d: 0.32, color: 0x222222 },
    { x: 0.26, y: 0.16, z: -0.22, w: 0.14, h: 0.32, d: 0.32, color: 0x222222 },
    { x: 0, y: 0.42, z: 0, w: 0.78, h: 0.44, d: 0.56, color: 0x9c6644 },
    { x: -0.14, y: 0.74, z: 0, w: 0.34, h: 0.24, d: 0.42, color: 0xa8e6ff },
    { x: 0.2, y: 0.72, z: 0, w: 0.24, h: 0.22, d: 0.24, color: 0xced4da },
    { x: 0, y: 0.98, z: 0, w: 0.86, h: 0.12, d: 0.68, color: 0x2ec4f1 },
    { x: 0, y: 1.05, z: 0, w: 0.86, h: 0.05, d: 0.24, color: 0xffd23f },
  ]);
}

export interface CrossingGateRig {
  group: THREE.Group;
  lampLeft: THREE.Mesh;
  lampRight: THREE.Mesh;
  armLeft: THREE.Group;
  armRight: THREE.Group;
}

export function createCrossingGateMesh(): CrossingGateRig {
  const group = new THREE.Group();
  const unit = getUnitBoxGeometry();

  const buildSide = (xPos: number, dirSign: 1 | -1) => {
    const post = buildVoxelGroup([
      { x: xPos, y: 0.16, z: 0.32, w: 0.24, h: 0.32, d: 0.24, color: 0xffd23f },
      { x: xPos, y: 0.58, z: 0.32, w: 0.14, h: 0.6, d: 0.14, color: 0x2b2d42 },
      { x: xPos, y: 0.92, z: 0.32, w: 0.44, h: 0.14, d: 0.14, color: 0x2b2d42 },
    ]);
    group.add(post);

    const lamp = new THREE.Mesh(unit, getCachedMaterial(0x5a1a1a, 0x000000, 0));
    lamp.position.set(xPos, 0.92, 0.24);
    lamp.scale.set(0.16, 0.16, 0.08);
    group.add(lamp);

    const armPivot = new THREE.Group();
    armPivot.position.set(xPos, 0.46, 0.32);
    const armBeam = buildVoxelGroup([
      { x: dirSign * 0.45, y: 0, z: 0, w: 0.9, h: 0.08, d: 0.08, color: 0xe63946 },
      { x: dirSign * 0.3, y: 0, z: 0, w: 0.2, h: 0.085, d: 0.085, color: 0xf4f6f8 },
      { x: dirSign * 0.7, y: 0, z: 0, w: 0.2, h: 0.085, d: 0.085, color: 0xf4f6f8 },
    ]);
    armPivot.add(armBeam);
    // Raised by default (vertical)
    armPivot.rotation.z = dirSign * 1.35;
    group.add(armPivot);
    return { lamp, armPivot };
  };

  const left = buildSide(-4.65, 1);
  const right = buildSide(4.65, -1);

  return {
    group,
    lampLeft: left.lamp,
    lampRight: right.lamp,
    armLeft: left.armPivot,
    armRight: right.armPivot,
  };
}

export function createCoinMesh(): THREE.Group {
  const coin = buildVoxelGroup(
    [
      {
        x: 0,
        y: 0,
        z: 0,
        w: 0.34,
        h: 0.34,
        d: 0.12,
        color: 0xffd23f,
        emissive: 0xf5a623,
        emissiveIntensity: 0.35,
      },
      {
        x: 0,
        y: 0,
        z: 0,
        w: 0.22,
        h: 0.22,
        d: 0.16,
        color: 0xf5a623,
        emissive: 0xf5a623,
        emissiveIntensity: 0.25,
      },
    ],
    { castShadow: true, receiveShadow: false },
  );
  coin.rotation.z = Math.PI / 4;
  return coin;
}

export function createEagleMesh(): THREE.Group {
  return buildVoxelGroup([
    // Body & cream chest (Elang Jawa)
    { x: 0, y: 0, z: 0, w: 0.62, h: 0.44, d: 1.0, color: 0x5c3a21 },
    { x: 0, y: -0.12, z: -0.18, w: 0.5, h: 0.24, d: 0.54, color: 0xf3e5ab },
    // Wide wings (2.8+ tiles span)
    { x: -0.95, y: 0.08, z: 0.05, w: 1.35, h: 0.12, d: 0.64, color: 0x4a2e19 },
    { x: 0.95, y: 0.08, z: 0.05, w: 1.35, h: 0.12, d: 0.64, color: 0x4a2e19 },
    { x: -1.45, y: 0.04, z: 0.14, w: 0.45, h: 0.09, d: 0.42, color: 0x3b2313 },
    { x: 1.45, y: 0.04, z: 0.14, w: 0.45, h: 0.09, d: 0.42, color: 0x3b2313 },
    // Tail fan
    { x: 0, y: 0.02, z: 0.7, w: 0.72, h: 0.1, d: 0.45, color: 0x4a2e19 },
    // Head + hooked yellow beak + talons
    { x: 0, y: 0.14, z: -0.62, w: 0.4, h: 0.34, d: 0.38, color: 0x5c3a21 },
    { x: 0, y: 0.08, z: -0.88, w: 0.16, h: 0.16, d: 0.22, color: 0xffc300 },
    { x: -0.18, y: -0.32, z: -0.08, w: 0.14, h: 0.22, d: 0.18, color: 0xffc300 },
    { x: 0.18, y: -0.32, z: -0.08, w: 0.14, h: 0.22, d: 0.18, color: 0xffc300 },
  ]);
}

export function createPlayerShadowMesh(): THREE.Mesh {
  if (!cachedPlayerShadowMat) {
    cachedPlayerShadowMat = new THREE.MeshBasicMaterial({
      color: 0x162238,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    });
  }
  const mesh = new THREE.Mesh(getUnitBoxGeometry(), cachedPlayerShadowMat);
  mesh.scale.set(0.58, 0.02, 0.58);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}
