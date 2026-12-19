/**
 * GPU-instanced velocity-stretched sparks & embers.
 * @license MIT — instanced particle patterns informed by kevintngo/nightglass-afterstrike (see THIRD_PARTY_NOTICES.md)
 */
import * as THREE from "three";
import { PERFECT_SPARK_COUNT_MAX } from "./constants";
import { hexToRgb01, lerpRgb } from "./math";

export type SparkPreset =
  | "perfect_release"
  | "agneyastra"
  | "chakra_parry"
  | "vayavyastra"
  | "wall_burst";

const MAX_INSTANCES = 96;

const SPARK_VERT = /* glsl */ `
attribute vec3 instanceVelocity;
attribute float instanceLife;
attribute float instanceMaxLife;
attribute vec3 instanceColorA;
attribute vec3 instanceColorB;
attribute float instanceAsh;

uniform float uTime;
varying vec3 vColor;
varying float vAlpha;
varying float vAsh;

void main() {
  float t = clamp(instanceLife / max(0.001, instanceMaxLife), 0.0, 1.0);
  vec3 vel = instanceVelocity;
  vel.y -= 1.6 * instanceLife;
  vec3 pos = position;
  float stretch = length(vel) * 0.12;
  vec3 camUp = vec3(0.0, 1.0, 0.0);
  pos += normalize(vel + vec3(0.0001)) * stretch * (position.x + position.y);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  vColor = mix(instanceColorA, instanceColorB, t);
  vAlpha = (1.0 - t) * (1.0 - instanceAsh * 0.35);
  vAsh = instanceAsh;
  gl_PointSize = mix(6.0, 2.0, t);
}
`;

const SPARK_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
varying float vAsh;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float alpha = smoothstep(0.5, 0.15, d) * vAlpha;
  if (vAsh > 0.5) {
    gl_FragColor = vec4(vColor, alpha * 0.85);
  } else {
    gl_FragColor = vec4(vColor * 1.4, alpha);
  }
}
`;

interface InstanceData {
  life: number;
  maxLife: number;
  velocity: THREE.Vector3;
  position: THREE.Vector3;
  colorA: [number, number, number];
  colorB: [number, number, number];
  ash: number;
}

export class InstancedSparks {
  readonly group = new THREE.Group();
  private readonly points: THREE.Points;
  private readonly material: THREE.ShaderMaterial;
  private readonly instances: InstanceData[] = [];
  constructor() {
    const geo = new THREE.BufferGeometry();
    const positions = new Float32Array(MAX_INSTANCES * 3);
    const velocities = new Float32Array(MAX_INSTANCES * 3);
    const lives = new Float32Array(MAX_INSTANCES);
    const maxLives = new Float32Array(MAX_INSTANCES);
    const colorA = new Float32Array(MAX_INSTANCES * 3);
    const colorB = new Float32Array(MAX_INSTANCES * 3);
    const ash = new Float32Array(MAX_INSTANCES);
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("instanceVelocity", new THREE.BufferAttribute(velocities, 3));
    geo.setAttribute("instanceLife", new THREE.BufferAttribute(lives, 1));
    geo.setAttribute("instanceMaxLife", new THREE.BufferAttribute(maxLives, 1));
    geo.setAttribute("instanceColorA", new THREE.BufferAttribute(colorA, 3));
    geo.setAttribute("instanceColorB", new THREE.BufferAttribute(colorB, 3));
    geo.setAttribute("instanceAsh", new THREE.BufferAttribute(ash, 1));

    this.material = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.points = new THREE.Points(geo, this.material);
    this.group.add(this.points);
  }

  emit(origin: THREE.Vector3, preset: SparkPreset, count?: number): void {
    const palettes: Record<SparkPreset, { a: string; b: string; c: string; ash?: boolean; normal?: boolean }> =
      {
        perfect_release: { a: "#fff3c4", b: "#f4c24e", c: "#d95b26" },
        agneyastra: { a: "#ffdf7a", b: "#e8561e", c: "#5a1d14", ash: true },
        chakra_parry: { a: "#f4c24e", b: "#c97a2b", c: "#fff6dc" },
        vayavyastra: { a: "#d8c5a3", b: "#8da399", c: "#8da399", normal: true },
        wall_burst: { a: "#fff3c4", b: "#d4a86a", c: "#9c7b56" },
      };
    const pal = palettes[preset];
    let n = count ?? (preset === "perfect_release" ? PERFECT_SPARK_COUNT_MAX : 14);
    n = Math.min(n, MAX_INSTANCES - this.instances.length);
    if (preset === "vayavyastra") {
      this.material.blending = THREE.NormalBlending;
    } else {
      this.material.blending = THREE.AdditiveBlending;
    }
    for (let i = 0; i < n; i++) {
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 4.5,
        1.2 + Math.random() * 2.8,
        (Math.random() - 0.5) * 4.5,
      );
      const maxLife = 0.35 + Math.random() * 0.45;
      const t = Math.random();
      const ca = lerpRgb(hexToRgb01(pal.a), hexToRgb01(pal.b), t);
      const cb = lerpRgb(hexToRgb01(pal.b), hexToRgb01(pal.c), t);
      this.instances.push({
        life: 0,
        maxLife,
        velocity,
        position: origin.clone().addScaledVector(velocity, 0.02),
        colorA: ca,
        colorB: cb,
        ash: pal.ash && Math.random() < 0.35 ? 1 : 0,
      });
    }
    if (pal.ash) {
      for (let j = 0; j < 6 && this.instances.length < MAX_INSTANCES; j++) {
        const ca = hexToRgb01("#261c18");
        this.instances.push({
          life: 0,
          maxLife: 0.55 + Math.random() * 0.3,
          velocity: new THREE.Vector3(
            (Math.random() - 0.5) * 1.2,
            0.4 + Math.random() * 0.6,
            (Math.random() - 0.5) * 1.2,
          ),
          position: origin.clone(),
          colorA: ca,
          colorB: ca,
          ash: 1,
        });
      }
    }
    this.material.opacity = preset === "vayavyastra" ? 0.42 : 1;
  }

  update(dt: number): void {
    this.material.uniforms.uTime!.value += dt;
    const posAttr = this.points.geometry.getAttribute("position") as THREE.BufferAttribute;
    const velAttr = this.points.geometry.getAttribute("instanceVelocity") as THREE.BufferAttribute;
    const lifeAttr = this.points.geometry.getAttribute("instanceLife") as THREE.BufferAttribute;
    const maxLifeAttr = this.points.geometry.getAttribute("instanceMaxLife") as THREE.BufferAttribute;
    const caAttr = this.points.geometry.getAttribute("instanceColorA") as THREE.BufferAttribute;
    const cbAttr = this.points.geometry.getAttribute("instanceColorB") as THREE.BufferAttribute;
    const ashAttr = this.points.geometry.getAttribute("instanceAsh") as THREE.BufferAttribute;

    for (let i = this.instances.length - 1; i >= 0; i--) {
      const inst = this.instances[i]!;
      inst.life += dt;
      inst.velocity.y -= 9.2 * dt;
      inst.velocity.multiplyScalar(1 - dt * 1.8);
      inst.position.addScaledVector(inst.velocity, dt);
      if (inst.position.y < 0.04) {
        inst.position.y = 0.04;
        inst.velocity.y *= -0.35;
        inst.velocity.x *= 0.7;
        inst.velocity.z *= 0.7;
      }
      if (inst.life >= inst.maxLife) {
        this.instances.splice(i, 1);
      }
    }

    const n = this.instances.length;
    this.points.geometry.setDrawRange(0, n);
    for (let i = 0; i < MAX_INSTANCES; i++) {
      const inst = this.instances[i];
      if (!inst) {
        posAttr.setXYZ(i, 0, -99, 0);
        lifeAttr.setX(i, 999);
        continue;
      }
      posAttr.setXYZ(i, inst.position.x, inst.position.y, inst.position.z);
      velAttr.setXYZ(i, inst.velocity.x, inst.velocity.y, inst.velocity.z);
      lifeAttr.setX(i, inst.life);
      maxLifeAttr.setX(i, inst.maxLife);
      caAttr.setXYZ(i, inst.colorA[0], inst.colorA[1], inst.colorA[2]);
      cbAttr.setXYZ(i, inst.colorB[0], inst.colorB[1], inst.colorB[2]);
      ashAttr.setX(i, inst.ash);
    }
    posAttr.needsUpdate = true;
    velAttr.needsUpdate = true;
    lifeAttr.needsUpdate = true;
    maxLifeAttr.needsUpdate = true;
    caAttr.needsUpdate = true;
    cbAttr.needsUpdate = true;
    ashAttr.needsUpdate = true;
    this.points.visible = n > 0;
  }

  /** Legacy wall slam dust alias */
  burst(origin: THREE.Vector3, count = 10): void {
    this.emit(origin, "wall_burst", count);
  }
}