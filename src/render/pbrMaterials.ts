import * as THREE from "three";
import { assetUrl } from "../assetUrl";
import { PBR_FLOOR_UV_SCALE, PBR_WALL_UV_SCALE } from "./pbrUv";

export {
  PBR_FLOOR_UV_SCALE,
  PBR_WALL_UV_SCALE,
  applyWorldPlanarUvs,
  PBR_UV_SCALE,
} from "./pbrUv";

export interface PbrTexturePaths {
  albedo: string;
  normal: string;
  roughness: string;
  metalness?: string;
}

export interface LoadedPbrTextures {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
  metalness: THREE.Texture | null;
}

export interface ArenaPbrLibrary {
  floor: THREE.MeshStandardMaterial;
  wall: THREE.MeshStandardMaterial;
  /** Slightly lighter masonry for wall tops (same maps as wall). */
  wallCap: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  sanctumFloor: THREE.MeshStandardMaterial;
}

const FLOOR_WALL_NORMAL_SCALE = new THREE.Vector2(0.85, 0.85);

/** Game Art soapstone floor tint (cool slate multiply on albedo). */
export const SOAPSTONE_FLOOR_TINT = 0x78808c;
export const SOAPSTONE_FLOOR_ROUGHNESS = 0.78;
export const SOAPSTONE_FLOOR_ENV_INTENSITY = 0.45;
const BRASS_NORMAL_SCALE = new THREE.Vector2(0.55, 0.55);

function configureColorTexture(texture: THREE.Texture, anisotropy: number): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function configureDataTexture(texture: THREE.Texture, anisotropy: number): THREE.Texture {
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function loadTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(assetUrl(url), resolve, undefined, () => {
      reject(new Error(url));
    });
  });
}

async function loadSet(
  basePath: string,
  anisotropy: number,
): Promise<LoadedPbrTextures | null> {
  try {
    const [albedo, normal, roughness, metalness] = await Promise.all([
      loadTexture(`${basePath}/albedo.webp`),
      loadTexture(`${basePath}/normal.webp`),
      loadTexture(`${basePath}/roughness.webp`),
      loadTexture(`${basePath}/metalness.webp`).catch(() => null),
    ]);
    return {
      albedo: configureColorTexture(albedo, anisotropy),
      normal: configureDataTexture(normal, anisotropy),
      roughness: configureDataTexture(roughness, anisotropy),
      metalness: metalness ? configureDataTexture(metalness, anisotropy) : null,
    };
  } catch {
    return null;
  }
}

function bindMaps(
  material: THREE.MeshStandardMaterial,
  maps: LoadedPbrTextures,
  repeat: number,
  options?: {
    color?: number;
    emissive?: number;
    emissiveIntensity?: number;
    metalness?: number;
    roughness?: number;
    useMetalnessMap?: boolean;
    normalScale?: THREE.Vector2;
  },
): void {
  const { albedo, normal, roughness, metalness } = maps;
  albedo.repeat.set(repeat, repeat);
  normal.repeat.set(repeat, repeat);
  roughness.repeat.set(repeat, repeat);
  if (metalness) metalness.repeat.set(repeat, repeat);

  material.map = albedo;
  material.normalMap = normal;
  material.normalMapType = THREE.TangentSpaceNormalMap;
  if (options?.normalScale) {
    material.normalScale.copy(options.normalScale);
  }
  material.roughnessMap = roughness;
  if (options?.useMetalnessMap && metalness) {
    material.metalnessMap = metalness;
  }
  if (options?.color !== undefined) material.color.setHex(options.color);
  if (options?.emissive !== undefined) material.emissive.setHex(options.emissive);
  if (options?.emissiveIntensity !== undefined) {
    material.emissiveIntensity = options.emissiveIntensity;
  }
  if (options?.metalness !== undefined) material.metalness = options.metalness;
  if (options?.roughness !== undefined) material.roughness = options.roughness;
  material.needsUpdate = true;
}

export async function loadArenaPbrLibrary(
  renderer: THREE.WebGLRenderer,
): Promise<ArenaPbrLibrary | null> {
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const [floorMaps, wallMaps, brassMaps] = await Promise.all([
    loadSet("textures/arena-floor", anisotropy),
    loadSet("textures/ring-wall", anisotropy),
    loadSet("textures/brass-trim", anisotropy),
  ]);

  if (!floorMaps || !wallMaps || !brassMaps) return null;

  const floorRepeat = PBR_FLOOR_UV_SCALE;
  const wallRepeat = PBR_WALL_UV_SCALE;
  const brassRepeat = PBR_WALL_UV_SCALE * 1.8;

  const floor = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0.02,
  });
  bindMaps(floor, floorMaps, floorRepeat, {
    color: SOAPSTONE_FLOOR_TINT,
    metalness: 0.04,
    roughness: SOAPSTONE_FLOOR_ROUGHNESS,
    useMetalnessMap: true,
    normalScale: FLOOR_WALL_NORMAL_SCALE,
  });
  floor.envMapIntensity = SOAPSTONE_FLOOR_ENV_INTENSITY;

  const wall = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.04,
    polygonOffset: true,
    polygonOffsetFactor: 2,
    polygonOffsetUnits: 2,
  });
  bindMaps(wall, wallMaps, wallRepeat, {
    color: 0xffffff,
    metalness: 0.04,
    roughness: 1.0,
    useMetalnessMap: true,
    normalScale: FLOOR_WALL_NORMAL_SCALE,
  });

  const wallCap = wall.clone();
  wallCap.color.setHex(0xb8a898);
  wallCap.roughness = 0.86;

  const brass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1.0,
    metalness: 0.82,
  });
  bindMaps(brass, brassMaps, brassRepeat, {
    color: 0xc9a45c,
    metalness: 0.82,
    roughness: 1.0,
    useMetalnessMap: true,
    normalScale: BRASS_NORMAL_SCALE,
  });
  brass.emissive.setHex(0x3a2810);
  brass.emissiveIntensity = 0.08;

  const sanctumFloor = floor.clone();
  sanctumFloor.emissive.setHex(0xf4c24e);
  sanctumFloor.emissiveIntensity = 0.28;
  sanctumFloor.roughness = 0.52;

  return { floor, wall, wallCap, brass, sanctumFloor };
}

export function cloneArenaMaterial(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  return material.clone();
}