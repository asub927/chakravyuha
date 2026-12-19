import * as THREE from "three";
import "./style.css";
import {
  createInitialCombatState,
  resetInputBuffers,
  serializeCombatState,
  stepSimulation,
  HITSTOP_SEC,
  type CombatState,
  type FrameInput,
} from "./combat";
import { SoundEngine } from "./audio/soundEngine";
import { loadCombatArt } from "./scene/combatArt";
import { ArenaView } from "./scene/arenaView";
import { CombatCamera } from "./scene/combatCamera";
import { DustPuffs } from "./scene/particles";
import { FeedbackOverlay } from "./ui/feedback";
import { CombatHud } from "./ui/combatHud";
import { CombatStory } from "./ui/combatStory";

const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
const hudRoot = document.querySelector<HTMLElement>("#hud-root")!;
const feedbackRoot = document.querySelector<HTMLElement>("#feedback-root")!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x14171b, 1);
renderer.shadowMap.enabled = true;

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xf4f7fb, 0x4a5360, 1.45));
const key = new THREE.DirectionalLight(0xfff1dc, 0.85);
key.position.set(8, 16, 6);
key.castShadow = true;
scene.add(key);
scene.add(new THREE.AmbientLight(0xf3f0e8, 0.55));

const artPromise = loadCombatArt();
const arena = new ArenaView(artPromise);
scene.add(arena.root);
const dust = new DustPuffs();
scene.add(dust.group);
const combatCam = new CombatCamera(window.innerWidth / window.innerHeight);
const sound = new SoundEngine();
const story = new CombatStory();

let state: CombatState = createInitialCombatState();
const keys = new Set<string>();
let fireHeld = false;
let fireReleased = false;
let dodgePressed = false;
const pointer = { x: 0, y: 0 };
const raycaster = new THREE.Raycaster();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const aimWorld = new THREE.Vector3();

const feedback = new FeedbackOverlay(feedbackRoot);
const hud = new CombatHud(hudRoot, {
  onRestart: () => restart(),
  onMute: () => {
    sound.unlock();
    hud.setMuted(sound.toggleMute());
  },
});

function moveInput(): { x: number; z: number } {
  let x = 0;
  let z = 0;
  if (keys.has("w") || keys.has("arrowup")) z -= 1;
  if (keys.has("s") || keys.has("arrowdown")) z += 1;
  if (keys.has("a") || keys.has("arrowleft")) x -= 1;
  if (keys.has("d") || keys.has("arrowright")) x += 1;
  const len = Math.hypot(x, z);
  if (len > 0) return { x: x / len, z: z / len };
  return { x: 0, z: 0 };
}

function updateAim(): void {
  const rect = canvas.getBoundingClientRect();
  const ndc = new THREE.Vector2(
    ((pointer.x - rect.left) / rect.width) * 2 - 1,
    -((pointer.y - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(ndc, combatCam.camera);
  const target = new THREE.Vector3();
  raycaster.ray.intersectPlane(groundPlane, target);
  aimWorld.copy(target);
}

function frameInput(): FrameInput {
  updateAim();
  const move = moveInput();
  const toAim = {
    x: aimWorld.x - state.player.pos.x,
    z: aimWorld.z - state.player.pos.z,
  };
  const input: FrameInput = {
    move,
    aimScreen: { x: pointer.x, z: pointer.y },
    aimWorld: toAim,
    fireHeld,
    fireReleased,
    dodgePressed,
  };
  fireReleased = false;
  dodgePressed = false;
  return input;
}

function handleEvents(events: ReturnType<typeof stepSimulation>): void {
  for (const ev of events) {
    switch (ev.kind) {
      case "player_shot":
        sound.play("piece_step");
        combatCam.punch(state.player.aim, ev.arrowKind === "astra" ? 0.45 : 0.15);
        break;
      case "shield_deflect":
        sound.play("guard_hit");
        break;
      case "shield_break":
      case "gate_shatter":
        sound.play("breach_impact");
        combatCam.hitstopPause = HITSTOP_SEC;
        combatCam.punch(state.player.aim, 0.5);
        break;
      case "hit_enemy":
        if (ev.killed && ev.piercing) combatCam.hitstopPause = HITSTOP_SEC;
        arena.spawnHitSpark(
          state.enemies.find((e) => e.id === ev.enemyId)?.pos ?? state.player.pos,
        );
        sound.play("breach_impact");
        break;
      case "player_hit":
        sound.play("guard_hit");
        combatCam.punch({ x: -state.player.aim.x, z: -state.player.aim.z }, 0.55);
        break;
      case "near_miss":
        sound.play("ui_hover");
        break;
      case "sanctum_claim":
        sound.play("sanctum_reversal");
        sound.play("gate_seal");
        break;
      case "win":
        sound.play("victory_stinger");
        break;
      case "loss":
        sound.play("defeat_stinger");
        break;
      default:
        break;
    }
  }
}

function restart(): void {
  state = createInitialCombatState();
  resetInputBuffers();
  story.reset();
  combatCam.hitstopPause = 0;
  hud.render(state);
  const cap = story.opening();
  if (cap) {
    hud.showStory(cap);
    sound.play("story_beat");
  }
}

function unlockAudio(): void {
  sound.unlock();
}

window.addEventListener("keydown", (ev) => {
  unlockAudio();
  keys.add(ev.key.toLowerCase());
  if (ev.key === " " || ev.key === "Shift") dodgePressed = true;
  if (ev.key === "r" || ev.key === "R") restart();
  if (ev.key === "m" || ev.key === "M") hud.setMuted(sound.toggleMute());
  if (ev.key === "F2") {
    ev.preventDefault();
    feedback.open(state, {});
  }
  if (ev.key === "Escape") feedback.close();
});
window.addEventListener("keyup", (ev) => keys.delete(ev.key.toLowerCase()));

canvas.addEventListener("pointermove", (ev) => {
  pointer.x = ev.clientX;
  pointer.y = ev.clientY;
});
canvas.addEventListener("pointerdown", (ev) => {
  unlockAudio();
  if (ev.button === 0) fireHeld = true;
});
canvas.addEventListener("pointerup", (ev) => {
  if (ev.button === 0) {
    fireHeld = false;
    fireReleased = true;
  }
});

window.addEventListener("resize", () => {
  combatCam.resize(window.innerWidth / window.innerHeight);
  renderer.setSize(window.innerWidth, window.innerHeight);
});

declare global {
  interface Window {
    __CHAKRA__: Record<string, unknown>;
  }
}

window.__CHAKRA__ = {
  getState: () => serializeCombatState(state),
  getRaw: () => state,
  restart: () => restart(),
  standeeReport: () => arena.standeeReport(),
  storyText: () => hud.storyText(),
  audioStatus: () => ({
    unlocked: sound.isUnlocked(),
    muted: sound.isMuted(),
    loaded: sound.loadedCues(),
    recent: sound.recentCues(),
  }),
  step: (input: FrameInput, dt: number) => stepSimulation(state, input, dt),
};

async function boot(): Promise<void> {
  await arena.ready;
  await sound.load();
  hud.render(state);
  const cap = story.opening();
  if (cap) {
    hud.showStory(cap);
    sound.play("story_beat");
  }
}

void boot();

let last = performance.now();
function frame(now: number): void {
  const rawDt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const input = frameInput();
  const events = stepSimulation(state, input, rawDt);
  handleEvents(events);
  const cap = story.poll(state);
  if (cap) {
    hud.showStory(cap);
    sound.play("story_beat");
  }
  combatCam.update(rawDt, state.player.pos, state.player.aim);
  arena.sync(state, combatCam.camera);
  arena.update(rawDt, combatCam.camera);
  dust.update(rawDt);
  hud.render(state);
  renderer.render(scene, combatCam.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);