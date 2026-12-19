import { describe, expect, it } from "vitest";
import {
  AIM_ASSIST_RAD,
  ASTRA_COST,
  CHARGED_DAMAGE,
  CHARGED_SHOT_MAX,
  DASH_DRAW_CHARGE_MULT,
  DODGE_BUFFER,
  DODGE_COOLDOWN,
  FOCUS_START,
  HITSTOP_PERFECT,
  HITSTOP_QUICK,
  PERFECT_DAMAGE,
  PERFECT_SHOT_MAX,
  PIERCING_MIN,
  QUICK_DAMAGE,
  QUICK_SHOT_MAX,
  REVERSAL_SPEED_MULT,
  BOSS_HP,
  PARRY_DURATION,
  RING_RADIUS,
  createInitialCombatState,
  compassDirection,
  compassTarget,
  drawTier,
  effectiveDrawTime,
  isPerfectWindow,
  objectiveText,
  resetInputBuffers,
  ringPassableAt,
  runParryWindow,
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
  parryPressed: false,
  astraPressed: false,
  astraSelect: null,
};

function tick(state: CombatState, input: FrameInput, dt = 1 / 60) {
  return stepSimulation(state, input, dt);
}

describe("3-stage draw tension", () => {
  it("fires quick shot below 0.30s hold", () => {
    const state = createInitialCombatState();
    for (let i = 0; i < Math.floor(QUICK_SHOT_MAX * 60) - 2; i++) {
      tick(state, { ...idle, fireHeld: true });
    }
    const events = tick(state, { ...idle, fireReleased: true });
    expect(events.some((e) => e.kind === "player_shot" && e.arrowKind === "quick")).toBe(true);
    expect(state.arrows[0]?.damage).toBe(QUICK_DAMAGE);
  });

  it("fires charged shot between 0.30s and 0.55s", () => {
    const state = createInitialCombatState();
    const frames = Math.ceil(0.4 * 60);
    for (let i = 0; i < frames; i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    expect(state.arrows[0]?.kind).toBe("charged");
    expect(state.arrows[0]?.damage).toBe(CHARGED_DAMAGE);
  });

  it("fires perfect shot in 0.55–0.72s window", () => {
    const state = createInitialCombatState();
    const frames = Math.ceil(0.62 * 60);
    for (let i = 0; i < frames; i++) tick(state, { ...idle, fireHeld: true });
    const events = tick(state, { ...idle, fireReleased: true });
    expect(events.some((e) => e.kind === "player_shot" && e.arrowKind === "perfect")).toBe(true);
    expect(state.arrows[0]?.damage).toBe(PERFECT_DAMAGE);
    expect(state.player.focus).toBeGreaterThan(FOCUS_START);
  });

  it("overdraw holds charged damage past 0.72s", () => {
    const state = createInitialCombatState();
    for (let i = 0; i < Math.ceil(0.85 * 60); i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    expect(state.arrows[0]?.kind).toBe("charged");
    expect(state.arrows[0]?.damage).toBe(CHARGED_DAMAGE);
  });

  it("dash-draw accelerates effective charge", () => {
    const hold = 0.2;
    const boosted = effectiveDrawTime(hold, 0.1, true);
    expect(boosted).toBeGreaterThan(hold);
    expect(boosted / hold).toBeCloseTo(DASH_DRAW_CHARGE_MULT, 1);
  });
});

describe("draw helpers", () => {
  it("detects perfect window", () => {
    expect(isPerfectWindow(CHARGED_SHOT_MAX)).toBe(true);
    expect(isPerfectWindow(PERFECT_SHOT_MAX)).toBe(true);
    expect(isPerfectWindow(0.4)).toBe(false);
  });

  it("maps tiers via drawTier", () => {
    expect(drawTier(0.1, 0.1)).toBe("quick");
    expect(drawTier(0.4, 0.4)).toBe("charged");
    expect(drawTier(0.6, 0.6)).toBe("perfect");
  });
});

describe("astras and focus", () => {
  it("spends focus on Raudra-Bana", () => {
    const state = createInitialCombatState();
    state.player.focus = 4;
    tick(state, { ...idle, astraPressed: true });
    expect(state.arrows.some((a) => a.kind === "raudra")).toBe(true);
    expect(state.player.focus).toBe(4 - ASTRA_COST.raudra);
  });

  it("casts Agneyastra AoE", () => {
    const state = createInitialCombatState();
    state.player.focus = 6;
    state.player.selectedAstra = 2;
    state.player.aim = { x: 1, z: 0 };
    const spearman = state.enemies.find((e) => e.kind === "spearman")!;
    spearman.pos = { x: state.player.pos.x + 4, z: state.player.pos.z };
    tick(state, { ...idle, astraPressed: true });
    expect(spearman.hp).toBeLessThan(2);
  });
});

describe("shield and gate interactions", () => {
  it("deflects frontal quick shots on shieldbearers", () => {
    const state = createInitialCombatState();
    const target = state.enemies.find((e) => e.kind === "shieldbearer")!;
    target.pos = { x: state.player.pos.x + 3, z: state.player.pos.z };
    target.facing = { x: -1, z: 0 };
    state.player.aim = { x: 1, z: 0 };
    for (let i = 0; i < 8; i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    for (let i = 0; i < 30; i++) tick(state, idle);
    expect(target.hp).toBe(3);
  });

  it("shatters cracked gate with perfect shot", () => {
    const state = createInitialCombatState();
    const ang = (2 * Math.PI) / 3;
    state.player.pos = {
      x: Math.cos(ang) * (RING_RADIUS[3] - 0.5),
      z: -Math.sin(ang) * (RING_RADIUS[3] - 0.5),
    };
    state.player.aim = { x: 0, z: 1 };
    const frames = Math.ceil(0.62 * 60);
    for (let i = 0; i < frames; i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    for (let i = 0; i < 120; i++) tick(state, idle);
    expect(state.rings[3].crackedDestroyed).toBe(true);
  });
});

describe("parry deflect", () => {
  it("reflects enemy arrows during parry arc", () => {
    resetInputBuffers();
    const state = createInitialCombatState();
    const aim = { x: 0, z: -1 };
    state.player.aim = aim;
    state.arrows.push({
      id: 1,
      kind: "enemy",
      pos: { x: state.player.pos.x, z: state.player.pos.z - 1.5 },
      vel: { x: 0, z: 10 },
      damage: 1,
      pierceLeft: 0,
      owner: 9,
      alive: true,
    });
    state.player.parryTime = PARRY_DURATION;
    const events: import("../src/combat").CombatEvent[] = [];
    runParryWindow(state, events);
    expect(state.arrows.some((a) => a.kind === "reflected")).toBe(true);
    expect(state.stats.deflects).toBe(1);
    expect(events.some((e) => e.kind === "arrow_deflect")).toBe(true);
  });

  it("opens parry window on F/E input", () => {
    resetInputBuffers();
    const state = createInitialCombatState();
    tick(state, { ...idle, parryPressed: true });
    expect(state.player.parryTime).toBeGreaterThan(0);
  });
});

describe("lotus compass", () => {
  it("points inward from ring 3 start", () => {
    const state = createInitialCombatState();
    const dir = compassDirection(state);
    expect(dir.z).toBeLessThan(0.2);
    const target = compassTarget(state);
    expect(Math.hypot(target.x, target.z)).toBeLessThan(state.player.pos.z);
  });
});

describe("objective pill text", () => {
  it("shows ring 3 objective at start", () => {
    const state = createInitialCombatState();
    expect(objectiveText(state)).toContain("RING 3");
  });
});

describe("dodge iframes and buffer", () => {
  it("grants invulnerability during dodge window", () => {
    resetInputBuffers();
    const state = createInitialCombatState();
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

describe("sanctum reversal and bosses", () => {
  it("reverses ring direction and heals on sanctum claim", () => {
    const state = createInitialCombatState();
    state.flags.dronaDefeated = true;
    state.player.sanctumAltarUnlocked = true;
    state.player.pos = { x: 0, z: 0 };
    state.player.hp = 3;
    tick(state, idle);
    expect(state.sanctumClaimed).toBe(true);
    expect(state.phase).toBe("escape");
    expect(state.player.hp).toBe(5);
    expect(state.rings[2].speedMult).toBe(REVERSAL_SPEED_MULT);
  });

  it("shifts karna to phase 2 at half hp", () => {
    const state = createInitialCombatState();
    const karna = {
      id: 50,
      kind: "karna" as const,
      characterId: "karna" as const,
      pos: { x: state.player.pos.x + 1, z: state.player.pos.z },
      hp: BOSS_HP.karna / 2 + 1,
      maxHp: BOSS_HP.karna,
      alive: true,
      facing: { x: 0, z: 1 },
      telegraph: 0,
      telegraphKind: "none" as const,
      attackCooldown: 9,
      shieldUp: false,
      shieldBroken: false,
      boss: true,
      bossPhase: 1 as const,
      knockVel: { x: 0, z: 0 },
    };
    state.enemies.push(karna);
    state.player.aim = { x: 1, z: 0 };
    for (let i = 0; i < 8; i++) tick(state, { ...idle, fireHeld: true });
    tick(state, { ...idle, fireReleased: true });
    for (let i = 0; i < 20; i++) tick(state, idle);
    expect(karna.bossPhase).toBe(2);
  });
});

describe("arena gates", () => {
  it("allows passage at open gate angles", () => {
    expect(ringPassableAt(3, 0, 0, false)).toBe(true);
  });
});

describe("combat constants", () => {
  it("uses mandated timings", () => {
    expect(HITSTOP_QUICK).toBe(0.025);
    expect(HITSTOP_PERFECT).toBe(0.065);
    expect(AIM_ASSIST_RAD).toBeCloseTo((4 * Math.PI) / 180);
    expect(PIERCING_MIN).toBe(CHARGED_SHOT_MAX);
  });
});