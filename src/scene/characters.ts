import * as THREE from "three";
import { assetUrl } from "../assetUrl";
import {
  CHARACTER_IDS,
  normalizeAckManifest,
  type AckCharacter,
  type AckManifest,
  type CharacterId,
  type RawAckManifest,
} from "./ackManifest";

export type PlayerPose = "idle" | "step" | "ride" | "breach";
export type { AckCharacter, AckManifest, CharacterId };
export { normalizeAckManifest };

export interface StandeeRig {
  root: THREE.Group;
  billboard: THREE.Group;
  figure: THREE.Group;
  material: THREE.MeshBasicMaterial;
  scale: number;
  yaw: number;
  ghost: boolean;
}

export interface AckArt {
  manifest: AckManifest;
  textures: Record<CharacterId, THREE.Texture>;
}

const BASE_HEIGHT = 2.28;

function loadTexture(url: string): Promise<THREE.Texture> {
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(url, resolve, undefined, () => {
      reject(new Error(`Failed to load ${url}`));
    });
  });
}

function prepareTexture(texture: THREE.Texture): THREE.Texture {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export async function loadAckArt(): Promise<AckArt> {
  const response = await fetch(assetUrl("art/ack/manifest.json"));
  if (!response.ok) throw new Error("ACK manifest failed to load");
  const manifest = normalizeAckManifest((await response.json()) as RawAckManifest);
  const textures = {} as Record<CharacterId, THREE.Texture>;
  await Promise.all(
    CHARACTER_IDS.map(async (id) => {
      const file = manifest.characters[id].file;
      textures[id] = prepareTexture(await loadTexture(assetUrl(`art/ack/${file}`)));
    }),
  );
  return { manifest, textures };
}

function hexColor(hex: string): number {
  return Number.parseInt(hex.replace("#", ""), 16);
}

function addFootRing(
  root: THREE.Group,
  radius: number,
  tube: number,
  color: number,
  y: number,
): void {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 8, 28),
    new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.35,
      roughness: 0.42,
      metalness: 0.25,
    }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  root.add(ring);
}

export function createStandee(
  character: AckCharacter,
  texture: THREE.Texture | null,
  anchor: [number, number],
  ghost = false,
): StandeeRig {
  const root = new THREE.Group();
  root.name = ghost ? "standee-ghost" : `standee-${character.name}`;
  const scale = character.scale;
  const height = BASE_HEIGHT * scale;
  const image = texture?.image as { width?: number; height?: number } | undefined;
  const imageWidth = image?.width ?? 0;
  const imageHeight = image?.height ?? 0;
  const aspect = imageWidth > 0 && imageHeight > 0 ? imageWidth / imageHeight : 1;
  const width = height * aspect;

  if (!ghost) {
    const disc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28 * scale, 0.3 * scale, 0.035, 24),
      new THREE.MeshStandardMaterial({
        color: 0x2a241c,
        roughness: 0.78,
        metalness: 0.08,
      }),
    );
    disc.position.y = 0.018;
    disc.castShadow = true;
    disc.receiveShadow = true;
    root.add(disc);
    const color = hexColor(character.ringColor);
    addFootRing(root, 0.3 * scale, 0.018, color, 0.04);
    if (character.ring === "double") {
      addFootRing(root, 0.36 * scale, 0.014, color, 0.04);
    }
  }

  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    alphaTest: 0.15,
    side: THREE.DoubleSide,
    color: ghost ? 0xffe08a : 0xffffff,
    opacity: ghost ? 0.62 : 1,
    depthWrite: !ghost,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
  plane.castShadow = !ghost;
  // Anchor is measured from the bottom-left of the texture. PlaneGeometry is centered.
  plane.position.y = height * (0.5 - anchor[1]);
  plane.position.x = width * (0.5 - anchor[0]);

  const figure = new THREE.Group();
  figure.add(plane);
  const billboard = new THREE.Group();
  billboard.add(figure);
  root.add(billboard);

  return { root, billboard, figure, material, scale, yaw: 0, ghost };
}

export function applyStandeeTexture(rig: StandeeRig, texture: THREE.Texture): void {
  rig.material.map = texture;
  rig.material.needsUpdate = true;
}

export function applyStandeePose(
  rig: StandeeRig,
  pose: PlayerPose,
  time: number,
  poseT: number,
): void {
  const breath = Math.sin(time * 2.2) * 0.012;
  rig.figure.position.set(0, breath, 0);
  rig.figure.rotation.set(0, 0, 0);
  rig.figure.scale.setScalar(1);

  switch (pose) {
    case "idle":
      break;
    case "step": {
      const hop = Math.sin(Math.min(1, poseT) * Math.PI);
      rig.figure.position.y = hop * 0.22;
      rig.figure.rotation.z = hop * 0.08;
      rig.figure.rotation.x = hop * 0.12;
      break;
    }
    case "ride":
      rig.figure.rotation.x = 0.16;
      rig.figure.position.y = 0.02 + Math.sin(time * 8) * 0.015;
      break;
    case "breach": {
      const slash = Math.sin(Math.min(1, poseT) * Math.PI);
      rig.figure.position.y = slash * 0.1;
      rig.figure.position.z = slash * 0.16;
      rig.figure.rotation.x = slash * 0.28;
      rig.figure.scale.setScalar(1 + slash * 0.04);
      break;
    }
    default: {
      const exhaustive: never = pose;
      return exhaustive;
    }
  }
}

export function applyStandeeIdle(rig: StandeeRig, time: number, seed: number): void {
  rig.figure.position.y = Math.sin(time * 1.8 + seed) * 0.012;
  rig.figure.rotation.z = Math.sin(time * 1.5 + seed) * 0.03;
  rig.figure.rotation.x = 0;
}

function lerpAngle(from: number, to: number, t: number): number {
  let delta = to - from;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return from + delta * t;
}

export function billboardStandee(
  rig: StandeeRig,
  camera: THREE.Camera,
  dt: number,
): void {
  const world = new THREE.Vector3();
  rig.root.getWorldPosition(world);
  const target = Math.atan2(camera.position.x - world.x, camera.position.z - world.z);
  const parent = rig.root.parent;
  let parentYaw = 0;
  if (parent) {
    const quat = new THREE.Quaternion();
    parent.getWorldQuaternion(quat);
    parentYaw = new THREE.Euler().setFromQuaternion(quat, "YXZ").y;
  }
  const desired = target - parentYaw;
  const blend = dt <= 0 ? 1 : 1 - Math.exp(-dt * 14);
  rig.yaw = lerpAngle(rig.yaw, desired, blend);
  rig.billboard.rotation.y = rig.yaw;
  rig.billboard.rotation.x = 0;
  rig.billboard.rotation.z = 0;
}

export function yawToward(from: THREE.Vector3, to: THREE.Vector3): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}
