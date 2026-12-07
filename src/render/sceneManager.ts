import * as THREE from 'three';

const BASE_FRUSTUM_HEIGHT = 14;
const MIN_FRUSTUM_WIDTH = 13.2;
const CAMERA_OFFSET = new THREE.Vector3(7, 11, 8);
const SUN_OFFSET = new THREE.Vector3(12, 20, 10);
const RIM_OFFSET = new THREE.Vector3(-8, 9, -6);
const SHADOW_HALF_EXTENT = 13;
const LOOK_AHEAD_ROWS = 2.2;

export class SceneManager {
  readonly scene: THREE.Scene;
  readonly camera: THREE.OrthographicCamera;
  readonly renderer: THREE.WebGLRenderer;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly shadowMapSize: number;

  constructor(container: HTMLElement) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xdcf3ff);
    this.scene.fog = new THREE.Fog(0xdcf3ff, 24, 42);

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);

    this.camera = new THREE.OrthographicCamera(-7, 7, 7, -7, 0.1, 100);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Three-point tropical toy-box lighting
    const hemi = new THREE.HemisphereLight(0xdff6ff, 0xb89c72, 0.9);
    this.scene.add(hemi);

    const isMobileViewport = Math.min(width, height) < 600;
    this.shadowMapSize = isMobileViewport ? 512 : 1024;

    this.sunLight = new THREE.DirectionalLight(0xfff6e0, 1.22);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(this.shadowMapSize, this.shadowMapSize);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 55;
    this.sunLight.shadow.camera.left = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.right = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.top = SHADOW_HALF_EXTENT;
    this.sunLight.shadow.camera.bottom = -SHADOW_HALF_EXTENT;
    this.sunLight.shadow.bias = -0.0008;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x9be0ff, 0.28);
    this.rimLight.castShadow = false;
    this.scene.add(this.rimLight);
    this.scene.add(this.rimLight.target);

    this.resize(width, height);
    this.updateCamera(0, 0);
  }

  resize(width: number, height: number): void {
    const safeW = Math.max(width, 1);
    const safeH = Math.max(height, 1);
    const aspect = safeW / safeH;

    const effectiveWidth = Math.max(BASE_FRUSTUM_HEIGHT * aspect, MIN_FRUSTUM_WIDTH);
    const effectiveHeight = effectiveWidth / aspect;

    this.camera.left = -effectiveWidth / 2;
    this.camera.right = effectiveWidth / 2;
    this.camera.top = effectiveHeight / 2;
    this.camera.bottom = -effectiveHeight / 2;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(safeW, safeH);
  }

  updateCamera(
    camX: number,
    cameraRow: number,
    shakeX = 0,
    shakeY = 0,
    shakeZ = 0,
  ): void {
    const targetZ = -(cameraRow + LOOK_AHEAD_ROWS);
    this.camera.position.set(
      camX + CAMERA_OFFSET.x + shakeX,
      CAMERA_OFFSET.y + shakeY,
      targetZ + CAMERA_OFFSET.z + shakeZ,
    );
    this.camera.lookAt(camX + shakeX * 0.4, shakeY * 0.4, targetZ + shakeZ * 0.4);

    // Shadow texel snapping eliminates shimmering voxel shadow edges while scrolling
    const texelWorld = (SHADOW_HALF_EXTENT * 2) / this.shadowMapSize;
    const snapX = Math.round(camX / texelWorld) * texelWorld;
    const snapZ = Math.round(targetZ / texelWorld) * texelWorld;

    this.sunLight.target.position.set(snapX, 0, snapZ);
    this.sunLight.position.set(
      snapX + SUN_OFFSET.x,
      SUN_OFFSET.y,
      snapZ + SUN_OFFSET.z,
    );
    this.sunLight.target.updateMatrixWorld();

    this.rimLight.target.position.set(camX, 0, targetZ);
    this.rimLight.position.set(camX + RIM_OFFSET.x, RIM_OFFSET.y, targetZ + RIM_OFFSET.z);
    this.rimLight.target.updateMatrixWorld();
  }

  render(): void {
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
