/**
 * Spiked camera-facing star flares.
 * MIT: flare patterns informed by kevintngo/nightglass-afterstrike
 */
import * as THREE from "three";
import { kickEnvelope, pulseEnvelope } from "./math";

const FLARE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FLARE_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uStrength;
uniform float uSpikes;
varying vec2 vUv;

void main() {
  vec2 p = vUv - 0.5;
  float r = length(p);
  float ang = atan(p.y, p.x);
  float spikes = abs(cos(ang * uSpikes)) * 0.35 + 0.65;
  float core = smoothstep(0.25, 0.0, r);
  float rays = smoothstep(0.5, 0.05, r) * spikes;
  float alpha = (core * 0.9 + rays * 0.55) * uStrength;
  gl_FragColor = vec4(uColor * 1.35, alpha);
}
`;

interface Flare {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
  mode: "pulse" | "kick";
}

export class StarFlares {
  readonly group = new THREE.Group();
  private readonly flares: Flare[] = [];
  private readonly baseMat: THREE.ShaderMaterial;

  constructor() {
    const geo = new THREE.PlaneGeometry(2.8, 2.8);
    this.baseMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(0xf4c24e) },
        uStrength: { value: 1 },
        uSpikes: { value: 6 },
      },
      vertexShader: FLARE_VERT,
      fragmentShader: FLARE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.group.add(new THREE.Mesh(geo, this.baseMat));
    (this.group.children[0] as THREE.Mesh).visible = false;
  }

  spawn(position: THREE.Vector3, mode: "pulse" | "kick" = "kick", color = 0xfff3c4): void {
    const mat = this.baseMat.clone();
    mat.uniforms.uColor!.value = new THREE.Color(color);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), mat);
    mesh.position.copy(position);
    mesh.position.y = 1.1;
    this.group.add(mesh);
    this.flares.push({ mesh, life: 0, maxLife: mode === "pulse" ? 0.35 : 0.22, mode });
  }

  update(dt: number, camera: THREE.Camera): void {
    for (let i = this.flares.length - 1; i >= 0; i--) {
      const f = this.flares[i]!;
      f.life += dt;
      const mat = f.mesh.material as THREE.ShaderMaterial;
      const env =
        f.mode === "pulse"
          ? pulseEnvelope(f.life, 7) * 0.85
          : kickEnvelope(f.life, f.maxLife);
      mat.uniforms.uStrength!.value = env;
      f.mesh.lookAt(camera.position);
      f.mesh.scale.setScalar(0.8 + env * 0.9);
      if (f.life >= f.maxLife) {
        this.group.remove(f.mesh);
        f.mesh.geometry.dispose();
        mat.dispose();
        this.flares.splice(i, 1);
      }
    }
  }
}