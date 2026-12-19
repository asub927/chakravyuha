/**
 * Round 6 VFX guardrails and post constants.
 * Palette inspired by Amar Chitra Katha golden-hour sandstone — no cyberpunk accents.
 */

/** MIT: techniques informed by kevintngo/nightglass-afterstrike */
export const VFX_ATTRIBUTION = "kevintngo/nightglass-afterstrike (MIT)";

export const FORBIDDEN_ACCENTS = ["#00ffff", "#ff00ff", "#7c3aed"] as const;

export const INK_CHARCOAL = 0x1c1614;
export const INK_CHARCOAL_ALT = 0x261c18;

export const BLOOM_THRESHOLD_MIN = 1.15;
export const BLOOM_THRESHOLD_MAX = 1.25;
export const BLOOM_THRESHOLD = 1.2;
export const BLOOM_STRENGTH_MIN = 0.28;
export const BLOOM_STRENGTH_MAX = 0.38;
export const BLOOM_STRENGTH = 0.33;
export const BLOOM_RADIUS = 0.45;
export const BLOOM_MIP_LEVELS = 4;

export const FILMIC_SHADOW_TINT = 0x1a161d;
export const FILMIC_MID_SANDSTONE = 0xd4a86a;
export const FILMIC_HIGHLIGHT = 0xfff0cc;
export const FILMIC_SATURATION = 1.04;
export const FILMIC_CONTRAST = 1.02;
export const FILMIC_EXPOSURE = 1.22;

export const STANDEE_LUMINANCE_CAP = 0.92;
export const STANDEE_ALPHA_TEST = 0.15;

export const POINT_LIGHT_POOL_MAX = 4;
export const POINT_LIGHT_INTENSITY_MAX = 2.2;
export const POINT_LIGHT_DECAY = 2.0;
export const POINT_LIGHT_DISTANCE_MIN = 6;
export const POINT_LIGHT_DISTANCE_MAX = 9;
export const POINT_LIGHT_STANDEE_CLEARANCE = 1.2;

export const SHAKE_CAP_NORMAL = 0.18;
export const SHAKE_CAP_HEAVY = 0.25;
export const SHAKE_DURATION_MIN_MS = 120;
export const SHAKE_DURATION_MAX_MS = 220;

export const GATE_BEACON_HDR = 1.2;
export const GATE_BEACON_PULSE_MIN = 0.95;
export const GATE_BEACON_PULSE_MAX = 1.08;
export const CRACKED_GATE_HDR = 1.35;
export const SANCTUM_BEAM_HDR = 1.5;
export const SANCTUM_BEAM_ALPHA_MAX = 0.28;

export const PERFECT_SPARK_COUNT_MIN = 18;
export const PERFECT_SPARK_COUNT_MAX = 28;