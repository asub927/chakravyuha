export const FIXED_DT = 1 / 60;
export const MAX_SUBSTEPS = 4;

export const PLAYER_MAX_HP = 5;
export const PLAYER_RADIUS = 0.45;
export const PLAYER_SPEED = 7.2;
export const PLAYER_DRAW_SPEED_MULT = 0.55;
export const ENEMY_RADIUS = 0.42;

export const QUICK_SHOT_MAX = 0.35;
export const PIERCING_MIN = 0.45;

export const QUICK_DAMAGE = 1;
export const PIERCING_DAMAGE = 2;

export const QUICK_ARROW_SPEED = 22;
export const PIERCING_ARROW_SPEED = 28;
export const ENEMY_ARROW_SPEED = 16;

export const AIM_ASSIST_RAD = (4 * Math.PI) / 180;

export const DODGE_DURATION = 0.25;
export const DODGE_COOLDOWN = 0.65;
export const DODGE_SPEED = 14;
export const DODGE_BUFFER = 0.12;
export const PLAYER_HIT_IFRAMES = 0.6;

export const HITSTOP_SEC = 0.045;

export const RING_RADIUS = { 3: 26, 2: 18, 1: 10.5 } as const;
export const SANCTUM_RADIUS = 6;
export const OUTER_RIM_RADIUS = 30.5;
export const WALL_HALF_WIDTH = 0.85;
export const GATE_ARC = (28 * Math.PI) / 180;

export const RING_SPEED_DEG = { 3: 6, 2: 8, 1: 10 } as const;
export const RING_DIR = { 3: 1, 2: -1, 1: 1 } as const; // 1 CW, -1 CCW
export const REVERSAL_SPEED_MULT = 1.4;

/** Local gate angles (radians): two open + one cracked */
export const OPEN_GATE_ANGLES = [0, (4 * Math.PI) / 3] as const;
export const CRACKED_GATE_ANGLE = (2 * Math.PI) / 3;

export const TELEGRAPH = {
  spearman: 0.45,
  archer: 0.7,
  shieldbearer: 0,
  karna: 0.75,
  drona: 0.85,
  jayadratha: 0.65,
} as const;