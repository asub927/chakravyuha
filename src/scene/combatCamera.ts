import * as THREE from "three";
import type { Vec2 } from "../combat/types";
import { DecayingSineCameraShake } from "../vfx/cameraShake";

export class CombatCamera {
  readonly camera: THREE.PerspectiveCamera;
  readonly sineShake = new DecayingSineCameraShake();
  private shake = 0;
  private shakeDir = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();
  private readonly resolvedPosition = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(46, aspect, 0.1, 160);
    this.camera.position.set(0, 18, 38);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  punch(dir: Vec2, strength = 0.35): void {
    this.shake = strength;
    this.shakeDir.set(dir.x, 0, dir.z).normalize();
  }

  hitstopPause = 0;

  update(dt: number, player: Vec2, aim: Vec2): void {
    if (this.hitstopPause > 0) {
      this.hitstopPause -= dt;
      return;
    }
    const aimLen = Math.hypot(aim.x, aim.z) || 1;
    const ax = aim.x / aimLen;
    const az = aim.z / aimLen;
    const centerBlend = 0.42;
    this.lookTarget.set(
      player.x * (1 - centerBlend) + ax * 2.5,
      1.05,
      player.z * (1 - centerBlend) + az * 2.5,
    );
    const height = 17.5;
    const behind = 13;
    const target = new THREE.Vector3(
      player.x - ax * 2.2,
      height,
      player.z + behind,
    );
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3.5);
      target.addScaledVector(this.shakeDir, this.shake * 0.4);
    }
    this.camera.position.lerp(target, 1 - Math.exp(-dt * 4.5));
    this.resolvedPosition.copy(this.camera.position);
    this.sineShake.update(dt, this.camera, this.resolvedPosition);
    this.camera.lookAt(this.lookTarget);
  }
}