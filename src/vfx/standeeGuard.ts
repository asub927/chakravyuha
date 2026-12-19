import * as THREE from "three";
import type { StandeeRig } from "../scene/characters";
import { STANDEE_ALPHA_TEST, STANDEE_LUMINANCE_CAP } from "./constants";

const GUARDED_TEXTURE_KEYS = new Set([
  "abhimanyu",
  "abhimanyu_draw",
  "kaurava_soldier",
  "dronacharya",
  "karna",
  "jayadratha",
]);

function clampColorLuminance(color: THREE.Color, cap: number): void {
  const r = color.r;
  const g = color.g;
  const b = color.b;
  const peak = Math.max(r, g, b);
  if (peak > cap && peak > 0) {
    const s = cap / peak;
    color.r = r * s;
    color.g = g * s;
    color.b = b * s;
  }
}

export function applyStandeeGuard(rig: StandeeRig, characterId?: string): void {
  rig.material.alphaTest = STANDEE_ALPHA_TEST;
  rig.material.depthWrite = true;
  rig.material.toneMapped = true;
  if (characterId && !GUARDED_TEXTURE_KEYS.has(characterId)) return;
  clampColorLuminance(rig.material.color, STANDEE_LUMINANCE_CAP);
  rig.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (mat instanceof THREE.MeshStandardMaterial && mat.emissive) {
      mat.emissiveIntensity = Math.min(mat.emissiveIntensity, 0.55);
      clampColorLuminance(mat.emissive, 1.0);
    }
  });
}