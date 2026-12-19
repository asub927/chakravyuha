/**
 * Noise-broken additive shockwave ground decals with ink underlay.
 * MIT: decal patterns informed by kevintngo/nightglass-afterstrike
 */
import * as THREE from "three";
import { INK_CHARCOAL, INK_CHARCOAL_ALT } from "./constants";
import { shockwaveRingK } from "./math";

export type ShockwaveKind = "agneyastra" | "chakra_parry" | "gate_shatter" | "boss_slam";

const DECAL_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;
void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DECAL_FRAG = /* glsl */ `
uniform float uLife;
uniform float uMaxLife;
uniform vec3 uColorA;
uniform vec3 uColorB;
uniform float uHdr;
uniform float uNoiseScale;
uniform bool uAdditive;

varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p *= 2.02;
    a *= 0.5;
  }
  return v;
}

void main() {
  float t = clamp(uLife / max(0.001, uMaxLife), 0.0, 1.0);
  float k = 1.0 - pow(1.0 - t, 2.27);
  vec2 centered = vUv - 0.5;
  float r = length(centered) * 2.0;
  float ring = smoothstep(k + 0.08, k - 0.02, abs(r - k));
  float n = fbm(centered * uNoiseScale + t * 1.7);
  ring *= 0.55 + n * 0.75;
  vec3 col = mix(uColorA, uColorB, t);
  float alpha = ring * (1.0 - t);
  if (uAdditive) {
    gl_FragColor = vec4(col * uHdr, alpha);
  } else {
    gl_FragColor = vec4(col, alpha);
  }
}
`;

interface ActiveDecal {
  underlay: THREE.Mesh;
  additive: THREE.Mesh;
  life: number;
  maxLife: number;
  baseRadius: number;
}

export class ShockwaveDecals {
  readonly group = new THREE.Group();
  private readonly active: ActiveDecal[] = [];
  private readonly underlayMat: THREE.ShaderMaterial;
  private readonly additiveMat: THREE.ShaderMaterial;
  private readonly geo: THREE.RingGeometry;

  constructor() {
    this.geo = new THREE.RingGeometry(0.05, 1, 64, 1);
    this.underlayMat = new THREE.ShaderMaterial({
      uniforms: {
        uLife: { value: 0 },
        uMaxLife: { value: 1 },
        uColorA: { value: new THREE.Color(INK_CHARCOAL) },
        uColorB: { value: new THREE.Color(INK_CHARCOAL) },
        uHdr: { value: 1 },
        uNoiseScale: { value: 4 },
        uAdditive: { value: false },
      },
      vertexShader: DECAL_VERT,
      fragmentShader: DECAL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });
    this.additiveMat = this.underlayMat.clone();
    this.additiveMat.blending = THREE.AdditiveBlending;
    this.additiveMat.toneMapped = false;
    (this.additiveMat.uniforms.uAdditive as { value: boolean }).value = true;
  }

  spawn(origin: THREE.Vector3, kind: ShockwaveKind): void {
    const specs: Record<
      ShockwaveKind,
      {
        under: number;
        underA: number;
        addA: string;
        addB: string;
        hdr: number;
        life: number;
        radius: number;
        stone?: boolean;
      }
    > = {
      agneyastra: {
        under: INK_CHARCOAL,
        underA: 0.52,
        addA: "#e8561e",
        addB: "#f4c24e",
        hdr: 1.5,
        life: 0.45,
        radius: 5.5,
      },
      chakra_parry: {
        under: INK_CHARCOAL_ALT,
        underA: 0.48,
        addA: "#f4c24e",
        addB: "#fff2c2",
        hdr: 1.35,
        life: 0.22,
        radius: 3.2,
      },
      gate_shatter: {
        under: INK_CHARCOAL,
        underA: 0.55,
        addA: "#d89b3c",
        addB: "#fff2c2",
        hdr: 1.25,
        life: 0.5,
        radius: 4.5,
        stone: true,
      },
      boss_slam: {
        under: 0x1d1215,
        underA: 0.6,
        addA: "#d63b4a",
        addB: "#f27c38",
        hdr: 1.45,
        life: 0.48,
        radius: 5,
      },
    };
    const spec = specs[kind];
    const under = this.underlayMat.clone();
    under.uniforms.uMaxLife!.value = spec.life;
    under.uniforms.uColorA!.value = new THREE.Color(spec.under);
    under.uniforms.uColorB!.value = new THREE.Color(spec.under);
    under.opacity = spec.underA;
    const underMesh = new THREE.Mesh(this.geo, under);
    underMesh.rotation.x = -Math.PI / 2;
    underMesh.position.set(origin.x, 0.06, origin.z);
    underMesh.scale.setScalar(spec.radius);
    this.group.add(underMesh);

    const add = this.additiveMat.clone();
    add.uniforms.uMaxLife!.value = spec.life;
    add.uniforms.uColorA!.value = new THREE.Color(spec.addA);
    add.uniforms.uColorB!.value = new THREE.Color(spec.addB);
    add.uniforms.uHdr!.value = spec.hdr;
    const addMesh = new THREE.Mesh(this.geo, add);
    addMesh.rotation.x = -Math.PI / 2;
    addMesh.position.set(origin.x, 0.08, origin.z);
    addMesh.scale.setScalar(spec.radius);
    this.group.add(addMesh);

    if (spec.stone) {
      const stoneMat = new THREE.MeshBasicMaterial({
        color: 0x9c7b56,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      });
      for (let i = 0; i < 8; i++) {
        const chunk = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.12, 0.2), stoneMat);
        chunk.position.set(
          origin.x + (Math.random() - 0.5) * 2.5,
          0.08,
          origin.z + (Math.random() - 0.5) * 2.5,
        );
        chunk.rotation.y = Math.random() * Math.PI;
        this.group.add(chunk);
      }
    }

    this.active.push({
      underlay: underMesh,
      additive: addMesh,
      life: 0,
      maxLife: spec.life,
      baseRadius: spec.radius,
    });
  }

  update(dt: number): void {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const d = this.active[i]!;
      d.life += dt;
      const t = d.life / d.maxLife;
      const k = shockwaveRingK(t);
      d.additive.scale.setScalar(d.baseRadius * (0.15 + k * 1.05));
      d.underlay.scale.setScalar(d.baseRadius * (0.12 + k * 0.95));
      const addUniforms = (d.additive.material as THREE.ShaderMaterial).uniforms;
      addUniforms.uLife!.value = d.life;
      const underUniforms = (d.underlay.material as THREE.ShaderMaterial).uniforms;
      underUniforms.uLife!.value = d.life;
      if (d.life >= d.maxLife) {
        this.group.remove(d.underlay, d.additive);
        (d.underlay.material as THREE.Material).dispose();
        (d.additive.material as THREE.Material).dispose();
        this.active.splice(i, 1);
      }
    }
  }
}