import * as THREE from "three";

export interface ClothChainConfig {
  segmentCount: number;
  segmentLength: number;
  damping: number;
  gravity: number;
  floorY: number;
  stiffness: number;
}

const DEFAULT_CONFIG: ClothChainConfig = {
  segmentCount: 6,
  segmentLength: 0.14,
  damping: 0.92,
  gravity: 9.2,
  floorY: 0.04,
  stiffness: 0.88,
};

export class ClothChain {
  readonly mesh: THREE.Mesh;
  readonly positions: THREE.Vector3[];
  private readonly prev: THREE.Vector3[];
  private readonly config: ClothChainConfig;
  private liftImpulse = 0;

  constructor(
    material: THREE.Material,
    width = 0.22,
    config: Partial<ClothChainConfig> = {},
  ) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    const n = this.config.segmentCount;
    this.positions = [];
    this.prev = [];
    for (let i = 0; i <= n; i++) {
      this.positions.push(new THREE.Vector3());
      this.prev.push(new THREE.Vector3());
    }
    const geo = new THREE.PlaneGeometry(width, this.config.segmentLength * n, 1, n);
    geo.translate(0, (-this.config.segmentLength * n) / 2, 0);
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  resetFromAnchor(worldAnchor: THREE.Vector3, dir: THREE.Vector3): void {
    const n = this.config.segmentCount;
    const len = this.config.segmentLength;
    for (let i = 0; i <= n; i++) {
      this.positions[i]!.copy(worldAnchor).addScaledVector(dir, -i * len);
      this.prev[i]!.copy(this.positions[i]!);
    }
    this.syncGeometry();
  }

  applyLiftImpulse(strength = 2.4): void {
    this.liftImpulse = Math.max(this.liftImpulse, strength);
  }

  step(dt: number, anchor: THREE.Vector3): void {
    const cfg = this.config;
    const n = cfg.segmentCount;
    const len = cfg.segmentLength;
    this.positions[0]!.copy(anchor);
    this.prev[0]!.copy(anchor);

    const substeps = Math.max(1, Math.ceil(dt / (1 / 120)));
    const subDt = dt / substeps;

    for (let s = 0; s < substeps; s++) {
      for (let i = 1; i <= n; i++) {
        const p = this.positions[i]!;
        const prev = this.prev[i]!;
        const vel = p.clone().sub(prev).multiplyScalar(cfg.damping);
        if (this.liftImpulse > 0) {
          vel.y += this.liftImpulse * subDt * (i / n);
        }
        vel.y -= cfg.gravity * subDt;
        prev.copy(p);
        p.add(vel);

        const parent = this.positions[i - 1]!;
        const delta = p.clone().sub(parent);
        const dist = delta.length();
        if (dist > 1e-5) {
          delta.multiplyScalar((dist - len) / dist);
          p.sub(delta.multiplyScalar(cfg.stiffness));
        }
        if (p.y < cfg.floorY) {
          p.y = cfg.floorY;
          prev.y = p.y;
        }
      }
      this.liftImpulse = Math.max(0, this.liftImpulse - subDt * 6);
    }
    this.syncGeometry();
  }

  private syncGeometry(): void {
    const posAttr = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const n = this.config.segmentCount;
    const rowVerts = 2;
    for (let i = 0; i <= n; i++) {
      const p = this.positions[i]!;
      for (let col = 0; col < rowVerts; col++) {
        const idx = i * rowVerts + col;
        posAttr.setXYZ(idx, p.x + (col === 0 ? -0.11 : 0.11), p.y, p.z);
      }
    }
    posAttr.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }

  getTip(): THREE.Vector3 {
    return this.positions[this.config.segmentCount]!;
  }
}