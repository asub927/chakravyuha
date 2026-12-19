export const FIXED_DT = 1 / 60;
export const MAX_SUBSTEPS = 4;

export const PLAYER_MAX_HP = 5;
export const PLAYER_RADIUS = 0.45;
export const PLAYER_SPEED = 7.2;
export const PLAYER_DRAW_SPEED_MULT = 0.6;
export const ENEMY_RADIUS = 0.42;

/** Draw tension tiers (seconds held). */
export const QUICK_SHOT_MAX = 0.3;
export const CHARGED_SHOT_MAX = 0.55;
export const PERFECT_SHOT_MAX = 0.72;

export const QUICK_DAMAGE = 1;
export const CHARGED_DAMAGE = 2;
export const PERFECT_DAMAGE = 3;

export const QUICK_ARROW_SPEED = 22;
export const CHARGED_ARROW_SPEED = 26;
export const PERFECT_ARROW_SPEED = 30;
export const ENEMY_ARROW_SPEED = 16;

export const HITSTOP_QUICK = 0.025;
export const HITSTOP_CHARGED = 0.045;
export const HITSTOP_PERFECT = 0.065;
/** @deprecated use tier-specific hitstop */
export const HITSTOP_SEC = HITSTOP_CHARGED;

export const AIM_ASSIST_RAD = (4 * Math.PI) / 180;

export const DODGE_DURATION = 0.25;
export const DODGE_COOLDOWN = 0.65;
export const DODGE_SPEED = 14;
export const DODGE_BUFFER = 0.12;
export const DASH_DRAW_WINDOW = 0.35;
export const DASH_DRAW_CHARGE_MULT = 1.25;
export const PLAYER_HIT_IFRAMES = 0.6;

export const FOCUS_MAX = 6;
export const FOCUS_START = 2;

export const PARRY_DURATION = 0.28;
export const PARRY_COOLDOWN = 0.6;
export const PARRY_ARC_RAD = (130 * Math.PI) / 180;
export const PARRY_MELEE_DAMAGE = 1;
export const DEFLECT_DAMAGE = 3;
export const DEFLECT_SPEED_MULT = 1.6;

export const FLOW_IDLE_SEC = 4.5;
export const FLOW_DRAW_BONUS = 0.15;
export const WALL_SLAM_BONUS = 1;

export const ASTRA_COST = { raudra: 2, agneya: 3, vayu: 2 } as const;
export const RAUDRA_DAMAGE = 3;
export const AGNEYA_DAMAGE = 3;
export const AGNEYA_RADIUS = 4.5;
export const VAYU_ARROW_DAMAGE = 1.5;
export const VAYU_ARROW_COUNT = 5;

/** Legacy aliases for tests migrating from R4. */
export const PIERCING_MIN = CHARGED_SHOT_MAX;
export const PIERCING_DAMAGE = CHARGED_DAMAGE;

export const RING_RADIUS = { 3: 26, 2: 18, 1: 10.5 } as const;
export const SANCTUM_RADIUS = 6;
export const OUTER_RIM_RADIUS = 30.5;
export const WALL_HALF_WIDTH = 0.85;
export const GATE_GAP_UNITS = 6;

/** Local gate angles (radians): two open + one cracked */
export const OPEN_GATE_ANGLES = [0, (4 * Math.PI) / 3] as const;
export const CRACKED_GATE_ANGLE = (2 * Math.PI) / 3;

/** Default gate half-arc at ring 2 (≈6u gap). */
export const GATE_ARC = GATE_GAP_UNITS / RING_RADIUS[2] / 2;

export function gateHalfArc(ring: import("./types").RingId): number {
  return GATE_GAP_UNITS / RING_RADIUS[ring] / 2;
}

export const RING_SPEED_DEG = { 3: 6, 2: 8, 1: 10 } as const;
export const RING_DIR = { 3: 1, 2: -1, 1: 1 } as const; // 1 CW, -1 CCW
export const REVERSAL_SPEED_MULT = 1.35;

export const TELEGRAPH = {
  spearman: 0.45,
  archer: 0.7,
  shieldbearer: 0,
  karna: 0.75,
  drona: 0.85,
  jayadratha: 0.65,
} as const;

export const BOSS_HP = { karna: 12, drona: 14, jayadratha: 12 } as const;