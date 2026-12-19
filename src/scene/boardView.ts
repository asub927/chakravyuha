import * as THREE from "three";
import {
  isRing,
  canBreach,
  listBreachDestinations,
  listStepDestinations,
  livingGuards,
  localToWorld,
  ringSpin,
  threatSectors,
  worldToLocal,
  type GameState,
  type Position,
  type RingId,
  type SpinDir,
  type Zone,
} from "../game";
import {
  applyStandeeIdle,
  applyStandeePose,
  applyStandeeTexture,
  billboardStandee,
  createStandee,
  loadAckArt,
  yawToward,
  type AckManifest,
  type CharacterId,
  type PlayerPose,
  type StandeeRig,
} from "./characters";
import { CLASH_LUNGE, CLASH_SIDE } from "./clash";
import { hoverLabel as hoverCopy } from "./hoverCopy";
import {
  annularSectorGeometry,
  detentEase,
  makeTangentialArrow,
  makeThreatChevron,
  polarToWorld,
  sectorCenterAngle,
} from "./geometry";

const RADII: Record<Zone, { inner: number; outer: number; mid: number }> = {
  sanctum: { inner: 0.05, outer: 1.12, mid: 0.55 },
  1: { inner: 1.22, outer: 2.32, mid: 1.77 },
  2: { inner: 2.42, outer: 3.52, mid: 2.97 },
  3: { inner: 3.62, outer: 4.72, mid: 4.17 },
  rim: { inner: 4.92, outer: 5.82, mid: 5.37 },
};

const RING_COLORS: Record<RingId, number> = {
  3: 0x3c4550,
  2: 0x353d47,
  1: 0x2f3740,
};

function arrowRadius(id: RingId): number {
  if (id === 1) return RADII[1].outer - 0.1;
  return RADII[id].outer + (id === 3 ? 0.09 : 0.05);
}

const PLACEHOLDER_CHARACTERS: Record<CharacterId, AckManifest["characters"][CharacterId]> = {
  abhimanyu: {
    file: "abhimanyu.png",
    scale: 1.15,
    ring: "double",
    ringColor: "#f4c24e",
    name: "Abhimanyu",
  },
  jayadratha: {
    file: "jayadratha.png",
    scale: 1.2,
    ring: "double",
    ringColor: "#d63b4a",
    name: "Jayadratha",
  },
  karna: {
    file: "karna.png",
    scale: 1.2,
    ring: "double",
    ringColor: "#d63b4a",
    name: "Karna",
  },
  kaurava_soldier: {
    file: "kaurava_soldier.png",
    scale: 0.85,
    ring: "single",
    ringColor: "#c8564e",
    name: "Kaurava Soldier",
  },
  dronacharya: {
    file: "dronacharya.png",
    scale: 1.2,
    ring: "double",
    ringColor: "#d63b4a",
    name: "Dronacharya",
  },
};

const GUARD_CHARACTERS: CharacterId[] = [
  "jayadratha",
  "karna",
  "kaurava_soldier",
  "dronacharya",
];

function isCharacterId(value: string): value is CharacterId {
  return value in PLACEHOLDER_CHARACTERS;
}

export interface PickTarget {
  zone: Zone;
  sector: number;
  ringLocal: boolean;
}

interface RingVisual {
  id: RingId;
  group: THREE.Group;
  walls: THREE.Mesh[];
  innerWalls: THREE.Mesh[];
  arrow: THREE.Group;
  arrowDir: SpinDir;
  threats: THREE.Group;
  displayAngle: number;
  targetAngle: number;
  fromAngle: number;
  animT: number;
  animating: boolean;
}

interface GuardVisual {
  rig: StandeeRig;
  characterId: CharacterId;
  shatterT: number;
  shattering: boolean;
}

export class BoardView {
  readonly root = new THREE.Group();
  readonly pickables: THREE.Object3D[] = [];
  private readonly rings: Record<RingId, RingVisual>;
  private player: StandeeRig;
  private ghost: StandeeRig;
  private readonly guards: GuardVisual[] = [];
  readonly ready: Promise<void>;
  private artReady = false;
  private camera: THREE.Camera | null = null;
  private readonly highlightGroup = new THREE.Group();
  private readonly previewGroup = new THREE.Group();
  private pose: PlayerPose = "idle";
  private poseT = 0;
  private time = 0;
  private facing = 0;
  paused = false;
  private readonly threatStripe: THREE.CanvasTexture;
  private readonly threatMats: THREE.MeshBasicMaterial[] = [];

  constructor() {
    this.threatStripe = makeThreatStripeTexture();
    this.root.add(this.makeGround());
    this.root.add(this.makeSanctum());
    this.root.add(this.makeRim());
    this.rings = {
      1: this.makeRing(1),
      2: this.makeRing(2),
      3: this.makeRing(3),
    };
    this.root.add(this.rings[1].group, this.rings[2].group, this.rings[3].group);
    const anchor: [number, number] = [0.5, 0.03125];
    this.player = createStandee(PLACEHOLDER_CHARACTERS.abhimanyu, null, anchor, false);
    this.root.add(this.player.root);
    this.ghost = createStandee(PLACEHOLDER_CHARACTERS.abhimanyu, null, anchor, true);
    this.ghost.root.visible = false;
    this.root.add(this.ghost.root, this.highlightGroup, this.previewGroup);
    for (const characterId of GUARD_CHARACTERS) {
      const rig = createStandee(PLACEHOLDER_CHARACTERS[characterId], null, anchor, false);
      this.guards.push({ rig, characterId, shatterT: 0, shattering: false });
      this.root.add(rig.root);
    }
    this.ready = this.loadArt();
  }

  private async loadArt(): Promise<void> {
    const art = await loadAckArt();
    const anchor = art.manifest.anchor;
    this.replaceRig(this.player, art.manifest.characters.abhimanyu, art.textures.abhimanyu, anchor, false);
    this.replaceRig(this.ghost, art.manifest.characters.abhimanyu, art.textures.abhimanyu, anchor, true);
    this.ghost.root.visible = false;
    for (const guard of this.guards) {
      const spec = art.manifest.characters[guard.characterId];
      this.replaceRig(guard.rig, spec, art.textures[guard.characterId], anchor, false);
    }
    this.artReady = true;
  }

  private replaceRig(
    current: StandeeRig,
    spec: AckManifest["characters"][CharacterId],
    texture: THREE.Texture,
    anchor: [number, number],
    ghost: boolean,
  ): void {
    const parent = current.root.parent;
    const position = current.root.position.clone();
    const visible = current.root.visible;
    parent?.remove(current.root);
    const next = createStandee(spec, texture, anchor, ghost);
    next.root.position.copy(position);
    next.root.visible = visible;
    parent?.add(next.root);
    if (current === this.player) this.player = next;
    else if (current === this.ghost) this.ghost = next;
    else {
      const guard = this.guards.find((entry) => entry.rig === current);
      if (guard) guard.rig = next;
    }
    applyStandeeTexture(next, texture);
  }

  sync(state: GameState): void {
    ( [1, 2, 3] as RingId[] ).forEach((id) => {
      const visual = this.rings[id];
      visual.displayAngle = state.rings[id].rotation * (Math.PI / 4);
      visual.targetAngle = visual.displayAngle;
      visual.group.rotation.y = visual.displayAngle;
      visual.animating = false;
      this.refreshWalls(state, id);
      this.refreshArrow(state, id);
    });
    this.placeGuards(state);
    this.placePlayer(state);
    this.rebuildThreats(state);
    this.clearHighlights();
    this.hideGhost();
    this.setPose("idle");
  }

  setHighlights(state: GameState, hover: Position | null): void {
    this.clearHighlights();
    const steps = listStepDestinations(state);
    const breaches = canBreach(state) ? listBreachDestinations(state) : [];
    for (const pos of steps) this.addHighlight(pos, 0x2fdf7a, 0.62);
    for (const pos of breaches) {
      this.addHighlight(pos, 0xffc43a, 0.78, "breach");
      this.addBreachMarker(pos);
    }
    this.addHighlight(state.player, 0x7fb0d4, 0.28);
    if (hover) this.addHighlight(hover, 0xf4f7fb, 0.28);
  }

  hoverLabel(state: GameState, pos: Position): string | null {
    return hoverCopy(state, pos);
  }

  breachHighlightCount(): number {
    return this.highlightGroup.children.filter((child) => child.userData.kind === "breach").length;
  }

  standeeReport(): { ready: boolean; loaded: string[] } {
    const loaded: string[] = [];
    const rigs = [this.player, this.ghost, ...this.guards.map((guard) => guard.rig)];
    for (const rig of rigs) {
      const image = rig.material.map?.image as { width?: number } | undefined;
      if (image && (image.width ?? 0) > 0) loaded.push(rig.root.name);
    }
    return { ready: this.artReady, loaded };
  }

  showPreview(from: Position, landing: Position): void {
    this.hideGhost();
    const land = this.worldPosition(landing, 0);
    this.root.add(this.ghost.root);
    this.ghost.root.position.copy(land);
    this.ghost.root.rotation.y = yawToward(this.worldPosition(from, 0), land);
    this.ghost.root.visible = true;
    this.rebuildPreviewArc(this.worldPosition(from, 0.35), this.worldPosition(landing, 0.35));
  }

  hideGhost(): void {
    this.ghost.root.visible = false;
    this.clearPreviewArc();
  }

  worldPosition(pos: Position, y = 0.4): THREE.Vector3 {
    const mid = RADII[pos.zone].mid;
    if (pos.zone === "sanctum") return new THREE.Vector3(0, y, 0);
    return polarToWorld(mid, pos.sector, y);
  }

  faceToward(target: Position): void {
    const from = this.playerWorld();
    const to = this.worldPosition(target, 0);
    if (from.distanceToSquared(to) < 0.0001) return;
    this.facing = yawToward(from, to);
    this.applyFacing();
  }

  setPose(pose: PlayerPose): void {
    this.pose = pose;
    this.poseT = 0;
  }

  setArrowsVisible(visible: boolean): void {
    ([1, 2, 3] as RingId[]).forEach((id) => {
      this.rings[id].arrow.visible = visible;
    });
  }

  placePlayerWorld(pos: Position): void {
    this.root.add(this.player.root);
    this.player.root.position.copy(this.worldPosition(pos, 0));
    this.applyFacing();
  }

  attachPlayerForRide(state: GameState): void {
    this.placePlayer(state);
  }

  startRingSpin(state: GameState, dirs?: Record<RingId, "CW" | "CCW">): void {
    ( [1, 2, 3] as RingId[] ).forEach((id) => {
      const visual = this.rings[id];
      const dir = dirs?.[id] ?? ringSpin(state, id);
      const delta = dir === "CCW" ? Math.PI / 4 : -Math.PI / 4;
      visual.fromAngle = visual.displayAngle;
      visual.targetAngle = visual.displayAngle + delta;
      visual.animT = 0;
      visual.animating = true;
    });
  }

  startFreeSpin(ring: RingId, dir: "CW" | "CCW"): void {
    const visual = this.rings[ring];
    const delta = dir === "CCW" ? Math.PI / 4 : -Math.PI / 4;
    visual.fromAngle = visual.displayAngle;
    visual.targetAngle = visual.displayAngle + delta;
    visual.animT = 0;
    visual.animating = true;
  }

  isAnimating(): boolean {
    return ( [1, 2, 3] as RingId[] ).some((id) => this.rings[id].animating);
  }

  playGuardShatter(index: number): void {
    const guard = this.guards[index];
    if (!guard) return;
    guard.shattering = true;
    guard.shatterT = 0;
    this.root.add(guard.rig.root);
  }

  async animateHop(from: Position, to: Position, duration = 0.28): Promise<void> {
    this.placePlayerWorld(from);
    this.faceToward(to);
    this.setPose("step");
    const start = this.worldPosition(from, 0);
    const end = this.worldPosition(to, 0);
    await this.tween(duration, (t) => {
      this.poseT = t;
      const p = start.clone().lerp(end, t);
      this.player.root.position.x = p.x;
      this.player.root.position.z = p.z;
    });
    this.player.root.position.x = end.x;
    this.player.root.position.z = end.z;
  }

  async animateBreach(from: Position, to: Position, duration = 0.7): Promise<void> {
    this.placePlayerWorld(from);
    this.faceToward(to);
    this.setPose("breach");
    const start = this.worldPosition(from, 0);
    const end = this.worldPosition(to, 0);
    const clash = start.clone().lerp(end, CLASH_LUNGE);
    const strike = end.clone().sub(start);
    strike.y = 0;
    if (strike.lengthSq() > 0.0001) {
      strike.normalize();
      const side = new THREE.Vector3(strike.z, 0, -strike.x);
      clash.addScaledVector(side, CLASH_SIDE);
    }
    const travel = Math.min(0.34, duration * 0.5);
    await this.tween(travel, (t) => {
      this.poseT = t;
      const p = start.clone().lerp(clash, t);
      this.player.root.position.x = p.x;
      this.player.root.position.z = p.z;
    });
    this.player.root.position.x = clash.x;
    this.player.root.position.z = clash.z;
    const hold = Math.max(0, duration - travel);
    if (hold > 0) {
      await this.tween(hold, () => {
        this.poseT = 1;
        this.player.root.position.x = clash.x;
        this.player.root.position.z = clash.z;
      });
    }
  }

  update(dt: number, camera: THREE.Camera): boolean {
    this.camera = camera;
    this.time += dt;
    this.poseT = Math.min(1, this.poseT + dt * 2.4);
    const pulse = 0.52 + Math.sin(this.time * 5.2) * 0.22;
    for (const mat of this.threatMats) mat.opacity = pulse;
    applyStandeePose(this.player, this.pose, this.time, this.poseT);
    applyStandeePose(this.ghost, "idle", this.time, 0);
    billboardStandee(this.player, camera, dt);
    if (this.ghost.root.visible) billboardStandee(this.ghost, camera, dt);
    this.guards.forEach((guard, i) => {
      if (guard.shattering) {
        guard.shatterT += dt;
        const t = Math.min(1, guard.shatterT / 0.38);
        guard.rig.root.position.y = t * 0.35;
        guard.rig.root.rotation.z = t * 1.1;
        guard.rig.root.scale.setScalar(1 - t * 0.55);
        guard.rig.material.transparent = true;
        guard.rig.material.opacity = 1 - t;
        guard.rig.root.traverse((obj) => {
          if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
            obj.material.transparent = true;
            obj.material.opacity = 1 - t;
          }
        });
        if (t >= 1) {
          guard.shattering = false;
          guard.rig.root.visible = false;
          guard.rig.root.scale.setScalar(1);
          guard.rig.root.rotation.z = 0;
          guard.rig.material.opacity = 1;
        }
      } else if (guard.rig.root.visible) {
        applyStandeeIdle(guard.rig, this.time, i * 1.3);
        billboardStandee(guard.rig, camera, dt);
      }
    });

    let locked = false;
    ( [1, 2, 3] as RingId[] ).forEach((id) => {
      const visual = this.rings[id];
      if (!visual.animating) return;
      visual.animT = Math.min(1, visual.animT + dt / 0.48);
      const t = detentEase(visual.animT);
      visual.displayAngle =
        visual.fromAngle + (visual.targetAngle - visual.fromAngle) * t;
      visual.group.rotation.y = visual.displayAngle;
      if (visual.animT >= 1) {
        visual.displayAngle = visual.targetAngle;
        visual.group.rotation.y = visual.displayAngle;
        visual.animating = false;
        locked = true;
      }
    });
    return locked;
  }

  pick(object: THREE.Object3D, state: GameState): Position | null {
    const data = object.userData as PickTarget | undefined;
    if (!data || data.zone === undefined) return null;
    if (data.zone === "sanctum") return { zone: "sanctum", sector: 0 };
    if (data.ringLocal && isRing(data.zone)) {
      return {
        zone: data.zone,
        sector: localToWorld(data.sector, state.rings[data.zone].rotation),
      };
    }
    return { zone: data.zone, sector: data.sector };
  }

  ringFromObject(object: THREE.Object3D): RingId | null {
    let current: THREE.Object3D | null = object;
    while (current) {
      const id = current.userData.ringId as RingId | undefined;
      if (id === 1 || id === 2 || id === 3) return id;
      current = current.parent;
    }
    return null;
  }

  private playerWorld(): THREE.Vector3 {
    const v = new THREE.Vector3();
    this.player.root.getWorldPosition(v);
    return v;
  }

  private applyFacing(): void {
    const parent = this.player.root.parent;
    if (parent && parent !== this.root) {
      this.player.root.rotation.y = this.facing - parent.rotation.y;
    } else {
      this.player.root.rotation.y = this.facing;
    }
  }

  private async tween(duration: number, onUpdate: (t: number) => void): Promise<void> {
    let elapsed = 0;
    let last = performance.now();
    await new Promise<void>((resolve) => {
      const tick = (): void => {
        const now = performance.now();
        if (!this.paused) elapsed += now - last;
        last = now;
        const t = Math.min(1, elapsed / (duration * 1000));
        onUpdate(t);
        if (t < 1) requestAnimationFrame(tick);
        else resolve();
      };
      tick();
    });
  }

  private makeGround(): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.CircleGeometry(8.4, 40),
      new THREE.MeshStandardMaterial({ color: 0x1c2128, roughness: 0.9 }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = -0.04;
    mesh.receiveShadow = true;
    return mesh;
  }

  private makeSanctum(): THREE.Group {
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(1.12, 1.12, 0.22, 24),
      new THREE.MeshStandardMaterial({ color: 0xc4a04a, roughness: 0.45, metalness: 0.2 }),
    );
    mesh.position.y = 0.11;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { zone: "sanctum", sector: 0, ringLocal: false } satisfies PickTarget;
    group.add(mesh);
    this.pickables.push(mesh);
    return group;
  }

  private makeRim(): THREE.Group {
    const group = new THREE.Group();
    for (let s = 0; s < 8; s++) {
      group.add(this.makeSectorMesh("rim", s, 0x4b5560, 0.16, false));
    }
    return group;
  }

  private makeRing(id: RingId): RingVisual {
    const group = new THREE.Group();
    group.userData.ringId = id;
    for (let s = 0; s < 8; s++) {
      group.add(this.makeSectorMesh(id, s, RING_COLORS[id], 0.2, true));
    }
    const walls: THREE.Mesh[] = [];
    const innerWalls: THREE.Mesh[] = [];
    for (let s = 0; s < 8; s++) {
      const wall = this.makeWall(id, s, false);
      walls.push(wall);
      group.add(wall);
      if (id === 1) {
        const inner = this.makeWall(id, s, true);
        innerWalls.push(inner);
        group.add(inner);
      }
    }
    const arrowDir: SpinDir = id === 2 ? "CCW" : "CW";
    const arrow = makeTangentialArrow(arrowRadius(id), arrowDir, 0xf0d27a);
    group.add(arrow);
    const threats = new THREE.Group();
    group.add(threats);
    return {
      id,
      group,
      walls,
      innerWalls,
      arrow,
      arrowDir,
      threats,
      displayAngle: 0,
      targetAngle: 0,
      fromAngle: 0,
      animT: 1,
      animating: false,
    };
  }

  private makeSectorMesh(
    zone: Zone,
    sector: number,
    color: number,
    height: number,
    ringLocal: boolean,
  ): THREE.Mesh {
    const r = RADII[zone];
    const a0 = sectorCenterAngle(sector) - Math.PI / 8 + 0.02;
    const a1 = sectorCenterAngle(sector) + Math.PI / 8 - 0.02;
    const mesh = new THREE.Mesh(
      annularSectorGeometry(r.inner, r.outer, a0, a1, height),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.08 }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData = { zone, sector, ringLocal } satisfies PickTarget;
    this.pickables.push(mesh);
    return mesh;
  }

  private makeWall(ring: RingId, sector: number, inner: boolean): THREE.Mesh {
    const r = RADII[ring];
    const radius = inner ? r.inner : r.outer;
    const a0 = sectorCenterAngle(sector) - Math.PI / 8 + 0.03;
    const a1 = sectorCenterAngle(sector) + Math.PI / 8 - 0.03;
    const mesh = new THREE.Mesh(
      annularSectorGeometry(radius - 0.05, radius + 0.05, a0, a1, 0.62),
      new THREE.MeshStandardMaterial({ color: 0x2c3138, roughness: 0.8 }),
    );
    mesh.position.y = 0.02;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private refreshWalls(state: GameState, id: RingId): void {
    const visual = this.rings[id];
    visual.walls.forEach((wall, sector) => {
      const open = state.rings[id].outerGates.includes(sector);
      wall.visible = !open;
      const markerName = `gate-${id}-${sector}`;
      const existing = visual.group.getObjectByName(markerName);
      if (open && !existing) {
        const r = RADII[id];
        const a0 = sectorCenterAngle(sector) - Math.PI / 8 + 0.05;
        const a1 = sectorCenterAngle(sector) + Math.PI / 8 - 0.05;
        const marker = new THREE.Mesh(
          annularSectorGeometry(r.outer - 0.12, r.outer + 0.08, a0, a1, 0.08),
          new THREE.MeshBasicMaterial({ color: 0x5ee0d0 }),
        );
        marker.name = markerName;
        marker.position.y = 0.2;
        visual.group.add(marker);
      } else if (!open && existing) {
        visual.group.remove(existing);
      }
    });
    if (id === 1) {
      visual.innerWalls.forEach((wall, sector) => {
        const open = state.rings[1].innerGate === sector;
        wall.visible = !open;
        const markerName = `inner-gate-${sector}`;
        const existing = visual.group.getObjectByName(markerName);
        if (open && !existing) {
          const r = RADII[1];
          const a0 = sectorCenterAngle(sector) - Math.PI / 8 + 0.05;
          const a1 = sectorCenterAngle(sector) + Math.PI / 8 - 0.05;
          const marker = new THREE.Mesh(
            annularSectorGeometry(r.inner - 0.08, r.inner + 0.12, a0, a1, 0.08),
            new THREE.MeshBasicMaterial({ color: 0xf0d27a }),
          );
          marker.name = markerName;
          marker.position.y = 0.2;
          visual.group.add(marker);
        } else if (!open && existing) {
          visual.group.remove(existing);
        }
      });
    }
  }

  private refreshArrow(state: GameState, id: RingId): void {
    const visual = this.rings[id];
    const dir = ringSpin(state, id);
    if (visual.arrowDir === dir) return;
    visual.group.remove(visual.arrow);
    visual.arrow = makeTangentialArrow(arrowRadius(id), dir, 0xf0d27a);
    visual.arrowDir = dir;
    visual.group.add(visual.arrow);
  }

  private placePlayer(state: GameState): void {
    const pos = state.player;
    if (isRing(pos.zone)) {
      const local = worldToLocal(pos.sector, state.rings[pos.zone].rotation);
      this.rings[pos.zone].group.add(this.player.root);
      this.player.root.position.copy(polarToWorld(RADII[pos.zone].mid, local, 0));
      this.applyFacing();
      return;
    }
    this.placePlayerWorld(pos);
  }

  private placeGuards(state: GameState): void {
    state.guards.forEach((guard, i) => {
      const visual = this.guards[i]!;
      visual.shattering = false;
      visual.rig.root.scale.setScalar(1);
      visual.rig.root.rotation.z = 0;
      visual.rig.material.opacity = 1;
      visual.rig.root.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
          obj.material.opacity = 1;
          obj.material.transparent = false;
        }
      });
      visual.rig.root.visible = guard.alive;
      visual.rig.root.rotation.y = 0;
      visual.rig.root.rotation.z = 0;
      if (!guard.alive) {
        this.root.add(visual.rig.root);
        return;
      }
      if (isCharacterId(guard.characterId)) visual.characterId = guard.characterId;
      this.rings[guard.ring].group.add(visual.rig.root);
      visual.rig.root.position.copy(polarToWorld(RADII[guard.ring].mid, guard.localSector, 0));
      if (this.camera) billboardStandee(visual.rig, this.camera, 0);
    });
  }

  private rebuildThreats(state: GameState): void {
    this.threatMats.length = 0;
    ( [1, 2, 3] as RingId[] ).forEach((id) => {
      const holder = this.rings[id].threats;
      while (holder.children.length > 0) {
        const child = holder.children[0]!;
        holder.remove(child);
      }
    });
    for (const guard of livingGuards(state)) {
      const threat = threatSectors(state, guard);
      const dir = ringSpin(state, guard.ring);
      for (const worldSector of [threat.own, threat.ahead]) {
        const local = worldToLocal(worldSector, state.rings[guard.ring].rotation);
        const r = RADII[guard.ring];
        const a0 = sectorCenterAngle(local) - Math.PI / 8 + 0.04;
        const a1 = sectorCenterAngle(local) + Math.PI / 8 - 0.04;
        const mat = new THREE.MeshBasicMaterial({
          color: 0xff2a2a,
          map: this.threatStripe,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        });
        this.threatMats.push(mat);
        const mesh = new THREE.Mesh(
          annularSectorGeometry(r.inner + 0.04, r.outer - 0.04, a0, a1, 0.045),
          mat,
        );
        mesh.position.y = 0.21;
        this.rings[guard.ring].threats.add(mesh);
      }
      const aheadLocal = worldToLocal(threat.ahead, state.rings[guard.ring].rotation);
      this.rings[guard.ring].threats.add(
        makeThreatChevron(RADII[guard.ring].mid, aheadLocal, dir),
      );
      this.addThreatStripes(guard.ring, worldToLocal(threat.own, state.rings[guard.ring].rotation));
      this.addThreatStripes(guard.ring, aheadLocal);
    }
  }

  private addThreatStripes(ring: RingId, localSector: number): void {
    const r = RADII[ring];
    const angle = sectorCenterAngle(localSector);
    const mid = (r.inner + r.outer) * 0.5;
    for (let i = -2; i <= 2; i++) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(0.055, 0.018, (r.outer - r.inner) * 0.78),
        new THREE.MeshBasicMaterial({
          color: i % 2 === 0 ? 0xff4a4a : 0x6d0d0d,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
      const tangent = i * 0.13;
      stripe.position.set(
        Math.cos(angle) * mid - Math.sin(angle) * tangent,
        0.245,
        -Math.sin(angle) * mid - Math.cos(angle) * tangent,
      );
      stripe.rotation.y = angle + 0.7;
      this.rings[ring].threats.add(stripe);
    }
  }

  nudgeRing(ring: RingId, delta: number): void {
    const visual = this.rings[ring];
    visual.displayAngle += delta;
    visual.targetAngle = visual.displayAngle;
    visual.group.rotation.y = visual.displayAngle;
    visual.animating = false;
  }

  snapRing(ring: RingId): void {
    const visual = this.rings[ring];
    const step = Math.PI / 4;
    const snapped = Math.round(visual.displayAngle / step) * step;
    visual.fromAngle = visual.displayAngle;
    visual.targetAngle = snapped;
    visual.animT = 0;
    visual.animating = true;
  }

  shiftFormation(state: GameState): void {
    this.startRingSpin(state);
  }

  private addBreachMarker(pos: Position): void {
    const p = this.worldPosition(pos, 0.27);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(pos.zone === "sanctum" ? 0.72 : 0.32, 0.038, 8, 22),
      new THREE.MeshBasicMaterial({ color: 0xffe08a }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(p);
    ring.userData.kind = "breach";
    this.highlightGroup.add(ring);
  }

  private addHighlight(pos: Position, color: number, opacity: number, kind = "move"): void {
    if (pos.zone === "sanctum") {
      const mesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 0.05, 20),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity,
          depthWrite: false,
        }),
      );
      mesh.position.y = 0.26;
      mesh.userData.kind = kind;
      this.highlightGroup.add(mesh);
      return;
    }
    const r = RADII[pos.zone];
    const a0 = sectorCenterAngle(pos.sector) - Math.PI / 8 + 0.03;
    const a1 = sectorCenterAngle(pos.sector) + Math.PI / 8 - 0.03;
    const mesh = new THREE.Mesh(
      annularSectorGeometry(r.inner + 0.02, r.outer - 0.02, a0, a1, 0.05),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    mesh.position.y = 0.22;
    mesh.userData.kind = kind;
    this.highlightGroup.add(mesh);
  }

  private rebuildPreviewArc(from: THREE.Vector3, to: THREE.Vector3): void {
    this.clearPreviewArc();
    const mid = from.clone().lerp(to, 0.5);
    mid.y += 0.55;
    const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
    for (let i = 0; i <= 10; i++) {
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(i === 10 ? 0.07 : 0.045, 8, 8),
        new THREE.MeshBasicMaterial({
          color: i === 10 ? 0xf0d27a : 0x7fe7ff,
          transparent: true,
          opacity: 0.95,
        }),
      );
      bead.position.copy(curve.getPoint(i / 10));
      this.previewGroup.add(bead);
    }
  }

  private clearPreviewArc(): void {
    while (this.previewGroup.children.length > 0) {
      const child = this.previewGroup.children[0]!;
      this.previewGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }

  private clearHighlights(): void {
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0]!;
      this.highlightGroup.remove(child);
      if (child instanceof THREE.Mesh) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
      }
    }
  }
}

function makeThreatStripeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#7f1010";
  ctx.fillRect(0, 0, 64, 64);
  ctx.strokeStyle = "#ff3b3b";
  ctx.lineWidth = 10;
  for (let i = -64; i < 128; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 64, 64);
    ctx.stroke();
  }
  ctx.strokeStyle = "#ffd0d0";
  ctx.lineWidth = 3;
  for (let i = -64; i < 128; i += 18) {
    ctx.beginPath();
    ctx.moveTo(i + 5, 0);
    ctx.lineTo(i + 69, 64);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 3);
  texture.needsUpdate = true;
  return texture;
}
