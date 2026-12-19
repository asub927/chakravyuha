import * as THREE from "three";
import {
  SHAKE_CAP_HEAVY,
  SHAKE_CAP_NORMAL,
  SHAKE_DURATION_MAX_MS,
  SHAKE_DURATION_MIN_MS,
} from "./constants";
import { decayingSineShake } from "./math";

export class DecayingSineCameraShake {
  private elapsedMs = 0;
  private durationMs = 0;
  private amplitude = 0;
  private offset = new THREE.Vector3();

  trigger(heavy = false, durationMs?: number): void {
    this.amplitude = heavy ? SHAKE_CAP_HEAVY : SHAKE_CAP_NORMAL;
    this.durationMs =
      durationMs ??
      SHAKE_DURATION_MIN_MS + Math.random() * (SHAKE_DURATION_MAX_MS - SHAKE_DURATION_MIN_MS);
    this.elapsedMs = 0;
  }

  update(dt: number, camera: THREE.PerspectiveCamera, basePosition: THREE.Vector3): void {
    if (this.elapsedMs >= this.durationMs) {
      this.offset.set(0, 0, 0);
      return;
    }
    this.elapsedMs += dt * 1000;
    const sx = decayingSineShake(this.elapsedMs, this.durationMs, this.amplitude, 38);
    const sz = decayingSineShake(this.elapsedMs + 17, this.durationMs, this.amplitude * 0.85, 51);
    const sy = decayingSineShake(this.elapsedMs + 33, this.durationMs, this.amplitude * 0.35, 29);
    this.offset.set(sx, sy, sz);
    camera.position.copy(basePosition).add(this.offset);
  }

  isActive(): boolean {
    return this.elapsedMs < this.durationMs;
  }
}