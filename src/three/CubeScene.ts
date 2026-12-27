import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import {
  COLOR_HEX,
  FACE_AXIS,
  FACE_SIGN,
  type Color,
  type CubeState,
  type Order,
  type Turn,
} from "../domain/cube/types";
import {
  cubieCoordinates,
  faceletIndexAtPositionNormal,
  isSurfaceCubie,
  rotateVector,
  type Vec3,
} from "../domain/cube/geometry";

export interface CubeSceneOptions {
  initialState: CubeState;
  onStickerClick?: (faceletIndex: number) => void;
}

export interface CubeSceneApi {
  setState(state: CubeState): void;
  rebuild(state: CubeState, resetView?: boolean): void;
  animateTurn(turn: Turn, durationMs?: number): Promise<void>;
  setEditMode(enabled: boolean): void;
  resetView(): void;
  dispose(): void;
}

interface CubieRecord {
  group: THREE.Group;
  coordinate: Vec3;
}

interface StickerRecord {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
  localNormal: Vec3;
  cubie: CubieRecord;
}

interface PendingAnimation {
  start: number;
  duration: number;
  axis: 0 | 1 | 2;
  angle: number;
  quarterTurns: number;
  movers: CubieRecord[];
  resolve: () => void;
  reject: (error: Error) => void;
}

const AXES: { normal: Vec3; rotation: [number, number, number] }[] = [
  { normal: [0, 0, 1], rotation: [0, 0, 0] },
  { normal: [0, 0, -1], rotation: [0, Math.PI, 0] },
  { normal: [1, 0, 0], rotation: [0, Math.PI / 2, 0] },
  { normal: [-1, 0, 0], rotation: [0, -Math.PI / 2, 0] },
  { normal: [0, 1, 0], rotation: [-Math.PI / 2, 0, 0] },
  { normal: [0, -1, 0], rotation: [Math.PI / 2, 0, 0] },
];

function setEulerAxis(
  euler: THREE.Euler,
  axis: 0 | 1 | 2,
  value: number,
): void {
  if (axis === 0) euler.x = value;
  else if (axis === 1) euler.y = value;
  else euler.z = value;
}

export class CubeScene implements CubeSceneApi {
  private readonly container: HTMLElement;
  private readonly onStickerClick?: (faceletIndex: number) => void;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly cubeGroup = new THREE.Group();
  private readonly pivot = new THREE.Group();
  private readonly bodyGeometry: RoundedBoxGeometry;
  private readonly stickerGeometry: RoundedBoxGeometry;
  private readonly bodyMaterial: THREE.MeshStandardMaterial;
  private readonly resizeObserver: ResizeObserver;
  private readonly ground: THREE.Mesh;

  private order: Order;
  private facelets: Color[];
  private cubies: CubieRecord[] = [];
  private stickers: StickerRecord[] = [];
  private stickerMeshes: THREE.Mesh[] = [];
  private editMode = false;
  private hoveredFacelet: number | null = null;
  private pointerDown: { x: number; y: number; id: number } | null = null;
  private isDragging = false;
  private animation: PendingAnimation | null = null;
  private animationFrame = 0;
  private disposed = false;

  constructor(container: HTMLElement, options: CubeSceneOptions) {
    this.container = container;
    this.onStickerClick = options.onStickerClick;
    this.order = options.initialState.order;
    this.facelets = options.initialState.facelets.slice();

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "none";
    this.renderer.domElement.setAttribute("aria-label", "可交互的三维魔方");
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.72;
    this.controls.zoomSpeed = 0.8;
    this.controls.minPolarAngle = 0.12;
    this.controls.maxPolarAngle = Math.PI - 0.12;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 16;

    this.bodyGeometry = new RoundedBoxGeometry(0.94, 0.94, 0.94, 4, 0.075);
    this.stickerGeometry = new RoundedBoxGeometry(0.78, 0.78, 0.026, 3, 0.055);
    this.bodyMaterial = new THREE.MeshStandardMaterial({
      color: 0x12151b,
      roughness: 0.46,
      metalness: 0.18,
    });

    const hemisphere = new THREE.HemisphereLight(0xfff5df, 0x111827, 1.3);
    this.scene.add(hemisphere);

    const key = new THREE.DirectionalLight(0xfff3dc, 3.1);
    key.position.set(6, 9, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -8;
    key.shadow.camera.right = 8;
    key.shadow.camera.top = 8;
    key.shadow.camera.bottom = -8;
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 30;
    key.shadow.bias = -0.0002;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0x83a9ff, 1.2);
    fill.position.set(-7, 3, -5);
    this.scene.add(fill);

    const rim = new THREE.DirectionalLight(0xffb37a, 0.8);
    rim.position.set(0, -5, 7);
    this.scene.add(rim);

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(40, 40),
      new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.28 }),
    );
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -2.55;
    this.ground.receiveShadow = true;
    this.scene.add(this.ground);

    this.scene.add(this.cubeGroup);
    this.scene.add(this.pivot);
    this.resetView();
    this.rebuild(options.initialState);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.container);
    this.resize();

    this.renderer.domElement.addEventListener(
      "pointerdown",
      this.handlePointerDown,
    );
    this.renderer.domElement.addEventListener(
      "pointermove",
      this.handlePointerMove,
    );
    this.renderer.domElement.addEventListener(
      "pointerup",
      this.handlePointerUp,
    );
    this.renderer.domElement.addEventListener(
      "pointerleave",
      this.handlePointerLeave,
    );

    this.animationFrame = requestAnimationFrame(this.tick);
  }

  setState(state: CubeState): void {
    if (state.order !== this.order) {
      this.rebuild(state, true);
      return;
    }
    this.facelets = state.facelets.slice();
    this.syncStickerIndices();
    this.applyFaceletColors();
  }

  rebuild(state: CubeState, resetView = false): void {
    if (this.animation) {
      this.finishAnimation(true);
    }
    this.order = state.order;
    this.facelets = state.facelets.slice();
    this.clearCube();
    this.buildCube();
    if (resetView) this.resetView();
    this.hoveredFacelet = null;
  }

  animateTurn(turn: Turn, durationMs = 380): Promise<void> {
    if (this.disposed) return Promise.reject(new Error("场景已销毁"));
    if (this.animation) {
      return Promise.reject(new Error("已有转动正在进行"));
    }
    const axis = FACE_AXIS[turn.face];
    const sign = FACE_SIGN[turn.face];
    const quarterTurns = (((sign > 0 ? -1 : 1) * turn.turns) % 4 + 4) % 4;
    const angle =
      quarterTurns === 3
        ? -Math.PI / 2
        : quarterTurns === 2
          ? Math.PI
          : quarterTurns === 1
            ? Math.PI / 2
            : 0;
    const m = this.order - 1;
    const layerCoordinates = new Set(
      turn.layers.map((depth) => sign * (m - 2 * depth)),
    );
    const movers = this.cubies.filter((cubie) =>
      layerCoordinates.has(cubie.coordinate[axis]),
    );
    if (movers.length === 0) {
      return Promise.resolve();
    }

    this.pivot.rotation.set(0, 0, 0);
    for (const cubie of movers) this.pivot.attach(cubie.group);
    this.clearHover();

    return new Promise<void>((resolve, reject) => {
      this.animation = {
        start: performance.now(),
        duration: Math.max(1, durationMs),
        axis,
        angle,
        quarterTurns,
        movers,
        resolve,
        reject,
      };
    });
  }

  setEditMode(enabled: boolean): void {
    this.editMode = enabled;
    if (!enabled) this.clearHover();
    this.renderer.domElement.style.cursor = enabled ? "pointer" : "grab";
  }

  resetView(): void {
    const distance = this.order === 3 ? 7.4 : 8.7;
    this.camera.position.set(distance * 0.64, distance * 0.54, distance * 0.82);
    this.camera.lookAt(0, 0, 0);
    this.controls.target.set(0, 0, 0);
    this.controls.update();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.animationFrame);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener(
      "pointerdown",
      this.handlePointerDown,
    );
    this.renderer.domElement.removeEventListener(
      "pointermove",
      this.handlePointerMove,
    );
    this.renderer.domElement.removeEventListener(
      "pointerup",
      this.handlePointerUp,
    );
    this.renderer.domElement.removeEventListener(
      "pointerleave",
      this.handlePointerLeave,
    );
    this.controls.dispose();
    this.clearCube();
    this.bodyGeometry.dispose();
    this.stickerGeometry.dispose();
    this.bodyMaterial.dispose();
    this.ground.geometry.dispose();
    (this.ground.material as THREE.Material).dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private buildCube(): void {
    const m = this.order - 1;
    for (const coordinate of cubieCoordinates(this.order)) {
      if (!isSurfaceCubie(coordinate, this.order)) continue;
      const group = new THREE.Group();
      group.position.set(
        coordinate[0] / 2,
        coordinate[1] / 2,
        coordinate[2] / 2,
      );
      const body = new THREE.Mesh(this.bodyGeometry, this.bodyMaterial);
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const cubie: CubieRecord = { group, coordinate };
      for (const axis of AXES) {
        const axisIndex = axis.normal.findIndex((value) => value !== 0);
        if (coordinate[axisIndex] !== axis.normal[axisIndex] * m) continue;
        const faceletIndex = faceletIndexAtPositionNormal(
          this.order,
          coordinate,
          axis.normal,
        );
        if (faceletIndex === undefined) continue;
        const material = new THREE.MeshStandardMaterial({
          color: COLOR_HEX[this.facelets[faceletIndex]],
          roughness: 0.3,
          metalness: 0.02,
          emissive: 0x000000,
          emissiveIntensity: 0.3,
        });
        const sticker = new THREE.Mesh(this.stickerGeometry, material);
        sticker.position.set(
          axis.normal[0] * 0.486,
          axis.normal[1] * 0.486,
          axis.normal[2] * 0.486,
        );
        sticker.rotation.set(...axis.rotation);
        sticker.userData.faceletIndex = faceletIndex;
        sticker.userData.localNormal = axis.normal;
        group.add(sticker);
        this.stickers.push({
          mesh: sticker as THREE.Mesh<
            THREE.BufferGeometry,
            THREE.MeshStandardMaterial
          >,
          localNormal: axis.normal,
          cubie,
        });
        this.stickerMeshes.push(sticker);
      }
      this.cubies.push(cubie);
      this.cubeGroup.add(group);
    }
  }

  private clearCube(): void {
    for (const sticker of this.stickers) sticker.mesh.material.dispose();
    this.stickers = [];
    this.stickerMeshes = [];
    this.cubies = [];
    this.cubeGroup.clear();
    this.pivot.clear();
  }

  private syncStickerIndices(): void {
    const m = this.order - 1;
    for (const sticker of this.stickers) {
      const normal = new THREE.Vector3(
        sticker.localNormal[0],
        sticker.localNormal[1],
        sticker.localNormal[2],
      ).applyQuaternion(sticker.cubie.group.quaternion);
      const roundedNormal: Vec3 = [
        Math.round(normal.x),
        Math.round(normal.y),
        Math.round(normal.z),
      ];
      const coordinate: Vec3 = [
        Math.round(sticker.cubie.group.position.x * 2),
        Math.round(sticker.cubie.group.position.y * 2),
        Math.round(sticker.cubie.group.position.z * 2),
      ];
      // Keep the coordinate axis-aligned and within the cube.
      for (let i = 0; i < 3; i += 1) {
        const value = coordinate[i];
        if (Math.abs(value) > m) coordinate[i] = Math.sign(value) * m;
      }
      const faceletIndex = faceletIndexAtPositionNormal(
        this.order,
        coordinate,
        roundedNormal,
      );
      if (faceletIndex === undefined) {
        throw new Error("无法同步贴纸与面片索引");
      }
      sticker.mesh.userData.faceletIndex = faceletIndex;
    }
  }

  private applyFaceletColors(): void {
    for (const sticker of this.stickers) {
      const index = sticker.mesh.userData.faceletIndex as number;
      const color = this.facelets[index];
      if (!color) continue;
      sticker.mesh.material.color.set(COLOR_HEX[color]);
    }
  }

  private updateAnimation(now: number): void {
    const animation = this.animation;
    if (!animation) return;
    const t = Math.min(1, (now - animation.start) / animation.duration);
    const eased = t * t * (3 - 2 * t);
    this.pivot.rotation.set(0, 0, 0);
    setEulerAxis(this.pivot.rotation, animation.axis, animation.angle * eased);
    if (t >= 1) this.finishAnimation(false);
  }

  private finishAnimation(cancelled: boolean): void {
    const animation = this.animation;
    if (!animation) return;
    this.pivot.rotation.set(0, 0, 0);
    setEulerAxis(this.pivot.rotation, animation.axis, animation.angle);
    this.pivot.updateMatrixWorld(true);
    for (const cubie of animation.movers) {
      this.cubeGroup.attach(cubie.group);
      cubie.coordinate = rotateVector(
        cubie.coordinate,
        animation.axis,
        animation.quarterTurns,
      );
      cubie.group.position.set(
        cubie.coordinate[0] / 2,
        cubie.coordinate[1] / 2,
        cubie.coordinate[2] / 2,
      );
      cubie.group.updateMatrixWorld(true);
    }
    this.pivot.rotation.set(0, 0, 0);
    this.animation = null;
    try {
      this.syncStickerIndices();
    } catch {
      // A rebuild will repair any pathological transform state.
    }
    if (cancelled) {
      animation.reject(new Error("转动被取消"));
    } else {
      animation.resolve();
    }
  }

  private tick = (now: number): void => {
    if (this.disposed) return;
    this.animationFrame = requestAnimationFrame(this.tick);
    this.updateAnimation(now);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  private resize(): void {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    if (width <= 0 || height <= 0) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private eventToPointer(event: PointerEvent): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private pickFacelet(event: PointerEvent): number | null {
    this.eventToPointer(event);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.stickerMeshes, false);
    if (hits.length === 0) return null;
    const index = hits[0].object.userData.faceletIndex;
    return typeof index === "number" ? index : null;
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return;
    this.pointerDown = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
    this.isDragging = false;
    this.renderer.domElement.style.cursor = "grabbing";
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.pointerDown) {
      const dx = event.clientX - this.pointerDown.x;
      const dy = event.clientY - this.pointerDown.y;
      if (Math.hypot(dx, dy) > 5) this.isDragging = true;
    }
    if (!this.editMode || this.isDragging || this.animation) {
      this.clearHover();
      return;
    }
    const index = this.pickFacelet(event);
    this.setHover(index);
  };

  private handlePointerUp = (event: PointerEvent): void => {
    const down = this.pointerDown;
    this.pointerDown = null;
    this.renderer.domElement.style.cursor = this.editMode ? "pointer" : "grab";
    if (!down || this.isDragging || this.animation) return;
    const dx = event.clientX - down.x;
    const dy = event.clientY - down.y;
    if (Math.hypot(dx, dy) > 5) return;
    if (!this.editMode) return;
    const index = this.pickFacelet(event);
    if (index !== null) this.onStickerClick?.(index);
  };

  private handlePointerLeave = (): void => {
    this.pointerDown = null;
    this.isDragging = false;
    this.clearHover();
    if (!this.animation) {
      this.renderer.domElement.style.cursor = this.editMode
        ? "pointer"
        : "grab";
    }
  };

  private setHover(index: number | null): void {
    if (this.hoveredFacelet === index) return;
    this.clearHover();
    this.hoveredFacelet = index;
    if (index === null) return;
    const sticker = this.stickers.find(
      (item) => item.mesh.userData.faceletIndex === index,
    );
    if (!sticker) return;
    sticker.mesh.material.emissive.setHex(0xffffff);
    sticker.mesh.material.emissiveIntensity = 0.28;
  }

  private clearHover(): void {
    if (this.hoveredFacelet === null) return;
    const sticker = this.stickers.find(
      (item) => item.mesh.userData.faceletIndex === this.hoveredFacelet,
    );
    if (sticker) {
      sticker.mesh.material.emissive.setHex(0x000000);
      sticker.mesh.material.emissiveIntensity = 0;
    }
    this.hoveredFacelet = null;
  }
}
