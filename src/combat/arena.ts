import {
  CRACKED_GATE_ANGLE,
  OPEN_GATE_ANGLES,
  OUTER_RIM_RADIUS,
  PLAYER_RADIUS,
  RING_RADIUS,
  SANCTUM_RADIUS,
  WALL_HALF_WIDTH,
  gateHalfArc,
} from "./constants";
import type { RingId, Vec2 } from "./types";

export function length(v: Vec2): number {
  return Math.hypot(v.x, v.z);
}

export function normalize(v: Vec2): Vec2 {
  const len = length(v);
  if (len < 1e-6) return { x: 1, z: 0 };
  return { x: v.x / len, z: v.z / len };
}

export function dot(a: Vec2, b: Vec2): number {
  return a.x * b.x + a.z * b.z;
}

export function sub(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x - b.x, z: a.z - b.z };
}

export function add(a: Vec2, b: Vec2): Vec2 {
  return { x: a.x + b.x, z: a.z + b.z };
}

export function scale(v: Vec2, s: number): Vec2 {
  return { x: v.x * s, z: v.z * s };
}

export function polarRadius(pos: Vec2): number {
  return Math.hypot(pos.x, pos.z);
}

/** Matches Three.js arena: angle from +X, Z negated north. */
export function polarAngle(pos: Vec2): number {
  return Math.atan2(-pos.z, pos.x);
}

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function gateOpenAt(
  ring: RingId,
  worldAngle: number,
  ringAngle: number,
  localGate: number,
  cracked: boolean,
  crackedDestroyed: boolean,
): boolean {
  const gateWorld = ringAngle + localGate;
  const half = gateHalfArc(ring);
  if (Math.abs(angleDiff(worldAngle, gateWorld)) <= half) {
    if (cracked && !crackedDestroyed) return false;
    return true;
  }
  return false;
}

export function ringPassableAt(
  ring: RingId,
  worldAngle: number,
  ringAngle: number,
  crackedDestroyed: boolean,
): boolean {
  for (const g of OPEN_GATE_ANGLES) {
    if (gateOpenAt(ring, worldAngle, ringAngle, g, false, crackedDestroyed)) return true;
  }
  if (gateOpenAt(ring, worldAngle, ringAngle, CRACKED_GATE_ANGLE, true, crackedDestroyed)) {
    return true;
  }
  return false;
}

export function isInWallBand(radius: number, ring: RingId): boolean {
  const center = RING_RADIUS[ring];
  return Math.abs(radius - center) <= WALL_HALF_WIDTH + PLAYER_RADIUS * 0.35;
}

export function positionBlocked(
  pos: Vec2,
  rings: Record<RingId, { angleRad: number; crackedDestroyed: boolean }>,
): boolean {
  const r = polarRadius(pos);
  if (r > OUTER_RIM_RADIUS + PLAYER_RADIUS) return true;
  const a = polarAngle(pos);
  for (const ring of [3, 2, 1] as RingId[]) {
    if (!isInWallBand(r, ring)) continue;
    if (!ringPassableAt(ring, a, rings[ring].angleRad, rings[ring].crackedDestroyed)) {
      return true;
    }
  }
  return false;
}

export function resolveMovement(
  from: Vec2,
  to: Vec2,
  rings: Record<RingId, { angleRad: number; crackedDestroyed: boolean }>,
): Vec2 {
  if (!positionBlocked(to, rings)) return to;
  const mid = { x: (from.x + to.x) * 0.5, z: (from.z + to.z) * 0.5 };
  if (!positionBlocked(mid, rings)) return mid;
  const slideX = { x: to.x, z: from.z };
  if (!positionBlocked(slideX, rings)) return slideX;
  const slideZ = { x: from.x, z: to.z };
  if (!positionBlocked(slideZ, rings)) return slideZ;
  return from;
}

export function inSanctum(pos: Vec2): boolean {
  return polarRadius(pos) <= SANCTUM_RADIUS - PLAYER_RADIUS * 0.5;
}

export function pastOuterExit(pos: Vec2): boolean {
  return (
    pos.z >= OUTER_RIM_RADIUS - PLAYER_RADIUS * 0.35 && Math.abs(pos.x) <= 10
  );
}

export function ringAtPosition(pos: Vec2): RingId | "rim" | "sanctum" {
  const r = polarRadius(pos);
  if (r <= SANCTUM_RADIUS) return "sanctum";
  if (r < RING_RADIUS[1] + 3) return 1;
  if (r < RING_RADIUS[2] + 3) return 2;
  if (r < RING_RADIUS[3] + 3) return 3;
  return "rim";
}