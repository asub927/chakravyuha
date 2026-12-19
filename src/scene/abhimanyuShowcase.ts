import * as THREE from "three";
import { DODGE_DURATION, PERFECT_SHOT_MAX } from "../combat/constants";
import {
  createAbhimanyuRig,
  updateAbhimanyuRig,
  type AbhimanyuRig,
} from "../game/characters/abhimanyuRig";
import { PostPipeline } from "../vfx/postPipeline";

export type ShowcasePhase = "idle" | "run" | "draw" | "release" | "dodge";

export interface ShowcaseApi {
  phase: ShowcasePhase;
  time: number;
  pump: (dt?: number) => void;
  rig: AbhimanyuRig;
}

let demoArrow: THREE.Mesh | null = null;
let demoSpark: THREE.Mesh | null = null;

function buildPlinth(scene: THREE.Scene): void {
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(1.8, 2.1, 0.35, 32),
    new THREE.MeshStandardMaterial({ color: 0x3d3228, roughness: 0.88, metalness: 0.05 }),
  );
  plinth.position.y = 0.175;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  scene.add(plinth);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(12, 48),
    new THREE.MeshStandardMaterial({ color: 0x4a3d30, roughness: 0.92, metalness: 0.02 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
}

export function runAbhimanyuShowcase(canvas: HTMLCanvasElement): ShowcaseApi {
  document.querySelector("#hud-root")?.classList.add("showcase-hidden");
  document.querySelector("#feedback-root")?.classList.add("showcase-hidden");

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x4a3828);
  scene.fog = new THREE.FogExp2(0x6a5438, 0.022);

  scene.add(new THREE.HemisphereLight(0xfff4e8, 0x3a2e22, 1.2));
  const key = new THREE.DirectionalLight(0xfff1dc, 1.05);
  key.position.set(6, 14, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc878, 0.45);
  rim.position.set(-8, 6, -6);
  scene.add(rim);

  buildPlinth(scene);

  const rig = createAbhimanyuRig();
  rig.root.position.set(0, 0.35, 0);
  scene.add(rig.root);

  const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 80);
  const post = new PostPipeline(renderer, window.innerWidth, window.innerHeight);

  let time = 0;
  let cycleT = 0;
  let phase: ShowcasePhase = "idle";
  let drawing = false;
  let drawTime = 0;
  let dodgeTime = 0;
  let releasePulse = false;
  let lastPhase: ShowcasePhase = "idle";

  const cycleDuration = 14;
  const orbitRadius = 4.2;
  const orbitHeight = 2.1;

  function syncDemoVfx(dt: number): void {
    if (demoArrow) {
      demoArrow.position.x += 18 * dt;
      demoArrow.position.y += 0.02;
      if (demoArrow.position.x > 8) {
        scene.remove(demoArrow);
        demoArrow = null;
      }
    }
    if (demoSpark) {
      const mat = demoSpark.material as THREE.MeshBasicMaterial;
      mat.opacity -= dt * 8;
      if (mat.opacity <= 0) {
        scene.remove(demoSpark);
        demoSpark = null;
      }
    }
  }

  function spawnDemoArrow(): void {
    demoArrow = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.9, 6),
      new THREE.MeshStandardMaterial({
        color: 0xffae34,
        emissive: 0xfff1b8,
        emissiveIntensity: 1.4,
      }),
    );
    demoArrow.rotation.z = Math.PI / 2;
    demoArrow.position.set(0.4, 1.35, 0.5);
    scene.add(demoArrow);
    demoSpark = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe08a, transparent: true, opacity: 1 }),
    );
    demoSpark.position.set(0.5, 1.35, 0.5);
    scene.add(demoSpark);
  }

  function evalPhase(t: number): void {
    const u = (t % cycleDuration) / cycleDuration;
    drawing = false;
    drawTime = 0;
    dodgeTime = 0;
    releasePulse = false;
    if (u < 0.2) {
      phase = u < 0.08 ? "idle" : "run";
    } else if (u < 0.52) {
      phase = "draw";
      drawing = true;
      drawTime = ((u - 0.2) / 0.32) * PERFECT_SHOT_MAX;
    } else if (u < 0.62) {
      phase = "release";
      if (lastPhase === "draw") {
        releasePulse = true;
        spawnDemoArrow();
      }
    } else {
      phase = "dodge";
      dodgeTime = DODGE_DURATION * Math.max(0, 1 - (u - 0.62) / 0.25);
    }
    lastPhase = phase;
  }

  const api: ShowcaseApi = {
    get phase() {
      return phase;
    },
    get time() {
      return time;
    },
    rig,
    pump(dt = 1 / 60) {
      time += dt;
      cycleT += dt;
      evalPhase(cycleT);

      const moveSpeed = phase === "run" ? 5 : phase === "idle" ? 0 : 2;
      updateAbhimanyuRig(
        rig,
        {
          time,
          aim: { x: 0.85, z: 0.52 },
          moveSpeed,
          drawing,
          drawTime: drawing ? drawTime : 0,
          dodgeTime,
          dodgeDir: { x: 0.6, z: -0.4 },
          hitFlash: false,
          shotReleased: releasePulse,
        },
        dt,
      );

      syncDemoVfx(dt);

      const ang = time * 0.38 + Math.PI * 0.25;
      camera.position.set(
        Math.sin(ang) * orbitRadius,
        orbitHeight,
        Math.cos(ang) * orbitRadius,
      );
      camera.lookAt(0, 1.25, 0);
      post.render(scene, camera, dt);
    },
  };

  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    post.setSize(window.innerWidth, window.innerHeight);
  });

  let last = performance.now();
  function frame(now: number): void {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    api.pump(dt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return api;
}