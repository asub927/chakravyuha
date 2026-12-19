import * as THREE from "three";
import { assetUrl } from "../assetUrl";
import { loadAckArt, type AckArt } from "./characters";

export interface CombatArt extends AckArt {
  textures: AckArt["textures"] & {
    abhimanyu_draw?: THREE.Texture;
  };
  projectiles: {
    arrow_quick: THREE.Texture;
    arrow_astra: THREE.Texture;
    arrow_enemy: THREE.Texture;
    hit_spark: THREE.Texture;
  };
}

async function loadProjectile(name: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      assetUrl(`art/ack/${name}`),
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        resolve(tex);
      },
      undefined,
      () => reject(new Error(`Failed to load ${name}`)),
    );
  });
}

export async function loadCombatArt(): Promise<CombatArt> {
  const base = await loadAckArt();
  const [draw, arrow_quick, arrow_astra, arrow_enemy, hit_spark] = await Promise.all([
    loadProjectile("abhimanyu_draw.png"),
    loadProjectile("arrow_quick.png"),
    loadProjectile("arrow_astra.png"),
    loadProjectile("arrow_enemy.png"),
    loadProjectile("hit_spark.png"),
  ]);
  const textures = { ...base.textures, abhimanyu_draw: draw };
  return {
    manifest: base.manifest,
    textures: textures as CombatArt["textures"],
    projectiles: { arrow_quick, arrow_astra, arrow_enemy, hit_spark },
  };
}
