import * as THREE from "three";
import type { StandeeRig } from "../scene/characters";
import { STANDEE_ALPHA_TEST } from "./constants";

/** ACK standee material guard — full texture brightness; only limits emissive bloom drivers. */
function ensureContactShadow(rig: StandeeRig): void {
  if (rig.root.getObjectByName("contact-shadow")) return;
  const s = rig.scale;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.42 * s, 32),
    new THREE.MeshBasicMaterial({
      color: 0x060504,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  disc.name = "contact-shadow";
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.03;
  disc.renderOrder = -2;
  rig.root.add(disc);
}

export function applyStandeeGuard(rig: StandeeRig): void {
  rig.material.alphaTest = STANDEE_ALPHA_TEST;
  rig.material.depthWrite = true;
  rig.material.toneMapped = false;
  rig.material.color.setRGB(1, 1, 1);
  ensureContactShadow(rig);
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