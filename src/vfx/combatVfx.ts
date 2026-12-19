import * as THREE from "three";
import type { CombatEvent } from "../combat/types";
import type { CombatState } from "../combat/types";
import { InstancedSparks } from "./instancedSparks";
import { ShockwaveDecals } from "./shockwaveDecals";
import { RibbonVfx } from "./ribbons";
import { StarFlares } from "./starFlares";
import { PointLightPool } from "./pointLightPool";
import type { DecayingSineCameraShake } from "./cameraShake";

export class CombatVfx {
  readonly sparks: InstancedSparks;
  readonly shockwaves: ShockwaveDecals;
  readonly ribbons: RibbonVfx;
  readonly flares: StarFlares;
  readonly lights: PointLightPool;
  readonly root = new THREE.Group();

  private readonly shake: DecayingSineCameraShake;

  constructor(scene: THREE.Scene, shake: DecayingSineCameraShake) {
    this.shake = shake;
    this.sparks = new InstancedSparks();
    this.shockwaves = new ShockwaveDecals();
    this.ribbons = new RibbonVfx();
    this.flares = new StarFlares();
    this.lights = new PointLightPool(scene);
    this.root.add(
      this.sparks.group,
      this.shockwaves.group,
      this.ribbons.group,
      this.flares.group,
    );
    scene.add(this.root);
  }

  standeeFacePositions(state: CombatState): THREE.Vector3[] {
    return state.enemies
      .filter((e) => e.alive)
      .map((e) => new THREE.Vector3(e.pos.x, 1, e.pos.z));
  }

  onEvents(events: CombatEvent[], state: CombatState, camera?: THREE.Camera): void {
    const cam = camera ?? new THREE.PerspectiveCamera();
    for (const ev of events) {
      switch (ev.kind) {
        case "player_shot": {
          const pos = new THREE.Vector3(state.player.pos.x, 0.35, state.player.pos.z);
          if (ev.arrowKind === "perfect") {
            this.sparks.emit(pos, "perfect_release");
            this.ribbons.triggerPerfectFlash();
            this.flares.spawn(pos, "kick", 0xfff3c4);
            this.lights.spawn(pos, 1.8, 0.28, this.standeeFacePositions(state));
            this.shake.trigger(false);
          }
          break;
        }
        case "astra_cast": {
          const pos = new THREE.Vector3(state.player.pos.x, 0.35, state.player.pos.z);
          const aim = new THREE.Vector3(
            state.player.pos.x + state.player.aim.x * 8,
            0.35,
            state.player.pos.z + state.player.aim.z * 8,
          );
          if (ev.astra === 1) {
            this.ribbons.spawnBeam(pos, aim, "raudra", cam);
            this.flares.spawn(aim, "kick", 0xfff1b8);
          } else if (ev.astra === 2) {
            this.sparks.emit(pos, "agneyastra", 26);
            this.shockwaves.spawn(pos, "agneyastra");
            this.flares.spawn(aim, "kick", 0xffdf7a);
            this.shake.trigger(true);
          } else {
            this.sparks.emit(pos, "vayavyastra", 18);
            this.ribbons.spawnBeam(pos, aim, "vayavyastra", cam);
          }
          this.lights.spawn(pos, 2, 0.32, this.standeeFacePositions(state));
          break;
        }
        case "arrow_deflect":
        case "shield_deflect": {
          const pos = new THREE.Vector3(state.player.pos.x, 0.4, state.player.pos.z);
          this.sparks.emit(pos, "chakra_parry", 22);
          this.shockwaves.spawn(pos, "chakra_parry");
          this.flares.spawn(pos, "pulse", 0xf4c24e);
          break;
        }
        case "gate_shatter": {
          const ring = ev.ring;
          const r =
            ring === 1 ? 5 : ring === 2 ? 11 : 17;
          const ang = state.rings[ring].angleRad;
          const pos = new THREE.Vector3(Math.cos(ang) * r, 0.2, -Math.sin(ang) * r);
          this.shockwaves.spawn(pos, "gate_shatter");
          this.sparks.emit(pos, "wall_burst", 16);
          this.shake.trigger(true);
          break;
        }
        case "wall_slam": {
          const wp =
            state.enemies.find((e) => e.id === ev.enemyId)?.pos ?? state.player.pos;
          const pos = new THREE.Vector3(wp.x, 0.35, wp.z);
          this.sparks.burst(pos, 14);
          this.shockwaves.spawn(pos, "boss_slam");
          this.flares.spawn(pos, "kick", 0xf27c38);
          this.shake.trigger(true);
          break;
        }
        default:
          break;
      }
    }
  }

  update(dt: number, state: CombatState, camera: THREE.Camera): void {
    this.sparks.update(dt);
    this.shockwaves.update(dt);
    this.ribbons.syncBow(state, camera);
    this.ribbons.update(dt);
    this.flares.update(dt, camera);
    this.lights.update(dt);
  }
}