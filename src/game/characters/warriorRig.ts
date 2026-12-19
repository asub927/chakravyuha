import * as THREE from "three";

export interface WarriorSockets {
  bow: THREE.Object3D;
  arrow: THREE.Object3D;
  quiver: THREE.Object3D;
}

export interface WarriorBones {
  root: THREE.Group;
  pelvis: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  shoulderL: THREE.Group;
  upperArmL: THREE.Group;
  forearmL: THREE.Group;
  handL: THREE.Group;
  shoulderR: THREE.Group;
  upperArmR: THREE.Group;
  forearmR: THREE.Group;
  handR: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  footL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  footR: THREE.Group;
  sockets: WarriorSockets;
}

function mat(
  color: string,
  roughness: number,
  metalness: number,
  opts: { emissive?: string; emissiveIntensity?: number; side?: THREE.Side } = {},
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    emissive: opts.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
  });
}

function capsule(
  parent: THREE.Object3D,
  radius: number,
  length: number,
  material: THREE.Material,
  y = 0,
): THREE.Mesh {
  const geo = new THREE.CapsuleGeometry(radius, length, 4, 8);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.y = y;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Procedural articulated warrior skeleton (~1 world unit = pelvis to ground). */
export function createWarriorBones(height = 1.8): WarriorBones {
  const root = new THREE.Group();
  root.name = "warrior-root";

  const scale = height / 1.8;
  const pelvis = new THREE.Group();
  pelvis.position.y = 0.98 * scale;
  root.add(pelvis);

  const spine = new THREE.Group();
  spine.position.y = 0.08 * scale;
  pelvis.add(spine);

  const chest = new THREE.Group();
  chest.position.y = 0.22 * scale;
  spine.add(chest);

  const neck = new THREE.Group();
  neck.position.y = 0.2 * scale;
  chest.add(neck);

  const head = new THREE.Group();
  head.position.y = 0.12 * scale;
  neck.add(head);

  const shoulderL = new THREE.Group();
  shoulderL.position.set(-0.22 * scale, 0.16 * scale, 0);
  chest.add(shoulderL);
  const upperArmL = new THREE.Group();
  upperArmL.position.y = -0.06 * scale;
  shoulderL.add(upperArmL);
  const forearmL = new THREE.Group();
  forearmL.position.y = -0.28 * scale;
  upperArmL.add(forearmL);
  const handL = new THREE.Group();
  handL.position.y = -0.26 * scale;
  forearmL.add(handL);

  const shoulderR = new THREE.Group();
  shoulderR.position.set(0.22 * scale, 0.16 * scale, 0);
  chest.add(shoulderR);
  const upperArmR = new THREE.Group();
  upperArmR.position.y = -0.06 * scale;
  shoulderR.add(upperArmR);
  const forearmR = new THREE.Group();
  forearmR.position.y = -0.28 * scale;
  upperArmR.add(forearmR);
  const handR = new THREE.Group();
  handR.position.y = -0.26 * scale;
  forearmR.add(handR);

  const thighL = new THREE.Group();
  thighL.position.set(-0.12 * scale, -0.02 * scale, 0);
  pelvis.add(thighL);
  const shinL = new THREE.Group();
  shinL.position.y = -0.42 * scale;
  thighL.add(shinL);
  const footL = new THREE.Group();
  footL.position.y = -0.42 * scale;
  shinL.add(footL);

  const thighR = new THREE.Group();
  thighR.position.set(0.12 * scale, -0.02 * scale, 0);
  pelvis.add(thighR);
  const shinR = new THREE.Group();
  shinR.position.y = -0.42 * scale;
  thighR.add(shinR);
  const footR = new THREE.Group();
  footR.position.y = -0.42 * scale;
  shinR.add(footR);

  const bowSocket = new THREE.Group();
  bowSocket.name = "BowSocket";
  handL.add(bowSocket);

  const arrowSocket = new THREE.Group();
  arrowSocket.name = "ArrowSocket";
  handR.add(arrowSocket);

  const quiverSocket = new THREE.Group();
  quiverSocket.name = "QuiverSocket";
  quiverSocket.position.set(0, 0.05 * scale, -0.14 * scale);
  chest.add(quiverSocket);

  const skin = mat("#b87b50", 0.62, 0);
  capsule(pelvis, 0.14 * scale, 0.12 * scale, skin, 0);
  capsule(spine, 0.13 * scale, 0.18 * scale, skin);
  capsule(chest, 0.17 * scale, 0.2 * scale, skin);
  capsule(head, 0.11 * scale, 0.1 * scale, skin, 0.06 * scale);
  capsule(upperArmL, 0.07 * scale, 0.22 * scale, skin);
  capsule(forearmL, 0.06 * scale, 0.2 * scale, skin);
  capsule(upperArmR, 0.07 * scale, 0.22 * scale, skin);
  capsule(forearmR, 0.06 * scale, 0.2 * scale, skin);
  capsule(thighL, 0.09 * scale, 0.32 * scale, skin);
  capsule(shinL, 0.075 * scale, 0.32 * scale, skin);
  capsule(thighR, 0.09 * scale, 0.32 * scale, skin);
  capsule(shinR, 0.075 * scale, 0.32 * scale, skin);

  return {
    root,
    pelvis,
    spine,
    chest,
    neck,
    head,
    shoulderL,
    upperArmL,
    forearmL,
    handL,
    shoulderR,
    upperArmR,
    forearmR,
    handR,
    thighL,
    shinL,
    footL,
    thighR,
    shinR,
    footR,
    sockets: { bow: bowSocket, arrow: arrowSocket, quiver: quiverSocket },
  };
}

export { mat as warriorMaterial };