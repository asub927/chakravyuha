import * as THREE from "three";
import "./style.css";
import {
  CHARGED_SHOT_MAX,
  createInitialCombatState,
  resetInputBuffers,
  serializeCombatState,
  showcaseEscapePhase,
  showcaseR6EscapeFrame,
  showcaseR6KarnaAstra,
  showcaseR6Ring3Draw,
  stepSimulation,
  HITSTOP_PERFECT,
  HITSTOP_CHARGED,
  type CombatState,
  type FrameInput,
  type AstraId,
} from "./combat";
import { isPerfectWindow } from "./combat/draw";
import { SoundEngine } from "./audio/soundEngine";
import { loadCombatArt } from "./scene/combatArt";
import { ArenaView } from "./scene/arenaView";
import { CombatCamera } from "./scene/combatCamera";
import { CombatVfx } from "./vfx/combatVfx";
import { PostPipeline } from "./vfx/postPipeline";
import { FeedbackOverlay } from "./ui/feedback";
import { CombatHud } from "./ui/combatHud";
import { CombatStory } from "./ui/combatStory";
import { MobileControls } from "./ui/mobileControls";
import { STORY_CAPTIONS } from "./ui/story";

declare global {
  interface Window {
    __CHAKRA__: Record<string, unknown>;
  }
}

const showcaseParam = new URLSearchParams(window.location.search).get("showcase");
if (showcaseParam === "abhimanyu") {
  const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
  const { runAbhimanyuShowcase } = await import("./scene/abhimanyuShowcase");
  const showcase = runAbhimanyuShowcase(canvas);
  window.__CHAKRA__ = {
    pumpScene: (dt?: number) => showcase.pump(dt),
    showcasePhase: () => showcase.phase,
    standeeReport: () => ({ ready: true, loaded: ["abhimanyu-3d"] }),
  };
} else {
bootMainGame();
}

function bootMainGame(): void {
const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
const hudRoot = document.querySelector<HTMLElement>("#hud-root")!;
const feedbackRoot = document.querySelector<HTMLElement>("#feedback-root")!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4a5260);
scene.fog = new THREE.FogExp2(0x5c6674, 0.012);

scene.add(new THREE.HemisphereLight(0x3b465c, 0x2a3344, 0.55));
scene.add(new THREE.AmbientLight(0x3b465c, 0.55));

const key = new THREE.DirectionalLight(0xffd296, 0.92);
key.position.set(10, 22, 14);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.bias = -0.0015;
key.shadow.normalBias = 0.06;
key.shadow.camera.near = 4;
key.shadow.camera.far = 55;
key.shadow.camera.left = -28;
key.shadow.camera.right = 28;
key.shadow.camera.top = 28;
key.shadow.camera.bottom = -28;
scene.add(key);

const artPromise = loadCombatArt();
const arena = new ArenaView(artPromise, renderer);
scene.add(arena.root);
const combatCam = new CombatCamera(window.innerWidth / window.innerHeight);
const vfx = new CombatVfx(scene, combatCam.sineShake);
const post = new PostPipeline(renderer, window.innerWidth, window.innerHeight);
const sound = new SoundEngine();
const story = new CombatStory();

let state: CombatState = createInitialCombatState();
const keys = new Set<string>();
let fireHeld = false;
let wasFireHeld = false;
let fireReleased = false;
let dodgePressed = false;
let parryPressed = false;
let astraPressed = false;
let chargeReadyPlayed = false;
let perfectPlayed = false;
let mobileMove = { x: 0, z: 0 };
let controlsHintDismissed = false;
let controlsFadeTimer = 0;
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

new MobileControls(document.body, {
  onMove: (dir) => {
    mobileMove = dir;
  },
  onAim: (active) => {
    fireHeld = active;
    if (active) unlockAudio();
  },
  onFireRelease: () => {
    fireReleased = true;
  },
  onDodge: () => {
    dodgePressed = true;
  },
  onParry: () => {
    parryPressed = true;
  },
  onAstra: () => {
    astraPressed = true;
  },
  onAstraSelect: (id) => {
    state.player.selectedAstra = id;
  },
});

function moveInput(): { x: number; z: number } {
  let x = mobileMove.x;
  let z = mobileMove.z;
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
  raycaster.ray.intersectPlane(groundPlane, aimWorld);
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
    parryPressed,
    astraPressed,
    astraSelect: null,
  };
  fireReleased = false;
  dodgePressed = false;
  parryPressed = false;
  astraPressed = false;
  return input;
}

function handleBowAudio(): void {
  if (fireHeld && !wasFireHeld) {
    sound.startBowDraw();
    chargeReadyPlayed = false;
    perfectPlayed = false;
  }
  if (!fireHeld && wasFireHeld) {
    sound.stopBowDraw();
    chargeReadyPlayed = false;
    perfectPlayed = false;
  }
  if (fireHeld && state.player.drawTime >= CHARGED_SHOT_MAX && !chargeReadyPlayed) {
    chargeReadyPlayed = true;
    sound.play("bow_charge_ready");
  }
  if (fireHeld && isPerfectWindow(state.player.drawTime) && !perfectPlayed) {
    perfectPlayed = true;
    sound.play("bow_charge_ready");
  }
  wasFireHeld = fireHeld;
}

function handleEvents(events: ReturnType<typeof stepSimulation>): void {
  for (const ev of events) {
    switch (ev.kind) {
      case "player_shot":
        dismissControlsHint();
        sound.stopBowDraw();
        if (ev.arrowKind === "perfect") {
          sound.play("piercing_astra_release");
          combatCam.punch(state.player.aim, 0.65);
          combatCam.hitstopPause = HITSTOP_PERFECT;
        } else if (ev.arrowKind === "charged") {
          sound.play("piercing_astra_release");
          combatCam.punch(state.player.aim, 0.35);
        } else {
          sound.play("arrow_loose");
          combatCam.punch(state.player.aim, 0.15);
        }
        break;
      case "astra_cast":
        sound.play("piercing_astra_release");
        combatCam.punch(state.player.aim, 0.5);
        combatCam.hitstopPause = HITSTOP_CHARGED;
        break;
      case "arrow_deflect":
        sound.play("arrow_hit_shield");
        combatCam.hitstopPause = HITSTOP_PERFECT;
        combatCam.punch(state.player.aim, 0.55);
        break;
      case "shield_deflect":
        sound.play("arrow_hit_shield");
        break;
      case "shield_break":
      case "gate_shatter":
        sound.play("breach_impact");
        sound.play("arrow_hit_shield");
        combatCam.hitstopPause = HITSTOP_CHARGED;
        combatCam.punch(state.player.aim, 0.5);
        break;
      case "hit_enemy":
        if (ev.killed && ev.piercing) combatCam.hitstopPause = HITSTOP_CHARGED;
        arena.spawnHitSpark(
          state.enemies.find((e) => e.id === ev.enemyId)?.pos ?? state.player.pos,
        );
        sound.play("arrow_hit_flesh");
        if (ev.killed) sound.play("breach_impact");
        break;
      case "wall_slam": {
        sound.play("breach_impact");
        break;
      }
      case "player_hit":
        sound.play("guard_hit");
        combatCam.punch({ x: -state.player.aim.x, z: -state.player.aim.z }, 0.55);
        break;
      case "near_miss":
        sound.play("dodge_whoosh");
        break;
      case "enemy_telegraph":
        sound.play("enemy_volley_tell");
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
  vfx.onEvents(events, state, combatCam.camera);
}

function dismissControlsHint(): void {
  if (controlsHintDismissed) return;
  controlsHintDismissed = true;
  hud.dismissControlsHint();
}

function restart(): void {
  state = createInitialCombatState();
  resetInputBuffers();
  wasFireHeld = false;
  fireHeld = false;
  chargeReadyPlayed = false;
  perfectPlayed = false;
  sound.stopBowDraw();
  story.reset();
  combatCam.hitstopPause = 0;
  controlsHintDismissed = false;
  controlsFadeTimer = 0;
  hud.showControlsHint();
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

function pumpScene(dt = 1 / 60): void {
  combatCam.update(dt, state.player.pos, state.player.aim);
  arena.sync(state, combatCam.camera);
  arena.update(dt, combatCam.camera);
  vfx.update(dt, state, combatCam.camera);
  post.render(scene, combatCam.camera, dt);
}

function runFrames(count: number, input: FrameInput): void {
  for (let i = 0; i < count; i++) {
    const events = stepSimulation(state, input, 1 / 60);
    handleEvents(events);
  }
  arena.sync(state, combatCam.camera);
  vfx.update(1 / 60, state, combatCam.camera);
  hud.render(state);
}

window.addEventListener("keydown", (ev) => {
  unlockAudio();
  keys.add(ev.key.toLowerCase());
  if (ev.key === " " || ev.key === "Shift") dodgePressed = true;
  if (ev.key === "f" || ev.key === "e") parryPressed = true;
  if (ev.key === "q" || ev.key === "Q") astraPressed = true;
  if (ev.key === "1") state.player.selectedAstra = 1;
  if (ev.key === "2") state.player.selectedAstra = 2;
  if (ev.key === "3") state.player.selectedAstra = 3;
  if (ev.key === "r" || ev.key === "R") restart();
  if (ev.key === "m" || ev.key === "M") hud.setMuted(sound.toggleMute());
  if (ev.key === "F2") {
    ev.preventDefault();
    feedback.open(state, {});
  }
  if (ev.key === "Escape") feedback.close();
});
window.addEventListener("keyup", (ev) => keys.delete(ev.key.toLowerCase()));

window.addEventListener(
  "wheel",
  (ev) => {
    if (state.outcome !== "playing") return;
  const delta = ev.deltaY > 0 ? 1 : -1;
    const next = (((state.player.selectedAstra + delta - 1 + 3) % 3) + 1) as AstraId;
    state.player.selectedAstra = next;
  },
  { passive: true },
);

canvas.addEventListener("pointermove", (ev) => {
  pointer.x = ev.clientX;
  pointer.y = ev.clientY;
});
canvas.addEventListener("pointerdown", (ev) => {
  unlockAudio();
  if (ev.button === 0) fireHeld = true;
  if (ev.button === 2) astraPressed = true;
});
canvas.addEventListener("pointerup", (ev) => {
  if (ev.button === 0) {
    fireHeld = false;
    fireReleased = true;
  }
});
canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());

window.addEventListener("resize", () => {
  combatCam.resize(window.innerWidth / window.innerHeight);
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.setSize(window.innerWidth, window.innerHeight);
});

window.__CHAKRA__ = {
  getState: () => serializeCombatState(state),
  getRaw: () => state,
  restart: () => restart(),
  runFrames,
  pumpScene,
  showcaseR6Ring3Draw: () => {
    showcaseR6Ring3Draw(state);
    handleEvents([]);
    pumpScene();
    hud.render(state);
  },
  showcaseR6KarnaAstra: () => {
    const events = showcaseR6KarnaAstra(state);
    handleEvents(events);
    pumpScene();
    hud.render(state);
  },
  showcaseR6Escape: () => {
    const events = showcaseR6EscapeFrame(state);
    handleEvents(events);
    pumpScene();
    hud.render(state);
  },
  showcaseEscape: () => {
    const events = showcaseEscapePhase(state);
    handleEvents(events);
    hud.showStory(STORY_CAPTIONS[4]);
    arena.sync(state, combatCam.camera);
    vfx.update(1 / 60, state, combatCam.camera);
    hud.render(state);
  },
  standeeReport: () => arena.standeeReport(),
  storyText: () => hud.storyText(),
  audioStatus: () => ({
    unlocked: sound.isUnlocked(),
    muted: sound.isMuted(),
    loaded: sound.loadedCues(),
    recent: sound.recentCues(),
  }),
  step: (input: FrameInput, dt: number) => stepSimulation(state, input, dt),
  isDrawing: () => state.player.drawing,
};

async function boot(): Promise<void> {
  await arena.ready;
  await sound.load();
  hud.showControlsHint();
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
  handleBowAudio();
  const prevDodge = state.player.dodgeTime;
  const input = frameInput();
  const events = stepSimulation(state, input, rawDt);
  if (state.player.dodgeTime > 0 && prevDodge <= 0) {
    dismissControlsHint();
    sound.play("dodge_whoosh");
  }
  if (!controlsHintDismissed) {
    controlsFadeTimer += rawDt;
    if (controlsFadeTimer >= 6) dismissControlsHint();
  }
  handleEvents(events);
  const cap = story.poll(state);
  if (cap) {
    hud.showStory(cap);
    sound.play("story_beat");
  }
  combatCam.update(rawDt, state.player.pos, state.player.aim);
  arena.sync(state, combatCam.camera);
  arena.update(rawDt, combatCam.camera);
  vfx.update(rawDt, state, combatCam.camera);
  hud.render(state);
  post.render(scene, combatCam.camera, rawDt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
}