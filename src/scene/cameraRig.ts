import * as THREE from "three";
import { CLASH_LUNGE, CLASH_SIDE } from "./clash";
import { easeInOut } from "./geometry";

type CamMode = "tactical" | "punch";

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private mode: CamMode = "tactical";
  private punchStart = 0;
  private readonly easeIn = 0.22;
  private readonly hold = 1.05;
  private readonly easeOut = 0.28;
  private yaw = 0;
  private pitch = 0.86;
  private readonly radius = 17.4;
  private readonly tacticalLook = new THREE.Vector3(0, 0.2, 0);
  private readonly punchPos = new THREE.Vector3();
  private readonly punchLook = new THREE.Vector3();
  private readonly currentLook = new THREE.Vector3(0, 0.2, 0);
  private hitstopUntil = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(42, aspect, 0.1, 80);
    this.camera.position.copy(this.tacticalPosition());
    this.camera.lookAt(this.tacticalLook);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  orbit(dx: number, dy: number): void {
    if (this.mode === "punch") return;
    this.yaw -= dx * 0.0055;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.004, 0.52, 1.18);
  }

  punchIn(
    from: THREE.Vector3,
    to: THREE.Vector3,
    now: number,
    framing: "clash" | "focus" = "focus",
  ): void {
    this.mode = "punch";
    this.punchStart = now;
    const start = from.clone().setY(0);
    const end = to.clone().setY(0);
    const strike = end.clone().sub(start);
    if (strike.lengthSq() < 0.0001) {
      const radial = end.clone();
      if (radial.lengthSq() < 0.01) radial.set(0.15, 0, 1);
      strike.copy(new THREE.Vector3(-radial.z, 0, radial.x));
    }
    strike.normalize();
    const side = new THREE.Vector3(strike.z, 0, -strike.x);
    const mid =
      framing === "clash"
        ? start.clone().lerp(end, CLASH_LUNGE).addScaledVector(side, CLASH_SIDE).lerp(end, 0.5)
        : start.clone().lerp(end, 0.55);
    // Side / front-3/4, pulled back so both ACK standees read face-on without stacking.
    this.punchPos.set(
      mid.x + side.x * 6.25 + strike.x * 0.28,
      2.22,
      mid.z + side.z * 6.25 + strike.z * 0.28,
    );
    this.punchLook.copy(mid).setY(1.22);
  }

  hitstop(now: number, duration = 0.08): void {
    this.hitstopUntil = now + duration;
  }

  isPunching(): boolean {
    return this.mode === "punch";
  }

  isClose(): boolean {
    return this.mode === "punch" && this.camera.position.y < 2.8;
  }

  getOrbit(): { yaw: number; pitch: number } {
    return { yaw: this.yaw, pitch: this.pitch };
  }

  resetOrbit(): void {
    this.yaw = 0;
    this.pitch = 0.86;
    this.mode = "tactical";
    this.hitstopUntil = 0;
    this.camera.position.copy(this.tacticalPosition());
    this.currentLook.copy(this.tacticalLook);
    this.camera.lookAt(this.currentLook);
  }

  update(_dt: number, now: number): void {
    if (now < this.hitstopUntil) {
      this.camera.lookAt(this.currentLook);
      return;
    }

    let targetPos = this.tacticalPosition();
    let targetLook = this.tacticalLook;
    let blend = 0.12;

    if (this.mode === "punch") {
      const t = now - this.punchStart;
      const total = this.easeIn + this.hold + this.easeOut;
      if (t < this.easeIn) {
        const u = easeInOut(t / this.easeIn);
        targetPos = this.tacticalPosition().lerp(this.punchPos, u);
        targetLook = this.tacticalLook.clone().lerp(this.punchLook, u);
        blend = 1;
      } else if (t < this.easeIn + this.hold) {
        targetPos = this.punchPos;
        targetLook = this.punchLook;
        blend = 1;
      } else if (t < total) {
        const u = easeInOut((t - this.easeIn - this.hold) / this.easeOut);
        targetPos = this.punchPos.clone().lerp(this.tacticalPosition(), u);
        targetLook = this.punchLook.clone().lerp(this.tacticalLook, u);
        blend = 1;
      } else {
        this.mode = "tactical";
      }
    }

    if (blend >= 1) {
      this.camera.position.copy(targetPos);
      this.currentLook.copy(targetLook);
    } else {
      this.camera.position.lerp(targetPos, 0.16);
      this.currentLook.lerp(targetLook, 0.16);
    }
    this.camera.lookAt(this.currentLook);
  }

  private tacticalPosition(): THREE.Vector3 {
    const cp = Math.cos(this.pitch);
    return new THREE.Vector3(
      Math.sin(this.yaw) * cp * this.radius,
      Math.sin(this.pitch) * this.radius,
      Math.cos(this.yaw) * cp * this.radius,
    );
  }
}
