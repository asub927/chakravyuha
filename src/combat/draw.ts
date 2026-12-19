import {
  CHARGED_ARROW_SPEED,
  CHARGED_DAMAGE,
  CHARGED_SHOT_MAX,
  DASH_DRAW_CHARGE_MULT,
  DASH_DRAW_WINDOW,
  PERFECT_ARROW_SPEED,
  PERFECT_DAMAGE,
  PERFECT_SHOT_MAX,
  QUICK_ARROW_SPEED,
  QUICK_DAMAGE,
  QUICK_SHOT_MAX,
} from "./constants";
import type { DrawTier } from "./types";

export function effectiveDrawTime(
  drawTime: number,
  timeSinceDodgeEnd: number,
  dashDrawActive: boolean,
): number {
  if (!dashDrawActive || timeSinceDodgeEnd > DASH_DRAW_WINDOW) return drawTime;
  const bonus = drawTime * (DASH_DRAW_CHARGE_MULT - 1);
  return drawTime + bonus;
}

export function drawTier(rawHold: number, effectiveHold: number): DrawTier {
  const hold = effectiveHold;
  if (hold < QUICK_SHOT_MAX) return "quick";
  if (hold >= CHARGED_SHOT_MAX && hold <= PERFECT_SHOT_MAX) return "perfect";
  if (hold >= QUICK_SHOT_MAX && hold < CHARGED_SHOT_MAX) return "charged";
  if (hold > PERFECT_SHOT_MAX) return "charged";
  return rawHold < QUICK_SHOT_MAX ? "quick" : "charged";
}

export function tierDamage(tier: DrawTier): number {
  switch (tier) {
    case "quick":
      return QUICK_DAMAGE;
    case "charged":
      return CHARGED_DAMAGE;
    case "perfect":
      return PERFECT_DAMAGE;
    default: {
      const _never: never = tier;
      return _never;
    }
  }
}

export function tierSpeed(tier: DrawTier): number {
  switch (tier) {
    case "quick":
      return QUICK_ARROW_SPEED;
    case "charged":
      return CHARGED_ARROW_SPEED;
    case "perfect":
      return PERFECT_ARROW_SPEED;
    default: {
      const _never: never = tier;
      return _never;
    }
  }
}

export function tierPierce(tier: DrawTier): number {
  if (tier === "perfect") return 2;
  return 0;
}

export function isPerfectWindow(hold: number): boolean {
  return hold >= CHARGED_SHOT_MAX && hold <= PERFECT_SHOT_MAX;
}