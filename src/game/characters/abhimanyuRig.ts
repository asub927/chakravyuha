import * as THREE from "three";
import {
  CHARGED_SHOT_MAX,
  DODGE_DURATION,
  PERFECT_SHOT_MAX,
} from "../../combat/constants";
import { isPerfectWindow } from "../../combat/draw";
import { ClothChain } from "./clothChain";
import { createWarriorBones, warriorMaterial } from "./warriorRig";

export type DrawStage = 0 | 1 | 2 | 3;
export type AbhimanyuAnimState = "idle" | "run" | "draw" | "release" | "dodge";

export interface AbhimanyuRig {
  root: THREE.Group;
  bones: ReturnType<typeof createWarriorBones>;
  bowUpper: THREE.Group;
  bowLower: THREE.Group;
  bowString: THREE.Line;
  nockedArrow: THREE.Group;
  scarfL: ClothChain;
  scarfR: ClothChain;
  skinMats: THREE.MeshStandardMaterial[];
  height: number;
  anim: {
    state: AbhimanyuAnimState;
    drawStage: DrawStage;
    runPhase: number;
    releaseTimer: number;
    dodgeTimer: number;
    nockedVisible: boolean;
  };
}

export interface AbhimanyuSyncInput {
  time: number;
  aim: { x: number; z: number };
  moveSpeed: number;
  drawing: boolean;
  drawTime: number;
  dodgeTime: number;
  dodgeDir: { x: number; z: number };
  hitFlash: boolean;
  shotReleased: boolean;
}

const HEIGHT = 1.8;

function hex(n: number): string {
  return `#${n.toString(16).padStart(6, "0")}`;
}

export function getDrawStage(drawing: boolean, drawTime: number): DrawStage {
  if (!drawing) return 0;
  if (isPerfectWindow(drawTime)) return 3;
  if (drawTime >= CHARGED_SHOT_MAX * 0.55) return 2;
  if (drawTime > 0) return 1;
  return 0;
}

export function createAbhimanyuRig(): AbhimanyuRig {
  const bones = createWarriorBones(HEIGHT);
  const root = bones.root;
  root.name = "abhimanyu-rig";

  const skin = warriorMaterial("#b87b50", 0.62, 0);
  const hair = warriorMaterial("#1b1715", 0.78, 0);
  const brass = warriorMaterial("#c99638", 0.32, 0.85);
  const dhoti = warriorMaterial("#e2a82e", 0.88, 0);
  const sash = warriorMaterial("#c8501c", 0.85, 0);
  const ivory = warriorMaterial("#ede1c9", 0.82, 0, { side: THREE.DoubleSide });
  const teak = warriorMaterial("#5a381e", 0.68, 0.08);
  const skinMats: THREE.MeshStandardMaterial[] = [skin];

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * 1.15, 0.3 * 1.15, 0.035, 24),
    warriorMaterial("#2a241c", 0.78, 0.08),
  );
  disc.position.y = 0.018;
  disc.castShadow = true;
  disc.receiveShadow = true;
  root.add(disc);

  const ringColor = 0xf4c24e;
  for (const [r, tube] of [
    [0.3 * 1.15, 0.018],
    [0.36 * 1.15, 0.014],
  ] as const) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, tube, 8, 28),
      warriorMaterial(hex(ringColor), 0.42, 0.25),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;
    (ring.material as THREE.MeshStandardMaterial).emissive.set(ringColor);
    (ring.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.35;
    root.add(ring);
  }

  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.13, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    hair,
  );
  hairCap.position.set(0, 0.1, -0.02);
  bones.head.add(hairCap);

  const mukuta = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.13, 0.05, 12),
    brass,
  );
  mukuta.position.y = 0.16;
  bones.head.add(mukuta);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.2, 0.012, 8, 24),
    brass,
  );
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.2;
  bones.head.add(halo);

  const sashMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.22), sash);
  sashMesh.position.set(0, -0.02, 0);
  bones.pelvis.add(sashMesh);

  const dhotiMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.42, 10), dhoti);
  dhotiMesh.position.y = -0.2;
  bones.pelvis.add(dhotiMesh);

  for (const s of [bones.shoulderL, bones.shoulderR]) {
    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.35, 0.05), brass);
    strap.position.set(s === bones.shoulderL ? -0.05 : 0.05, -0.1, 0.02);
    s.add(strap);
  }

  const scarfL = new ClothChain(ivory);
  const scarfR = new ClothChain(ivory);
  root.add(scarfL.mesh);
  root.add(scarfR.mesh);
  const bowRoot = new THREE.Group();
  bowRoot.name = "dhanush";
  bones.sockets.bow.add(bowRoot);
  bowRoot.rotation.z = 0.12;

  const bowUpper = new THREE.Group();
  bowUpper.position.y = 0.42;
  bowRoot.add(bowUpper);
  const bowLower = new THREE.Group();
  bowLower.position.y = -0.42;
  bowRoot.add(bowLower);

  const limbGeo = new THREE.BoxGeometry(0.05, 0.78, 0.04);
  const upperLimb = new THREE.Mesh(limbGeo, teak);
  const lowerLimb = new THREE.Mesh(limbGeo, teak);
  upperLimb.position.y = 0.39;
  lowerLimb.position.y = -0.39;
  bowUpper.add(upperLimb);
  bowLower.add(lowerLimb);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.22, 8), teak);
  bowRoot.add(grip);
  const fitting = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 6, 12), brass);
  fitting.rotation.x = Math.PI / 2;
  fitting.position.y = 0.35;
  bowRoot.add(fitting);

  const stringGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.75, 0),
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -0.75, 0),
  ]);
  const bowString = new THREE.Line(
    stringGeo,
    new THREE.LineBasicMaterial({ color: 0xe8dcc4, linewidth: 1 }),
  );
  bowRoot.add(bowString);

  const quiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.1), teak);
  bones.sockets.quiver.add(quiver);
  const quiverBand = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.015, 6, 12), brass);
  quiverBand.rotation.x = Math.PI / 2;
  bones.sockets.quiver.add(quiverBand);

  const nockedArrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.7, 6), teak);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.06, 6), warriorMaterial("#ffae34", 0.4, 0.2, {
    emissive: "#ffae34",
    emissiveIntensity: 1.4,
  }));
  tip.position.y = 0.38;
  shaft.position.y = 0;
  nockedArrow.add(shaft, tip);
  bones.sockets.arrow.add(nockedArrow);

  const bowScale = 1.55 / 1.5;
  bowRoot.scale.setScalar(bowScale);

  return {
    root,
    bones,
    bowUpper,
    bowLower,
    bowString,
    nockedArrow,
    scarfL,
    scarfR,
    skinMats,
    height: HEIGHT,
    anim: {
      state: "idle",
      drawStage: 0,
      runPhase: 0,
      releaseTimer: 0,
      dodgeTimer: 0,
      nockedVisible: false,
    },
  };
}

function yawFromVec(v: { x: number; z: number }): number {
  return Math.atan2(v.x, v.z);
}

function updateBowString(
  rig: AbhimanyuRig,
  drawT: number,
  handPullback: number,
): void {
  const upperY = 0.75 * (1.55 / 1.5);
  const lowerY = -upperY;
  const pull = handPullback * drawT;
  const pos = rig.bowString.geometry.getAttribute("position") as THREE.BufferAttribute;
  pos.setXYZ(0, 0.04, upperY, 0);
  pos.setXYZ(1, pull, 0, 0.02);
  pos.setXYZ(2, 0.04, lowerY, 0);
  pos.needsUpdate = true;
  rig.bowUpper.rotation.z = -drawT * 0.12;
  rig.bowLower.rotation.z = drawT * 0.12;
}

function updateArrowGlow(rig: AbhimanyuRig, stage: DrawStage): void {
  const tip = rig.nockedArrow.children[1] as THREE.Mesh;
  const mat = tip.material as THREE.MeshStandardMaterial;
  const t = stage === 0 ? 0 : stage / 3;
  const c = new THREE.Color("#ffae34").lerp(new THREE.Color("#fff1b8"), t);
  mat.emissive.copy(c);
  mat.emissiveIntensity = 0.4 + t * 1.0;
}

export function updateAbhimanyuRig(rig: AbhimanyuRig, input: AbhimanyuSyncInput, dt: number): void {
  const a = rig.anim;
  if (input.shotReleased) {
    a.releaseTimer = 0.1;
    a.nockedVisible = false;
    a.state = "release";
  }
  if (input.dodgeTime > 0 && a.state !== "dodge") {
    a.dodgeTimer = DODGE_DURATION;
    a.state = "dodge";
    rig.scarfL.applyLiftImpulse(3.2);
    rig.scarfR.applyLiftImpulse(3.2);
  }
  if (a.releaseTimer > 0) {
    a.releaseTimer -= dt;
    if (a.releaseTimer <= 0 && input.dodgeTime <= 0) {
      a.state = input.moveSpeed > 0.4 ? "run" : "idle";
    }
  } else if (input.dodgeTime > 0) {
    a.state = "dodge";
    a.dodgeTimer = input.dodgeTime;
  } else if (input.drawing) {
    a.state = "draw";
  } else if (input.moveSpeed > 0.4) {
    a.state = "run";
  } else {
    a.state = "idle";
  }

  a.drawStage = getDrawStage(input.drawing, input.drawTime);

  const aimYaw = yawFromVec(input.aim);
  rig.bones.root.rotation.y = aimYaw;

  const moving = input.moveSpeed > 0.2;
  a.runPhase += dt * (moving ? 10 : 2);

  const skinFlash = input.hitFlash ? 0.35 + Math.sin(input.time * 28) * 0.15 : 0;
  for (const m of rig.skinMats) {
    m.emissive.setScalar(skinFlash);
    m.emissiveIntensity = skinFlash;
  }

  rig.nockedArrow.visible = input.drawing && a.releaseTimer <= 0;
  a.nockedVisible = rig.nockedArrow.visible;
  if (input.drawing) updateArrowGlow(rig, a.drawStage);

  const b = rig.bones;
  const basePelvisY = 0.98 * (HEIGHT / 1.8);
  b.pelvis.position.set(0, basePelvisY, 0);
  b.spine.rotation.x = 0;
  b.chest.rotation.x = 0;
  b.thighL.rotation.x = 0;
  b.thighR.rotation.x = 0;
  b.shinL.rotation.x = 0;
  b.shinR.rotation.x = 0;
  b.forearmR.rotation.x = 0;
  b.upperArmR.rotation.z = 0;

  switch (a.state) {
    case "idle": {
      const breath = Math.sin(input.time * 2.2) * 0.02;
      b.spine.rotation.x = breath;
      b.forearmL.rotation.x = 0.25;
      updateBowString(rig, 0.05, 0);
      break;
    }
    case "run": {
      const stride = Math.sin(a.runPhase) * 0.55;
      b.thighL.rotation.x = stride;
      b.thighR.rotation.x = -stride;
      b.shinL.rotation.x = Math.max(0, -stride) * 0.6;
      b.shinR.rotation.x = Math.max(0, stride) * 0.6;
      b.spine.rotation.x = 0.14;
      b.chest.rotation.x = 0.06;
      b.pelvis.position.y += Math.abs(Math.sin(a.runPhase * 2)) * 0.03;
      b.forearmL.rotation.x = 0.2;
      updateBowString(rig, 0.06, 0);
      break;
    }
    case "draw": {
      const drawT = Math.min(1, input.drawTime / PERFECT_SHOT_MAX);
      const twist = 0.65 * drawT;
      b.spine.rotation.y = twist;
      b.chest.rotation.y = twist * 0.4;
      b.thighL.rotation.x = -0.15;
      b.thighR.rotation.x = 0.25;
      b.upperArmR.rotation.z = -0.35;
      b.forearmR.rotation.x = -1.35 * drawT;
      b.forearmL.rotation.x = 0.15;
      updateBowString(rig, drawT, 0.22 * drawT);
      break;
    }
    case "release": {
      const t = 1 - a.releaseTimer / 0.1;
      b.forearmR.rotation.x = -1.35 * (1 - t) * 0.2;
      b.upperArmR.rotation.z = -0.35 * (1 - t);
      updateBowString(rig, Math.max(0, 0.15 * (1 - t)), 0);
      break;
    }
    case "dodge": {
      const t = 1 - input.dodgeTime / DODGE_DURATION;
      const roll = t * Math.PI * 2.2;
      b.pelvis.rotation.x = -roll * 0.35;
      b.pelvis.position.y += Math.sin(t * Math.PI) * 0.15;
      b.pelvis.position.z += input.dodgeDir.z * dt * 2;
      b.pelvis.position.x += input.dodgeDir.x * dt * 2;
      b.spine.rotation.x = -0.4;
      break;
    }
    default: {
      const _never: never = a.state;
      return _never;
    }
  }

  const worldL = new THREE.Vector3();
  const worldR = new THREE.Vector3();
  b.shoulderL.getWorldPosition(worldL);
  b.shoulderR.getWorldPosition(worldR);
  rig.scarfL.step(dt, worldL);
  rig.scarfR.step(dt, worldR);
}

export function abhimanyuAnimState(rig: AbhimanyuRig): {
  state: AbhimanyuAnimState;
  drawStage: DrawStage;
  nockedVisible: boolean;
} {
  return {
    state: rig.anim.state,
    drawStage: rig.anim.drawStage,
    nockedVisible: rig.nockedArrow.visible,
  };
}