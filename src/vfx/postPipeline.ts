/**
 * Custom HDR bloom + filmic grade pass (vanilla Three.js).
 * MIT: post chain patterns informed by kevintngo/nightglass-afterstrike
 */
import * as THREE from "three";
import {
  BLOOM_MIP_LEVELS,
  BLOOM_RADIUS,
  BLOOM_STRENGTH,
  BLOOM_THRESHOLD,
  FILMIC_CONTRAST,
  FILMIC_EXPOSURE,
  FILMIC_HIGHLIGHT,
  FILMIC_MID_SANDSTONE,
  FILMIC_SATURATION,
  FILMIC_SHADOW_TINT,
} from "./constants";

const FULLSCREEN_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BRIGHT_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform float threshold;
varying vec2 vUv;
void main() {
  vec4 c = texture2D(tDiffuse, vUv);
  vec3 linear = c.rgb;
  float l = max(linear.r, max(linear.g, linear.b));
  vec3 bright = linear * step(threshold, l);
  gl_FragColor = vec4(bright, 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
uniform vec2 direction;
uniform vec2 resolution;
varying vec2 vUv;
void main() {
  vec2 texel = direction / resolution;
  vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.227027;
  sum += texture2D(tDiffuse, vUv + texel * 1.384615).rgb * 0.316216;
  sum += texture2D(tDiffuse, vUv - texel * 1.384615).rgb * 0.316216;
  sum += texture2D(tDiffuse, vUv + texel * 3.230769).rgb * 0.070270;
  sum += texture2D(tDiffuse, vUv - texel * 3.230769).rgb * 0.070270;
  gl_FragColor = vec4(sum, 1.0);
}
`;

const COPY_FRAG = /* glsl */ `
uniform sampler2D tDiffuse;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float bloomStrength;
uniform float radius;
uniform float contrast;
uniform float saturation;
uniform float exposure;
uniform vec3 shadowTint;
uniform vec3 midTone;
uniform vec3 highlightRoll;
uniform float time;
uniform float vignette;
varying vec2 vUv;

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

vec3 linearToSrgb(vec3 linear) {
  return pow(max(linear, vec3(0.0)), vec3(1.0 / 2.2));
}

void main() {
  vec3 base = texture2D(tScene, vUv).rgb;
  vec3 bloom = texture2D(tBloom, vUv).rgb;
  vec3 col = base * exposure + bloom * bloomStrength * radius;
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, saturation);
  col = mix(col, shadowTint / 255.0, (1.0 - smoothstep(0.08, 0.42, luma)) * 0.1);
  col = mix(col, midTone / 255.0, 0.035);
  col = mix(col, highlightRoll / 255.0, smoothstep(0.82, 1.25, luma) * 0.06);
  col = (col - 0.5) * contrast + 0.5;
  col = acesFilm(max(col, vec3(0.0)));
  float vig = 1.0 - vignette * dot(vUv - 0.5, vUv - 0.5) * 1.85;
  col *= vig;
  col += (fract(sin(dot(vUv * time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.008;
  col = max(col, vec3(0.035));
  col = linearToSrgb(col);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function createFullscreenTriangle(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
  const uvs = new Float32Array([0, 0, 2, 0, 0, 2]);
  geo.setAttribute("position", new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  return geo;
}

function createFullscreenMesh(material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(createFullscreenTriangle(), material);
  mesh.frustumCulled = false;
  return mesh;
}

export class PostPipeline {
  readonly enabled: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly sceneRT: THREE.WebGLRenderTarget;
  private readonly bloomRT: THREE.WebGLRenderTarget[] = [];
  private readonly bloomScratch: THREE.WebGLRenderTarget[] = [];
  private readonly orthoScene = new THREE.Scene();
  private readonly orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly brightMat: THREE.ShaderMaterial;
  private readonly blurMat: THREE.ShaderMaterial;
  private readonly copyMat: THREE.ShaderMaterial;
  private readonly compositeMat: THREE.ShaderMaterial;
  private readonly fsMesh: THREE.Mesh;
  private readonly downScene: THREE.Scene;
  private time = 0;
  private width = 1;
  private height = 1;

  constructor(renderer: THREE.WebGLRenderer, width: number, height: number) {
    this.renderer = renderer;
    const gl = renderer.getContext();
    const halfFloat =
      renderer.capabilities.isWebGL2 ||
      !!gl.getExtension("EXT_color_buffer_half_float") ||
      !!gl.getExtension("OES_texture_half_float");
    const type = halfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.enabled = halfFloat || type === THREE.UnsignedByteType;

    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    this.width = w;
    this.height = h;

    const msaaSamples = renderer.capabilities.isWebGL2 ? 4 : 0;

    this.sceneRT = new THREE.WebGLRenderTarget(w, h, {
      type,
      samples: msaaSamples,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    });
    this.sceneRT.texture.colorSpace = THREE.LinearSRGBColorSpace;

    let bw = Math.floor(w / 2);
    let bh = Math.floor(h / 2);
    for (let i = 0; i < BLOOM_MIP_LEVELS; i++) {
      const rt = new THREE.WebGLRenderTarget(Math.max(1, bw), Math.max(1, bh), {
        type,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
      });
      rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
      const scratch = rt.clone();
      scratch.texture.colorSpace = THREE.LinearSRGBColorSpace;
      this.bloomRT.push(rt);
      this.bloomScratch.push(scratch);
      bw = Math.max(1, Math.floor(bw / 2));
      bh = Math.max(1, Math.floor(bh / 2));
    }

    this.brightMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        threshold: { value: BLOOM_THRESHOLD },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BRIGHT_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.blurMat = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        direction: { value: new THREE.Vector2(1, 0) },
        resolution: { value: new THREE.Vector2(w, h) },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.copyMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COPY_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null },
        tBloom: { value: null },
        bloomStrength: { value: BLOOM_STRENGTH },
        radius: { value: BLOOM_RADIUS },
        contrast: { value: FILMIC_CONTRAST },
        saturation: { value: FILMIC_SATURATION },
        exposure: { value: FILMIC_EXPOSURE },
        shadowTint: { value: new THREE.Color(FILMIC_SHADOW_TINT) },
        midTone: { value: new THREE.Color(FILMIC_MID_SANDSTONE) },
        highlightRoll: { value: new THREE.Color(FILMIC_HIGHLIGHT) },
        time: { value: 0 },
        vignette: { value: 0.22 },
      },
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
    });

    this.fsMesh = createFullscreenMesh(this.compositeMat);
    this.orthoScene.add(this.fsMesh);
    this.downScene = new THREE.Scene();
    this.downScene.add(createFullscreenMesh(this.copyMat));

    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
  }

  setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.sceneRT.setSize(w, h);
    let bw = Math.floor(w / 2);
    let bh = Math.floor(h / 2);
    for (let i = 0; i < BLOOM_MIP_LEVELS; i++) {
      const rw = Math.max(1, bw);
      const rh = Math.max(1, bh);
      this.bloomRT[i]!.setSize(rw, rh);
      this.bloomScratch[i]!.setSize(rw, rh);
      bw = Math.max(1, Math.floor(bw / 2));
      bh = Math.max(1, Math.floor(bh / 2));
    }
    (this.blurMat.uniforms.resolution!.value as THREE.Vector2).set(w, h);
  }

  render(scene: THREE.Scene, camera: THREE.Camera, dt: number): void {
    this.time += dt;
    const renderer = this.renderer;
    const prevToneMapping = renderer.toneMapping;
    const prevOutput = renderer.outputColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

    renderer.setRenderTarget(this.sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    if (!this.enabled) {
      renderer.setRenderTarget(null);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = prevToneMapping;
      renderer.render(scene, camera);
      return;
    }

    this.brightMat.uniforms.tDiffuse!.value = this.sceneRT.texture;
    this.fsMesh.material = this.brightMat;
    renderer.setRenderTarget(this.bloomRT[0]!);
    renderer.render(this.orthoScene, this.orthoCam);

    for (let i = 1; i < BLOOM_MIP_LEVELS; i++) {
      this.copyMat.uniforms.tDiffuse!.value = this.bloomRT[i - 1]!.texture;
      renderer.setRenderTarget(this.bloomRT[i]!);
      renderer.render(this.downScene, this.orthoCam);
    }

    for (let i = 0; i < BLOOM_MIP_LEVELS; i++) {
      const rt = this.bloomRT[i]!;
      const scratch = this.bloomScratch[i]!;
      this.blurMat.uniforms.tDiffuse!.value = rt.texture;
      (this.blurMat.uniforms.direction!.value as THREE.Vector2).set(1, 0);
      (this.blurMat.uniforms.resolution!.value as THREE.Vector2).set(rt.width, rt.height);
      this.fsMesh.material = this.blurMat;
      renderer.setRenderTarget(scratch);
      renderer.render(this.orthoScene, this.orthoCam);

      this.blurMat.uniforms.tDiffuse!.value = scratch.texture;
      (this.blurMat.uniforms.direction!.value as THREE.Vector2).set(0, 1);
      renderer.setRenderTarget(rt);
      renderer.render(this.orthoScene, this.orthoCam);
    }

    let bloomTex = this.bloomRT[BLOOM_MIP_LEVELS - 1]!.texture;
    for (let i = BLOOM_MIP_LEVELS - 2; i >= 0; i--) {
      this.copyMat.uniforms.tDiffuse!.value = bloomTex;
      this.fsMesh.material = this.copyMat;
      renderer.setRenderTarget(this.bloomRT[i]!);
      renderer.render(this.orthoScene, this.orthoCam);
      bloomTex = this.bloomRT[i]!.texture;
    }

    this.compositeMat.uniforms.tScene!.value = this.sceneRT.texture;
    this.compositeMat.uniforms.tBloom!.value = bloomTex;
    this.compositeMat.uniforms.time!.value = this.time;
    this.fsMesh.material = this.compositeMat;
    renderer.setRenderTarget(null);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.render(this.orthoScene, this.orthoCam);
    renderer.toneMapping = prevToneMapping;
    renderer.outputColorSpace = prevOutput;
  }

  dispose(): void {
    this.sceneRT.dispose();
    for (const rt of this.bloomRT) rt.dispose();
    for (const rt of this.bloomScratch) rt.dispose();
    this.brightMat.dispose();
    this.blurMat.dispose();
    this.copyMat.dispose();
    this.compositeMat.dispose();
    this.fsMesh.geometry.dispose();
  }
}