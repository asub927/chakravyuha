import type { CombatState } from "../combat";
import type { EnemyState } from "../combat/types";

/** Pick which boss drives the docked HP bar (escape always shows Jayadratha when alive). */
export function pickBossForHud(state: CombatState): EnemyState | undefined {
  if (state.outcome !== "playing") return undefined;
  const bosses = state.enemies.filter((e) => e.alive && e.boss);
  if (bosses.length === 0) return undefined;
  if (state.phase === "escape") {
    const jaya = bosses.find((e) => e.kind === "jayadratha");
    if (jaya) return jaya;
  }
  return bosses[0];
}