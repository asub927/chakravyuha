import {
  CRACKED_GATE_ANGLE,
  OPEN_GATE_ANGLES,
  OUTER_RIM_RADIUS,
  RING_RADIUS,
  gateHalfArc,
} from "./constants";
import { inSanctum, polarAngle, polarRadius, ringAtPosition } from "./arena";
import type { CombatState, RingId, Vec2 } from "./types";

function angleDiff(a: number, b: number): number {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function nearestGateTarget(
  state: CombatState,
  ring: RingId,
  preferCracked: boolean,
): { angle: number; radius: number } | null {
  const playerAng = polarAngle(state.player.pos);
  const ringAng = state.rings[ring].angleRad;
  const candidates: { local: number; cracked: boolean }[] = [];
  if (preferCracked && !state.rings[ring].crackedDestroyed) {
    candidates.push({ local: CRACKED_GATE_ANGLE, cracked: true });
  }
  for (const g of OPEN_GATE_ANGLES) {
    candidates.push({ local: g, cracked: false });
  }
  if (!preferCracked && !state.rings[ring].crackedDestroyed) {
    candidates.push({ local: CRACKED_GATE_ANGLE, cracked: true });
  }

  let best: { angle: number; radius: number; dist: number } | null = null;
  const half = gateHalfArc(ring);
  for (const c of candidates) {
    const world = ringAng + c.local;
    const diff = Math.abs(angleDiff(world, playerAng));
    if (diff > half * 1.8) continue;
    const gatePos = {
      x: Math.cos(world) * RING_RADIUS[ring],
      z: -Math.sin(world) * RING_RADIUS[ring],
    };
    const dx = gatePos.x - state.player.pos.x;
    const dz = gatePos.z - state.player.pos.z;
    const dist = Math.hypot(dx, dz);
    if (!best || dist < best.dist) {
      best = { angle: world, radius: RING_RADIUS[ring], dist };
    }
  }
  if (!best) {
    const inward = ringAng;
    return { angle: inward, radius: RING_RADIUS[ring] };
  }
  return { angle: best.angle, radius: best.radius };
}

export function compassTarget(state: CombatState): Vec2 {
  const zone = ringAtPosition(state.player.pos);

  if (state.phase === "escape") {
    const jaya = state.enemies.find((e) => e.kind === "jayadratha" && e.alive);
    if (jaya) return { ...jaya.pos };
    return { x: 0, z: OUTER_RIM_RADIUS - 1 };
  }

  if (state.flags.dronaDefeated || state.player.sanctumAltarUnlocked) {
    if (!inSanctum(state.player.pos)) {
      return { x: 0, z: 0 };
    }
  }

  if (zone === "rim" || zone === 3) {
    const g = nearestGateTarget(state, 3, false);
    if (g) {
      return {
        x: Math.cos(g.angle) * g.radius,
        z: -Math.sin(g.angle) * g.radius,
      };
    }
  }
  if (zone === 3 || zone === 2) {
    if (zone === 3 && polarRadius(state.player.pos) > RING_RADIUS[2] + 2) {
      const g = nearestGateTarget(state, 3, false);
      if (g) {
        return {
          x: Math.cos(g.angle) * g.radius,
          z: -Math.sin(g.angle) * g.radius,
        };
      }
    }
    const g = nearestGateTarget(state, 2, false);
    if (g) {
      return {
        x: Math.cos(g.angle) * g.radius,
        z: -Math.sin(g.angle) * g.radius,
      };
    }
  }
  if (zone === 2 || zone === 1) {
    const g = nearestGateTarget(state, 1, false);
    if (g) {
      return {
        x: Math.cos(g.angle) * g.radius,
        z: -Math.sin(g.angle) * g.radius,
      };
    }
  }
  return { x: 0, z: 0 };
}

export function compassDirection(state: CombatState): Vec2 {
  const target = compassTarget(state);
  const dx = target.x - state.player.pos.x;
  const dz = target.z - state.player.pos.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.01) return { x: 0, z: -1 };
  return { x: dx / len, z: dz / len };
}