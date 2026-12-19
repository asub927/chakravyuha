/**
 * Fresnel / noise Garbha Sanctum HDR beam shader.
 * MIT: beam patterns informed by kevintngo/nightglass-afterstrike
 */
import * as THREE from "three";
import { SANCTUM_BEAM_ALPHA_MAX, SANCTUM_BEAM_HDR } from "./constants";

const BEAM_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vUv;
void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}
`;

const BEAM_FRAG = /* glsl */ `
uniform float uTime;
uniform float uIntensity;
varying vec3 vNormal;
varying vec3 vView;
varying vec2 vUv;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(41.3, 289.7))) * 41258.5453);
}

void main() {
  float fresnel = pow(1.0 - abs(dot(vNormal, vView)), 3.1);
  float vert = smoothstep(0.0, 0.35, vUv.y) * (1.0 - smoothstep(0.72, 1.0, vUv.y));
  float scroll = hash(vUv * vec2(3.0, 12.0) + uTime * 0.35);
  vec3 gold = mix(vec3(0.96, 0.76, 0.31), vec3(1.0, 0.95, 0.77), scroll);
  float alpha = fresnel * vert * (0.1 + scroll * 0.08) * uIntensity;
  alpha = min(alpha, ${SANCTUM_BEAM_ALPHA_MAX.toFixed(2)});
  gl_FragColor = vec4(gold * ${SANCTUM_BEAM_HDR.toFixed(2)}, alpha);
}
`;

export function createSanctumBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1 },
    },
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });
}