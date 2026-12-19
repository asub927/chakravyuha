import * as THREE from "three";
import "./style.css";
import {
  actionForDestination,
  createInitialState,
  previewLanding,
  resolveTurn,
  serializeState,
  snapshotState,
  type Action,
  type GameState,
  type Position,
  type RingId,
} from "./game";
import { SoundEngine } from "./audio/soundEngine";
import { BoardView } from "./scene/boardView";
import { CameraRig } from "./scene/cameraRig";
import { DustPuffs } from "./scene/particles";
import { FeedbackOverlay } from "./ui/feedback";
import { Hud } from "./ui/hud";
import { StoryRun } from "./ui/story";

const canvas = document.querySelector<HTMLCanvasElement>("#board")!;
const hudRoot = document.querySelector<HTMLElement>("#hud-root")!;
const feedbackRoot = document.querySelector<HTMLElement>("#feedback-root")!;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x14171b, 1);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;

const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xf4f7fb, 0x4a5360, 1.45));
scene.add(new THREE.AmbientLight(0xf3f0e8, 0.62));
const key = new THREE.DirectionalLight(0xfff1dc, 0.78);
key.position.set(6, 14, 4);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 1;
key.shadow.camera.far = 36;
key.shadow.camera.left = -10;
key.shadow.camera.right = 10;
key.shadow.camera.top = 10;
key.shadow.camera.bottom = -10;
scene.add(key);
const fill = new THREE.DirectionalLight(0xe4eeff, 0.7);
fill.position.set(-7, 9, 6);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xd5e4ff, 0.62);
rim.position.set(-5, 8, -8);
scene.add(rim);
const farFill = new THREE.DirectionalLight(0xf7f1e6, 0.48);
farFill.position.set(4, 7, -8);
scene.add(farFill);

const board = new BoardView();
scene.add(board.root);
const dust = new DustPuffs();
scene.add(dust.group);
const cameraRig = new CameraRig(window.innerWidth / window.innerHeight);
const timer = new THREE.Timer();
timer.connect(document);

let state = createInitialState();
let undoState: GameState | null = null;
let busy = false;
let freeSpin = false;
let hover: Position | null = null;
let actionPhase: "idle" | "step" | "ride" | "breach" | "spin" = "idle";
let visualsPaused = false;
const sound = new SoundEngine();
const story = new StoryRun();

const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const DRAG_THRESHOLD = 7;
let pointerDown = false;
let dragging = false;
let downX = 0;
let downY = 0;
let lastX = 0;
let lastY = 0;
let downRing: RingId | null = null;

const hud = new Hud(hudRoot, {
  onRide: () => {
    void commit({ kind: "ride", to: { ...state.player } });
  },
  onUndo: () => undo(),
  onRestart: () => restart(),
  onFreeSpin: () => toggleFreeSpin(),
  onShiftFormation: () => shiftFormation(),
  onMute: () => toggleMute(),
});
const feedback = new FeedbackOverlay(feedbackRoot);

function setCursor(pointerOn: boolean): void {
  canvas.classList.toggle("pointer", pointerOn);
}

function refreshView(): void {
  if (!freeSpin) {
    board.sync(state);
    if (state.outcome === "playing") {
      board.setHighlights(state, hover);
    }
  } else {
    board.setHighlights(state, null);
    board.hideGhost();
  }
  hud.render(state, freeSpin);
}

function pickAt(clientX: number, clientY: number): { pos: Position | null; ring: RingId | null } {
  const rect = canvas.getBoundingClientRect();
  pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, cameraRig.camera);
  const hits = raycaster.intersectObjects(board.pickables, false);
  const hit = hits[0];
  if (!hit) return { pos: null, ring: null };
  return {
    pos: board.pick(hit.object, state),
    ring: board.ringFromObject(hit.object),
  };
}

async function wait(ms: number): Promise<void> {
  let elapsed = 0;
  let last = performance.now();
  while (elapsed < ms) {
    await new Promise((resolve) => setTimeout(resolve, 16));
    const now = performance.now();
    if (!visualsPaused) elapsed += now - last;
    last = now;
  }
}

async function waitUntilIdle(): Promise<void> {
  while (board.isAnimating() || visualsPaused) {
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

async function waitUntilCameraSettled(): Promise<void> {
  while (cameraRig.isPunching() || visualsPaused) {
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

async function commit(action: Action): Promise<void> {
  if (busy || freeSpin || state.outcome !== "playing" || feedback.isOpen) return;
  busy = true;
  hover = null;
  board.hideGhost();
  hud.setHoverReadout(null);
  setCursor(false);
  let resolution;
  try {
    resolution = resolveTurn(state, action);
  } catch (error) {
    busy = false;
    refreshView();
    throw error;
  }
  undoState = snapshotState(state);
  const victimIndex = state.guards.findIndex((guard, i) => {
    const next = resolution.afterAction.guards[i];
    return guard.alive && next !== undefined && !next.alive;
  });

  if (action.kind === "ride") {
    actionPhase = "ride";
    sound.play("piece_ride");
    board.setPose("ride");
    await wait(220);
  } else if (action.kind === "step") {
    actionPhase = "step";
    sound.play("piece_step");
    await board.animateHop(state.player, resolution.afterAction.player);
  } else {
    actionPhase = "breach";
    cameraRig.punchIn(
      board.worldPosition(state.player),
      board.worldPosition(resolution.afterAction.player),
      timer.getElapsed(),
      "clash",
    );
    board.setArrowsVisible(false);
    const breachAnim = board.animateBreach(
      state.player,
      resolution.afterAction.player,
      0.7,
    );
    await wait(340);
    dust.burst(board.worldPosition(resolution.afterAction.player, 0.35), 12);
    dust.shockwave(board.worldPosition(resolution.afterAction.player, 0.12));
    await breachAnim;
    if (victimIndex >= 0) board.playGuardShatter(victimIndex);
    cameraRig.hitstop(timer.getElapsed(), 0.08);
    sound.play("breach_impact");
    await wait(80);
  }

  if (resolution.claimedSanctum) {
    cameraRig.punchIn(
      board.worldPosition(resolution.afterAction.player),
      board.worldPosition({ zone: "sanctum", sector: 0 }),
      timer.getElapsed(),
    );
    board.setArrowsVisible(false);
    dust.burst(board.worldPosition({ zone: "sanctum", sector: 0 }, 0.3), 12);
    cameraRig.hitstop(timer.getElapsed(), 0.08);
    sound.play("sanctum_reversal");
    sound.play("gate_seal");
    await wait(280);
  }

  if (action.kind !== "breach" && !resolution.claimedSanctum) {
    actionPhase = "spin";
  }
  sound.play("ring_rotate");
  if (action.kind === "ride") board.setPose("ride");
  board.attachPlayerForRide(resolution.afterAction);
  board.startRingSpin(resolution.afterAction, resolution.spun);
  await waitUntilIdle();
  dust.burst(new THREE.Vector3(0, 0.2, 0), 8);
  state = resolution.afterShift;
  if (action.kind === "breach" || resolution.claimedSanctum) {
    board.attachPlayerForRide(state);
    await waitUntilCameraSettled();
  }
  board.sync(state);
  board.setArrowsVisible(true);
  if (resolution.contact) {
    dust.burst(board.worldPosition(resolution.contact.to, 0.3), 8);
    sound.play("guard_hit");
  }
  refreshView();
  presentStory(story.afterTurn(state));
  if (state.outcome === "won") sound.play("victory_stinger");
  if (state.outcome === "lost_hp" || state.outcome === "lost_turns") sound.play("defeat_stinger");
  actionPhase = "idle";
  busy = false;
  board.setArrowsVisible(true);
}

function undo(): void {
  if (busy || !undoState) return;
  state = snapshotState(undoState);
  undoState = null;
  hover = null;
  hud.setHoverReadout(null);
  refreshView();
}

function restart(): void {
  if (busy) return;
  state = createInitialState();
  undoState = null;
  hover = null;
  freeSpin = false;
  actionPhase = "idle";
  board.setArrowsVisible(true);
  cameraRig.resetOrbit();
  hud.setHoverReadout(null);
  hud.clearStory();
  story.reset();
  refreshView();
  presentStory(story.opening(state));
}

function toggleMute(): void {
  sound.unlock();
  hud.setMuted(sound.toggleMute());
}

function presentStory(caption: ReturnType<StoryRun["opening"]>): void {
  if (!caption) return;
  hud.showStory(caption);
  sound.play("story_beat");
}

function toggleFreeSpin(): void {
  if (busy) return;
  freeSpin = !freeSpin;
  hover = null;
  hud.setHoverReadout(freeSpin ? "Free Spin: drag a ring" : null);
  refreshView();
}

function freeSpinRing(ring: RingId, dir: "CW" | "CCW"): void {
  if (!freeSpin || board.isAnimating()) return;
  sound.play("ring_detent");
  board.startFreeSpin(ring, dir);
}

function shiftFormation(): void {
  if (!freeSpin || board.isAnimating()) return;
  sound.play("ring_rotate");
  board.shiftFormation(state);
}

function updateHover(clientX: number, clientY: number): void {
  if (busy || feedback.isOpen) {
    hover = null;
    board.hideGhost();
    hud.setHoverReadout(null);
    setCursor(false);
    return;
  }
  const { pos, ring } = pickAt(clientX, clientY);
  if (freeSpin) {
    hover = null;
    board.hideGhost();
    hud.setHoverReadout(ring ? "Drag or click to wheel this ring" : "Free Spin");
    setCursor(ring !== null);
    return;
  }
  if (state.outcome !== "playing") {
    setCursor(false);
    return;
  }
  hover = pos;
  board.setHighlights(state, hover);
  if (!pos) {
    board.hideGhost();
    hud.setHoverReadout(null);
    setCursor(false);
    return;
  }
  const label = board.hoverLabel(state, pos);
  hud.setHoverReadout(label);
  const action = actionForDestination(state, pos);
  sound.hover(action ? `${pos.zone}:${pos.sector}` : null);
  setCursor(label !== null);
  if (!action) {
    board.hideGhost();
    return;
  }
  board.faceToward(action.to);
  board.showPreview(action.to, previewLanding(state, action));
}

function handleClick(clientX: number, clientY: number, shiftKey: boolean): void {
  if (feedback.isOpen) return;
  const { pos, ring } = pickAt(clientX, clientY);
  if (freeSpin) {
    if (ring) freeSpinRing(ring, shiftKey ? "CCW" : "CW");
    return;
  }
  if (busy || !pos || state.outcome !== "playing") return;
  const action = actionForDestination(state, pos);
  if (action) void commit(action);
}

function unlockAudio(): void {
  sound.unlock();
}

window.addEventListener("pointerdown", unlockAudio);
window.addEventListener("keydown", unlockAudio);

canvas.addEventListener("pointerdown", (ev) => {
  pointerDown = true;
  dragging = false;
  downX = ev.clientX;
  downY = ev.clientY;
  lastX = ev.clientX;
  lastY = ev.clientY;
  downRing = pickAt(ev.clientX, ev.clientY).ring;
  canvas.setPointerCapture(ev.pointerId);
});

canvas.addEventListener("pointermove", (ev) => {
  if (pointerDown) {
    const dist = Math.hypot(ev.clientX - downX, ev.clientY - downY);
    if (dist > DRAG_THRESHOLD) dragging = true;
    if (dragging) {
      const dx = ev.clientX - lastX;
      const dy = ev.clientY - lastY;
      if (freeSpin && downRing) {
        const center = screenCenter();
        const prev = Math.atan2(lastY - center.y, lastX - center.x);
        const next = Math.atan2(ev.clientY - center.y, ev.clientX - center.x);
        let delta = next - prev;
        if (delta > Math.PI) delta -= Math.PI * 2;
        if (delta < -Math.PI) delta += Math.PI * 2;
        board.nudgeRing(downRing, -delta);
        hud.setHoverReadout("Wheeling ring");
      } else if (!freeSpin) {
        cameraRig.orbit(dx, dy);
      }
      setCursor(false);
    }
    lastX = ev.clientX;
    lastY = ev.clientY;
    return;
  }
  updateHover(ev.clientX, ev.clientY);
});

canvas.addEventListener("pointerup", (ev) => {
  if (!pointerDown) return;
  pointerDown = false;
  if (dragging) {
    if (freeSpin && downRing) {
      sound.play("ring_detent");
      board.snapRing(downRing);
    }
  } else {
    handleClick(ev.clientX, ev.clientY, ev.shiftKey);
  }
  dragging = false;
  downRing = null;
});

window.addEventListener("keydown", (ev) => {
  if (ev.key === "F2") {
    ev.preventDefault();
    feedback.open(state, {
      freeSpin,
      ringDisplay: "see ringAnglesDeg",
    });
    return;
  }
  if (ev.key === "Escape") feedback.close();
  if (ev.key === "r" || ev.key === "R") restart();
  if ((ev.key === "m" || ev.key === "M") && !(ev.target instanceof HTMLTextAreaElement)) {
    toggleMute();
  }
});

window.addEventListener("resize", () => {
  cameraRig.resize(window.innerWidth / window.innerHeight);
  renderer.setSize(window.innerWidth, window.innerHeight);
});

function screenOf(pos: Position): { x: number; y: number } {
  const v = board.worldPosition(pos, 0.4).project(cameraRig.camera);
  return {
    x: ((v.x + 1) / 2) * window.innerWidth,
    y: ((-v.y + 1) / 2) * window.innerHeight,
  };
}

function screenCenter(): { x: number; y: number } {
  const v = new THREE.Vector3(0, 0.2, 0).project(cameraRig.camera);
  return {
    x: ((v.x + 1) / 2) * window.innerWidth,
    y: ((-v.y + 1) / 2) * window.innerHeight,
  };
}

declare global {
  interface Window {
    __CHAKRA__: {
      getState: () => ReturnType<typeof serializeState>;
      getRaw: () => GameState;
      preview: (pos: Position) => Position | null;
      act: (action: Action) => Promise<void>;
      ride: () => Promise<void>;
      undo: () => void;
      restart: () => void;
      setFreeSpin: (on: boolean) => void;
      spinRing: (ring: RingId, dir: "CW" | "CCW") => void;
      shiftFormation: () => void;
      screenOf: (pos: Position) => { x: number; y: number };
      hoverPreview: (pos: Position) => void;
      hoverLabel: (pos: Position) => string | null;
      breachHighlightCount: () => number;
      standeeReport: () => { ready: boolean; loaded: string[] };
      storyText: () => string;
      audioStatus: () => {
        unlocked: boolean;
        muted: boolean;
        loaded: string[];
        recent: string[];
      };
      isBusy: () => boolean;
      isFreeSpin: () => boolean;
      getActionPhase: () => string;
      isCameraClose: () => boolean;
      setVisualsPaused: (paused: boolean) => void;
      getOrbit: () => { yaw: number; pitch: number };
      orbit: (dx: number, dy: number) => void;
      getCursor: () => string;
    };
  }
}

window.__CHAKRA__ = {
  getState: () => serializeState(state),
  getRaw: () => state,
  preview: (pos) => {
    const action = actionForDestination(state, pos);
    return action ? previewLanding(state, action) : null;
  },
  act: (action) => commit(action),
  ride: () => commit({ kind: "ride", to: { ...state.player } }),
  undo: () => undo(),
  restart: () => restart(),
  setFreeSpin: (on) => {
    if (freeSpin !== on) toggleFreeSpin();
  },
  spinRing: (ring, dir) => freeSpinRing(ring, dir),
  shiftFormation: () => shiftFormation(),
  screenOf,
  hoverPreview: (pos) => {
    hover = pos;
    board.setHighlights(state, pos);
    const label = board.hoverLabel(state, pos);
    hud.setHoverReadout(label);
    setCursor(label !== null);
    const action = actionForDestination(state, pos);
    if (!action) {
      board.hideGhost();
      return;
    }
    board.faceToward(action.to);
    board.showPreview(action.to, previewLanding(state, action));
  },
  hoverLabel: (pos) => board.hoverLabel(state, pos),
  breachHighlightCount: () => board.breachHighlightCount(),
  standeeReport: () => board.standeeReport(),
  storyText: () => hud.storyText(),
  audioStatus: () => ({
    unlocked: sound.isUnlocked(),
    muted: sound.isMuted(),
    loaded: sound.loadedCues(),
    recent: sound.recentCues(),
  }),
  isBusy: () => busy || board.isAnimating(),
  isFreeSpin: () => freeSpin,
  getActionPhase: () => actionPhase,
  isCameraClose: () => cameraRig.isClose(),
  setVisualsPaused: (paused) => {
    visualsPaused = paused;
    board.paused = paused;
  },
  getOrbit: () => cameraRig.getOrbit(),
  orbit: (dx, dy) => cameraRig.orbit(dx, dy),
  getCursor: () => getComputedStyle(canvas).cursor,
};

async function boot(): Promise<void> {
  await board.ready;
  refreshView();
  presentStory(story.opening(state));
}

void boot();

function frame(): void {
  if (!visualsPaused) {
    timer.update();
    const dt = timer.getDelta();
    const now = timer.getElapsed();
    hud.holdStory(busy || board.isAnimating() || cameraRig.isPunching());
    const locked = board.update(dt, cameraRig.camera);
    if (locked && freeSpin) {
      dust.burst(new THREE.Vector3(0, 0.25, 0), 6);
    }
    dust.update(dt);
    cameraRig.update(dt, now);
  }
  renderer.render(scene, cameraRig.camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
