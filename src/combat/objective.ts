import type { CombatState } from "./types";

export function objectiveText(state: CombatState): string {
  if (state.phase === "escape") {
    return "ESCAPE! → BREAK JAYADRATHA AT EXIT";
  }
  const zone = state.player.pos;
  const r = Math.hypot(zone.x, zone.z);
  if (state.flags.ring1Entered || r < 14) {
    if (state.flags.dronaDefeated) {
      return "RING 1 → CLAIM GARBHA SANCTUM";
    }
    return "RING 1 → DEFEAT DRONA, CLAIM SANCTUM";
  }
  if (state.flags.ring2Entered || r < 22) {
    return "RING 2 → DUEL KARNA & PUSH IN";
  }
  return "RING 3 → ENTER GOLDEN GATE";
}