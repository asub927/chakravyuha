import * as THREE from "three";
import {
  POINT_LIGHT_DECAY,
  POINT_LIGHT_DISTANCE_MAX,
  POINT_LIGHT_DISTANCE_MIN,
  POINT_LIGHT_INTENSITY_MAX,
  POINT_LIGHT_POOL_MAX,
  POINT_LIGHT_STANDEE_CLEARANCE,
} from "./constants";

const WARM_COLORS = [0xff9c42, 0xf4c24e, 0xe0483e];

interface PoolSlot {
  light: THREE.PointLight;
  life: number;
  maxLife: number;
}

export class PointLightPool {
  readonly lights: THREE.PointLight[] = [];
  private readonly slots: PoolSlot[] = [];

  constructor(scene: THREE.Scene) {
    for (let i = 0; i < POINT_LIGHT_POOL_MAX; i++) {
      const light = new THREE.PointLight(0xf4c24e, 0, POINT_LIGHT_DISTANCE_MAX, POINT_LIGHT_DECAY);
      light.visible = false;
      scene.add(light);
      this.lights.push(light);
    }
  }

  activeCount(): number {
    return this.slots.length;
  }

  spawn(
    position: THREE.Vector3,
    intensity: number,
    duration: number,
    standeeFaces: THREE.Vector3[] = [],
    color?: number,
  ): void {
    if (this.slots.length >= POINT_LIGHT_POOL_MAX) return;
    for (const face of standeeFaces) {
      const dx = face.x - position.x;
      const dz = face.z - position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < POINT_LIGHT_STANDEE_CLEARANCE && dz < 0.5) return;
    }
    const freeIndex = this.lights.findIndex((l) => !l.visible);
  const light = this.lights[freeIndex >= 0 ? freeIndex : this.slots.length]!;
    light.color.setHex(color ?? WARM_COLORS[Math.floor(Math.random() * WARM_COLORS.length)]!);
    light.intensity = Math.min(POINT_LIGHT_INTENSITY_MAX, intensity);
    light.distance =
      POINT_LIGHT_DISTANCE_MIN +
      Math.random() * (POINT_LIGHT_DISTANCE_MAX - POINT_LIGHT_DISTANCE_MIN);
    light.position.copy(position);
    light.position.y = Math.max(0.6, position.y);
    light.visible = true;
    this.slots.push({ light, life: 0, maxLife: duration });
  }

  update(dt: number): void {
    for (let i = this.slots.length - 1; i >= 0; i--) {
      const slot = this.slots[i]!;
      slot.life += dt;
      const fade = 1 - slot.life / slot.maxLife;
      slot.light.intensity *= 1 - dt * 2.2;
      if (slot.life >= slot.maxLife || fade <= 0) {
        slot.light.visible = false;
        slot.light.intensity = 0;
        this.slots.splice(i, 1);
      }
    }
  }
}