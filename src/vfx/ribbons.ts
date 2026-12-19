/**
 * View-space camera-facing ribbon strips for bow sightlines and Astra beams.
 * MIT: ribbon patterns informed by kevintngo/nightglass-afterstrike
 */
import * as THREE from "three";
import { isPerfectWindow } from "../combat/draw";
import { CHARGED_SHOT_MAX, PERFECT_SHOT_MAX } from "../combat/constants";
import type { CombatState } from "../combat/types";

const RIBBON_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
attribute vec3 color;

void main() {
  vUv = uv;
  vColor = color;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const RIBBON_FRAG = /* glsl */ `
varying vec2 vUv;
varying vec3 vColor;
uniform float uOpacity;
uniform float uHdr;
uniform bool uAdditive;

void main() {
  float edge = smoothstep(0.0, 0.18, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
  vec3 col = vColor * (uAdditive ? uHdr : 1.0);
  float a = edge * uOpacity;
  gl_FragColor = vec4(col, a);
}
`;

interface RibbonStrip {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

export class RibbonVfx {
  readonly group = new THREE.Group();
  private readonly bowInk: THREE.Mesh;
  private readonly bowCore: THREE.Mesh;
  private readonly bowLeft: THREE.Mesh;
  private readonly bowRight: THREE.Mesh;
  private perfectFlash = 0;
  private readonly beams: RibbonStrip[] = [];

  constructor() {
    this.bowInk = this.createStrip(0x141210, false, 0.75, 0.28);
    this.bowCore = this.createStrip(0xfff1c2, false, 0.82, 0.11);
    this.bowLeft = this.createStrip(0xffd0c0, false, 0.72, 0.07);
    this.bowRight = this.createStrip(0xffd0c0, false, 0.72, 0.07);
    this.group.add(this.bowInk, this.bowCore, this.bowLeft, this.bowRight);
  }

  private createStrip(
    colorHex: number,
    additive: boolean,
    opacity: number,
    width = 0.14,
    length = 12,
  ): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(length, width, 8, 1);
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uOpacity: { value: opacity },
        uHdr: { value: 1 },
        uAdditive: { value: additive },
      },
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      toneMapped: !additive,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    mesh.frustumCulled = false;
    const c = new THREE.Color(colorHex);
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = c.r;
      colors[i + 1] = c.g;
      colors[i + 2] = c.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return mesh;
  }

  private setStripColor(mesh: THREE.Mesh, hex: number): void {
    const c = new THREE.Color(hex);
    const attr = mesh.geometry.getAttribute("color") as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      attr.setXYZ(i, c.r, c.g, c.b);
    }
    attr.needsUpdate = true;
  }

  triggerPerfectFlash(): void {
    this.perfectFlash = 0.14;
  }

  spawnBeam(
    from: THREE.Vector3,
    to: THREE.Vector3,
    preset: "raudra" | "agneyastra" | "vayavyastra",
    _camera: THREE.Camera,
  ): void {
    const specs = {
      raudra: { ink: 0x3b1214, coreA: 0xe8561e, coreB: 0xfff1b8, hdr: 1.8, life: 0.18 },
      agneyastra: { ink: 0x231410, coreA: 0xe8561e, coreB: 0xf4c24e, hdr: 1.5, life: 0.2 },
      vayavyastra: { ink: 0xc9bfa8, coreA: 0x7c988c, coreB: 0xfff4d6, hdr: 1, life: 0.35 },
    } as const;
    const spec = specs[preset];
    const dir = new THREE.Vector3().subVectors(to, from);
    const len = Math.max(2.5, dir.length());
    if (dir.length() < 0.5) return;
    dir.normalize();
    const mid = new THREE.Vector3().addVectors(from, to).multiplyScalar(0.5);
    const sleeve = this.createStrip(spec.ink, false, 0.62, 0.22, len);
    const core = this.createStrip(spec.coreA, true, 0.85, 0.08, len);
    (core.material as THREE.ShaderMaterial).uniforms.uHdr!.value = spec.hdr;
    sleeve.position.copy(mid);
    core.position.copy(mid);
    sleeve.lookAt(to.x, mid.y, to.z);
    core.lookAt(to.x, mid.y, to.z);
    sleeve.position.y = 0.55;
    core.position.y = 0.56;
    this.group.add(sleeve, core);
    this.beams.push(
      { mesh: sleeve, life: 0, maxLife: spec.life },
      { mesh: core, life: 0, maxLife: spec.life },
    );
  }

  syncBow(state: CombatState, camera: THREE.Camera): void {
    const p = state.player;
    const drawing = p.drawing;
    const perfect = isPerfectWindow(p.drawTime);
    const chargeT = Math.min(1, p.drawTime / PERFECT_SHOT_MAX);
    const show = drawing;
    const perfectOrFlash = perfect || this.perfectFlash > 0;
    this.bowInk.visible = show;
    this.bowCore.visible = show;
    this.bowLeft.visible = show;
    this.bowRight.visible = show;
    if (!show) return;

    const origin = new THREE.Vector3(p.pos.x, 0.14, p.pos.z);
    const aimAng = Math.atan2(p.aim.z, p.aim.x);
    const narrow = perfect ? 0.025 : ((24 * Math.PI) / 180) * (1 - chargeT * 0.6);
    const len = perfectOrFlash ? 6.5 : 9;
    const perfectColorT = perfectOrFlash
      ? 1
      : Math.min(1, p.drawTime / PERFECT_SHOT_MAX);
    const coreColor = new THREE.Color(0xfff1c2).lerp(new THREE.Color(0xffae34), perfectColorT);
    this.setStripColor(this.bowCore, coreColor.getHex());
    this.setStripColor(this.bowInk, 0x141210);
    (this.bowInk.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.75;

    this.orientBowRibbon(this.bowCore, origin, aimAng, len, 0.11, camera);
    this.orientBowRibbon(this.bowInk, origin, aimAng, len, 0.28, camera);
    this.orientBowRibbon(this.bowLeft, origin, aimAng - narrow, len, 0.06, camera);
    this.orientBowRibbon(this.bowRight, origin, aimAng + narrow, len, 0.06, camera);
    this.setStripColor(this.bowLeft, coreColor.getHex());
    this.setStripColor(this.bowRight, coreColor.getHex());

    if (this.perfectFlash > 0) {
      this.perfectFlash -= 1 / 60;
      const hdr = 1.4;
      (this.bowCore.material as THREE.ShaderMaterial).blending = THREE.AdditiveBlending;
      (this.bowCore.material as THREE.ShaderMaterial).uniforms.uHdr!.value = hdr;
      (this.bowCore.material as THREE.ShaderMaterial).uniforms.uOpacity!.value = 0.95;
    } else if (perfect) {
      (this.bowCore.material as THREE.ShaderMaterial).blending = THREE.AdditiveBlending;
      (this.bowCore.material as THREE.ShaderMaterial).uniforms.uHdr!.value = 1.25;
    } else {
      (this.bowCore.material as THREE.ShaderMaterial).blending = THREE.NormalBlending;
      (this.bowCore.material as THREE.ShaderMaterial).uniforms.uHdr!.value = 1;
      (this.bowCore.material as THREE.ShaderMaterial).uniforms.uOpacity!.value =
        p.drawTime >= CHARGED_SHOT_MAX ? 0.75 : 0.55;
    }

  }

  /** Ribbon in the vertical plane of `ang`, pitched toward camera (no full-camera billboard). */
  private orientBowRibbon(
    mesh: THREE.Mesh,
    origin: THREE.Vector3,
    ang: number,
    len: number,
    width: number,
    camera: THREE.Camera,
  ): void {
    const midX = origin.x + (Math.cos(ang) * len) / 2;
    const midZ = origin.z + (Math.sin(ang) * len) / 2;
    const elev = 0.55 + Math.min(len, 14) * 0.04;
    mesh.position.set(midX, elev, midZ);
    const yaw = Math.atan2(camera.position.x - midX, camera.position.z - midZ);
    const pitch =
      -Math.atan2(
        camera.position.y - elev,
        Math.hypot(camera.position.x - midX, camera.position.z - midZ),
      ) * 0.65;
    mesh.rotation.set(pitch, yaw + Math.PI / 2, 0);
    const lenClamped = Math.max(1.5, len);
    mesh.scale.set(lenClamped, width, 1);
    mesh.visible = lenClamped > 1.2 && width > 0.01;
  }

  update(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]!;
      b.life += dt;
      const mat = b.mesh.material as THREE.ShaderMaterial;
      mat.uniforms.uOpacity!.value = Math.max(0, 1 - b.life / b.maxLife);
      if (b.life >= b.maxLife) {
        this.group.remove(b.mesh);
        b.mesh.geometry.dispose();
        mat.dispose();
        this.beams.splice(i, 1);
      }
    }
    if (this.perfectFlash > 0) this.perfectFlash -= dt;
  }
}