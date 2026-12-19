import * as THREE from "three";
import {
  CHARGED_SHOT_MAX,
  CRACKED_GATE_ANGLE,
  GATE_ARC,
  OPEN_GATE_ANGLES,
  PERFECT_SHOT_MAX,
  RING_RADIUS,
  SANCTUM_RADIUS,
  OUTER_RIM_RADIUS,
  WALL_HALF_WIDTH,
} from "../combat/constants";
import { compassDirection } from "../combat/compass";
import { isPerfectWindow } from "../combat/draw";
import type { CombatState, RingId } from "../combat/types";
import { annularSectorGeometry } from "./geometry";
import {
  applyStandeeIdle,
  billboardStandee,
  createStandee,
  type StandeeRig,
} from "./characters";
import {
  createAbhimanyuRig,
  updateAbhimanyuRig,
  type AbhimanyuRig,
} from "../game/characters/abhimanyuRig";
import type { CombatArt } from "./combatArt";
import { applyStandeeGuard } from "../vfx/standeeGuard";
import { createSanctumBeamMaterial } from "../vfx/sanctumBeam";
import {
  CRACKED_GATE_HDR,
  GATE_BEACON_HDR,
  GATE_BEACON_PULSE_MAX,
  GATE_BEACON_PULSE_MIN,
} from "../vfx/constants";
import { pulseEnvelope } from "../vfx/math";
import { ringPassableAt } from "../combat/arena";
import {
  applyWorldPlanarUvs,
  cloneArenaMaterial,
  loadArenaPbrLibrary,
  SOAPSTONE_FLOOR_ENV_INTENSITY,
  SOAPSTONE_FLOOR_ROUGHNESS,
  SOAPSTONE_FLOOR_TINT,
  type ArenaPbrLibrary,
} from "../render/pbrMaterials";
import { PBR_FLOOR_TILE_METERS } from "../render/pbrUv";

const WALL_HEIGHT = 1.58;
const STANDEE_VISUAL_SCALE = 1.35;

function isCrackedGateAngle(mid: number): boolean {
  return Math.abs(((mid - CRACKED_GATE_ANGLE + Math.PI * 4) % (Math.PI * 2)) - 0) < GATE_ARC * 0.6;
}

function isOpenGateAngle(mid: number): boolean {
  return OPEN_GATE_ANGLES.some(
    (ga) => Math.abs(((mid - ga + Math.PI * 4) % (Math.PI * 2))) < GATE_ARC * 0.6,
  );
}

export class ArenaView {
  readonly root = new THREE.Group();
  readonly ready: Promise<void>;
  private readonly ringGroups: Record<RingId, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
  };
  private readonly crackedGroups: Record<RingId, THREE.Group> = {
    1: new THREE.Group(),
    2: new THREE.Group(),
    3: new THREE.Group(),
  };
  private readonly telegraphGroup = new THREE.Group();
  private readonly playerRig: AbhimanyuRig;
  private playerPrevDrawing = false;
  private playerPrevPos = { x: 0, z: 0 };
  private readonly enemyRigs = new Map<number, StandeeRig>();
  private readonly arrowMeshes = new Map<number, THREE.Mesh>();
  private readonly sparks: { mesh: THREE.Mesh; life: number }[] = [];
  private readonly aimLine: THREE.Line;
  private readonly chargeArc: THREE.Mesh;
  private readonly perfectLines = new THREE.Group();
  private readonly compassLotus!: THREE.Mesh;
  private readonly sanctumBeam!: THREE.Mesh;
  private readonly sanctumBeamMat: THREE.ShaderMaterial;
  private readonly openGateFx = new THREE.Group();
  private readonly gateChevrons = new THREE.Group();
  private readonly floorMeshes: THREE.Mesh[] = [];
  private sanctumMesh!: THREE.Mesh;
  private sanctumRim!: THREE.Mesh;
  private pbr: ArenaPbrLibrary | null = null;
  private art: CombatArt | null = null;
  private readonly occluderWalls: {
    mesh: THREE.Mesh;
    ring: RingId;
    localMid: number;
  }[] = [];
  private readonly occlusionScratch = {
    viewX: 0,
    viewZ: 0,
    viewLen: 1,
    camX: 0,
    camZ: 0,
  };

  constructor(
    artPromise: Promise<CombatArt>,
    renderer: THREE.WebGLRenderer,
  ) {
    this.buildArena();
    this.playerRig = createAbhimanyuRig();
    this.root.add(this.playerRig.root);
    this.root.add(this.telegraphGroup);

    const aimGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.12, 0),
      new THREE.Vector3(4, 0.12, 0),
    ]);
    this.aimLine = new THREE.Line(
      aimGeo,
      new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 0 }),
    );
    this.root.add(this.aimLine);

    this.chargeArc = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 0.72, 32, 1, 0, Math.PI * 1.2),
      new THREE.MeshBasicMaterial({
        color: 0xf4c24e,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      }),
    );
    this.chargeArc.rotation.x = -Math.PI / 2;
    this.chargeArc.position.y = 0.08;
    this.root.add(this.chargeArc);
    this.root.add(this.perfectLines);
    this.root.add(this.openGateFx);

    this.compassLotus = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.08, 8, 16),
      new THREE.MeshStandardMaterial({
        color: 0xffd566,
        emissive: 0xffc020,
        emissiveIntensity: 1.2,
        metalness: 0.4,
        roughness: 0.35,
      }),
    );
    this.compassLotus.rotation.x = -Math.PI / 2;
    this.root.add(this.compassLotus);

    this.sanctumBeamMat = createSanctumBeamMaterial();
    this.sanctumBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 1.2, 14, 24, 12, true),
      this.sanctumBeamMat,
    );
    this.sanctumBeam.position.y = 7;
    this.root.add(this.sanctumBeam);
    this.root.add(this.gateChevrons);

    this.ready = Promise.all([artPromise, loadArenaPbrLibrary(renderer)]).then(([art, pbr]) => {
      this.art = art;
      if (pbr) {
        this.pbr = pbr;
        this.applyPbrMaterials(pbr);
      }
    });
  }

  private buildArena(): void {
    const dustGeo = new THREE.CircleGeometry(72, 72);
    applyWorldPlanarUvs(dustGeo, PBR_FLOOR_TILE_METERS, "circleXY");
    const dustPlain = new THREE.Mesh(
      dustGeo,
      new THREE.MeshStandardMaterial({
        color: SOAPSTONE_FLOOR_TINT,
        roughness: SOAPSTONE_FLOOR_ROUGHNESS,
        metalness: 0.02,
        envMapIntensity: SOAPSTONE_FLOOR_ENV_INTENSITY,
      }),
    );
    dustPlain.rotation.x = -Math.PI / 2;
    dustPlain.position.y = -0.04;
    dustPlain.receiveShadow = true;
    this.root.add(dustPlain);
    this.floorMeshes.push(dustPlain);

    const floorGeo = new THREE.CircleGeometry(OUTER_RIM_RADIUS + 4, 64);
    applyWorldPlanarUvs(floorGeo, PBR_FLOOR_TILE_METERS, "circleXY");
    const floor = new THREE.Mesh(
      floorGeo,
      new THREE.MeshStandardMaterial({
        color: SOAPSTONE_FLOOR_TINT,
        roughness: SOAPSTONE_FLOOR_ROUGHNESS,
        metalness: 0.03,
        envMapIntensity: SOAPSTONE_FLOOR_ENV_INTENSITY,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.root.add(floor);
    this.floorMeshes.push(floor);

    const sanctumGeo = new THREE.CircleGeometry(SANCTUM_RADIUS - 0.35, 48);
    applyWorldPlanarUvs(sanctumGeo, PBR_FLOOR_TILE_METERS, "circleXY");
    const sanctum = new THREE.Mesh(
      sanctumGeo,
      new THREE.MeshStandardMaterial({
        color: 0xf4c24e,
        emissive: 0xf4c24e,
        emissiveIntensity: 0.35,
        roughness: 0.45,
      }),
    );
    sanctum.rotation.x = -Math.PI / 2;
    sanctum.position.y = 0.02;
    this.root.add(sanctum);
    this.sanctumMesh = sanctum;

    const sanctumRim = new THREE.Mesh(
      new THREE.TorusGeometry(SANCTUM_RADIUS - 0.15, 0.16, 10, 64),
      new THREE.MeshStandardMaterial({
        color: 0xe8d2a8,
        emissive: 0x8a7048,
        emissiveIntensity: 0.12,
        roughness: 0.75,
        metalness: 0.35,
      }),
    );
    sanctumRim.rotation.x = -Math.PI / 2;
    sanctumRim.position.y = 0.05;
    sanctumRim.receiveShadow = true;
    this.root.add(sanctumRim);
    this.sanctumRim = sanctumRim;

    for (const id of [3, 2, 1] as RingId[]) {
      const g = this.ringGroups[id];
      const cracks = this.crackedGroups[id];
      this.root.add(g, cracks);
      this.rebuildRing(id);
      this.buildOpenGateFx(id);
    }
  }

  private brassGateMaterial(): THREE.MeshStandardMaterial {
    if (this.pbr) {
      const m = cloneArenaMaterial(this.pbr.brass);
      m.emissive.setHex(0x5a4018);
      m.emissiveIntensity = 0.22;
      return m;
    }
    return new THREE.MeshStandardMaterial({
      color: 0xc9a45c,
      emissive: 0xf4c24e,
      emissiveIntensity: 0.35,
      metalness: 0.82,
      roughness: 0.45,
    });
  }

  private buildOpenGateFx(id: RingId): void {
    const r = RING_RADIUS[id];
    const gateSpan = GATE_ARC * 2.4;
    const chevronShape = new THREE.Shape();
    chevronShape.moveTo(-0.42, 0.12);
    chevronShape.lineTo(0.42, 0.12);
    chevronShape.lineTo(0, -0.38);
    chevronShape.lineTo(-0.42, 0.12);
    const chevronGeo = new THREE.ShapeGeometry(chevronShape);

    for (const ga of OPEN_GATE_ANGLES) {
      const threshold = new THREE.Group();
      threshold.userData.ring = id;
      threshold.userData.localAngle = ga;
      threshold.userData.kind = "threshold";

      const jambMat = this.brassGateMaterial();
      const jambH = WALL_HEIGHT * 0.92;
      const jambW = 0.28;
      const tangent = ga + Math.PI / 2;
      const jambOffset = gateSpan * 0.42;
      for (const sign of [-1, 1]) {
        const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, jambH, jambW * 0.9), jambMat);
        jamb.position.set(Math.cos(tangent) * jambOffset * sign, jambH * 0.5, -Math.sin(tangent) * jambOffset * sign);
        threshold.add(jamb);

        const brazier = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.2, 0.22, 10),
          cloneArenaMaterial(jambMat),
        );
        brazier.position.set(jamb.position.x, jambH + 0.12, jamb.position.z);
        threshold.add(brazier);

        const flame = new THREE.Mesh(
          new THREE.SphereGeometry(0.16, 10, 8),
          new THREE.MeshStandardMaterial({
            color: 0xffe9a8,
            emissive: 0xffd296,
            emissiveIntensity: 0.85 * GATE_BEACON_HDR,
            transparent: true,
            opacity: 0.92,
            depthWrite: false,
          }),
        );
        flame.position.set(jamb.position.x, jambH + 0.32, jamb.position.z);
        flame.userData.kind = "flame";
        threshold.add(flame);
      }

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(gateSpan * 0.52, 0.11, 8, 20, Math.PI * 0.92),
        cloneArenaMaterial(jambMat),
      );
      arch.rotation.y = ga - Math.PI / 2;
      arch.position.y = jambH * 0.98;
      threshold.add(arch);

      const cx = Math.cos(ga) * r;
      const cz = -Math.sin(ga) * r;
      threshold.position.set(cx, 0, cz);
      threshold.rotation.y = -ga + Math.PI / 2;
      this.openGateFx.add(threshold);

      for (let step = 0; step < 4; step++) {
        const chevron = new THREE.Mesh(
          chevronGeo,
          new THREE.MeshStandardMaterial({
            color: 0xd4b85a,
            emissive: 0xc9a227,
            emissiveIntensity: 0.35,
            metalness: 0.35,
            roughness: 0.55,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
          }),
        );
        chevron.rotation.x = -Math.PI / 2;
        chevron.userData.ring = id;
        chevron.userData.localAngle = ga;
        chevron.userData.inward = step * 0.85 + 0.65;
        this.gateChevrons.add(chevron);
      }
    }
  }

  private rebuildRing(id: RingId): void {
    const g = this.ringGroups[id];
    const cracks = this.crackedGroups[id];
    g.clear();
    cracks.clear();
    for (let i = this.occluderWalls.length - 1; i >= 0; i--) {
      if (this.occluderWalls[i]!.ring === id) this.occluderWalls.splice(i, 1);
    }
    const r = RING_RADIUS[id];
    const inner = r - WALL_HALF_WIDTH;
    const outer = r + WALL_HALF_WIDTH;
    const wallMat =
      this.pbr !== null
        ? cloneArenaMaterial(this.pbr.wall)
        : new THREE.MeshStandardMaterial({
            color: 0xc19a6b,
            roughness: 0.86,
            metalness: 0.04,
            polygonOffset: true,
            polygonOffsetFactor: 2,
            polygonOffsetUnits: 2,
          });
    const rimMat =
      this.pbr !== null
        ? cloneArenaMaterial(this.pbr.wallCap)
        : new THREE.MeshStandardMaterial({
            color: 0xb8a898,
            roughness: 0.86,
            metalness: 0.04,
          });
    const seg = 12;
    const step = (Math.PI * 2) / seg;
    for (let i = 0; i < seg; i++) {
      const t0 = i * step;
      const t1 = t0 + step * 0.92;
      const mid = (t0 + t1) / 2;
      if (isOpenGateAngle(mid)) continue;
      if (isCrackedGateAngle(mid)) {
        const gateGeo = annularSectorGeometry(inner, outer, t0, t1, WALL_HEIGHT * 0.88);
        const gate = new THREE.Mesh(
          gateGeo,
          new THREE.MeshStandardMaterial({
            color: 0x4a4035,
            emissive: 0xff9a1a,
            emissiveIntensity: 0.55,
            roughness: 0.7,
            transparent: true,
            opacity: 0.92,
          }),
        );
        gate.castShadow = false;
        gate.receiveShadow = true;
        g.add(gate);
        const pillarMat =
          this.pbr !== null
            ? cloneArenaMaterial(this.pbr.brass)
            : new THREE.MeshStandardMaterial({
                color: 0xffc04a,
                emissive: 0xffa500,
                emissiveIntensity: 0.9,
              });
        if (this.pbr) {
          pillarMat.emissive.setHex(0x5a4018);
          pillarMat.emissiveIntensity = 0.12;
        }
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.35, WALL_HEIGHT * 1.05, 0.35),
          pillarMat,
        );
        const cx = Math.cos(mid) * r;
        const cz = -Math.sin(mid) * r;
        pillar.position.set(cx, WALL_HEIGHT * 0.5, cz);
        cracks.add(pillar);
        continue;
      }
      const geo = annularSectorGeometry(inner, outer, t0, t1, WALL_HEIGHT);
      const mesh = new THREE.Mesh(geo, wallMat.clone());
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.userData.localMid = mid;
      g.add(mesh);
      this.occluderWalls.push({ mesh, ring: id, localMid: mid });
      const rimGeo = annularSectorGeometry(inner, outer, t0, t1, 0.14);
      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.y = WALL_HEIGHT - 0.07;
      rim.castShadow = false;
      rim.receiveShadow = false;
      g.add(rim);
    }
  }

  private syncTelegraphs(state: CombatState): void {
    this.telegraphGroup.clear();
    for (const e of state.enemies) {
      if (!e.alive || e.telegraph <= 0) continue;
      const alpha = 1 - e.telegraph / 0.85;
      if (e.telegraphKind === "lunge" || e.telegraphKind === "shockwave") {
        const cone = new THREE.Mesh(
          new THREE.CircleGeometry(e.telegraphKind === "shockwave" ? 4.2 : 2.6, 24),
          new THREE.MeshBasicMaterial({
            color: 0xd63b4a,
            transparent: true,
            opacity: 0.22 + alpha * 0.35,
            depthWrite: false,
          }),
        );
        cone.rotation.x = -Math.PI / 2;
        cone.position.set(e.pos.x, 0.1, e.pos.z);
        cone.rotation.z = Math.atan2(e.facing.x, e.facing.z);
        this.telegraphGroup.add(cone);
      } else if (
        e.telegraphKind === "aim" ||
        e.telegraphKind === "fan" ||
        e.telegraphKind === "lotus"
      ) {
        const len = 9;
        const pts = [
          new THREE.Vector3(e.pos.x, 0.11, e.pos.z),
          new THREE.Vector3(
            e.pos.x + e.facing.x * len,
            0.11,
            e.pos.z + e.facing.z * len,
          ),
        ];
        const line = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: e.boss ? 0xffd566 : 0xff4a4a,
            transparent: true,
            opacity: 0.35 + alpha * 0.5,
          }),
        );
        this.telegraphGroup.add(line);
      }
    }
  }

  sync(state: CombatState, camera: THREE.Camera): void {
    if (!this.art) return;
    for (const id of [3, 2, 1] as RingId[]) {
      this.ringGroups[id].rotation.y = state.rings[id].angleRad;
      this.crackedGroups[id].rotation.y = state.rings[id].angleRad;
      const pulse = state.rings[id].crackedDestroyed ? 0 : 0.45 + Math.sin(state.time * 5) * 0.25;
      for (const c of this.crackedGroups[id].children) {
        const mat = (c as THREE.Mesh).material as THREE.MeshStandardMaterial;
        const crackedPulse = 0.35 + Math.sin(state.time * 4.5) * 0.2;
        mat.emissiveIntensity = state.rings[id].crackedDestroyed
          ? 0.1
          : pulse * CRACKED_GATE_HDR * crackedPulse;
      }
    }

    const p = state.player;
    this.playerRig.root.position.set(p.pos.x, 0, p.pos.z);
    const moveSpeed = Math.hypot(
      p.pos.x - this.playerPrevPos.x,
      p.pos.z - this.playerPrevPos.z,
    ) * 60;
    this.playerPrevPos = { x: p.pos.x, z: p.pos.z };
    const shotReleased = this.playerPrevDrawing && !p.drawing;
    this.playerPrevDrawing = p.drawing;
    updateAbhimanyuRig(
      this.playerRig,
      {
        time: state.time,
        aim: p.aim,
        moveSpeed,
        drawing: p.drawing,
        drawTime: p.drawTime,
        dodgeTime: p.dodgeTime,
        dodgeDir: p.dodgeDir,
        hitFlash: p.hitIFrames > 0,
        shotReleased,
      },
      1 / 60,
    );

    this.aimLine.visible = false;
    const perfect = isPerfectWindow(p.drawTime);
    this.chargeArc.position.set(p.pos.x, 0.08, p.pos.z);
    this.chargeArc.visible = p.drawing && !perfect;
    const chargeT = Math.min(1, p.drawTime / PERFECT_SHOT_MAX);
    this.chargeArc.geometry.dispose();
    this.chargeArc.geometry = new THREE.RingGeometry(0.55, 0.82, 32, 1, 0, Math.PI * 2 * chargeT);
    (this.chargeArc.material as THREE.MeshBasicMaterial).color.set(perfect ? 0xffffff : p.drawTime >= CHARGED_SHOT_MAX ? 0xffe566 : 0xf4c24e);
    (this.chargeArc.material as THREE.MeshBasicMaterial).opacity = perfect ? 1 : 0.58;

    this.perfectLines.clear();

    const compDir = compassDirection(state);
    const orbit = 1.6;
    const lotusX = p.pos.x + compDir.x * orbit;
    const lotusZ = p.pos.z + compDir.z * orbit;
    this.compassLotus.position.set(lotusX, 0.35 + Math.sin(state.time * 3) * 0.08, lotusZ);
    this.compassLotus.rotation.z = state.time * 2;

    this.sanctumBeam.visible = state.player.sanctumAltarUnlocked || state.sanctumClaimed;
    this.sanctumBeamMat.uniforms.uTime!.value = state.time;
    this.sanctumBeamMat.uniforms.uIntensity!.value =
      0.85 + Math.sin(state.time * 2.5) * 0.22;

    const beaconPulse =
      GATE_BEACON_PULSE_MIN +
      (GATE_BEACON_PULSE_MAX - GATE_BEACON_PULSE_MIN) * pulseEnvelope(state.time, 2.1);

    for (const child of this.openGateFx.children) {
      const ring = child.userData.ring as RingId;
      const local = child.userData.localAngle as number;
      const world = state.rings[ring].angleRad + local;
      const r = RING_RADIUS[ring];
      const open = ringPassableAt(
        ring,
        local,
        state.rings[ring].angleRad,
        state.rings[ring].crackedDestroyed,
      );
      child.visible = open;
      child.position.set(Math.cos(world) * r, 0, -Math.sin(world) * r);
      child.rotation.y = -world + Math.PI / 2;
      child.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        if (obj.userData.kind === "flame") {
          const mat = obj.material as THREE.MeshStandardMaterial;
          mat.emissiveIntensity = GATE_BEACON_HDR * beaconPulse;
        }
      });
    }

    for (const child of this.gateChevrons.children) {
      const ring = child.userData.ring as RingId;
      const local = child.userData.localAngle as number;
      const inward = child.userData.inward as number;
      const world = state.rings[ring].angleRad + local;
      const r = RING_RADIUS[ring];
      const open = ringPassableAt(
        ring,
        local,
        state.rings[ring].angleRad,
        state.rings[ring].crackedDestroyed,
      );
      child.visible = open;
      const cx = Math.cos(world) * (r - inward);
      const cz = -Math.sin(world) * (r - inward);
      child.position.set(cx, 0.09, cz);
      child.rotation.y = world + Math.PI / 2;
      const mat = (child as THREE.Mesh).material as THREE.MeshBasicMaterial;
      mat.color.setHex(0xd4c24e);
      mat.opacity = open ? 0.75 + beaconPulse * 0.25 : 0;
    }

    const seen = new Set<number>();
    for (const e of state.enemies) {
      if (!e.alive) continue;
      seen.add(e.id);
      let rig = this.enemyRigs.get(e.id);
      if (!rig) {
        const char = this.art.manifest.characters[e.characterId];
        const tex = this.art.textures[e.characterId];
        rig = createStandee(char, tex, this.art.manifest.anchor);
        rig.root.scale.setScalar(STANDEE_VISUAL_SCALE);
        applyStandeeGuard(rig);
        this.enemyRigs.set(e.id, rig);
        this.root.add(rig.root);
      }
      rig.root.position.set(e.pos.x, 0, e.pos.z);
      applyStandeeIdle(rig, state.time, e.id);
      billboardStandee(rig, camera, 1 / 60);
      rig.material.color.set(e.telegraph > 0 ? 0xd8a0a0 : 0xffffff);
    }
    for (const [id, rig] of this.enemyRigs) {
      if (!seen.has(id)) {
        this.root.remove(rig.root);
        this.enemyRigs.delete(id);
      }
    }

    const arrowSeen = new Set<number>();
    for (const a of state.arrows) {
      arrowSeen.add(a.id);
      let mesh = this.arrowMeshes.get(a.id);
      if (!mesh && this.art) {
        const tex =
          a.kind === "enemy"
            ? this.art.projectiles.arrow_enemy
            : a.kind === "raudra" || a.kind === "astra" || a.kind === "perfect"
              ? this.art.projectiles.arrow_astra
              : this.art.projectiles.arrow_quick;
        const scale =
          a.kind === "raudra" || a.kind === "astra" || a.kind === "perfect" ? 1.5 : 1.1;
        mesh = new THREE.Mesh(
          new THREE.PlaneGeometry(scale * 1.1, scale * 0.42),
          new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            alphaTest: 0.1,
            side: THREE.DoubleSide,
          }),
        );
        this.arrowMeshes.set(a.id, mesh);
        this.root.add(mesh);
      }
      if (mesh) {
        mesh.position.set(a.pos.x, 0.55, a.pos.z);
        mesh.rotation.y = Math.atan2(a.vel.x, a.vel.z);
      }
    }
    for (const [id, mesh] of this.arrowMeshes) {
      if (!arrowSeen.has(id)) {
        this.root.remove(mesh);
        this.arrowMeshes.delete(id);
      }
    }
    this.syncTelegraphs(state);
    this.updateWallOcclusion(state, camera);
  }

  private updateWallOcclusion(state: CombatState, camera: THREE.Camera): void {
    const px = state.player.pos.x;
    const pz = state.player.pos.z;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const scratch = this.occlusionScratch;
    scratch.viewX = px - cx;
    scratch.viewZ = pz - cz;
    scratch.viewLen = Math.hypot(scratch.viewX, scratch.viewZ) || 1;
    scratch.camX = cx;
    scratch.camZ = cz;

    for (const seg of this.occluderWalls) {
      const ringAngle = state.rings[seg.ring].angleRad;
      const worldAng = ringAngle + seg.localMid;
      const r = RING_RADIUS[seg.ring];
      const wx = Math.cos(worldAng) * r;
      const wz = -Math.sin(worldAng) * r;
      const tx = wx - scratch.camX;
      const tz = wz - scratch.camZ;
      const t =
        (tx * scratch.viewX + tz * scratch.viewZ) / (scratch.viewLen * scratch.viewLen);
      const perp = Math.hypot(
        tx - t * scratch.viewX,
        tz - t * scratch.viewZ,
      );
      const blocks = t > 0.04 && t < 0.94 && perp < WALL_HALF_WIDTH * 2.1;
      const mat = seg.mesh.material as THREE.MeshStandardMaterial;
      if (blocks) {
        mat.transparent = true;
        mat.opacity = 0.24;
        mat.depthWrite = false;
        mat.emissive.setHex(0xc9a45c);
        mat.emissiveIntensity = 0.38;
      } else {
        mat.transparent = false;
        mat.opacity = 1;
        mat.depthWrite = true;
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      }
      mat.needsUpdate = true;
    }
  }

  spawnHitSpark(pos: { x: number; z: number }): void {
    if (!this.art) return;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshBasicMaterial({
        map: this.art.projectiles.hit_spark,
        transparent: true,
        depthWrite: false,
      }),
    );
    mesh.position.set(pos.x, 1.2, pos.z);
    this.root.add(mesh);
    this.sparks.push({ mesh, life: 0.12 });
  }

  update(dt: number, camera: THREE.Camera): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i]!;
      s.life -= dt;
      const mat = s.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, s.life / 0.12);
      s.mesh.lookAt(camera.position.x, s.mesh.position.y, camera.position.z);
      if (s.life <= 0) {
        this.root.remove(s.mesh);
        this.sparks.splice(i, 1);
      }
    }
  }

  standeeReport(): { ready: boolean; loaded: string[] } {
    return { ready: this.art !== null, loaded: this.art ? Object.keys(this.art.textures) : [] };
  }

  private applyPbrMaterials(pbr: ArenaPbrLibrary): void {
    for (const mesh of this.floorMeshes) {
      mesh.material = cloneArenaMaterial(pbr.floor);
    }
    this.sanctumMesh.material = cloneArenaMaterial(pbr.sanctumFloor);
    this.sanctumRim.material = cloneArenaMaterial(pbr.brass);
    this.openGateFx.clear();
    this.gateChevrons.clear();
    for (const id of [3, 2, 1] as RingId[]) {
      this.rebuildRing(id);
      this.buildOpenGateFx(id);
    }
  }
}

export function gateWorldAngles(state: CombatState, ring: RingId): number[] {
  const base = state.rings[ring].angleRad;
  return [...OPEN_GATE_ANGLES, CRACKED_GATE_ANGLE].map((a) => base + a);
}