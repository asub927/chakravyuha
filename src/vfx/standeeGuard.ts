import * as THREE from "three";
import type { StandeeRig } from "../scene/characters";
import { STANDEE_ALPHA_TEST } from "./constants";

/** ACK standee material guard — full texture brightness; only limits emissive bloom drivers. */
export function applyStandeeGuard(rig: StandeeRig): void {
  rig.material.alphaTest = STANDEE_ALPHA_TEST;
  rig.material.depthWrite = true;
  rig.material.toneMapped = false;
  rig.material.color.setRGB(1, 1, 1);
  rig.root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (mat instanceof THREE.MeshStandardMaterial && mat.emissive) {
      mat.emissiveIntensity = Math.min(mat.emissiveIntensity, 0.55);
      const peak = Math.max(mat.emissive.r, mat.emissive.g, mat.emissive.b);
      if (peak > 1) mat.emissive.multiplyScalar(1 / peak);
    }
  });
}