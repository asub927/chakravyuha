import { RING_RADIUS } from "../combat/constants";
import type { CombatState } from "../combat";
import type { EnemyState, RingId } from "../combat/types";

function distToPlayer(state: CombatState, e: EnemyState): number {
  const dx = e.pos.x - state.player.pos.x;
  const dz = e.pos.z - state.player.pos.z;
  return Math.hypot(dx, dz);
}

/** Active ring band from player position and progression flags. */
export function playerRingBand(state: CombatState): RingId | "escape" {
  if (state.phase === "escape") return "escape";
  const r = Math.hypot(state.player.pos.x, state.player.pos.z);
  const inner = RING_RADIUS[1] + 4;
  const mid = RING_RADIUS[2] + 4;
  if (state.flags.ring1Entered && r < inner) return 1;
  if (state.flags.ring2Entered && r < mid) return 2;
  if (r < inner) return 1;
  if (r < mid) return 2;
  return 3;
}

/** Pick which boss drives the docked HP bar (escape → telegraphing → nearest engaged boss). */
export function pickBossForHud(state: CombatState): EnemyState | undefined {
  if (state.outcome !== "playing") return undefined;
  const bosses = state.enemies.filter((e) => e.alive && e.boss);
  if (bosses.length === 0) return undefined;

  if (state.phase === "escape") {
    return bosses.find((e) => e.kind === "jayadratha") ?? bosses[0];
  }

  if (bosses.length === 1) return bosses[0];

  const telegraphing = bosses.filter((e) => e.telegraph > 0);
  if (telegraphing.length > 0) {
    let best = telegraphing[0]!;
    let bestD = distToPlayer(state, best);
    for (let i = 1; i < telegraphing.length; i++) {
      const d = distToPlayer(state, telegraphing[i]!);
      if (d < bestD) {
        best = telegraphing[i]!;
        bestD = d;
      }
    }
    return best;
  }

  const nearby = bosses.filter((e) => distToPlayer(state, e) < 22);
  const pool = nearby.length > 0 ? nearby : bosses;
  let pick = pool[0]!;
  let pickD = distToPlayer(state, pick);
  for (let i = 1; i < pool.length; i++) {
    const d = distToPlayer(state, pool[i]!);
    if (d < pickD) {
      pick = pool[i]!;
      pickD = d;
    }
  }
  return pick;
}