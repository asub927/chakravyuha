import { describe, expect, it } from "vitest";
import {
  BLOOM_MIP_LEVELS,
  BLOOM_RADIUS,
  BLOOM_STRENGTH,
  BLOOM_STRENGTH_MAX,
  BLOOM_STRENGTH_MIN,
  BLOOM_THRESHOLD,
  BLOOM_THRESHOLD_MAX,
  BLOOM_THRESHOLD_MIN,
  FORBIDDEN_ACCENTS,
  FILMIC_CONTRAST,
  FILMIC_EXPOSURE,
  POINT_LIGHT_POOL_MAX,
} from "../src/vfx/constants";
import {
  decayingSineShake,
  kickEnvelope,
  shockwaveRingK,
} from "../src/vfx/math";
import { pickBossForHud } from "../src/ui/bossHud";
import {
  createInitialCombatState,
  showcaseEscapePhase,
  spawnKarna,
  type CombatState,
} from "../src/combat";

describe("Round 6 bloom guardrails", () => {
  it("keeps threshold strictly above 1.0 for sandstone protection", () => {
    expect(BLOOM_THRESHOLD).toBeGreaterThan(1.0);
    expect(BLOOM_THRESHOLD_MIN).toBeGreaterThan(1.0);
    expect(BLOOM_THRESHOLD_MAX).toBeGreaterThan(1.0);
    expect(BLOOM_THRESHOLD).toBeGreaterThanOrEqual(BLOOM_THRESHOLD_MIN);
    expect(BLOOM_THRESHOLD).toBeLessThanOrEqual(BLOOM_THRESHOLD_MAX);
  });

  it("bounds bloom strength and mip levels", () => {
    expect(BLOOM_STRENGTH).toBeGreaterThanOrEqual(BLOOM_STRENGTH_MIN);
    expect(BLOOM_STRENGTH).toBeLessThanOrEqual(BLOOM_STRENGTH_MAX);
    expect(BLOOM_RADIUS).toBeCloseTo(0.45);
    expect(BLOOM_MIP_LEVELS).toBe(4);
    expect(FILMIC_EXPOSURE).toBeGreaterThan(1.0);
    expect(FILMIC_CONTRAST).toBeLessThanOrEqual(1.06);
  });

  it("forbids cyberpunk accent hex values", () => {
    expect(FORBIDDEN_ACCENTS).toEqual(["#00ffff", "#ff00ff", "#7c3aed"]);
  });
});

describe("VFX envelope math", () => {
  it("computes shockwave ring k = 1 - (1-t)^2.27", () => {
    expect(shockwaveRingK(0)).toBeCloseTo(0);
    expect(shockwaveRingK(1)).toBeCloseTo(1);
    expect(shockwaveRingK(0.5)).toBeCloseTo(1 - 0.5 ** 2.27);
  });

  it("decaying sine shake is zero at bounds", () => {
    expect(decayingSineShake(0, 200, 0.18)).toBe(0);
    expect(decayingSineShake(200, 200, 0.18)).toBe(0);
    expect(Math.abs(decayingSineShake(50, 200, 0.18))).toBeLessThanOrEqual(0.18);
  });

  it("kick envelope peaks early then fades", () => {
    expect(kickEnvelope(0, 1)).toBeCloseTo(1);
    expect(kickEnvelope(1, 1)).toBe(0);
    expect(kickEnvelope(0.2, 1)).toBeGreaterThan(kickEnvelope(0.8, 1));
  });
});

describe("PointLight pool cap", () => {
  it("exposes pool max <= 4", () => {
    expect(POINT_LIGHT_POOL_MAX).toBeLessThanOrEqual(4);
  });
});

describe("Escape boss-bar priority", () => {
  it("prefers Jayadratha over alive Karna during escape", () => {
    const state = createInitialCombatState();
    showcaseEscapePhase(state);
    spawnKarna(state);
    const karna = state.enemies.find((e) => e.kind === "karna");
    const jaya = state.enemies.find((e) => e.kind === "jayadratha");
    expect(jaya?.alive).toBe(true);
    if (karna) karna.alive = true;
    state.phase = "escape";
    state.outcome = "playing";
    const boss = pickBossForHud(state as CombatState);
    expect(boss?.kind).toBe("jayadratha");
  });
});