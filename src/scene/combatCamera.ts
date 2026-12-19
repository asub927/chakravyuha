import * as THREE from "three";
import type { Vec2 } from "../combat/types";

export class CombatCamera {
  readonly camera: THREE.PerspectiveCamera;
  private shake = 0;
  private shakeDir = new THREE.Vector3();
  private lookAhead = new THREE.Vector3();

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(48, aspect, 0.1, 120);
    this.camera.position.set(0, 22, 18);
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
    this.lookAhead.set(aim.x * 2.2, 0, aim.z * 2.2);
    const tx = player.x + this.lookAhead.x;
    const tz = player.z + this.lookAhead.z;
    const pitch = 0.95;
    const dist = 19;
    const target = new THREE.Vector3(
      tx + Math.sin(pitch) * dist * 0.15,
      Math.sin(pitch) * dist,
      tz + Math.cos(pitch) * dist,
    );
    const look = new THREE.Vector3(tx, 0.9, tz);
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 3.5);
      target.addScaledVector(this.shakeDir, this.shake * 0.4);
    }
    this.camera.position.lerp(target, 1 - Math.exp(-dt * 5));
    const curLook = new THREE.Vector3();
    this.camera.getWorldDirection(curLook);
    const blended = look.clone().lerp(
      this.camera.position.clone().add(curLook),
      0.12,
    );
    this.camera.lookAt(look);
    void blended;
  }
}