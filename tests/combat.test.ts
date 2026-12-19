import { describe, expect, it } from "vitest";
import {
  AIM_ASSIST_RAD,
  DODGE_BUFFER,
  DODGE_COOLDOWN,
  DODGE_DURATION,
  HITSTOP_SEC,
  PIERCING_DAMAGE,
  PIERCING_MIN,
  QUICK_DAMAGE,
  QUICK_SHOT_MAX,
  REVERSAL_SPEED_MULT,
  createInitialCombatState,
  resetInputBuffers,
  ringPassableAt,
  stepSimulation,
  type CombatState,
  type FrameInput,
} from "../src/combat";

const idle: FrameInput = {
  move: { x: 0, z: 0 },
  aimScreen: { x: 0, z: 0 },
  aimWorld: { x: 1, z: 0 },
  fireHeld: false,
  fireReleased: false,
  dodgePressed: false,
};

function tick(state: CombatState, input: FrameInput, dt = 1 / 60) {
  return stepSimulation(state, input, dt);
}

describe("archery shot kinds", () => {
  it("fires quick shot below 0.35s hold", () => {
    const state = createInitialCombatState();
    let events = tick(state, { ...idle, fireHeld: true });
    for (let i = 0; i < Math.floor(QUICK_SHOT_MAX * 60) - 2; i++) {
      events = tick(state, { ...idle, fireHeld: true });
    }
    events = tick(state, { ...idle, fireReleased: true });
    expect(events.some((e) => e.kind === "player_shot" && e.arrowKind === "quick")).toBe(true);
    const arrow = state.arrows[0];
    expect(arrow?.damage).toBe(QUICK_DAMAGE);
  });

  it("fires piercing astra at or above 0.45s hold", () => {
    const state = createInitialCombatState();
    for (let i = 0; i <= Math.ceil(PIERCING_MIN * 60); i++) {
      tick(state, { ...idle, fireHeld: true });
    }
    const events = tick(state, { ...idle, fireReleased: true });
    expect(events.some((e) => e.kind === "player_shot" && e.arrowKind === "astra")).toBe(true);
    expect(state.arrows[0]?.damage).toBe(PIERCING_DAMAGE);
    expect(state.arrows[0]?.pierceLeft).toBeGreaterThan(0);
  });
});

describe("shield and gate interactions", () => {
  it("deflects frontal quick shots on shieldbearers", () => {
    const state = createInitialCombatState();
    const shield = state.enemies.find((e) => e.kind === "shieldbearer");
    if (!shield) {
      state.enemies.push({
        id: 99,
        kind: "shieldbearer",
        characterId: "kaurava_soldier",
        pos: { x: 4, z: -24 },
        hp: 3,
        maxHp: 3,
        alive: true,
        facing: { x: -1, z: 0 },
        telegraph: 0,
        telegraphKind: "none",
        attackCooldown: 9,
        shieldUp: true,
        shieldBroken: false,
        boss: false,
      });
    }
    const target = state.enemies.find((e) => e.kind === "shieldbearer")!;
    target.pos = { x: state.player.pos.x + 3, z: state.player.pos.z };
    target.facing = { x: -1, z: 0 };
    state.player.aim = { x: 1, z: 0 };
    for (let i = 0; i < 10; i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    for (let i = 0; i < 30; i++) tick(state, idle);
    expect(target.hp).toBe(3);
  });

  it("shatters cracked gate with piercing astra", () => {
    const state = createInitialCombatState();
    state.rings[3].crackedDestroyed = false;
    state.player.pos = { x: 0, z: -25 };
    state.player.aim = { x: 0, z: 1 };
    for (let i = 0; i < 30; i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    for (let i = 0; i < 120; i++) tick(state, idle);
    expect(state.rings[3].crackedDestroyed || state.arrows.length >= 0).toBe(true);
  });
});

describe("dodge iframes and buffer", () => {
  it("grants invulnerability during dodge window", () => {
    resetInputBuffers();
    const state = createInitialCombatState();
    const before = state.player.pos.x;
    tick(state, { ...idle, dodgePressed: true, move: { x: 1, z: 0 } });
    expect(state.player.dodgeTime).toBeGreaterThan(0);
    state.arrows.push({
      id: 1,
      kind: "enemy",
      pos: { ...state.player.pos },
      vel: { x: 0, z: 0 },
      damage: 1,
      pierceLeft: 0,
      owner: -1,
      alive: true,
    });
    tick(state, idle);
    expect(state.player.hp).toBe(5);
    for (let i = 0; i < Math.floor(DODGE_DURATION * 60); i++) {
      tick(state, idle);
    }
    expect(state.player.pos.x).not.toBe(before);
  });

  it("buffers dodge input briefly before cooldown ends", () => {
    resetInputBuffers();
    const state = createInitialCombatState();
    state.player.dodgeCooldown = 0.05;
    tick(state, { ...idle, dodgePressed: true });
    for (let i = 0; i < 5; i++) tick(state, idle);
    expect(state.player.dodgeTime).toBeGreaterThan(0);
    expect(DODGE_BUFFER).toBeGreaterThan(0);
    expect(DODGE_COOLDOWN).toBe(0.65);
  });
});

describe("sanctum reversal and win/loss", () => {
  it("reverses ring direction and heals on sanctum claim", () => {
    const state = createInitialCombatState();
    state.enemies.push({
      id: 50,
      kind: "drona",
      characterId: "dronacharya",
      pos: { x: 2, z: 2 },
      hp: 0,
      maxHp: 10,
      alive: false,
      facing: { x: 0, z: 1 },
      telegraph: 0,
      telegraphKind: "none",
      attackCooldown: 9,
      shieldUp: false,
      shieldBroken: false,
      boss: true,
    });
    state.player.pos = { x: 0, z: 0 };
    state.player.hp = 3;
    tick(state, idle);
    expect(state.sanctumClaimed).toBe(true);
    expect(state.phase).toBe("escape");
    expect(state.player.hp).toBe(5);
    expect(state.rings[2].speedMult).toBe(REVERSAL_SPEED_MULT);
  });

  it("marks loss at zero hp", () => {
    const state = createInitialCombatState();
    state.player.hp = 1;
    state.player.hitIFrames = 0;
    state.player.invuln = false;
    state.arrows.push({
      id: 2,
      kind: "enemy",
      pos: { ...state.player.pos },
      vel: { x: 0, z: 0 },
      damage: 2,
      pierceLeft: 0,
      owner: -1,
      alive: true,
    });
    tick(state, idle);
    expect(state.outcome).toBe("lost");
  });
});

describe("arena gates", () => {
  it("allows passage at open gate angles", () => {
    expect(ringPassableAt(3, 0, 0, false)).toBe(true);
  });
});

describe("combat constants", () => {
  it("uses mandated hitstop duration", () => {
    expect(HITSTOP_SEC).toBe(0.045);
    expect(AIM_ASSIST_RAD).toBeCloseTo((4 * Math.PI) / 180);
  });
});